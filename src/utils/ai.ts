/**
 * 直接從瀏覽器呼叫 AI（使用玩家自己的 API Key，Key 只存在本機 localStorage）
 */
import type { AiProvider } from '../store/usePlannerStore';

export interface AiImage {
  mediaType: string;
  base64: string;
}

export const SYSTEM_PROMPT = `你是聯盟戰棋（Teamfight Tactics）的教練，用繁體中文回答。
規則：
- 這是「賽前規劃」或「賽後檢討」用的分析，不是對戰中的即時指令。
- 一律提供 2～3 個可行選項，每個說明優點、風險與適用情境，最後由玩家自己決定，不要只給單一命令。
- 依據使用者提供的 OP.GG 當期數據與模擬結果推論；資料不足時明確說「不確定」，不要編造數值或英雄技能。
- 回答精簡，使用條列，總長度約 300 字以內。`;

export async function callAi(opts: {
  provider: AiProvider;
  apiKey: string;
  model: string;
  prompt: string;
  image?: AiImage | null;
  signal?: AbortSignal;
  system?: string;
  maxTokens?: number;
}): Promise<string> {
  const { provider, apiKey, model, prompt, image, signal } = opts;
  const system = opts.system ?? SYSTEM_PROMPT;
  const maxTokens = opts.maxTokens ?? 1200;
  if (!apiKey) throw new Error('請先在設定中填入 API Key');
  if (!model) throw new Error('請填入模型名稱');

  if (provider === 'anthropic') {
    const content: unknown[] = [];
    if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } });
    content.push({ type: 'text', text: prompt });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
    return (data.content ?? [])
      .filter((b: { type: string }) => b.type === 'text')
      .map((b: { text: string }) => b.text)
      .join('\n');
  }

  if (provider === 'gemini') {
    const parts: unknown[] = [];
    if (image) parts.push({ inline_data: { mime_type: image.mediaType, data: image.base64 } });
    parts.push({ text: prompt });
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`,
      {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { maxOutputTokens: Math.max(maxTokens, 2048) },
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(geminiError(res.status, data?.error?.message));
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts ?? [])
      .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
      .map((p: { text: string }) => p.text)
      .join('\n');
    if (!text) throw new Error(cand?.finishReason ? `Gemini 沒有回覆（${cand.finishReason}）` : 'Gemini 沒有回覆');
    return text;
  }

  // OpenAI 相容（Chat Completions）
  const userContent: unknown[] = [{ type: 'text', text: prompt }];
  if (image) userContent.push({ type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.base64}` } });
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userContent },
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
  return data.choices?.[0]?.message?.content ?? '';
}

/** 讀圖並壓縮成 ≤ 1600px 的 JPEG，降低 token 用量 */
export async function fileToAiImage(file: File): Promise<AiImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return { mediaType: 'image/jpeg', base64: dataUrl.split(',')[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const LIVE_PROMPT = `你是聯盟戰棋教練，用繁體中文回答。玩家正在對局的準備階段，只有約 30 秒。
- 回答 120 字以內，條列 2～3 個選項，每個一行，標出關鍵英雄 / 裝備。
- 只根據提供的資料推論；不確定就說不確定。最後由玩家自己決定。`;

export const VISION_PROMPT = `你負責辨識聯盟戰棋截圖中「玩家自己棋盤上」的單位（不含備戰席、不含對手）。
只輸出 JSON，不要任何其他文字，格式：
{"level": 數字或 null, "gold": 數字或 null, "units": [{"name": "英雄名", "star": 1到3, "items": ["裝備名"]}]}
英雄名與裝備名必須從使用者提供的清單中挑選；看不清楚的就省略。`;

/** 從 AI 回應中取出第一個 JSON 物件 */
export function extractJson<T>(text: string): T | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

function geminiError(status: number, msg?: string): string {
  if (status === 400 && /API key/i.test(msg ?? '')) return 'Gemini Key 無效，請確認有完整貼上';
  if (status === 404) return `找不到這個模型，按「可用模型」重新選一個（${msg ?? ''}）`;
  if (status === 429) return '超過 Gemini 免費額度的速率限制，等一分鐘再試';
  return msg ?? `HTTP ${status}`;
}

/** 列出這把 Gemini Key 可用、能產生文字的模型 */
export async function listGeminiModels(apiKey: string): Promise<string[]> {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    headers: { 'x-goog-api-key': apiKey },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(geminiError(res.status, data?.error?.message));
  return (data.models ?? [])
    .filter((m: { name: string; supportedGenerationMethods?: string[] }) =>
      m.supportedGenerationMethods?.includes('generateContent') &&
      /gemini/.test(m.name) && !/(tts|image|audio|live|embedding|robotics)/.test(m.name))
    .map((m: { name: string }) => m.name.replace(/^models\//, ''))
    .sort((a: string, b: string) => b.localeCompare(a, undefined, { numeric: true }));
}
