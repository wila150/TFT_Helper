import { useMemo, useRef, useState } from 'react';
import { Bot, Eye, EyeOff, ImagePlus, KeyRound, Loader2, Sparkles, X } from 'lucide-react';
import { championById, comps, compsFile, itemById, traitByName } from '../../data';
import { DEFAULT_MODELS, usePlannerStore, type AiProvider } from '../../store/usePlannerStore';
import { callAi, fileToAiImage, listGeminiModels, type AiImage } from '../../utils/ai';
import { computeTraits, predict } from '../../utils/predict';
import { Card } from './Panels';

export function AiSettings() {
  const ai = usePlannerStore((s) => s.ai);
  const setAi = usePlannerStore((s) => s.setAi);
  const [show, setShow] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelMsg, setModelMsg] = useState('');
  const [loadingModels, setLoadingModels] = useState(false);
  const loadModels = async () => {
    if (!ai.apiKey) return setModelMsg('先貼上 Key');
    setLoadingModels(true);
    setModelMsg('');
    try {
      const list = await listGeminiModels(ai.apiKey);
      setModels(list);
      setModelMsg(list.length ? `找到 ${list.length} 個可用模型，點一個套用` : '這把 Key 沒有可用的模型');
    } catch (e) {
      setModelMsg((e as Error).message);
    } finally {
      setLoadingModels(false);
    }
  };
  const LABEL: Record<AiProvider, string> = { gemini: 'Gemini', anthropic: 'Claude', openai: 'OpenAI' };
  const KEY_HINT: Record<AiProvider, string> = { gemini: 'AIza…', anthropic: 'sk-ant-…', openai: 'sk-…' };
  return (
    <Card title="AI 設定" icon={<KeyRound size={18} className="text-accent" />} tour="ai-settings">
      <div className="mb-2 flex gap-2">
        {(['gemini', 'anthropic', 'openai'] as AiProvider[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setModels([]);
              setModelMsg('');
              setAi({ provider: p, model: ai.provider === p ? ai.model : DEFAULT_MODELS[p] });
            }}
            className={`h-10 flex-1 rounded-lg text-sm font-semibold ${ai.provider === p ? 'bg-accent text-ink-900' : 'bg-ink-900 text-slate-300 ring-1 ring-ink-600'}`}
          >
            {LABEL[p]}
          </button>
        ))}
      </div>
      <label className="mb-1 block text-[11px] text-slate-400">API Key（只存在這台裝置的瀏覽器）</label>
      <div className="flex h-11 items-center rounded-xl bg-ink-900 ring-1 ring-ink-600 focus-within:ring-accent">
        <input
          type={show ? 'text' : 'password'}
          value={ai.apiKey}
          onChange={(e) => setAi({ apiKey: e.target.value.trim() })}
          placeholder={KEY_HINT[ai.provider]}
          autoComplete="off"
          spellCheck={false}
          className="h-full w-full min-w-0 bg-transparent px-3 text-sm text-white outline-none"
        />
        <button type="button" onClick={() => setShow(!show)} className="h-11 w-11 shrink-0 text-slate-400" aria-label={show ? '隱藏' : '顯示'}>
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {ai.provider === 'gemini' && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
          免費申請：到{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-accent underline">
            Google AI Studio
          </a>{' '}
          登入 Google 帳號 →「Create API key」→ 複製貼上。
        </p>
      )}
      {ai.apiKey.startsWith('nvapi-') && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300">這是 NVIDIA 的 Key，App 無法直接使用（NVIDIA 不接受網頁直連）。請改用 Gemini。</p>
      )}
      <div className="mt-2 mb-1 flex items-center justify-between">
        <label className="block text-[11px] text-slate-400">模型名稱</label>
        {ai.provider === 'gemini' && (
          <button type="button" onClick={loadModels} className="flex items-center gap-1 text-[11px] font-semibold text-accent">
            {loadingModels && <Loader2 size={12} className="animate-spin" />}可用模型
          </button>
        )}
      </div>
      <input
        value={ai.model}
        onChange={(e) => setAi({ model: e.target.value.trim() })}
        placeholder={DEFAULT_MODELS[ai.provider] || '填入你帳號可用的模型名稱'}
        className="h-11 w-full rounded-xl bg-ink-900 px-3 text-sm text-white ring-1 ring-ink-600 outline-none focus:ring-accent"
      />
      {modelMsg && <p className="mt-1.5 text-[11px] text-slate-400">{modelMsg}</p>}
      {models.length > 0 && (
        <div className="mt-1.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
          {models.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAi({ model: m })}
              className={`rounded-lg px-2 py-1 text-[11px] ${ai.model === m ? 'bg-accent text-ink-900' : 'bg-ink-900 text-slate-300 ring-1 ring-ink-600'}`}
            >
              {m}
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">每次分析會使用你 API 帳號的額度。不要在別人的裝置上儲存 Key；要清除就把欄位清空。</p>
    </Card>
  );
}

/** 把目前排陣、預測、羈絆整理成給 AI 的文字 */
function useBoardContext() {
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  return useMemo(() => {
    if (!board.length) return '';
    const pred = predict(board, comps);
    const traits = computeTraits(board, championById, traitByName, itemById);
    const lines = board.map((u) => {
      const c = championById.get(u.id);
      const its = u.items.map((i) => itemById.get(i)?.name ?? i).join('、') || '無裝備';
      return `- ${c?.name ?? u.id}（${c?.cost ?? '?'} 費，${u.star} 星，${u.row === 0 ? '前排' : u.row === 3 ? '後排' : `第 ${u.row + 1} 排`}）：${its}`;
    });
    const tr = traits.map((t) => `${t.trait.name} ${t.count}${t.levelIndex >= 0 ? '（已啟動）' : `（差 ${t.next ? t.next - t.count : '?'}）`}`).join('、');
    const sim = pred.matches
      .slice(0, 3)
      .map((m) => {
        const miss = m.missingUnits.map((u) => championById.get(u.id)?.name).filter(Boolean).join('、') || '無';
        return `- ${m.comp.name}（Tier ${m.comp.tier}，OP.GG 平均名次 ${m.comp.avgPlacement ?? '—'}，前四 ${m.comp.top4Rate ? Math.round(m.comp.top4Rate * 100) + '%' : '—'}）相似度 ${Math.round(m.similarity * 100)}%，缺：${miss}`;
      })
      .join('\n');
    return `【版本】OP.GG ${compsFile.patch ?? ''}\n【等級】${level}（${board.length} 人口）\n【我的棋盤】\n${lines.join('\n')}\n【羈絆】${tr}\n【工具預估】平均名次 ${pred.placement.toFixed(2)}、前四 ${Math.round(pred.top4 * 100)}%\n【最相似的 OP.GG 陣容】\n${sim}`;
  }, [board, level]);
}

export function AiPanel({ mode }: { mode: 'plan' | 'review' }) {
  const ai = usePlannerStore((s) => s.ai);
  const notes = usePlannerStore((s) => s.notes);
  const setNotes = usePlannerStore((s) => s.setNotes);
  const ctx = useBoardContext();
  const [image, setImage] = useState<AiImage | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const ask = async () => {
    setBusy(true);
    setError('');
    setAnswer('');
    abortRef.current = new AbortController();
    const prompt =
      mode === 'plan'
        ? `請針對以下「賽前規劃」的棋盤給建議：可以往哪 2～3 個方向發展、各需要哪些關鍵棋子 / 裝備、站位上的注意事項。\n\n${ctx || '（棋盤是空的，請根據當期強勢陣容給出 3 個新手友善的方向）'}`
        : `這是一場已結束對局的賽後檢討。${image ? '附圖是賽後截圖，請先描述你從圖中看到的陣容與名次。' : ''}請指出 2～3 個可以改進的地方，並各給一個下次可以嘗試的做法。\n\n${notes ? `【玩家自述】${notes}\n` : ''}${ctx ? `\n【工具中的棋盤】\n${ctx}` : ''}`;
    try {
      const text = await callAi({ ...ai, prompt, image, signal: abortRef.current.signal });
      setAnswer(text || '（沒有回應內容）');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const noKey = !ai.apiKey;

  return (
    <Card title={mode === 'plan' ? 'AI 陣容建議' : 'AI 賽後檢討'} icon={<Bot size={18} className="text-accent-2" />}>
      {mode === 'review' && (
        <>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="這場的情況，例如：第 4 名，3-2 就連敗、主C 一直沒追到二星…"
            className="mb-2 w-full rounded-xl bg-ink-900 p-3 text-sm text-white ring-1 ring-ink-600 outline-none placeholder:text-slate-600 focus:ring-accent"
          />
          <div className="mb-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink-900 px-3 text-sm text-slate-200 ring-1 ring-ink-600 hover:ring-accent"
            >
              <ImagePlus size={18} /> {image ? '更換截圖' : '附上賽後截圖'}
            </button>
            {preview && (
              <div className="relative">
                <img src={preview} alt="賽後截圖預覽" className="h-11 rounded-lg object-cover ring-1 ring-ink-600" />
                <button
                  type="button"
                  onClick={() => {
                    setImage(null);
                    setPreview(null);
                  }}
                  className="absolute -top-2 -right-2 rounded-full bg-ink-900 p-0.5 ring-1 ring-ink-500"
                  aria-label="移除截圖"
                >
                  <X size={12} />
                </button>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setImage(await fileToAiImage(f));
                setPreview(URL.createObjectURL(f));
                e.target.value = '';
              }}
            />
          </div>
          <p className="mb-2 text-[11px] text-slate-500">請在對局結束後再上傳截圖；工具不會自動擷取遊戲畫面。</p>
        </>
      )}
      {mode === 'plan' && <p className="mb-2 text-xs text-slate-400">{ctx ? '會把目前棋盤、羈絆、名次預估與最相似陣容一起送給 AI。' : '棋盤是空的，AI 會依當期強勢陣容給方向。'}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={ask}
          disabled={busy || noKey}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-accent-2 to-accent font-bold text-ink-900 disabled:opacity-40"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
          {busy ? '分析中…' : noKey ? '請先設定 API Key' : '開始分析'}
        </button>
        {busy && (
          <button type="button" onClick={() => abortRef.current?.abort()} className="h-11 rounded-xl bg-ink-700 px-4 text-sm">
            停止
          </button>
        )}
      </div>
      {error && <p className="mt-3 rounded-lg bg-rose-500/10 p-2 text-xs text-rose-200 ring-1 ring-rose-500/30">錯誤：{error}</p>}
      {answer && <div className="mt-3 rounded-xl bg-ink-900/70 p-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-200">{answer}</div>}
    </Card>
  );
}
