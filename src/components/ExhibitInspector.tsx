import { Move, Trash2, X } from 'lucide-react';
import { CATEGORY_LABELS, EXHIBIT_MAP, WING_META } from '../game/catalog';
import { PlacedExhibit } from '../game/types';
import { ExhibitThumb } from './ExhibitThumb';

interface ExhibitInspectorProps {
  exhibit: PlacedExhibit;
  onRelocate: (uid: string) => void;
  onSell: (uid: string) => void;
  onClose: () => void;
}

export function ExhibitInspector({
  exhibit,
  onRelocate,
  onSell,
  onClose,
}: ExhibitInspectorProps) {
  const def = EXHIBIT_MAP[exhibit.defId];
  const refund = Math.round(def.cost * 0.75);
  const preferred = def.preferredWing ? WING_META[def.preferredWing] : null;

  return (
    <div className="absolute bottom-5 right-5 z-20 w-80 bg-stone-950/94 border border-amber-500/35 rounded-md p-4 shadow-2xl backdrop-blur-sm animate-museum-in">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-3 min-w-0">
          <ExhibitThumb defId={exhibit.defId} size={52} />
          <div className="min-w-0">
            <div className="text-[11px] text-stone-400">
              {CATEGORY_LABELS[def.category]} · {def.era}
            </div>
            <h3 className="text-sm font-semibold text-stone-100 leading-snug truncate">
              {def.name}
            </h3>
            <p className="text-[11px] text-stone-400 mt-0.5 tabular-nums">
              {exhibit.timesViewed} views · {exhibit.photoCount} photos
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-stone-400 hover:text-stone-100 cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1.5 py-2.5 border-y border-stone-800/80 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-stone-400">Wing Harmony</span>
          <span className={exhibit.hasSynergy ? 'text-amber-300 font-medium' : 'text-stone-300'}>
            {exhibit.hasSynergy
              ? '+20% Active'
              : preferred
                ? `Best in ${preferred.name}`
                : 'Neutral'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-stone-400">Path Access</span>
          <span className={exhibit.isConnected ? 'text-emerald-400' : 'text-rose-400'}>
            {exhibit.isConnected ? 'Connected' : 'Blocked'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-stone-400">Breathing Room</span>
          <span className={exhibit.hasBreathingRoom ? 'text-emerald-400' : 'text-amber-300'}>
            {exhibit.hasBreathingRoom ? 'Spacious' : 'Crowded'}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onRelocate(exhibit.uid)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-medium transition-colors cursor-pointer"
        >
          <Move className="w-3.5 h-3.5" />
          <span>Relocate</span>
        </button>
        <button
          type="button"
          onClick={() => onSell(exhibit.uid)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-rose-950/70 hover:bg-rose-900/70 border border-rose-800/60 text-rose-200 text-xs font-medium tabular-nums transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Sell (${refund})</span>
        </button>
      </div>
    </div>
  );
}
