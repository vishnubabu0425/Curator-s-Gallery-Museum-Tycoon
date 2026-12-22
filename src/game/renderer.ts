import { EXHIBIT_MAP } from './catalog';
import { FOUNTAIN_ORIGIN, MAP_COLS, MAP_ROWS, TILE_SIZE } from './museumMap';
import { getRotatedSize, isWallMounted } from './pathfinding';
import {
  Curator,
  ExhibitVisualId,
  Particle,
  PatrolAgent,
  PlacedExhibit,
  TileCell,
  Visitor,
} from './types';

export interface RenderState {
  grid: TileCell[][];
  exhibits: PlacedExhibit[];
  visitors: Visitor[];
  patrols: PatrolAgent[];
  curator: Curator;
  particles: Particle[];
  time: number;
  showGrid: boolean;
  hoverTile: { x: number; y: number } | null;
  selectedCatalogId: ExhibitVisualId | null;
  relocatingUid: string | null;
  placementRotation: 0 | 90 | 180 | 270;
  placementValid: boolean;
  inspectedUid: string | null;
}

export interface ViewportTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

export function computeViewport(width: number, height: number): ViewportTransform {
  const worldW = MAP_COLS * TILE_SIZE;
  const worldH = MAP_ROWS * TILE_SIZE;
  const padX = 28;
  const padY = 84;
  const availW = Math.max(320, width - padX * 2);
  const availH = Math.max(240, height - padY * 2);
  const scale = Math.min(availW / worldW, availH / worldH, 1.35);
  const drawW = worldW * scale;
  const drawH = worldH * scale;
  const offsetX = Math.floor((width - drawW) / 2);
  const offsetY = Math.floor((height - drawH) / 2) + 8;
  return { offsetX, offsetY, scale };
}

export function renderMuseum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): ViewportTransform {
  const vp = computeViewport(width, height);
  ctx.save();

  // Ambient deep museum courtyard background
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    80,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  bg.addColorStop(0, '#231f1c');
  bg.addColorStop(0.55, '#171412');
  bg.addColorStop(1, '#0c0a09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative stone courtyard dot pattern
  ctx.fillStyle = 'rgba(212, 175, 55, 0.03)';
  for (let gx = 24; gx < width; gx += 48) {
    for (let gy = 24; gy < height; gy += 48) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  ctx.translate(vp.offsetX, vp.offsetY);
  ctx.scale(vp.scale, vp.scale);

  // Building exterior drop shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.roundRect(4 * TILE_SIZE + 8, 8, 16 * TILE_SIZE, 5 * TILE_SIZE, 6);
  ctx.roundRect(8, 4 * TILE_SIZE + 8, 24 * TILE_SIZE, 10 * TILE_SIZE, 6);
  ctx.roundRect(7 * TILE_SIZE + 8, 13 * TILE_SIZE + 8, 10 * TILE_SIZE, 3 * TILE_SIZE, 6);
  ctx.fill();
  ctx.restore();

  // 1. Floor & wall tiles
  for (let y = 0; y < MAP_ROWS; y++) {
    for (let x = 0; x < MAP_COLS; x++) {
      const tile = state.grid[y][x];
      if (tile.kind === 'void') continue;
      drawTile(ctx, tile, state.grid, state.time);
    }
  }

  // 2. Wing ambient floor signage plaques
  drawWingLabels(ctx);

  // 3. Picture rail brass rod & spotlights along North Gallery wall
  drawNorthPictureRail(ctx, state.time);

  // 4. Grand Central Italian Fountain
  drawItalianFountain(ctx, state.time);

  // 5. Entrance turnstiles
  drawTurnstiles(ctx);

  // 6. Optional floor grid overlay
  if (state.showGrid) {
    drawGridOverlay(ctx, state.grid, state.selectedCatalogId);
  }

  // 7. Wall-mounted paintings (drawn before characters so visitors stand in front)
  const wallExhibits: PlacedExhibit[] = [];
  const floorExhibits: PlacedExhibit[] = [];
  for (const ex of state.exhibits) {
    if (state.relocatingUid && ex.uid === state.relocatingUid) continue;
    if (isWallMounted(ex, state.grid)) wallExhibits.push(ex);
    else floorExhibits.push(ex);
  }

  for (const ex of wallExhibits) {
    drawPlacedExhibit(
      ctx,
      ex,
      true,
      state.time,
      ex.uid === state.inspectedUid,
    );
  }

  // 8. Placement ghost preview
  if (state.selectedCatalogId && state.hoverTile) {
    drawPlacementGhost(ctx, state);
  }

  // 9. Depth-sorted entities (floor exhibits, curator, visitors, patrols)
  type DrawItem = { sortY: number; draw: () => void };
  const drawList: DrawItem[] = [];

  for (const ex of floorExhibits) {
    const sortY = (ex.tileY + ex.height) * TILE_SIZE - 4;
    drawList.push({
      sortY,
      draw: () =>
        drawPlacedExhibit(
          ctx,
          ex,
          false,
          state.time,
          ex.uid === state.inspectedUid,
        ),
    });
  }

  drawList.push({
    sortY: state.curator.y * TILE_SIZE,
    draw: () => drawCurator(ctx, state.curator, state.time),
  });

  for (const v of state.visitors) {
    drawList.push({
      sortY: v.y * TILE_SIZE,
      draw: () => drawVisitor(ctx, v, state.time),
    });
  }

  for (const p of state.patrols) {
    drawList.push({
      sortY: p.y * TILE_SIZE,
      draw: () => drawPatrol(ctx, p, state.time),
    });
  }

  drawList.sort((a, b) => a.sortY - b.sortY);
  for (const item of drawList) item.draw();

  // 10. Classical archway pillars overlay for tactile depth
  drawArchwayPillars(ctx);

  // 11. Warm gallery lighting vignette inside walls
  drawGalleryLighting(ctx, state.time);

  // 12. Particles & floating emotes
  drawParticles(ctx, state.particles);

  ctx.restore();
  return vp;
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: TileCell,
  grid: TileCell[][],
  time: number,
): void {
  const px = tile.x * TILE_SIZE;
  const py = tile.y * TILE_SIZE;

  if (tile.kind === 'wall') {
    // Rich classical cream-taupe marble walls with top cornice
    ctx.fillStyle = '#3b342e';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    // Top bevel cap
    ctx.fillStyle = '#4e453d';
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 10);

    // Gold/stone trim edge if facing a floor tile south
    const south = grid[tile.y + 1]?.[tile.x];
    if (south && south.kind !== 'wall' && south.kind !== 'void') {
      ctx.fillStyle = '#75685a';
      ctx.fillRect(px, py + TILE_SIZE - 12, TILE_SIZE, 12);
      ctx.fillStyle = '#d8cbb8';
      ctx.fillRect(px, py + TILE_SIZE - 13, TILE_SIZE, 2);
      ctx.fillStyle = '#241f1b';
      ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    }

    // Subtle stone line if facing north floor
    const north = grid[tile.y - 1]?.[tile.x];
    if (north && north.kind !== 'wall' && north.kind !== 'void') {
      ctx.fillStyle = '#62564a';
      ctx.fillRect(px, py, TILE_SIZE, 4);
    }

    ctx.strokeStyle = 'rgba(20, 16, 12, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    return;
  }

  // Floor base colors by wing
  if (tile.wing === 'north_gallery') {
    // Warm herringbone walnut parquet
    ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? '#7a5637' : '#6f4c30';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(245, 222, 179, 0.08)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px + (i % 2) * 26, py + i * 13, 24, 2);
    }
    ctx.strokeStyle = 'rgba(42, 26, 14, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else if (tile.wing === 'west_wing') {
    // Warm travertine & fossil limestone
    ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? '#c9b89b' : '#bfa989';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = 'rgba(107, 87, 62, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    // Subtle corner diamond inlay
    ctx.fillStyle = 'rgba(115, 83, 47, 0.22)';
    ctx.beginPath();
    ctx.moveTo(px + TILE_SIZE * 0.5, py + TILE_SIZE * 0.5 - 3);
    ctx.lineTo(px + TILE_SIZE * 0.5 + 3, py + TILE_SIZE * 0.5);
    ctx.lineTo(px + TILE_SIZE * 0.5, py + TILE_SIZE * 0.5 + 3);
    ctx.lineTo(px + TILE_SIZE * 0.5 - 3, py + TILE_SIZE * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (tile.wing === 'east_wing') {
    // Warm sandstone & Mediterranean lapis border
    ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? '#ccbda4' : '#c0b095';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = 'rgba(65, 92, 107, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    if (tile.x === 17 || tile.x === 22 || tile.y === 5 || tile.y === 12) {
      ctx.strokeStyle = 'rgba(46, 94, 122, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);
    }
  } else if (tile.wing === 'foyer') {
    // Ivory granite foyer
    ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? '#dad2c4' : '#cfc6b6';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = 'rgba(90, 82, 72, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else {
    // Grand Central Rotunda ivory & sage-veined marble checkerboard
    const alt = (tile.x + tile.y) % 2 === 0;
    ctx.fillStyle = alt ? '#e4ddd0' : '#cbc3b4';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    // Faint marble vein
    ctx.strokeStyle = alt ? 'rgba(130, 125, 112, 0.16)' : 'rgba(255, 250, 240, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 12);
    ctx.quadraticCurveTo(px + 24, py + 28, px + TILE_SIZE - 6, py + 38);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90, 82, 72, 0.2)';
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  }

  // Velvet carpet runner
  if (tile.isCarpet) {
    ctx.fillStyle = '#7f2424';
    ctx.fillRect(px + 3, py, TILE_SIZE - 6, TILE_SIZE);
    ctx.fillStyle = '#993030';
    ctx.fillRect(px + 7, py, TILE_SIZE - 14, TILE_SIZE);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.72)';
    if (tile.x === 11) {
      ctx.fillRect(px + 5, py, 2, TILE_SIZE);
    } else if (tile.x === 12) {
      ctx.fillRect(px + TILE_SIZE - 7, py, 2, TILE_SIZE);
    }
  }

  // Soft doorway threshold trim
  if (tile.isDoorway) {
    ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
  }

  // Wet floor gleam from Floor Wax Janitor
  if (tile.wetTimer > 0) {
    const alpha = Math.min(0.55, tile.wetTimer * 0.16);
    ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    const wave = Math.sin(time * 4 + tile.x + tile.y) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * (0.3 + wave * 0.4)})`;
    ctx.beginPath();
    ctx.ellipse(px + TILE_SIZE * 0.45, py + TILE_SIZE * 0.45, 10, 4, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // Small caution triangle badge on tile corner
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(px + TILE_SIZE - 10, py + 4);
    ctx.lineTo(px + TILE_SIZE - 4, py + 15);
    ctx.lineTo(px + TILE_SIZE - 16, py + 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(px + TILE_SIZE - 11, py + 8, 2, 4);
    ctx.fillRect(px + TILE_SIZE - 11, py + 13, 2, 1.5);
  }
}

function drawWingLabels(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 10px "Cinzel", Georgia, serif';

  const labels = [
    { text: 'NORTH GALLERY · FINE ARTS', x: 12 * TILE_SIZE, y: 3.68 * TILE_SIZE, color: 'rgba(255, 240, 200, 0.58)' },
    { text: 'WEST WING · PALEONTOLOGY', x: 4 * TILE_SIZE, y: 5.38 * TILE_SIZE, color: 'rgba(72, 49, 28, 0.56)' },
    { text: 'EAST WING · ANTIQUITIES', x: 20 * TILE_SIZE, y: 5.38 * TILE_SIZE, color: 'rgba(34, 64, 80, 0.6)' },
    { text: 'GRAND ROTUNDA', x: 12 * TILE_SIZE, y: 7.45 * TILE_SIZE, color: 'rgba(72, 62, 50, 0.52)' },
  ];

  for (const l of labels) {
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, l.x, l.y);
  }
  ctx.restore();
}

function drawNorthPictureRail(ctx: CanvasRenderingContext2D, time: number): void {
  const startX = 6 * TILE_SIZE;
  const endX = 18 * TILE_SIZE;
  const railY = TILE_SIZE - 2;

  // Brass hanging rail bar
  ctx.fillStyle = '#b08a3e';
  ctx.fillRect(startX, railY - 2, endX - startX, 4);
  ctx.fillStyle = '#f2d98d';
  ctx.fillRect(startX, railY - 2, endX - startX, 1.5);

  // Overhead subtle gallery spotlight washes on floor
  for (let x = 6; x < 18; x++) {
    const cx = x * TILE_SIZE + TILE_SIZE * 0.5;
    const pulse = 0.08 + Math.sin(time * 0.9 + x * 0.7) * 0.015;
    const grad = ctx.createRadialGradient(cx, TILE_SIZE + 8, 4, cx, TILE_SIZE + 22, 34);
    grad.addColorStop(0, `rgba(255, 232, 168, ${pulse * 1.4})`);
    grad.addColorStop(1, 'rgba(255, 232, 168, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x * TILE_SIZE, TILE_SIZE, TILE_SIZE, TILE_SIZE);
  }
}

function drawItalianFountain(ctx: CanvasRenderingContext2D, time: number): void {
  const fx = FOUNTAIN_ORIGIN.x * TILE_SIZE;
  const fy = FOUNTAIN_ORIGIN.y * TILE_SIZE;
  const fw = FOUNTAIN_ORIGIN.width * TILE_SIZE;
  const fh = FOUNTAIN_ORIGIN.height * TILE_SIZE;
  const cx = fx + fw / 2;
  const cy = fy + fh / 2;

  // Shadow beneath stone basin
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, cy + 5, fw * 0.47, fh * 0.47, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer carved marble rim
  const rimGrad = ctx.createRadialGradient(cx - 8, cy - 8, 12, cx, cy, fw * 0.49);
  rimGrad.addColorStop(0, '#f3efe6');
  rimGrad.addColorStop(0.8, '#d4cbc0');
  rimGrad.addColorStop(1, '#9f9588');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, fw * 0.47, 0, Math.PI * 2);
  ctx.fill();

  // Turquoise shimmering basin water
  const waterGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, fw * 0.39);
  waterGrad.addColorStop(0, '#38bdf8');
  waterGrad.addColorStop(0.55, '#0284c7');
  waterGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, fw * 0.38, 0, Math.PI * 2);
  ctx.fill();

  // Animated concentric water ripples
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, fw * 0.37, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const phase = (time * 0.65 + i * 0.33) % 1;
    const r = 10 + phase * 32;
    ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - phase) * 0.55})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Center sculpted tier bowl
  ctx.fillStyle = '#e7e1d7';
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9c9286';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner spout water + pulsing foam
  ctx.fillStyle = '#7dd3fc';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  const spoutR = 4.5 + Math.sin(time * 9) * 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, spoutR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle flying jet streaks
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + time * 0.35;
    const len = 14 + Math.sin(time * 7 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }
}

function drawTurnstiles(ctx: CanvasRenderingContext2D): void {
  const y = 14 * TILE_SIZE + TILE_SIZE * 0.65;
  const posts = [11 * TILE_SIZE + 4, 12 * TILE_SIZE, 13 * TILE_SIZE - 4];

  for (const px of posts) {
    ctx.fillStyle = '#3f362c';
    ctx.fillRect(px - 4, y - 8, 8, 16);
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(px, y - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brass turnstile bars
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(posts[0] + 4, y - 2);
  ctx.lineTo(posts[1] - 6, y - 2);
  ctx.moveTo(posts[1] + 6, y - 2);
  ctx.lineTo(posts[2] - 4, y - 2);
  ctx.stroke();

  ctx.font = '600 9px "Cinzel", Georgia, serif';
  ctx.fillStyle = 'rgba(250, 232, 185, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('ENTRANCE', 12 * TILE_SIZE, 14 * TILE_SIZE + TILE_SIZE - 5);
}

function drawArchwayPillars(ctx: CanvasRenderingContext2D): void {
  const pillars = [
    { x: 9 * TILE_SIZE, y: 4 * TILE_SIZE },
    { x: 15 * TILE_SIZE, y: 4 * TILE_SIZE },
    { x: 7 * TILE_SIZE + TILE_SIZE * 0.5, y: 7 * TILE_SIZE },
    { x: 7 * TILE_SIZE + TILE_SIZE * 0.5, y: 11 * TILE_SIZE },
    { x: 16 * TILE_SIZE + TILE_SIZE * 0.5, y: 7 * TILE_SIZE },
    { x: 16 * TILE_SIZE + TILE_SIZE * 0.5, y: 11 * TILE_SIZE },
  ];

  for (const p of pillars) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(p.x + 2, p.y + 3, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d6cfc2';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c8f7e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#f2ece1';
    ctx.beginPath();
    ctx.arc(p.x - 1, p.y - 1, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  grid: TileCell[][],
  selectedCatalogId: ExhibitVisualId | null,
): void {
  const preferredWing = selectedCatalogId ? EXHIBIT_MAP[selectedCatalogId].preferredWing : null;
  const wallPreferred = selectedCatalogId ? EXHIBIT_MAP[selectedCatalogId].wallPreferred : false;

  for (let y = 0; y < MAP_ROWS; y++) {
    for (let x = 0; x < MAP_COLS; x++) {
      const tile = grid[y][x];
      if (tile.kind !== 'floor') continue;
      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;

      if (preferredWing && tile.wing === preferredWing) {
        if (!wallPreferred || tile.isPictureRail) {
          ctx.fillStyle = 'rgba(212, 175, 55, 0.22)';
          ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        }
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
  }
}

function drawPlacementGhost(ctx: CanvasRenderingContext2D, state: RenderState): void {
  if (!state.selectedCatalogId || !state.hoverTile) return;
  const def = EXHIBIT_MAP[state.selectedCatalogId];
  const { width, height } = getRotatedSize(state.selectedCatalogId, state.placementRotation);
  const px = state.hoverTile.x * TILE_SIZE;
  const py = state.hoverTile.y * TILE_SIZE;
  const pw = width * TILE_SIZE;
  const ph = height * TILE_SIZE;

  const hoverCell = state.grid[state.hoverTile.y]?.[state.hoverTile.x];
  const wouldSynergize =
    state.placementValid &&
    def.preferredWing !== null &&
    ((def.wallPreferred && hoverCell?.isPictureRail) ||
      (!def.wallPreferred && hoverCell?.wing === def.preferredWing));

  ctx.save();
  ctx.fillStyle = state.placementValid
    ? wouldSynergize
      ? 'rgba(234, 179, 8, 0.28)'
      : 'rgba(16, 185, 129, 0.24)'
    : 'rgba(239, 68, 68, 0.30)';
  ctx.fillRect(px, py, pw, ph);

  ctx.strokeStyle = state.placementValid
    ? wouldSynergize
      ? '#facc15'
      : '#34d399'
    : '#f87171';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.72;
  drawExhibitArtwork(
    ctx,
    def.id,
    px,
    py,
    pw,
    ph,
    state.placementRotation,
    Boolean(def.wallPreferred && hoverCell?.isPictureRail),
    state.time,
  );
  ctx.globalAlpha = 1;

  if (wouldSynergize) {
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.roundRect(px + pw / 2 - 42, py - 22, 84, 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+20% HARMONY', px + pw / 2, py - 13);
  }
  ctx.restore();
}

function drawPlacedExhibit(
  ctx: CanvasRenderingContext2D,
  ex: PlacedExhibit,
  wallMounted: boolean,
  time: number,
  isInspected: boolean,
): void {
  const px = ex.tileX * TILE_SIZE;
  const py = ex.tileY * TILE_SIZE;
  const pw = ex.width * TILE_SIZE;
  const ph = ex.height * TILE_SIZE;

  ctx.save();

  // Golden synergy aura glow
  if (ex.hasSynergy) {
    const pulse = 0.22 + Math.sin(time * 2.4 + ex.tileX) * 0.06;
    ctx.strokeStyle = `rgba(250, 204, 21, ${pulse + (isInspected ? 0.45 : 0.15)})`;
    ctx.lineWidth = isInspected ? 3 : 2;
    ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
  } else if (isInspected) {
    ctx.strokeStyle = '#f5f5f4';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
  }

  // Disconnected warning badge
  if (!ex.isConnected) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    ctx.setLineDash([]);
  }

  drawExhibitArtwork(ctx, ex.defId, px, py, pw, ph, ex.rotation, wallMounted, time);

  // Small unobtrusive synergy gold star dot in top-right corner
  if (ex.hasSynergy) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(px + pw - 6, py + 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warning exclamation if disconnected from turnstile path
  if (!ex.isConnected) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(px + 8, py + 8, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', px + 8, py + 8.5);
  }

  ctx.restore();
}

export function drawExhibitArtwork(
  ctx: CanvasRenderingContext2D,
  defId: ExhibitVisualId,
  px: number,
  py: number,
  pw: number,
  ph: number,
  rotation: 0 | 90 | 180 | 270,
  wallMounted: boolean,
  time: number,
): void {
  const def = EXHIBIT_MAP[defId];
  const cx = px + pw / 2;
  const cy = py + ph / 2;

  ctx.save();

  if (def.category === 'painting') {
    if (wallMounted) {
      // Mounted flush on North Gallery wall rail
      const fw = pw - 10;
      const fh = ph - 12;
      const fx = px + 5;
      const fy = py - 24;
      // Drop shadow on wall
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(fx + 2, fy + 4, fw, fh);
      // Brass hanging cords
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 10, fy - 4);
      ctx.lineTo(cx - 10, fy + 2);
      ctx.moveTo(cx + 10, fy - 4);
      ctx.lineTo(cx + 10, fy + 2);
      ctx.stroke();
      // Ornate gilt frame
      ctx.fillStyle = '#b48a3e';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = '#e5c168';
      ctx.fillRect(fx + 2, fy + 2, fw - 4, fh - 4);
      paintCanvasMiniature(ctx, defId, fx + 4, fy + 4, fw - 8, fh - 8);
      // Little brass plaque on floor front
      ctx.fillStyle = '#a16207';
      ctx.fillRect(cx - 7, py + 18, 14, 4);
    } else {
      // Standing museum easel/partition plinth
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 12, pw * 0.38, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2e26';
      ctx.fillRect(px + 8, py + 14, pw - 16, ph - 20);
      ctx.fillStyle = '#b48a3e';
      ctx.fillRect(px + 6, py + 4, pw - 12, ph - 14);
      ctx.fillStyle = '#e5c168';
      ctx.fillRect(px + 8, py + 6, pw - 16, ph - 18);
      paintCanvasMiniature(ctx, defId, px + 10, py + 8, pw - 20, ph - 22);
    }
    ctx.restore();
    return;
  }

  // Rotate around center for floor exhibits
  ctx.translate(cx, cy);
  ctx.rotate((rotation * Math.PI) / 180);
  // Swap visual box dimensions for 90/270 so artwork keeps proper proportion
  const bw = rotation === 90 || rotation === 270 ? ph : pw;
  const bh = rotation === 90 || rotation === 270 ? pw : ph;
  const lx = -bw / 2;
  const ly = -bh / 2;

  if (defId === 'oak_bench') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.roundRect(lx + 7, ly + 15, bw - 14, bh - 20, 4);
    ctx.fill();
    // Legs
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(lx + 10, ly + 14, 6, bh - 24);
    ctx.fillRect(lx + bw - 16, ly + 14, 6, bh - 24);
    // Warm oak slats
    ctx.fillStyle = '#8b5e34';
    ctx.beginPath();
    ctx.roundRect(lx + 6, ly + 11, bw - 12, bh - 22, 4);
    ctx.fill();
    ctx.fillStyle = '#a47148';
    ctx.fillRect(lx + 9, ly + 14, bw - 18, 5);
    ctx.fillRect(lx + 9, ly + 22, bw - 18, 5);
    ctx.fillRect(lx + 9, ly + 30, bw - 18, 5);
    // Leather cushion ends
    ctx.fillStyle = '#6d4c3d';
    ctx.fillRect(lx + 6, ly + 12, 4, bh - 24);
    ctx.fillRect(lx + bw - 10, ly + 12, 4, bh - 24);
    ctx.restore();
    return;
  }

  if (defId === 'audio_kiosk') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(2, 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 28, 6);
    ctx.fill();
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Glowing screen
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(-9, -9, 18, 12);
    // Headphone icon arc
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 7, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-6, 6, 2.5, 4);
    ctx.fillRect(3.5, 6, 2.5, 4);
    ctx.restore();
    return;
  }

  if (defId === 'velvet_plant') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(2, 5, 16, 0, Math.PI * 2);
    ctx.fill();
    // Classical terracotta/stone urn
    ctx.fillStyle = '#c2b29f';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b7b6b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Soil
    ctx.fillStyle = '#3b2f24';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    // Lush palm fronds
    const sway = Math.sin(time * 1.4) * 0.06;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + sway;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#2f6f44' : '#438959';
      ctx.beginPath();
      ctx.ellipse(9, 0, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Standard classical plinth / glass case base for sculptures, fossils, antiquities
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.roundRect(lx + 7, ly + 8, bw - 10, bh - 10, 5);
  ctx.fill();

  const isFossil = def.category === 'fossil';
  const isAntiquity = def.category === 'antiquity';
  ctx.fillStyle = isFossil ? '#4a3d31' : isAntiquity ? '#2b3a42' : '#78716c';
  ctx.beginPath();
  ctx.roundRect(lx + 5, ly + 5, bw - 10, bh - 10, 4);
  ctx.fill();

  ctx.fillStyle = isFossil ? '#635242' : isAntiquity ? '#3d525c' : '#a8a29e';
  ctx.beginPath();
  ctx.roundRect(lx + 8, ly + 8, bw - 16, bh - 16, 3);
  ctx.fill();

  ctx.strokeStyle = isAntiquity ? '#d4af37' : isFossil ? '#c28d5b' : '#e7e5e4';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(lx + 7, ly + 7, bw - 14, bh - 14);

  // Bespoke centerpiece illustration
  switch (defId) {
    case 'trex_skull': {
      // Dramatic giant Cretaceous jaw & skull
      ctx.fillStyle = '#e7decb';
      ctx.beginPath();
      ctx.ellipse(0, -10, 30, 18, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Snout
      ctx.beginPath();
      ctx.roundRect(-34, -14, 34, 18, 6);
      ctx.fill();
      // Lower jaw
      ctx.fillStyle = '#d6c8ad';
      ctx.beginPath();
      ctx.roundRect(-28, 10, 48, 12, 4);
      ctx.fill();
      // Eye fenestrae
      ctx.fillStyle = '#2c221b';
      ctx.beginPath();
      ctx.ellipse(10, -12, 8, 6, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-6, -9, 6, 4.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Serrated teeth
      ctx.fillStyle = '#faf8f2';
      for (let i = -28; i <= 0; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 3);
        ctx.lineTo(i + 3, 12);
        ctx.lineTo(i + 6, 3);
        ctx.fill();
      }
      break;
    }
    case 'mosquito_amber': {
      const amber = ctx.createRadialGradient(-3, -3, 2, 0, 0, 14);
      amber.addColorStop(0, '#fde68a');
      amber.addColorStop(0.55, '#f59e0b');
      amber.addColorStop(1, '#92400e');
      ctx.fillStyle = amber;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 14, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // Tiny suspended mosquito silhouette
      ctx.strokeStyle = '#3b1d06';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.lineTo(4, 3);
      ctx.moveTo(-2, -1);
      ctx.lineTo(-5, 3);
      ctx.moveTo(2, -1);
      ctx.lineTo(5, -4);
      ctx.stroke();
      break;
    }
    case 'mammoth_tusk': {
      ctx.strokeStyle = '#ede5d5';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, 6);
      ctx.quadraticCurveTo(0, -22, 34, -2);
      ctx.stroke();
      ctx.strokeStyle = '#c8baa0';
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }
    case 'trilobite': {
      ctx.fillStyle = '#737373';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 1.2;
      for (let i = -8; i <= 8; i += 4) {
        ctx.beginPath();
        ctx.moveTo(-8, i);
        ctx.lineTo(8, i);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
      break;
    }
    case 'raptor_claw': {
      ctx.strokeStyle = '#d6c3a5';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-2, 4, 12, -Math.PI * 0.85, Math.PI * 0.25);
      ctx.stroke();
      break;
    }
    case 'pharaoh_sarcophagus': {
      // Iconic golden Egyptian sarcophagus with lapis stripes
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(-14, -36, 28, 72, 12);
      ctx.fill();
      // Nemes headdress stripes
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-13, -24, 26, 4);
      ctx.fillRect(-13, -15, 26, 4);
      ctx.fillRect(-11, -32, 22, 4);
      // Golden face mask
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, -17, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lapis collar & crossed arms
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, -2, 10, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(10, 20);
      ctx.moveTo(10, 12);
      ctx.lineTo(-10, 20);
      ctx.stroke();
      break;
    }
    case 'rosetta_stone': {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-12, 13);
      ctx.lineTo(-13, -10);
      ctx.lineTo(-4, -14);
      ctx.lineTo(11, -11);
      ctx.lineTo(13, 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.9;
      for (let i = -8; i <= 8; i += 3.5) {
        ctx.beginPath();
        ctx.moveTo(-9, i);
        ctx.lineTo(9, i);
        ctx.stroke();
      }
      break;
    }
    case 'ming_vase': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, 2, 10, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-5, -13, 10, 7);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 2, 7, 0.2, Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-6, -13, 12, 2.5);
      break;
    }
    case 'greek_amphora': {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(0, 2, 9, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-4, -13, 8, 7);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-8, -5, 4, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, -5, 4, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-9, 1, 18, 4);
      break;
    }
    case 'terracotta_sentinel': {
      ctx.fillStyle = '#9a5b3c';
      ctx.fillRect(-8, -4, 16, 17);
      ctx.fillStyle = '#b36b47';
      ctx.beginPath();
      ctx.arc(0, -9, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c3420';
      ctx.lineWidth = 1;
      ctx.strokeRect(-7, -2, 14, 10);
      break;
    }
    case 'the_thinker': {
      // Bronze pensive silhouette
      ctx.fillStyle = '#4a3520';
      ctx.beginPath();
      ctx.ellipse(0, 4, 10, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c5a34';
      ctx.beginPath();
      ctx.arc(0, -8, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 7, 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'venus_de_milo': {
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath();
      ctx.ellipse(0, 4, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -8, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d6d3d1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(7, 10);
      ctx.stroke();
      break;
    }
    case 'winged_victory': {
      // Grand outstretched carved marble wings
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(-24, -30, -34, -12);
      ctx.quadraticCurveTo(-26, 8, -8, 12);
      ctx.lineTo(8, 12);
      ctx.quadraticCurveTo(26, 8, 34, -12);
      ctx.quadraticCurveTo(24, -30, 0, -6);
      ctx.fill();
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Central figure prow
      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.ellipse(0, 4, 12, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bust_of_caesar': {
      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.arc(0, -4, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-10, 4, 20, 9);
      // Golden laurel hint
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -6, 6.5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  // Subtle conservation glass sheen over fossils and antiquities
  if (isFossil || isAntiquity) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(lx + 8, ly + 8);
    ctx.lineTo(lx + bw * 0.65, ly + 8);
    ctx.lineTo(lx + 8, ly + bh * 0.65);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function paintCanvasMiniature(
  ctx: CanvasRenderingContext2D,
  defId: ExhibitVisualId,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (defId === 'mona_lisa') {
    ctx.fillStyle = '#4a5539';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#292218';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.78, w * 0.4, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d6a97a';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.42, w * 0.2, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a10';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.34, w * 0.21, Math.PI, 0);
    ctx.fill();
  } else if (defId === 'starry_night') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + w * 0.42, y + h * 0.42, w * 0.24, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(x + w * 0.78, y + h * 0.26, w * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.12, y + h * 0.35, w * 0.14, h * 0.65);
  } else if (defId === 'the_scream') {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#ea580c');
    grad.addColorStop(0.5, '#facc15');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#f5d0a9';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.56, w * 0.18, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.66, w * 0.08, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (defId === 'pearl_earring') {
    ctx.fillStyle = '#141414';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#e5bc96';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.52, w * 0.2, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.33, w * 0.24, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(x + w * 0.36, y + h * 0.66, w * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (defId === 'great_wave') {
    ctx.fillStyle = '#e5dec9';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.quadraticCurveTo(x + w * 0.25, y + h * 0.05, x + w * 0.6, y + h * 0.32);
    ctx.lineTo(x + w, y + h * 0.8);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + w * 0.35, y + h * 0.32, w * 0.16, Math.PI, Math.PI * 1.9);
    ctx.stroke();
  } else {
    // Sunflowers
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(x + w * 0.42, y + h * 0.36, w * 0.18, 0, Math.PI * 2);
    ctx.arc(x + w * 0.66, y + h * 0.48, w * 0.16, 0, Math.PI * 2);
    ctx.arc(x + w * 0.38, y + h * 0.62, w * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#713f12';
    ctx.beginPath();
    ctx.arc(x + w * 0.42, y + h * 0.36, w * 0.07, 0, Math.PI * 2);
    ctx.arc(x + w * 0.66, y + h * 0.48, w * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCurator(ctx: CanvasRenderingContext2D, c: Curator, time: number): void {
  const px = c.x * TILE_SIZE;
  const py = c.y * TILE_SIZE;
  const bob = c.isMoving ? Math.sin(c.walkPhase * 10) * 2.2 : Math.sin(time * 2.5) * 0.6;

  ctx.save();
  ctx.translate(px, py);

  // Subtle brass curator ground ring
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, 13, 7, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 10, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tailored charcoal curator coat
  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.roundRect(-9, -12 + bob, 18, 17, 6);
  ctx.fill();
  // Cream lapel & brass tie pin
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-4, -11 + bob);
  ctx.lineTo(0, -1 + bob);
  ctx.lineTo(4, -11 + bob);
  ctx.fill();
  ctx.fillStyle = '#d4af37';
  ctx.beginPath();
  ctx.arc(4, -4 + bob, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = '#ecc59e';
  ctx.beginPath();
  ctx.arc(0, -17 + bob, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Distinguished hair cap
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.arc(0, -19 + bob, 7.4, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Eyes facing subtle direction
  ctx.fillStyle = '#1c1917';
  const lookX = c.facingX * 1.4;
  ctx.beginPath();
  ctx.arc(-2.5 + lookX, -16 + bob, 1.1, 0, Math.PI * 2);
  ctx.arc(2.5 + lookX, -16 + bob, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawVisitor(ctx: CanvasRenderingContext2D, v: Visitor, time: number): void {
  const px = v.x * TILE_SIZE;
  const py = v.y * TILE_SIZE;
  const isResting = v.state === 'resting';
  const bob =
    v.state === 'viewing' || isResting
      ? Math.sin(time * 2 + Number(v.id.slice(-1) || 0)) * 0.5
      : Math.sin(v.walkPhase * 9) * 1.8;

  ctx.save();
  ctx.translate(px, py);

  // Camera flash bloom for tourist
  if (v.flashTimer > 0) {
    const rad = ctx.createRadialGradient(0, -12, 2, 0, -12, 34);
    rad.addColorStop(0, `rgba(255, 255, 255, ${v.flashTimer * 2.5})`);
    rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(0, -12, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body coat
  ctx.fillStyle = v.coatColor;
  ctx.beginPath();
  ctx.roundRect(-8, -10 + bob + (isResting ? 3 : 0), 16, isResting ? 13 : 16, 5);
  ctx.fill();

  // Head
  ctx.fillStyle = v.skinColor;
  ctx.beginPath();
  ctx.arc(0, -15 + bob + (isResting ? 3 : 0), 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Persona accessories
  if (v.persona === 'art_lover') {
    // Beret & scarf
    ctx.fillStyle = v.hatColor;
    ctx.beginPath();
    ctx.ellipse(-1, -20.5 + bob, 7.5, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(-5, -9 + bob, 10, 3);
  } else if (v.persona === 'historian') {
    // Tweed flat cap & glasses
    ctx.fillStyle = v.hatColor;
    ctx.beginPath();
    ctx.arc(0, -17 + bob, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-4.5, -16 + bob, 3, 2);
    ctx.fillRect(1.5, -16 + bob, 3, 2);
  } else if (v.persona === 'dino_kid') {
    // Expedition cap
    ctx.fillStyle = v.hatColor;
    ctx.beginPath();
    ctx.arc(0, -17 + bob, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(2, -17 + bob, 6, 2);
  } else if (v.persona === 'tourist') {
    // Sun hat & camera strap
    ctx.fillStyle = v.hatColor;
    ctx.beginPath();
    ctx.ellipse(0, -19 + bob, 9.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-3, -6 + bob, 6, 4);
  } else if (v.persona === 'vip_critic') {
    // Gold halo crown / VIP star above head
    ctx.fillStyle = '#facc15';
    drawMiniStar(ctx, 0, -28 + Math.sin(time * 4) * 2, 5, 6, 2.8);
  }

  // Tiny stamina indicator when tired
  if (v.stamina < 35 && v.state !== 'exiting') {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(-8, -24, 16, 3);
    ctx.fillStyle = v.stamina < 20 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(-8, -24, (v.stamina / 100) * 16, 3);
  }

  // Floating emote bubble
  if (v.emote && v.emoteTimer > 0) {
    const floatY = -30 - (1 - Math.min(1, v.emoteTimer)) * 5;
    ctx.fillStyle = 'rgba(28, 25, 23, 0.88)';
    ctx.beginPath();
    ctx.roundRect(-10, floatY - 9, 20, 18, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(v.emote, 0, floatY);
  }

  ctx.restore();
}

function drawPatrol(ctx: CanvasRenderingContext2D, p: PatrolAgent, time: number): void {
  const px = p.x * TILE_SIZE;
  const py = p.y * TILE_SIZE;
  const bob = Math.sin(p.walkPhase * 8) * 1.6;

  ctx.save();
  ctx.translate(px, py);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 10, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (p.role === 'janitor') {
    // Yellow floor buffer pushed ahead
    const bx = Math.cos(p.facing) * 14;
    const by = Math.sin(p.facing) * 10;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(bx, by + 2, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Teal jumpsuit
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.roundRect(-8, -11 + bob, 16, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#e5b887';
    ctx.beginPath();
    ctx.arc(0, -16 + bob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -18 + bob, 6.6, Math.PI, 0);
    ctx.fill();
  } else {
    // Guard subtle flashlight cone
    ctx.save();
    ctx.rotate(p.facing);
    const sweep = Math.sin(time * 2) * 0.15;
    ctx.rotate(sweep);
    const cone = ctx.createRadialGradient(8, 0, 4, 8, 0, 56);
    cone.addColorStop(0, 'rgba(254, 240, 138, 0.25)');
    cone.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.arc(6, 0, 56, -0.35, 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Navy uniform
    ctx.fillStyle = '#1e3a5f';
    ctx.beginPath();
    ctx.roundRect(-8, -11 + bob, 16, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(-5, -8 + bob, 3, 2);
    ctx.fillStyle = '#d4a373';
    ctx.beginPath();
    ctx.arc(0, -16 + bob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, -18 + bob, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-2, -21 + bob, 4, 2);
  }

  ctx.restore();
}

function drawGalleryLighting(ctx: CanvasRenderingContext2D, time: number): void {
  // Subtle warm skylight glow over the Grand Central Rotunda
  const rx = 12 * TILE_SIZE;
  const ry = 9 * TILE_SIZE;
  const pulse = 0.08 + Math.sin(time * 0.6) * 0.015;
  const grad = ctx.createRadialGradient(rx, ry, 24, rx, ry, 260);
  grad.addColorStop(0, `rgba(255, 247, 224, ${pulse})`);
  grad.addColorStop(1, 'rgba(255, 247, 224, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, MAP_COLS * TILE_SIZE, MAP_ROWS * TILE_SIZE);
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const pt of particles) {
    const t = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = t;
    if (pt.text) {
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0c0a09';
      ctx.fillText(pt.text, pt.x + 1, pt.y + 1);
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text, pt.x, pt.y);
    } else if (pt.kind === 'star') {
      ctx.fillStyle = pt.color;
      drawMiniStar(ctx, pt.x, pt.y, 4, pt.size, pt.size * 0.45);
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * t + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawMiniStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number,
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerR);
  ctx.closePath();
  ctx.fill();
}
