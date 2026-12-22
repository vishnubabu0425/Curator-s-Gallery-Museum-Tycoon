import { useCallback, useEffect, useRef, useState } from 'react';
import { CatalogModal } from './components/CatalogModal';
import { ExhibitInspector } from './components/ExhibitInspector';
import { GameHud } from './components/GameHud';
import { EndModal, PauseModal } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { MuseumEngine } from './game/engine';
import { ExhibitVisualId, HudSnapshot, LevelId, SavedProgress } from './game/types';

function readTitleProgress(): Pick<SavedProgress, 'bestStars' | 'completedLevels'> {
  try {
    const raw = window.localStorage.getItem('curators_gallery_progress_v1');
    if (!raw) return { bestStars: {}, completedLevels: [] };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      bestStars: parsed.bestStars ?? {},
      completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
    };
  } catch {
    return { bestStars: {}, completedLevels: [] };
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MuseumEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [titleProgress, setTitleProgress] = useState(() => readTitleProgress());

  useEffect(() => {
    const engine = new MuseumEngine((snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    if (canvasRef.current) {
      engine.attachCanvas(canvasRef.current);
    }

    const onResize = () => engine.handleResize();
    const onBlur = () => engine.clearKeys();
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      engine.detachCanvas();
    };
  }, []);

  // Refresh saved best stars whenever returning to Title screen
  useEffect(() => {
    if (hud?.mode === 'TITLE' || hud?.mode === 'VICTORY') {
      setTitleProgress(readTitleProgress());
    }
  }, [hud?.mode]);

  const handleToggleCatalog = useCallback(() => {
    if (hud?.mode !== 'PLAYING') return;
    setCatalogOpen((open) => {
      const next = !open;
      if (next) {
        engineRef.current?.clearKeys();
      }
      return next;
    });
  }, [hud?.mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      // Prevent browser scrolling/tab focus hijacking during play
      if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(lower) &&
        hud?.mode === 'PLAYING'
      ) {
        e.preventDefault();
      }

      if ((lower === 'b' || lower === 'tab') && hud?.mode === 'PLAYING') {
        handleToggleCatalog();
        return;
      }

      if (lower === 'escape' && catalogOpen) {
        setCatalogOpen(false);
        return;
      }

      if (catalogOpen) return;
      engineRef.current?.handleKeyDown(e.key);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.handleKeyUp(e.key);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [hud?.mode, catalogOpen, handleToggleCatalog]);

  const handleStartLevel = (levelId: LevelId) => {
    setCatalogOpen(false);
    engineRef.current?.startLevel(levelId);
  };

  const handleSelectCatalogItem = (defId: ExhibitVisualId) => {
    setCatalogOpen(false);
    engineRef.current?.selectCatalogExhibit(defId);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-stone-950 select-none">
      <canvas
        ref={canvasRef}
        className={`w-full h-full block ${
          hud?.selectedCatalogId ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
        onPointerMove={(e) => engineRef.current?.handlePointerMove(e.clientX, e.clientY)}
        onClick={(e) => engineRef.current?.handleCanvasClick(e.clientX, e.clientY, e.shiftKey, false)}
        onContextMenu={(e) => {
          e.preventDefault();
          engineRef.current?.handleCanvasClick(e.clientX, e.clientY, e.shiftKey, true);
        }}
      />

      {hud?.mode === 'TITLE' && (
        <TitleScreen
          onStartLevel={handleStartLevel}
          bestStars={titleProgress.bestStars}
          completedLevels={titleProgress.completedLevels}
        />
      )}

      {hud && hud.mode !== 'TITLE' && (
        <GameHud
          hud={hud}
          onOpenCatalog={handleToggleCatalog}
          onToggleGrid={() => engineRef.current?.toggleGrid()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleSpeed={() => engineRef.current?.toggleSpeed()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRotate={() => engineRef.current?.rotatePlacement()}
          onCancelPlacement={() => engineRef.current?.cancelPlacement()}
        />
      )}

      {hud?.mode === 'PLAYING' && catalogOpen && (
        <CatalogModal
          funds={hud.funds}
          unlimitedFunds={hud.unlimitedFunds}
          onSelect={handleSelectCatalogItem}
          onClose={() => setCatalogOpen(false)}
        />
      )}

      {hud?.mode === 'PLAYING' && !catalogOpen && hud.inspectedExhibit && (
        <ExhibitInspector
          exhibit={hud.inspectedExhibit}
          onRelocate={(uid) => engineRef.current?.startRelocate(uid)}
          onSell={(uid) => engineRef.current?.sellExhibit(uid)}
          onClose={() => engineRef.current?.inspectExhibit(null)}
        />
      )}

      {hud?.mode === 'PAUSED' && (
        <PauseModal
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => {
            setCatalogOpen(false);
            engineRef.current?.restartLevel();
          }}
          onReturnTitle={() => {
            setCatalogOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {hud && (hud.mode === 'VICTORY' || hud.mode === 'GAME_OVER') && (
        <EndModal
          hud={hud}
          isVictory={hud.mode === 'VICTORY'}
          onRestart={() => {
            setCatalogOpen(false);
            engineRef.current?.restartLevel();
          }}
          onStartLevel={handleStartLevel}
          onReturnTitle={() => {
            setCatalogOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}
    </main>
  );
}
