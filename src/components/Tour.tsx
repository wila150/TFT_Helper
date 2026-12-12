import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Play, Share, SquarePlus, X } from 'lucide-react';
import { useLayoutMode, type LayoutMode } from '../hooks/useTft';
import { useTftStore } from '../store/useTftStore';
import { usePlannerStore } from '../store/usePlannerStore';
import { canPromptInstall, isIOS, isStandalone, promptInstall, useTourStore } from '../store/useTourStore';

type Tap = string; // CSS selector to tap (animated finger, then real click)

interface Step {
  title: string;
  body: string;
  /** 切換到對應畫面 */
  setup?: (mode: LayoutMode) => void;
  /** 要亮起來的元素 */
  target?: string;
  /** 依序示範點擊的元素（手指動畫後真的點下去） */
  taps?: Tap[];
  /** 特殊畫面 */
  kind?: 'install' | 'done';
}

const quick = (mobileTab: 'comps' | 'craft' | 'pinned') => (mode: LayoutMode) => {
  const s = useTftStore.getState();
  s.setOpenCompId(null);
  if (mode === 'desktop') s.setDesktopMode('quick');
  else s.setMobileTab(mobileTab);
};

const STEPS: Step[] = [
  {
    kind: 'install',
    title: '第 1 步：加入主畫面（可略過）',
    body: '安裝成 App 後開啟更快、沒網路也能用，長按圖示還能直接開「本局釘選」。不安裝也完全可以使用。',
  },
  {
    title: '第 2 步：釘選本局陣容',
    body: '開局前在「陣容推薦」挑一套，按圖釘釘選。之後隨時都能一眼看到它的站位和三神裝。',
    setup: (mode) => {
      useTftStore.getState().unpin();
      quick('comps')(mode);
    },
    target: '[data-tour="pin-btn"]',
    taps: ['[data-tour="pin-btn"]'],
  },
  {
    title: '第 3 步：拿到散件就點一下',
    body: '到「散件合成」點你拿到的散件，例如大劍＋拳套。點錯按左上角「−」。電腦可直接按數字鍵 1–9、0。',
    setup: (mode) => {
      useTftStore.getState().clearComponents();
      quick('craft')(mode);
    },
    target: '[data-tour="comp-grid"]',
    taps: ['[data-tour="comp-0"]', '[data-tour="comp-7"]'],
  },
  {
    title: '馬上知道能合什麼',
    body: '右邊（或下方）立刻列出可合成的成裝，點開能看屬性與「推薦配戴陣容」。陣容推薦也會依你的散件重新排序。',
    setup: quick('craft'),
    target: '[data-tour="craftable"]',
  },
  {
    title: '第 4 步：擺陣看「本局釘選」',
    body: '棋盤上方是前排。合成路線裡，你手上已有的散件會亮起來。',
    setup: quick('pinned'),
    target: '[data-tour="pinned-board"]',
  },
  {
    title: '第 5 步：賽中快速面板',
    body: '點頭像記錄場上英雄：上場 → 2★ → 3★ → 下場。點裝備標記已做出，再調整等級與金幣。',
    setup: (mode) => {
      usePlannerStore.getState().clearBoard();
      quick('pinned')(mode);
    },
    target: '[data-tour="live-avatars"]',
    taps: ['[data-tour="live-avatar"]', '[data-tour="live-avatar"]'],
  },
  {
    title: '即時算給你看',
    body: '預估名次、陣容完成度、還缺誰、追主C升星在各等級的機率都會即時更新。卡住時可以按「問 AI」（登入 Google 帳號後免費使用）。',
    setup: quick('pinned'),
    target: '[data-tour="live-results"]',
  },
  {
    title: '賽前規劃',
    body: '排陣與預測、戰鬥模擬、機率計算、解鎖指南都在這裡。適合排隊或賽後慢慢研究。',
    setup: (mode) => {
      const s = useTftStore.getState();
      if (mode === 'desktop') s.setDesktopMode('plan');
      else s.setMobileTab('plan');
      s.setPlanView('board');
    },
    target: '[data-tour="plan-tabs"]',
  },
  {
    title: '賽後檢討與 AI',
    body: 'AI（截圖辨識、問 AI、賽後檢討）已內建免費版，只要登入 Google 帳號就能用，不需要自己的 API Key。',
    setup: (mode) => {
      const s = useTftStore.getState();
      if (mode === 'desktop') s.setDesktopMode('review');
      else s.setMobileTab('review');
    },
    target: '[data-tour="account"]',
  },
  { kind: 'done', title: '完成！', body: '之後想再看一次，到「賽後檢討」頁（電腦版右上角）按「新手教學」即可重播。' },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const findVisible = (sel: string) => [...document.querySelectorAll(sel)].find(visible) as HTMLElement | undefined;

type Rect = { x: number; y: number; w: number; h: number };

function InstallCard() {
  const [done, setDone] = useState(isStandalone());
  const ios = isIOS();
  return (
    <div className="space-y-3">
      {/* 小動畫：手機 → 分享 → 加入主畫面 */}
      <div className="relative mx-auto h-36 w-24 rounded-[18px] bg-ink-900 ring-2 ring-ink-500">
        <div className="absolute inset-x-2 top-3 space-y-1.5">
          <div className="h-2 rounded bg-ink-600" />
          <div className="h-2 w-2/3 rounded bg-ink-700" />
          <div className="grid grid-cols-3 gap-1 pt-1">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="aspect-square rounded bg-ink-700" />
            ))}
          </div>
        </div>
        <div className="tour-install-sheet absolute inset-x-1 bottom-1 rounded-xl bg-ink-700 p-1.5 text-[8px] text-slate-200">
          <div className="flex items-center gap-1">
            <SquarePlus size={10} /> 加入主畫面
          </div>
        </div>
        <div className="tour-install-icon absolute right-2 bottom-2 rounded bg-accent p-0.5 text-ink-900">
          {ios ? <Share size={12} /> : <Download size={12} />}
        </div>
        <span className="tour-install-finger absolute text-xl">👆</span>
      </div>
      {done ? (
        <p className="rounded-lg bg-emerald-500/15 p-2 text-center text-sm text-emerald-200">已經是 App 模式，這步可以略過 ✓</p>
      ) : canPromptInstall() ? (
        <button
          type="button"
          onClick={async () => setDone(await promptInstall())}
          className="h-11 w-full rounded-xl bg-accent font-bold text-ink-900"
        >
          立即安裝到主畫面
        </button>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-300">
          {ios ? (
            <>
              <li>用 Safari 開啟本頁，點下方「分享」按鈕</li>
              <li>往下滑，選「加入主畫面」→「新增」</li>
            </>
          ) : (
            <>
              <li>Android：Chrome 右上角「⋮」→「安裝應用程式」或「加到主畫面」</li>
              <li>電腦：Chrome / Edge 網址列右邊的安裝圖示</li>
            </>
          )}
        </ol>
      )}
    </div>
  );
}

export function Tour() {
  const active = useTourStore((s) => s.active);
  const step = useTourStore((s) => s.step);
  const go = useTourStore((s) => s.go);
  const finish = useTourStore((s) => s.finish);
  const mode = useLayoutMode();
  const [rect, setRect] = useState<Rect | null>(null);
  const [finger, setFinger] = useState<{ x: number; y: number; key: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const s = STEPS[step];

  // 進入步驟：切畫面 → 等渲染 → 捲動 → 量位置
  const locate = useCallback(() => {
    if (!s?.target) return setRect(null);
    const el = findVisible(s.target);
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
  }, [s]);

  useEffect(() => {
    if (!active || !s) return;
    let cancelled = false;
    setFinger(null);
    setRect(null);
    s.setup?.(mode);
    (async () => {
      await wait(350);
      if (cancelled || !s.target) return;
      const el = findVisible(s.target);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await wait(450);
      if (!cancelled) locate();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, step, mode]);

  // 位置跟隨捲動 / 旋轉
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      locate();
      raf = window.setTimeout(loop, 250) as unknown as number;
    };
    loop();
    return () => clearTimeout(raf);
  }, [active, locate]);

  /** 播放這一步的示範點擊 */
  const playTaps = async () => {
    if (!s?.taps?.length) return;
    setBusy(true);
    for (const sel of s.taps) {
      const el = findVisible(sel);
      if (!el) continue;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await wait(300);
      const r = el.getBoundingClientRect();
      setFinger({ x: r.left + r.width / 2, y: r.top + r.height / 2, key: Math.random() });
      await wait(700);
      el.click();
      await wait(550);
    }
    setFinger(null);
    setBusy(false);
  };

  const next = async () => {
    if (busy) return;
    await playTaps();
    if (step < STEPS.length - 1) go(step + 1);
  };

  // 自動播放
  useEffect(() => {
    if (!active || !auto || s?.kind) return;
    const t = setTimeout(next, s?.taps?.length ? 1600 : 2800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, auto, step]);

  // 卡片位置：手機在下方，有目標時避開目標
  const [cardPos, setCardPos] = useState<'top' | 'bottom'>('bottom');
  useLayoutEffect(() => {
    if (!rect) return setCardPos('bottom');
    const vh = window.innerHeight;
    setCardPos(rect.y + rect.h / 2 > vh * 0.55 ? 'top' : 'bottom');
  }, [rect]);

  if (!active || !s) return null;
  const pad = 6;
  const centered = !!s.kind;
  const total = STEPS.length;

  return (
    <div className="fixed inset-0 z-[80]" aria-live="polite">
      {/* 遮罩：有目標時用 box-shadow 挖洞 */}
      {rect ? (
        <div
          className="tour-spot pointer-events-none fixed rounded-2xl ring-2 ring-accent transition-all duration-300"
          style={{ left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2, boxShadow: '0 0 0 9999px rgba(3,6,14,0.72)' }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(3,6,14,0.78)]" />
      )}
      {/* 擋住其他操作（目標區域也擋，避免誤觸；示範由手指執行） */}
      <div className="fixed inset-0" />

      {finger && (
        <span key={finger.key} className="tour-finger pointer-events-none fixed z-10 text-4xl" style={{ left: finger.x - 10, top: finger.y - 4 }}>
          👆
        </span>
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-label={s.title}
        className={`fixed z-20 mx-auto w-[min(92vw,420px)] rounded-2xl bg-ink-850 p-4 shadow-2xl ring-1 ring-accent/50 ${
          centered
            ? 'top-1/2 left-1/2 max-h-[90dvh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto'
            : cardPos === 'bottom'
              ? 'bottom-[calc(env(safe-area-inset-bottom)+12px)] left-1/2 -translate-x-1/2 short:right-3 short:left-auto short:translate-x-0'
              : 'top-[calc(env(safe-area-inset-top)+12px)] left-1/2 -translate-x-1/2 short:right-3 short:left-auto short:translate-x-0'
        }`}
      >
        <div className="mb-1 flex items-center gap-2">
          <span className="text-[11px] font-semibold text-accent tabular-nums">
            {step + 1} / {total}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((step + 1) / total) * 100}%` }} />
          </div>
          {s.kind !== 'done' && (
            <button type="button" onClick={() => finish(false)} className="rounded-lg p-1 text-slate-400 hover:bg-ink-700" aria-label="略過教學">
              <X size={18} />
            </button>
          )}
        </div>
        <h2 className="text-base font-bold text-white">{s.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-300 short:text-xs">{s.body}</p>
        {s.kind === 'install' && (
          <div className="mt-3">
            <InstallCard />
          </div>
        )}

        {s.kind === 'done' ? (
          <div className="mt-4 grid gap-2">
            <button type="button" onClick={() => finish(false)} className="h-11 rounded-xl bg-accent font-bold text-ink-900">
              開始使用（清除示範資料）
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => finish(true)} className="h-10 rounded-xl bg-ink-700 text-sm text-slate-200">
                保留示範資料
              </button>
              <button type="button" onClick={() => go(0)} className="h-10 rounded-xl bg-ink-700 text-sm text-slate-200">
                再看一次
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => step > 0 && go(step - 1)}
              disabled={step === 0 || busy}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink-700 text-slate-200 disabled:opacity-30"
              aria-label="上一步"
            >
              <ChevronLeft size={20} />
            </button>
            {s.kind !== 'install' && (
              <button
                type="button"
                onClick={() => setAuto(!auto)}
                className={`inline-flex h-11 items-center gap-1 rounded-xl px-3 text-xs font-semibold ${auto ? 'bg-amber-400 text-ink-900' : 'bg-ink-700 text-slate-300'}`}
                aria-pressed={auto}
              >
                <Play size={14} fill={auto ? 'currentColor' : 'none'} /> 自動
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={busy}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-accent font-bold text-ink-900 disabled:opacity-60"
            >
              {s.kind === 'install' ? '略過，開始教學' : s.taps?.length ? (busy ? '示範中…' : '示範給我看') : '下一步'}
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
