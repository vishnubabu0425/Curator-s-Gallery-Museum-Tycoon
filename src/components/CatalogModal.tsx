import { useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORY_LABELS, EXHIBIT_CATALOG, WING_META } from '../game/catalog';
import { ExhibitCategory, ExhibitVisualId } from '../game/types';
import { ExhibitThumb } from './ExhibitThumb';

interface CatalogModalProps {
  funds: number;
  unlimitedFunds: boolean;
  onSelect: (defId: ExhibitVisualId) => void;
  onClose: () => void;
}

const TABS: Array<{ id: 'all' | ExhibitCategory; label: string }> = [
  { id: 'all', label: 'All Works' },
  { id: 'painting', label: 'Fine Arts' },
  { id: 'fossil', label: 'Paleontology' },
  { id: 'antiquity', label: 'Antiquities' },
  { id: 'sculpture', label: 'Sculptures' },
  { id: 'amenity', label: 'Amenities' },
];

export function CatalogModal({
  funds,
  unlimitedFunds,
  onSelect,
  onClose,
}: CatalogModalProps) {
  const [filter, setFilter] = useState<'all' | ExhibitCategory>('all');

  const items =
    filter === 'all'
      ? EXHIBIT_CATALOG
      : EXHIBIT_CATALOG.filter((e) => e.category === filter);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 md:p-8 bg-stone-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Acquisition Catalog"
    >
      <div className="w-full max-w-5xl max-h-[85vh] flex flex-col bg-stone-950 border border-amber-500/30 rounded-lg shadow-2xl overflow-hidden animate-museum-in">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-800 flex items-center justify-between gap-4">
          <div>
            <h2
              className="text-xl font-semibold text-stone-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Acquisition Catalog
            </h2>
            <p className="text-xs text-stone-400 mt-0.5 tabular-nums">
              Available budget:{' '}
              <span className="text-amber-300 font-semibold">
                {unlimitedFunds ? 'Unlimited' : `$${funds.toLocaleString()}`}
              </span>
              <span aria-hidden="true" className="mx-2 text-stone-600">·</span>
              Match exhibits to their recommended wing for +20% Harmony
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition-colors cursor-pointer"
            aria-label="Close catalog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-6 py-3 border-b border-stone-800/80 flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === t.id
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                  : 'text-stone-400 hover:text-stone-100 hover:bg-stone-900 border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Exhibit Grid */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((def) => {
            const canAfford = unlimitedFunds || funds >= def.cost;
            const wingInfo = def.preferredWing ? WING_META[def.preferredWing] : null;

            return (
              <div
                key={def.id}
                className="p-4 rounded-md bg-stone-900/75 border border-stone-800 flex flex-col justify-between gap-3 hover:border-stone-600 transition-colors"
              >
                <div className="flex items-start gap-3.5">
                  <ExhibitThumb defId={def.id} size={62} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-stone-400 truncate">
                      {CATEGORY_LABELS[def.category]}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {def.era}
                    </div>
                    <h3 className="text-sm font-semibold text-stone-100 leading-snug mt-0.5 truncate">
                      {def.name}
                    </h3>
                    <p className="text-xs text-stone-400 mt-1 line-clamp-2 leading-relaxed">
                      {def.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-stone-800/80 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-stone-400 tabular-nums min-w-0 truncate">
                    <span>{def.width}×{def.height}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span className={wingInfo ? 'text-amber-300/90' : 'text-stone-400'}>
                      {wingInfo ? wingInfo.name : 'Any Wing'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onSelect(def.id)}
                    className={`px-3 py-1.5 rounded text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 cursor-pointer'
                        : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {unlimitedFunds ? 'Place' : `$${def.cost.toLocaleString()}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
