import { useEffect } from 'react';
import { Bot, ClipboardList, GraduationCap, Hammer, LayoutGrid, Pin, Swords, X, Zap } from 'lucide-react';
import { useTourStore } from '../store/useTourStore';
import { championsFile, compsFile, findComp, withBase } from '../data';
import { usePinnedComp, useRankedComps } from '../hooks/useTft';
import { useTftStore, type DesktopMode, type MobileTab } from '../store/useTftStore';
import { carryOf } from '../utils/itemMatcher';
import { ComponentPicker } from './ComponentPicker';
import { CraftableList } from './CraftableList';
import { CompCard, CompCardMobile } from './CompCard';
import { CompDetail, EditAsCustomButton, goPlanBoard, PinButton } from './CompDetail';
import { FlowBar } from './FlowBar';
import { useEndGame } from './MatchLog';
import { Plus } from 'lucide-react';
import { MobileTopBar, PinnedBanner, PipButton, WakeLockButton } from './Pinned';
import { ChampionAvatar, TierBadge } from './icons';
import { PlanPage, ReviewPage } from './planner/Pages';
import { LivePanel } from './LivePanel';
import { EndGameButton } from './MatchLog';
import { AccountChip } from './AccountPanel';

function DataFooter() {
  const date = compsFile.updatedAt ? new Date(compsFile.updatedAt).toLocaleString('zh-TW', { hour12: false }) : '—';
  return (
    <p className="py-4 text-center text-[11px] text-slate-600">
      Set {championsFile.set.number}
      {compsFile.patch ? `（${compsFile.patch}）` : ''} · 陣容來源 {compsFile.source === 'opgg' ? 'OP.GG' : compsFile.source === 'mock' ? '預設範例' : '—'} · 更新 {date}
      <br />
      資料來源：OP.GG / CommunityDragon，非 Riot Games 官方產品。
    </p>
  );
}

function CompGrid({ variant }: { variant: 'desktop' | 'portrait' | 'landscape' }) {
  const ranked = useRankedComps();
  const hasSel = useTftStore((s) => s.selectedComponents.length > 0);
  const cls =
    variant === 'desktop'
      ? 'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]'
      : variant === 'landscape'
        ? 'grid grid-cols-2 gap-2.5'
        : 'space-y-2.5';
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-base font-bold text-white">陣容推薦</h2>
        <span className="text-xs text-slate-400">{hasSel ? '依散件契合度' : '依強度'}</span>
        <button
          type="button"
          onClick={goPlanBoard}
          className="ml-auto inline-flex h-9 items-center gap-1 rounded-lg bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/25"
        >
          <Plus size={14} /> 新增自訂陣容
        </button>
      </div>
      {compsFile.source === 'mock' && (
        <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-500/30">目前顯示的是預設範例陣容（OP.GG 資料暫時無法解析）。</p>
      )}
      <div className={cls}>
        {ranked.map((r) =>
          variant === 'desktop' ? <CompCard key={r.comp.id} ranked={r} showFit={hasSel} /> : <CompCardMobile key={r.comp.id} ranked={r} showFit={hasSel} />,
        )}
      </div>
    </section>
  );
}

// ───────────────────────────── Desktop ─────────────────────────────
const MODES: { key: DesktopMode; label: string; icon: typeof LayoutGrid; hint: string }[] = [
  { key: 'quick', label: '對戰速查', icon: Zap, hint: '散件合成 · 陣容 · 本局釘選' },
  { key: 'plan', label: '賽前規劃', icon: Swords, hint: '排陣 · 預測 · 戰鬥 · 機率' },
  { key: 'review', label: '賽後檢討', icon: ClipboardList, hint: 'AI 檢討 · 設定' },
];

function DesktopQuick() {
  const pinned = usePinnedComp();
  const openCompId = useTftStore((s) => s.openCompId);
  useEffect(() => {
    if (!openCompId) return;
    requestAnimationFrame(() => document.getElementById(`comp-${openCompId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [openCompId]);
  return (
    <div className="flex h-full min-h-0">
      <aside className="scrollbar-thin flex h-full w-[380px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-ink-700 bg-ink-950/60 p-5">
        <div>
          <FlowBar onEndGame={() => useEndGame.getState().set(true)} />
          <ComponentPicker hotkeys />
        </div>
        <CraftableList />
      </aside>
      <main className="scrollbar-thin h-full min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-20 bg-ink-900/90 px-6 pt-5 pb-3 backdrop-blur">
          <PinnedBanner comp={pinned} />
        </div>
        <div className="px-6 pb-6">
          <CompGrid variant="desktop" />
          <DataFooter />
        </div>
      </main>
    </div>
  );
}

export function DesktopLayout() {
  const mode = useTftStore((s) => s.desktopMode);
  const setMode = useTftStore((s) => s.setDesktopMode);
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-ink-700 bg-ink-950/80 px-5">
        <div className="flex items-center gap-2">
          <img src={withBase('/favicon.svg')} alt="" className="h-7 w-7" />
          <h1 className="text-base font-black whitespace-nowrap text-white">聯盟戰棋輔助</h1>
        </div>
        <nav className="flex gap-1" role="tablist">
          {MODES.map(({ key, label, icon: Icon, hint }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              aria-label={`${label}（${hint}）`}
              onClick={() => setMode(key)}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                mode === key ? 'bg-ink-700 text-white ring-1 ring-ink-500' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200'
              }`}
            >
              <Icon size={16} className={mode === key ? 'text-accent' : ''} />
              {label}
            </button>
          ))}
        </nav>
        <span className="ml-auto hidden text-xs text-slate-500 xl:block">{MODES.find((m) => m.key === mode)?.hint}</span>
        <button
          type="button"
          onClick={() => useTourStore.getState().start()}
          className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-800 px-3 text-sm text-slate-300 ring-1 ring-ink-600 hover:text-white xl:ml-3"
        >
          <GraduationCap size={16} /> 新手教學
        </button>
        <AccountChip onOpen={() => setMode('review')} />
      </header>
      <div className="min-h-0 flex-1">
        {mode === 'quick' ? (
          <DesktopQuick />
        ) : (
          <div className="scrollbar-thin h-full overflow-y-auto">
            <div className="mx-auto max-w-[1400px] p-5">{mode === 'plan' ? <PlanPage twoCol /> : <ReviewPage twoCol />}</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────── 手機共用 ─────────────────────────────
const TABS: { key: MobileTab; label: string; short: string; icon: typeof LayoutGrid }[] = [
  { key: 'comps', label: '陣容推薦', short: '陣容', icon: LayoutGrid },
  { key: 'craft', label: '散件合成', short: '散件', icon: Hammer },
  { key: 'pinned', label: '本局釘選', short: '釘選', icon: Pin },
  { key: 'plan', label: '賽前規劃', short: '規劃', icon: Swords },
  { key: 'review', label: '賽後檢討', short: '檢討', icon: Bot },
];

function useTabBadge() {
  const total = useTftStore((s) => s.selectedComponents.length);
  const hasPin = useTftStore((s) => Boolean(s.pinnedCompId));
  return (key: MobileTab) => (key === 'craft' && total ? total : key === 'pinned' && hasPin ? '●' : null);
}

function CompDrawer({ split }: { split: boolean }) {
  const openCompId = useTftStore((s) => s.openCompId);
  const setOpen = useTftStore((s) => s.setOpenCompId);
  const comp = findComp(openCompId);

  useEffect(() => {
    if (!comp) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [comp, setOpen]);

  if (!comp) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60" onClick={() => setOpen(null)}>
      <div className="animate-slide-up pt-safe mt-auto flex h-full flex-col bg-ink-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-ink-700 px-3">
          <TierBadge custom={comp.custom} tier={comp.tier} />
          <h2 className="min-w-0 flex-1 truncate font-bold text-white">{comp.name}</h2>
          {!comp.custom && <EditAsCustomButton comp={comp} />}
          <PinButton comp={comp} variant={split ? 'full' : 'icon'} />
          <button type="button" onClick={() => setOpen(null)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink-700 active:bg-ink-600" aria-label="關閉">
            <X size={22} />
          </button>
        </div>
        <div className={`flex-1 overflow-y-auto p-3 ${split ? 'pb-4' : 'pb-28'}`}>
          <CompDetail comp={comp} boardSize="lg" split={split} />
        </div>
        {!split && (
          <div className="pb-safe fixed inset-x-0 bottom-0 border-t border-ink-700 bg-ink-950/95 p-3 backdrop-blur">
            <div className="flex gap-2">
              <PinButton comp={comp} variant="full" />
              <button type="button" onClick={() => setOpen(null)} className="h-11 flex-1 rounded-lg bg-ink-700 font-semibold active:bg-ink-600">
                返回列表
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PinnedTab({ split }: { split: boolean }) {
  const pinned = usePinnedComp();
  const setTab = useTftStore((s) => s.setMobileTab);
  if (!pinned) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center text-slate-400">
        <Pin size={40} className="text-slate-600" />
        <p>還沒有釘選本局陣容</p>
        <button type="button" onClick={() => setTab('comps')} className="h-12 rounded-xl bg-accent px-6 font-bold text-ink-900">
          去挑陣容
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <CompDetail
        comp={pinned}
        boardSize="lg"
        showHeader
        split={split}
        afterBoard={split ? undefined : <LivePanel comp={pinned} />}
        sidePanel={split ? { label: '賽中面板', node: <LivePanel comp={pinned} /> } : undefined}
      />
      <div className="flex flex-wrap gap-2">
        <EndGameButton />
        {!split && <PinButton comp={pinned} variant="full" />}
        <WakeLockButton />
        <PipButton />
      </div>
    </div>
  );
}

function CraftTab({ split }: { split: boolean }) {
  const setOpen = useTftStore((s) => s.setOpenCompId);
  return split ? (
    // 左欄寬度依螢幕高度計算，讓 3 排散件剛好放得下；其餘寬度給可合成成裝
    <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'min(calc((100dvh - 9rem) * 1.12), 46%) minmax(0, 1fr)' }}>
      <div>
        <ComponentPicker big />
      </div>
      <CraftableList onOpenComp={(id) => setOpen(id)} />
    </div>
  ) : (
    <div className="space-y-5">
      <ComponentPicker big />
      <CraftableList onOpenComp={(id) => setOpen(id)} />
    </div>
  );
}

function TabContent({ split }: { split: boolean }) {
  const tab = useTftStore((s) => s.mobileTab);
  const endGame = useEndGame((s) => s.set);
  return (
    <>
      {(tab === 'comps' || tab === 'craft' || tab === 'pinned') && <FlowBar onEndGame={() => endGame(true)} />}
      {tab === 'comps' && <CompGrid variant={split ? 'landscape' : 'portrait'} />}
      {tab === 'craft' && <CraftTab split={split} />}
      {tab === 'pinned' && <PinnedTab split={split} />}
      {tab === 'plan' && <PlanPage twoCol={split} />}
      {tab === 'review' && <ReviewPage twoCol={split} />}
      <DataFooter />
    </>
  );
}

// ───────────────────────────── 手機直向 ─────────────────────────────
function BottomTabBar() {
  const tab = useTftStore((s) => s.mobileTab);
  const setTab = useTftStore((s) => s.setMobileTab);
  const badge = useTabBadge();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-ink-950/95 backdrop-blur" aria-label="主要分頁">
      <div className="grid h-16 grid-cols-5">
        {TABS.map(({ key, short, icon: Icon }) => {
          const active = tab === key;
          const b = badge(key);
          return (
            <button
              key={key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setTab(key);
                window.scrollTo({ top: 0 });
              }}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${active ? 'text-accent' : 'text-slate-400 active:text-slate-200'}`}
            >
              {active && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-accent" />}
              <span className="relative">
                <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                {b != null && (
                  <span className="absolute -top-1.5 -right-3 min-w-5 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-black text-ink-900">{b}</span>
                )}
              </span>
              {short}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function MobileLayout() {
  const tab = useTftStore((s) => s.mobileTab);
  const pinned = usePinnedComp();
  const collapsed = useTftStore((s) => s.topBarCollapsed);
  const showTop = Boolean(pinned) && (tab === 'comps' || tab === 'craft');
  const topPad = showTop && !collapsed ? 'pt-[calc(3.5rem+env(safe-area-inset-top)+0.75rem)]' : 'pt-[calc(env(safe-area-inset-top)+0.75rem)]';
  return (
    <div className="min-h-full">
      {pinned && showTop && <MobileTopBar comp={pinned} />}
      <main className={`px-3 pb-[calc(4rem+env(safe-area-inset-bottom)+1rem)] ${topPad}`}>
        <TabContent split={false} />
      </main>
      <BottomTabBar />
      <CompDrawer split={false} />
    </div>
  );
}

// ───────────────────────────── 手機橫向 ─────────────────────────────
function SideRail() {
  const tab = useTftStore((s) => s.mobileTab);
  const setTab = useTftStore((s) => s.setMobileTab);
  const pinned = usePinnedComp();
  const badge = useTabBadge();
  const carry = pinned ? carryOf(pinned) : undefined;
  return (
    <nav
      className="fixed inset-y-0 left-0 z-40 flex w-[calc(76px+env(safe-area-inset-left))] flex-col items-stretch gap-1 border-r border-ink-700 bg-ink-950/95 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pl-[env(safe-area-inset-left)]"
      aria-label="主要分頁"
    >
      {carry && (
        <button type="button" onClick={() => setTab('pinned')} className="mx-auto mb-1 rounded-xl p-1 ring-1 ring-gold/50" title={`本局：${pinned?.name}`}>
          <ChampionAvatar id={carry.id} size={40} highlight="carry" title={false} />
        </button>
      )}
      {TABS.map(({ key, short, icon: Icon }) => {
        const active = tab === key;
        const b = badge(key);
        return (
          <button
            key={key}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              setTab(key);
              document.getElementById('landscape-main')?.scrollTo({ top: 0 });
            }}
            className={`relative mx-1.5 flex min-h-0 max-h-20 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold whitespace-nowrap transition ${
              active ? 'bg-ink-800 text-accent' : 'text-slate-400 active:bg-ink-800'
            }`}
          >
            {active && <span className="absolute top-1/2 left-0 h-8 w-0.5 -translate-y-1/2 rounded-full bg-accent" />}
            <span className="relative">
              <Icon size={22} strokeWidth={active ? 2.4 : 2} />
              {b != null && <span className="absolute -top-1.5 -right-3 min-w-5 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-black text-ink-900">{b}</span>}
            </span>
            {short}
          </button>
        );
      })}
    </nav>
  );
}

export function LandscapeLayout() {
  return (
    <div className="h-full">
      <SideRail />
      <main
        id="landscape-main"
        className="scrollbar-thin h-full overflow-y-auto pt-[calc(env(safe-area-inset-top)+0.5rem)] pr-[calc(env(safe-area-inset-right)+0.75rem)] pb-2 pl-[calc(76px+env(safe-area-inset-left)+0.75rem)]"
      >
        <TabContent split />
      </main>
      <CompDrawer split />
    </div>
  );
}
