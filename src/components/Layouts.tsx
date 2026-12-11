import { useEffect } from 'react';
import { Hammer, LayoutGrid, Pin, X } from 'lucide-react';
import { championsFile, compById, compsFile, withBase } from '../data';
import { usePinnedComp, useRankedComps } from '../hooks/useTft';
import { useTftStore, type MobileTab } from '../store/useTftStore';
import { ComponentPicker } from './ComponentPicker';
import { CraftableList } from './CraftableList';
import { CompCard, CompCardMobile } from './CompCard';
import { CompDetail, PinButton } from './CompDetail';
import { MobileTopBar, PinnedBanner } from './Pinned';
import { TierBadge } from './icons';

function DataFooter() {
  const date = compsFile.updatedAt ? new Date(compsFile.updatedAt).toLocaleString('zh-TW', { hour12: false }) : '—';
  return (
    <p className="py-4 text-center text-[11px] text-slate-600">
      Set {championsFile.set.number}
      {compsFile.patch ? `（${compsFile.patch}）` : ''} · 陣容來源 {compsFile.source === 'opgg' ? 'OP.GG' : compsFile.source === 'mock' ? '預設範例' : '—'} · 更新 {date}
      <br />
      資料來源：CommunityDragon / OP.GG，非 Riot Games 官方產品。
    </p>
  );
}

function CompGrid({ mobile }: { mobile: boolean }) {
  const ranked = useRankedComps();
  const hasSel = useTftStore((s) => s.selectedComponents.length > 0);
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-base font-bold text-white">陣容推薦</h2>
        <span className="text-xs text-slate-400">{hasSel ? '依目前散件契合度排序' : '依強度排序'}</span>
      </div>
      {compsFile.source === 'mock' && (
        <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-500/30">
          目前顯示的是預設範例陣容（OP.GG 資料暫時無法解析）。
        </p>
      )}
      <div className={mobile ? 'space-y-2.5' : 'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]'}>
        {ranked.map((r) => (mobile ? <CompCardMobile key={r.comp.id} ranked={r} showFit={hasSel} /> : <CompCard key={r.comp.id} ranked={r} showFit={hasSel} />))}
      </div>
    </section>
  );
}

// ───────────────────────────── Desktop ─────────────────────────────
export function DesktopLayout() {
  const pinned = usePinnedComp();
  const openCompId = useTftStore((s) => s.openCompId);

  // 從成裝列表點陣容時，捲動到該卡片
  useEffect(() => {
    if (!openCompId) return;
    requestAnimationFrame(() => document.getElementById(`comp-${openCompId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [openCompId]);

  return (
    <div className="flex h-full">
      <aside className="scrollbar-thin flex h-full w-[380px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-ink-700 bg-ink-950/60 p-5">
        <header className="flex items-center gap-2">
          <img src={withBase('/favicon.svg')} alt="" className="h-8 w-8" />
          <div>
            <h1 className="text-lg leading-tight font-black text-white">聯盟戰棋輔助</h1>
            <p className="text-[11px] text-slate-500">散件合成 · 陣容推薦 · 本局釘選</p>
          </div>
        </header>
        <ComponentPicker />
        <CraftableList />
      </aside>
      <main className="scrollbar-thin h-full min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-20 bg-ink-900/90 px-6 pt-5 pb-3 backdrop-blur">
          <PinnedBanner comp={pinned} />
        </div>
        <div className="px-6 pb-6">
          <CompGrid mobile={false} />
          <DataFooter />
        </div>
      </main>
    </div>
  );
}

// ───────────────────────────── Mobile ─────────────────────────────
const TABS: { key: MobileTab; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'comps', label: '陣容推薦', icon: LayoutGrid },
  { key: 'craft', label: '散件合成', icon: Hammer },
  { key: 'pinned', label: '本局釘選', icon: Pin },
];

function BottomTabBar() {
  const tab = useTftStore((s) => s.mobileTab);
  const setTab = useTftStore((s) => s.setMobileTab);
  const total = useTftStore((s) => s.selectedComponents.length);
  const hasPin = useTftStore((s) => Boolean(s.pinnedCompId));
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-ink-950/95 backdrop-blur">
      <div className="grid h-16 grid-cols-3">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          const badge = key === 'craft' && total ? total : key === 'pinned' && hasPin ? '●' : null;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                window.scrollTo({ top: 0 });
              }}
              className={`relative flex flex-col items-center justify-center gap-1 text-xs font-semibold transition ${active ? 'text-accent' : 'text-slate-400 active:text-slate-200'}`}
            >
              {active && <span className="absolute top-0 h-0.5 w-12 rounded-full bg-accent" />}
              <span className="relative">
                <Icon size={24} strokeWidth={active ? 2.4 : 2} />
                {badge != null && (
                  <span className="absolute -top-1.5 -right-3 min-w-5 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-black text-ink-900">
                    {badge}
                  </span>
                )}
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function CompDrawer() {
  const openCompId = useTftStore((s) => s.openCompId);
  const setOpen = useTftStore((s) => s.setOpenCompId);
  const comp = openCompId ? compById.get(openCompId) : undefined;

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
          <TierBadge tier={comp.tier} />
          <h2 className="min-w-0 flex-1 truncate font-bold text-white">{comp.name}</h2>
          <button type="button" onClick={() => setOpen(null)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink-700 active:bg-ink-600" aria-label="關閉">
            <X size={22} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 pb-28">
          <CompDetail comp={comp} boardSize="lg" />
        </div>
        <div className="pb-safe fixed inset-x-0 bottom-0 border-t border-ink-700 bg-ink-950/95 p-3 backdrop-blur">
          <div className="flex gap-2">
            <PinButton comp={comp} variant="full" />
            <button type="button" onClick={() => setOpen(null)} className="h-11 flex-1 rounded-lg bg-ink-700 font-semibold active:bg-ink-600">
              返回列表
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PinnedTab() {
  const pinned = usePinnedComp();
  const setTab = useTftStore((s) => s.setMobileTab);
  if (!pinned) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center text-slate-400">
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
      <CompDetail comp={pinned} boardSize="lg" showHeader />
      <PinButton comp={pinned} variant="full" />
    </div>
  );
}

export function MobileLayout() {
  const tab = useTftStore((s) => s.mobileTab);
  const pinned = usePinnedComp();
  const collapsed = useTftStore((s) => s.topBarCollapsed);
  const setOpen = useTftStore((s) => s.setOpenCompId);
  const showTop = pinned && tab !== 'pinned';
  const topPad = showTop && !collapsed ? 'pt-[calc(3.5rem+env(safe-area-inset-top)+0.75rem)]' : 'pt-[calc(env(safe-area-inset-top)+0.75rem)]';

  return (
    <div className="min-h-full">
      {pinned && showTop && <MobileTopBar comp={pinned} />}
      <main className={`px-3 pb-[calc(4rem+env(safe-area-inset-bottom)+1rem)] ${topPad}`}>
        {tab === 'comps' && <CompGrid mobile />}
        {tab === 'craft' && (
          <div className="space-y-5">
            <ComponentPicker big />
            <CraftableList onOpenComp={(id) => setOpen(id)} />
          </div>
        )}
        {tab === 'pinned' && <PinnedTab />}
        <DataFooter />
      </main>
      <BottomTabBar />
      <CompDrawer />
    </div>
  );
}
