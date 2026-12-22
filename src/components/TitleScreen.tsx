import { useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { LEVEL_CONFIGS, LEVEL_ORDER } from '../game/catalog';
import { LevelId } from '../game/types';

interface TitleScreenProps {
  onStartLevel: (levelId: LevelId) => void;
  bestStars: Partial<Record<LevelId, number>>;
  completedLevels: LevelId[];
}

export function TitleScreen({ onStartLevel, bestStars, completedLevels }: TitleScreenProps) {
  const [selected, setSelected] = useState<LevelId>('training');

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-stone-950/60 backdrop-blur-[2px]">
      <div className="w-full max-w-4xl bg-stone-950/92 border border-amber-500/25 rounded-lg p-8 md:p-10 shadow-2xl animate-museum-in">
        <div className="flex flex-col items-center text-center mb-8">
          <h1
            className="text-4xl md:text-5xl font-bold tracking-wide text-stone-100 leading-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Curator&apos;s Gallery
          </h1>
          <p className="mt-2 text-sm tracking-[0.22em] text-amber-400/90 uppercase">
            Museum Tycoon
          </p>
          <p className="mt-4 max-w-xl text-sm md:text-[15px] leading-relaxed text-stone-300">
            Design classical exhibition halls, match masterworks to their thematic wings,
            keep corridors flowing for guests, and earn a five-star institutional reputation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 items-stretch">
          {LEVEL_ORDER.map((id) => {
            const cfg = LEVEL_CONFIGS[id];
            const isSelected = selected === id;
            const stars = bestStars[id];
            const done = completedLevels.includes(id);

            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelected(id)}
                className={`text-left p-5 rounded-md border transition-colors flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isSelected
                    ? 'bg-stone-900 border-amber-400/80'
                    : 'bg-stone-900/55 border-stone-800 hover:border-stone-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs text-amber-300/90 font-medium">{cfg.subtitle}</span>
                    {stars ? (
                      <span className="inline-flex items-center gap-1 text-xs text-amber-300 tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {stars.toFixed(1)}
                      </span>
                    ) : done ? (
                      <span className="text-xs text-emerald-400">Cleared</span>
                    ) : null}
                  </div>
                  <h2
                    className="text-lg font-semibold text-stone-100 mb-2"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {cfg.name}
                  </h2>
                  <p className="text-xs leading-relaxed text-stone-400">{cfg.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-stone-800/90 flex items-center gap-2 text-xs text-stone-300 tabular-nums">
                  <span>{cfg.unlimitedFunds ? 'Unlimited funds' : `$${cfg.startingFunds.toLocaleString()}`}</span>
                  <span aria-hidden="true" className="text-stone-600">·</span>
                  <span>
                    {cfg.timeLimitSeconds
                      ? `${Math.floor(cfg.timeLimitSeconds / 60)}m timer`
                      : 'No timer'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-5 border-t border-stone-800/90">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-xs text-stone-400">
            <span>WASD / Arrows Move</span>
            <span aria-hidden="true">·</span>
            <span>B / Tab Catalog</span>
            <span aria-hidden="true">·</span>
            <span>R Rotate</span>
            <span aria-hidden="true">·</span>
            <span>G Grid</span>
            <span aria-hidden="true">·</span>
            <span>M Audio</span>
          </div>

          <button
            type="button"
            onClick={() => onStartLevel(selected)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <span>Open Museum</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
