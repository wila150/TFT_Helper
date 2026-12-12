/**
 * Firebase AI Logic（Gemini Developer API 免費方案）
 * - 不需要玩家自己的 API Key，額度記在 tft-helper-e7a11 專案
 * - 需登入 Google 帳號才能使用，並由 App Check（reCAPTCHA Enterprise / Fraud Defense）防止被盜用
 */
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, type Part } from 'firebase/ai';
import { app, auth } from './firebase';
import type { AiImage } from '../utils/ai';

/** reCAPTCHA Enterprise 網站金鑰（公開資訊） */
export const RECAPTCHA_SITE_KEY = '6LevC0YuAAAAADVJmMY9HVsLwLyWcJSijtRR4OK0';
export const AI_MODEL = 'gemini-flash-latest';

let ready = false;
function init() {
  if (ready) return;
  ready = true;
  if (RECAPTCHA_SITE_KEY) {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  }
}

function friendly(e: unknown): Error {
  const msg = (e as Error)?.message ?? String(e);
  if (/app.?check/i.test(msg)) return new Error('AI 防盜用驗證還沒設定完成，請稍後再試');
  if (/429|quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) return new Error('免費 AI 額度暫時用完了，等一分鐘再試（每天也有上限）');
  if (/network|fetch/i.test(msg)) return new Error('連不上 AI，請確認網路');
  return new Error(msg);
}

export async function askGemini(opts: { system: string; prompt: string; image: AiImage | null; maxTokens: number; json?: boolean }): Promise<string> {
  if (!auth.currentUser) throw new Error('請先登入 Google 帳號（覆盤 → 帳號），才能使用免費 AI');
  init();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    model: AI_MODEL,
    systemInstruction: opts.system,
    // 新版 Gemini 會先「思考」再回答，思考也吃輸出額度，給足 8192 以免答案被截斷
    generationConfig: { maxOutputTokens: 8192, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
  });
  const parts: Part[] = [];
  if (opts.image) parts.push({ inlineData: { mimeType: opts.image.mediaType, data: opts.image.base64 } });
  parts.push({ text: opts.prompt });
  try {
    const res = await model.generateContent(parts);
    const text = res.response.text();
    if (!text) throw new Error('AI 沒有回覆內容，請再試一次');
    return text;
  } catch (e) {
    throw friendly(e);
  }
}
