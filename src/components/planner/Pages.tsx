import { Calculator, GraduationCap, History, KeyRound, LayoutGrid, ShieldCheck, Swords } from 'lucide-react';
import { useTourStore } from '../../store/useTourStore';
import { useTftStore, type PlanView } from '../../store/useTftStore';
import { usePlannerStore } from '../../store/usePlannerStore';
import { BoardEditor } from './BoardEditor';
import { BattlePanel, Card, PredictionPanel, TraitsBar } from './Panels';
import { OddsPanel } from './OddsPanel';
import { UnlockPanel } from './UnlockPanel';
import { AiPanel, AiSettings } from './AiPanel';
import { MatchHistory } from '../MatchLog';

const VIEWS: { key: PlanView; label: string; short: string; icon: typeof LayoutGrid }[] = [
  { key: 'board', label: '排陣與預測', short: '排陣', icon: LayoutGrid },
  { key: 'battle', label: '戰鬥模擬', short: '戰鬥', icon: Swords },
  { key: 'odds', label: '機率計算', short: '機率', icon: Calculator },
  { key: 'unlock', label: '解鎖指南', short: '解鎖', icon: KeyRound },
];

export function PlanTabs() {
  const view = useTftStore((s) => s.planView);
  const setView = useTftStore((s) => s.setPlanView);
  return (
    <div className="flex gap-1 rounded-2xl bg-ink-850 p-1 ring-1 ring-ink-700 short:rounded-xl" role="tablist" data-tour="plan-tabs">
      {VIEWS.map(({ key, label, short, icon: Icon }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={view === key}
          onClick={() => setView(key)}
          className={`inline-flex h-10 flex-1 items-center short:h-8 justify-center gap-1.5 rounded-xl text-sm font-semibold transition ${
            view === key ? 'bg-ink-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Icon size={16} className="shrink-0" />
          <span className="truncate sm:hidden">{short}</span>
          <span className="hidden truncate sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

/** 賽前規劃頁。twoCol：桌機 / 手機橫向時左右分欄 */
export function PlanPage({ twoCol }: { twoCol: boolean }) {
  const view = useTftStore((s) => s.planView);
  const hasBoard = usePlannerStore((s) => s.board.length > 0);

  if (view === 'odds' || view === 'unlock') {
    return (
      <div className="space-y-3 short:space-y-2">
        <PlanTabs />
        <div className={twoCol && view === 'odds' ? 'mx-auto max-w-4xl' : ''}>{view === 'odds' ? <OddsPanel /> : <UnlockPanel />}</div>
      </div>
    );
  }

  const left = (
    <div className="space-y-3">
      <BoardEditor compact={!twoCol} />
      <TraitsBar />
    </div>
  );
  const right = view === 'board' ? (
    <div className="space-y-3">
      <PredictionPanel />
      <AiPanel mode="plan" />
    </div>
  ) : (
    <BattlePanel />
  );

  return (
    <div className="space-y-3 short:space-y-2">
      <PlanTabs />
      {twoCol ? (
        <div className="grid items-start gap-4 [grid-template-columns:minmax(0,1.05fr)_minmax(0,1fr)]">
          <div className="sticky top-0 short:static">{left}</div>
          <div>{right}</div>
        </div>
      ) : (
        <>
          {left}
          {(hasBoard || view === 'board') && right}
        </>
      )}
    </div>
  );
}

export function ReviewPage({ twoCol }: { twoCol: boolean }) {
  return (
    <div className={twoCol ? 'grid items-start gap-4 [grid-template-columns:minmax(0,1.3fr)_minmax(0,1fr)]' : 'space-y-3'}>
      <div className="space-y-3">
        <MatchHistory />
        <AiPanel mode="review" />
        <Card title="對戰紀錄自動分析" icon={<History size={18} className="text-slate-400" />}>
          <p className="text-sm leading-relaxed text-slate-400">
            之後可以接上 Riot 官方 API，輸入 Riot ID 自動抓最近幾場的最終陣容與名次。這需要 Riot API Key 與一個小型後端（Key 不能放在公開網頁），目前尚未啟用。
          </p>
        </Card>
      </div>
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => useTourStore.getState().start()}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink-800 font-semibold text-slate-100 ring-1 ring-accent/40 hover:bg-ink-700"
        >
          <GraduationCap size={18} className="text-accent" /> 新手教學（動畫示範）
        </button>
        <AiSettings />
        <Card title="使用原則" icon={<ShieldCheck size={18} className="text-emerald-300" />}>
          <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-400">
            <li>所有資料都由你手動輸入，工具不讀取遊戲記憶體、不擷取遊戲畫面、不自動操作。</li>
            <li>分析提供多個選項與機率，決定權在你；適合賽前規劃與賽後檢討。</li>
            <li>對戰中只看自己賽前準備好的靜態資料（釘選陣容、合成表）。</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
