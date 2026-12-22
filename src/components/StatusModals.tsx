import { RotateCcw, Star } from 'lucide-react';
import { LEVEL_ORDER } from '../game/catalog';
import { HudSnapshot, LevelId } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onReturnTitle }: PauseModalProps) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Exhibition Paused"
    >
      <div className="w-full max-w-md bg-stone-950 border border-amber-500/30 rounded-lg p-7 text-center shadow-2xl animate-museum-in">
        <h2
          className="text-2xl font-semibold text-stone-100"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Exhibition Paused
        </h2>
        <p className="text-xs text-stone-400 mt-2 leading-relaxed">
          WASD / Arrows Move · B / Tab Catalog · R Rotate · Space / Click Install ·
          G Grid · M Audio · Shift+Click Relocate
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            Resume Exhibition
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-md bg-stone-800 hover:bg-stone-700 text-stone-100 text-sm font-medium transition-colors cursor-pointer"
          >
            Restart Level
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-md bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 text-sm transition-colors cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface EndModalProps {
  hud: HudSnapshot;
  isVictory: boolean;
  onRestart: () => void;
  onStartLevel: (levelId: LevelId) => void;
  onReturnTitle: () => void;
}

export function EndModal({
  hud,
  isVictory,
  onRestart,
  onStartLevel,
  onReturnTitle,
}: EndModalProps) {
  const currentIdx = LEVEL_ORDER.indexOf(hud.levelId);
  const nextLevel =
    isVictory && currentIdx >= 0 && currentIdx < LEVEL_ORDER.length - 1
      ? LEVEL_ORDER[currentIdx + 1]
      : null;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-stone-950/78 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Exhibition Triumph' : 'Closing Time'}
    >
      <div className="w-full max-w-lg bg-stone-950 border border-amber-500/35 rounded-lg p-8 shadow-2xl animate-museum-in">
        <div className="text-center">
          <div className="inline-flex items-center gap-1 mb-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-6 h-6 ${
                  hud.scoring.stars >= n - 0.3
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-stone-700'
                }`}
              />
            ))}
          </div>
          <h2
            className="text-3xl font-bold text-stone-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isVictory ? 'Curatorial Triumph' : 'Closing Time'}
          </h2>
          <p className="text-sm text-stone-300 mt-2">
            {isVictory
              ? `${hud.levelName} earned a ${hud.scoring.stars.toFixed(1)} star reputation.`
              : hud.failReason ?? 'The evening bell has rung.'}
          </p>
        </div>

        <div className="mt-6 py-4 border-y border-stone-800 grid grid-cols-2 sm:grid-cols-3 gap-4 text-center tabular-nums">
          <div>
            <div className="text-xs text-stone-400">Final Score</div>
            <div className="text-lg font-semibold text-amber-300">
              {hud.finalScore.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Visitors</div>
            <div className="text-lg font-semibold text-stone-100">{hud.visitorsServed}</div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Photos</div>
            <div className="text-lg font-semibold text-stone-100">{hud.recentPhotos}</div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Access</div>
            <div className="text-sm font-semibold text-stone-200">{hud.scoring.accessibility}%</div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Harmony</div>
            <div className="text-sm font-semibold text-amber-300">{hud.scoring.harmony}%</div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Amenities</div>
            <div className="text-sm font-semibold text-stone-200">{hud.scoring.amenities}%</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
          {nextLevel && (
            <button
              type="button"
              onClick={() => onStartLevel(nextLevel)}
              className="w-full sm:flex-1 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              Next Level
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className={`w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
              nextLevel
                ? 'bg-stone-800 hover:bg-stone-700 text-stone-100'
                : 'bg-amber-500 hover:bg-amber-400 text-stone-950'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 text-sm transition-colors cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
