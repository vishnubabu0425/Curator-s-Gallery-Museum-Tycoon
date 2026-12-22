import { useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FastForward,
  Grid,
  Pause,
  RotateCw,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EXHIBIT_MAP } from '../game/catalog';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onOpenCatalog: () => void;
  onToggleGrid: () => void;
  onToggleMute: () => void;
  onToggleSpeed: () => void;
  onTogglePause: () => void;
  onRotate: () => void;
  onCancelPlacement: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function GameHud({
  hud,
  onOpenCatalog,
  onToggleGrid,
  onToggleMute,
  onToggleSpeed,
  onTogglePause,
  onRotate,
  onCancelPlacement,
}: GameHudProps) {
  const [missionsOpen, setMissionsOpen] = useState(true);
  const selectedDef = hud.selectedCatalogId ? EXHIBIT_MAP[hud.selectedCatalogId] : null;
  const doneCount = hud.missions.filter((m) => m.completed).length;

  return (
    <>
      {/* Top Bar */}
      <header className="absolute top-0 left-0 right-0 z-10 h-14 px-4 md:px-6 bg-stone-950/88 border-b border-stone-800/90 backdrop-blur-sm flex items-center justify-between gap-4">
        {/* Left: Museum Title */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <span
            className="text-base md:text-lg font-semibold tracking-wide text-stone-100 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.levelName}
          </span>
        </div>

        {/* Center: Unboxed tabular metrics */}
        <div className="hidden sm:flex items-center gap-5 text-sm tabular-nums text-stone-200">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-xs text-stone-400">Funds</span>
            <span className="font-semibold text-amber-300">
              {hud.unlimitedFunds ? 'Unlimited' : `$${hud.funds.toLocaleString()}`}
            </span>
          </div>

          <span aria-hidden="true" className="text-stone-700">|</span>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span className="font-semibold">{hud.scoring.stars.toFixed(1)}</span>
            <span className="text-xs text-stone-400">/ 5.0</span>
          </div>

          <span aria-hidden="true" className="text-stone-700">|</span>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-xs text-stone-400">Guests</span>
            <span className="font-semibold">
              {hud.visitorsServed}
              {hud.targetVisitors !== null ? `/${hud.targetVisitors}` : ''}
            </span>
          </div>

          {hud.timeRemaining !== null && (
            <>
              <span aria-hidden="true" className="text-stone-700">|</span>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-xs text-stone-400">Time</span>
                <span
                  className={`font-semibold ${
                    hud.timeRemaining < 30 ? 'text-rose-400' : 'text-stone-100'
                  }`}
                >
                  {formatTime(hud.timeRemaining)}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            title="Acquisition Catalog (B or Tab)"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Catalog</span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            className={`p-2 rounded-md border text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              hud.showGrid
                ? 'bg-stone-800 border-amber-400/70 text-amber-300'
                : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-600'
            }`}
            aria-label="Toggle floor grid overlay"
            title="Toggle Grid (G)"
          >
            <Grid className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSpeed}
            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-md border text-xs font-medium tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              hud.speed === 2
                ? 'bg-stone-800 border-amber-400/70 text-amber-300'
                : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-600'
            }`}
            aria-label="Toggle simulation speed"
            title="Fast Forward (1x / 2x)"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{hud.speed}x</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-md bg-stone-900 border border-stone-800 text-stone-300 hover:border-stone-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Toggle Audio (M)"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            className="p-2 rounded-md bg-stone-900 border border-stone-800 text-stone-300 hover:border-stone-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="Pause exhibition"
            title="Pause (Esc)"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Collapsible Mission Panel (top-left below header) */}
      <aside className="absolute top-[68px] left-4 z-10 w-64 bg-stone-950/84 border border-stone-800/90 rounded-md backdrop-blur-sm text-xs">
        <button
          type="button"
          onClick={() => setMissionsOpen((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between text-stone-200 hover:text-amber-300 transition-colors cursor-pointer"
        >
          <span className="font-semibold tracking-wide">
            Goals · <span className="tabular-nums text-amber-300">{doneCount}/{hud.missions.length}</span>
          </span>
          {missionsOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-stone-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
          )}
        </button>

        {missionsOpen && (
          <div className="px-3.5 pb-3 pt-1 border-t border-stone-800/70 space-y-2">
            {hud.missions.map((m) => (
              <div key={m.id} className="flex items-start gap-2 leading-snug">
                <span
                  className={`mt-0.5 w-3.5 h-3.5 rounded-sm flex items-center justify-center shrink-0 border ${
                    m.completed
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'border-stone-600 text-transparent'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
                </span>
                <span
                  className={
                    m.completed ? 'text-stone-400 line-through' : 'text-stone-200'
                  }
                >
                  {m.label}
                  {m.target !== undefined && !m.completed && (
                    <span className="ml-1.5 text-amber-300 tabular-nums">
                      ({m.current}/{m.target})
                    </span>
                  )}
                </span>
              </div>
            ))}

            {/* Quiet 5-pillar rating summary */}
            <div className="pt-2.5 mt-2 border-t border-stone-800/70 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-stone-400 tabular-nums">
              <div className="flex justify-between">
                <span>Access</span>
                <span className="text-stone-200">{hud.scoring.accessibility}%</span>
              </div>
              <div className="flex justify-between">
                <span>Spacing</span>
                <span className="text-stone-200">{hud.scoring.breathingRoom}%</span>
              </div>
              <div className="flex justify-between">
                <span>Harmony</span>
                <span className="text-amber-300">{hud.scoring.harmony}%</span>
              </div>
              <div className="flex justify-between">
                <span>Variety</span>
                <span className="text-stone-200">{hud.scoring.variety}%</span>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Subtle transient feedback toast (bottom-center or top-center below header) */}
      {(hud.statusBanner || hud.patrolAlert) && !selectedDef && (
        <div className="pointer-events-none absolute top-[68px] left-1/2 -translate-x-1/2 z-10 px-4 py-2 rounded-md bg-stone-950/90 border border-amber-500/35 text-xs font-medium text-stone-100 whitespace-nowrap shadow-lg">
          {hud.patrolAlert ?? hud.statusBanner}
        </div>
      )}

      {/* Active Placement Controls Bar */}
      {selectedDef && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 px-4 py-2.5 rounded-md bg-stone-950/92 border border-amber-500/50 backdrop-blur-sm shadow-2xl flex items-center gap-4 text-xs">
          <div className="flex flex-col">
            <span className="font-semibold text-stone-100 whitespace-nowrap">
              {hud.relocatingUid ? `Relocating: ${selectedDef.name}` : `Installing: ${selectedDef.name}`}
            </span>
            <span className="text-[11px] text-stone-400 whitespace-nowrap">
              {hud.placementReason
                ? hud.placementReason
                : selectedDef.wallPreferred
                  ? 'Place on North Gallery rail for +20% Harmony · Click or Space to confirm'
                  : 'Click a highlighted floor tile or press Space to install'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedDef.canRotate !== false && (
              <button
                type="button"
                onClick={onRotate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700 whitespace-nowrap cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate (R)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelPlacement}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-700 whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel (Esc)</span>
            </button>
          </div>
        </div>
      )}

      {/* Quiet bottom-left control reminder */}
      {!selectedDef && (
        <div className="pointer-events-none hidden md:flex items-center gap-2.5 absolute bottom-3 left-4 z-10 text-[11px] text-stone-400/90">
          <span>WASD Move</span>
          <span aria-hidden="true">·</span>
          <span>B Catalog</span>
          <span aria-hidden="true">·</span>
          <span>Shift+Click Relocate</span>
          <span aria-hidden="true">·</span>
          <span>Right-Click Manage</span>
        </div>
      )}
    </>
  );
}
