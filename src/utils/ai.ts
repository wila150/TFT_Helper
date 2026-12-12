/**
 * AI 分析：透過 Firebase AI Logic 呼叫 Gemini（免費方案，玩家不需要自己的 API Key）
 */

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
  /** 舊版欄位，保留相容，已不使用 */
  provider?: string;
  apiKey?: string;
  model?: string;
  prompt: string;
  image?: AiImage | null;
  signal?: AbortSignal;
  system?: string;
  maxTokens?: number;
  /** 要求 AI 只回 JSON（截圖辨識用） */
  json?: boolean;
}): Promise<string> {
  const { askGemini } = await import('../cloud/ai');
  const text = await askGemini({
    system: opts.system ?? SYSTEM_PROMPT,
    prompt: opts.prompt,
    image: opts.image ?? null,
    maxTokens: opts.maxTokens ?? 1200,
    json: opts.json,
  });
  if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
  return text;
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
英雄名與裝備名必須從使用者提供的清單中挑選；看不清楚的就省略。
- 棋盤在畫面中央的六角格區域；星級看棋子頭上的星星數，裝備是棋子頭上血條旁的小圖示。
- 棋子很小、沒有名字標示，請交叉比對三種線索再決定：(1) 棋子外型；(2) 畫面左側羈絆欄的羈絆名稱與數量（場上棋子的羈絆加總必須吻合）；(3) 玩家目前追的陣容。
- 棋盤上的棋子數量通常等於等級（畫面下方「等級 N」）；畫面最下方一排是商店，不要算進去；棋盤下方邊緣的一排是備戰席，也不要算。
- 等級看畫面下方「等級 N」，金幣看下方中間的金幣數字。
- 如果截圖裡沒有棋盤（例如只有商店、選秀、或結算畫面），回傳 {"level": null, "gold": null, "units": [], "reason": "看到的是什麼畫面"}。`;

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

