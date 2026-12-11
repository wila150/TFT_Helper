import { useState } from 'react';
import { championById, itemById } from '../data';
import type { Tier } from '../types';

const COST_RING: Record<number, string> = {
  1: 'ring-cost-1',
  2: 'ring-cost-2',
  3: 'ring-cost-3',
  4: 'ring-cost-4',
  5: 'ring-cost-5',
};

function Img({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (broken)
    return (
      <div className={`flex items-center justify-center bg-ink-700 text-[0.6em] font-bold text-slate-300 ${className ?? ''}`}>
        {alt.slice(0, 2)}
      </div>
    );
  return <img src={src} alt={alt} loading="lazy" draggable={false} onError={() => setBroken(true)} className={`object-cover ${className ?? ''}`} />;
}

export function ChampionAvatar({
  id,
  size = 40,
  star,
  highlight,
  rounded = 'rounded-lg',
  title = true,
}: {
  id: string;
  size?: number;
  star?: number | null;
  highlight?: 'carry' | 'tank' | null;
  rounded?: string;
  title?: boolean;
}) {
  const c = championById.get(id);
  const ring = COST_RING[c?.cost ?? 1] ?? 'ring-cost-5';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={title ? c?.name : undefined}>
      <Img src={c?.icon ?? ''} alt={c?.name ?? id} className={`h-full w-full ring-2 ${ring} ${rounded}`} />
      {highlight && (
        <span
          className={`absolute -top-1.5 -left-1.5 rounded px-1 text-[10px] leading-4 font-bold ${
            highlight === 'carry' ? 'bg-gold text-ink-900' : 'bg-sky-500 text-white'
          }`}
        >
          {highlight === 'carry' ? 'C' : '坦'}
        </span>
      )}
      {star && star >= 2 ? (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[10px] leading-none text-gold drop-shadow">
          {'★'.repeat(star)}
        </span>
      ) : null}
    </div>
  );
}

export function ItemIcon({ id, size = 24, dim, className }: { id: string; size?: number; dim?: boolean; className?: string }) {
  const it = itemById.get(id);
  return (
    <div className={`shrink-0 ${dim ? 'opacity-35 grayscale' : ''} ${className ?? ''}`} style={{ width: size, height: size }} title={it?.name}>
      <Img src={it?.icon ?? ''} alt={it?.name ?? id} className="h-full w-full rounded-md ring-1 ring-black/40" />
    </div>
  );
}

const TIER_STYLE: Record<Tier, string> = {
  OP: 'bg-linear-to-br from-fuchsia-500 to-rose-500 text-white',
  S: 'bg-linear-to-br from-rose-500 to-orange-400 text-white',
  A: 'bg-linear-to-br from-amber-400 to-yellow-300 text-ink-900',
  B: 'bg-linear-to-br from-emerald-500 to-teal-400 text-ink-900',
  C: 'bg-sky-600 text-white',
  D: 'bg-slate-600 text-white',
};

export function TierBadge({ tier, size = 'md', custom }: { tier: Tier; size?: 'sm' | 'md' | 'lg'; custom?: boolean }) {
  if (custom) {
    const c = size === 'sm' ? 'h-5 px-1 text-[10px]' : size === 'lg' ? 'h-9 px-2 text-sm' : 'h-7 px-1.5 text-xs';
    return <span className={`inline-flex shrink-0 items-center justify-center rounded-md bg-linear-to-br from-sky-400 to-indigo-500 font-black text-white ${c}`}>自訂</span>;
  }
  const s = size === 'sm' ? 'h-5 min-w-5 px-0.5 text-xs' : size === 'lg' ? 'h-9 min-w-9 px-1 text-lg' : 'h-7 min-w-7 px-0.5 text-sm';
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-md font-black tracking-tighter ${s} ${TIER_STYLE[tier]}`}>{tier}</span>;
}
