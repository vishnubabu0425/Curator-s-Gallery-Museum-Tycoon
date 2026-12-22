import { useEffect, useRef } from 'react';
import { EXHIBIT_MAP } from '../game/catalog';
import { drawExhibitArtwork } from '../game/renderer';
import { ExhibitVisualId } from '../game/types';

interface ExhibitThumbProps {
  defId: ExhibitVisualId;
  size?: number;
}

export function ExhibitThumb({ defId, size = 60 }: ExhibitThumbProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Subtle warm gallery velvet backdrop
    const bg = ctx.createRadialGradient(
      size * 0.5,
      size * 0.4,
      4,
      size * 0.5,
      size * 0.5,
      size * 0.65,
    );
    bg.addColorStop(0, '#302924');
    bg.addColorStop(1, '#1c1815');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const def = EXHIBIT_MAP[defId];
    const maxDim = Math.max(def.width, def.height);
    const cell = (size - 12) / maxDim;
    const pw = def.width * cell;
    const ph = def.height * cell;
    const px = (size - pw) / 2;
    const py = (size - ph) / 2;

    if (def.category === 'painting') {
      drawExhibitArtwork(ctx, defId, px, py, pw, ph, 0, false, 0);
    } else {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      const scale = Math.min((size - 10) / (def.width * 52), (size - 10) / (def.height * 52));
      ctx.scale(scale, scale);
      drawExhibitArtwork(
        ctx,
        defId,
        (-def.width * 52) / 2,
        (-def.height * 52) / 2,
        def.width * 52,
        def.height * 52,
        0,
        false,
        0,
      );
      ctx.restore();
    }
  }, [defId, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="rounded border border-stone-700/70 shrink-0"
      aria-hidden="true"
    />
  );
}
