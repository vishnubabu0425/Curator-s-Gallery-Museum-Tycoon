import { EXHIBIT_MAP } from './catalog';
import { ENTRANCE_TILES, isWalkableTile, MAP_COLS, MAP_ROWS } from './museumMap';
import { ExhibitVisualId, PlacedExhibit, TileCell } from './types';

export interface GridPoint {
  x: number;
  y: number;
}

export function getRotatedSize(
  defId: ExhibitVisualId,
  rotation: 0 | 90 | 180 | 270,
): { width: number; height: number } {
  const def = EXHIBIT_MAP[defId];
  if (rotation === 90 || rotation === 270) {
    return { width: def.height, height: def.width };
  }
  return { width: def.width, height: def.height };
}

export function isWallMounted(exhibit: PlacedExhibit, grid: TileCell[][]): boolean {
  const def = EXHIBIT_MAP[exhibit.defId];
  if (!def.wallPreferred) return false;
  const tile = grid[exhibit.tileY]?.[exhibit.tileX];
  return Boolean(tile?.isPictureRail && exhibit.width === 1 && exhibit.height === 1);
}

export function buildBlockedSet(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
  ignoreUid?: string | null,
): Set<string> {
  const blocked = new Set<string>();
  for (const ex of exhibits) {
    if (ignoreUid && ex.uid === ignoreUid) continue;
    // Wall-mounted paintings along the north picture rail hang on the wall side,
    // allowing visitors to walk smoothly directly across the gallery floor.
    if (isWallMounted(ex, grid)) continue;
    for (let dy = 0; dy < ex.height; dy++) {
      for (let dx = 0; dx < ex.width; dx++) {
        blocked.add(`${ex.tileX + dx},${ex.tileY + dy}`);
      }
    }
  }
  return blocked;
}

export function tileOccupiedByExhibit(
  tileX: number,
  tileY: number,
  exhibits: PlacedExhibit[],
  ignoreUid?: string | null,
): PlacedExhibit | null {
  for (const ex of exhibits) {
    if (ignoreUid && ex.uid === ignoreUid) continue;
    if (
      tileX >= ex.tileX &&
      tileX < ex.tileX + ex.width &&
      tileY >= ex.tileY &&
      tileY < ex.tileY + ex.height
    ) {
      return ex;
    }
  }
  return null;
}

export function findPath(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
  start: GridPoint,
  goal: GridPoint,
  avoidWet = true,
): GridPoint[] {
  const sx = Math.max(0, Math.min(MAP_COLS - 1, Math.floor(start.x)));
  const sy = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(start.y)));
  const gx = Math.max(0, Math.min(MAP_COLS - 1, Math.floor(goal.x)));
  const gy = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(goal.y)));

  if (sx === gx && sy === gy) return [{ x: gx, y: gy }];

  const blocked = buildBlockedSet(grid, exhibits);
  const startKey = `${sx},${sy}`;
  const goalKey = `${gx},${gy}`;

  if (!isWalkableTile(grid[gy]?.[gx]) || (blocked.has(goalKey) && goalKey !== startKey)) {
    return [];
  }

  const open: GridPoint[] = [{ x: sx, y: sy }];
  const inOpen = new Set<string>([startKey]);
  const closed = new Set<string>();
  const cameFrom = new Map<string, GridPoint>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const fScore = new Map<string, number>([
    [startKey, Math.abs(gx - sx) + Math.abs(gy - sy)],
  ]);

  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = Infinity;
    for (let i = 0; i < open.length; i++) {
      const k = `${open[i].x},${open[i].y}`;
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const current = open.splice(bestIdx, 1)[0];
    const currentKey = `${current.x},${current.y}`;
    inOpen.delete(currentKey);

    if (currentKey === goalKey) {
      const path: GridPoint[] = [current];
      let cur = currentKey;
      while (cameFrom.has(cur)) {
        const prev = cameFrom.get(cur)!;
        path.unshift(prev);
        cur = `${prev.x},${prev.y}`;
      }
      // Drop starting cell if length > 1
      return path.length > 1 ? path.slice(1) : path;
    }

    closed.add(currentKey);

    for (const d of dirs) {
      const nx = current.x + d.x;
      const ny = current.y + d.y;
      if (nx < 0 || ny < 0 || nx >= MAP_COLS || ny >= MAP_ROWS) continue;
      const nKey = `${nx},${ny}`;
      if (closed.has(nKey)) continue;
      const tile = grid[ny][nx];
      if (!isWalkableTile(tile)) continue;
      if (blocked.has(nKey) && nKey !== startKey) continue;

      const wetPenalty = avoidWet && tile.wetTimer > 0 ? 4.5 : 0;
      const tentativeG = (gScore.get(currentKey) ?? Infinity) + 1 + wetPenalty;

      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, current);
        gScore.set(nKey, tentativeG);
        fScore.set(nKey, tentativeG + Math.abs(gx - nx) + Math.abs(gy - ny));
        if (!inOpen.has(nKey)) {
          open.push({ x: nx, y: ny });
          inOpen.add(nKey);
        }
      }
    }
  }

  return [];
}

export function computeReachableSet(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
): Set<string> {
  const blocked = buildBlockedSet(grid, exhibits);
  const visited = new Set<string>();
  const queue: GridPoint[] = [];

  for (const e of ENTRANCE_TILES) {
    const key = `${e.x},${e.y}`;
    if (!visited.has(key) && isWalkableTile(grid[e.y]?.[e.x])) {
      visited.add(key);
      queue.push({ x: e.x, y: e.y });
    }
  }

  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of dirs) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= MAP_COLS || ny >= MAP_ROWS) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (!isWalkableTile(grid[ny][nx])) continue;
      if (blocked.has(key)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }

  return visited;
}

export function getViewingTiles(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
  exhibit: PlacedExhibit,
): GridPoint[] {
  const blocked = buildBlockedSet(grid, exhibits);
  const candidates: GridPoint[] = [];

  // For wall-mounted paintings, ideal viewing position is directly in front (south tile)
  if (isWallMounted(exhibit, grid)) {
    const south = { x: exhibit.tileX, y: exhibit.tileY + 1 };
    if (
      isWalkableTile(grid[south.y]?.[south.x]) &&
      !blocked.has(`${south.x},${south.y}`)
    ) {
      candidates.push(south);
    }
    const self = { x: exhibit.tileX, y: exhibit.tileY };
    if (
      candidates.length === 0 &&
      isWalkableTile(grid[self.y]?.[self.x]) &&
      !blocked.has(`${self.x},${self.y}`)
    ) {
      candidates.push(self);
    }
    return candidates;
  }

  for (let x = exhibit.tileX - 1; x <= exhibit.tileX + exhibit.width; x++) {
    for (let y = exhibit.tileY - 1; y <= exhibit.tileY + exhibit.height; y++) {
      const inside =
        x >= exhibit.tileX &&
        x < exhibit.tileX + exhibit.width &&
        y >= exhibit.tileY &&
        y < exhibit.tileY + exhibit.height;
      if (inside) continue;
      // Only orthogonal adjacency for clean viewing spots
      const onHoriz =
        y >= exhibit.tileY &&
        y < exhibit.tileY + exhibit.height &&
        (x === exhibit.tileX - 1 || x === exhibit.tileX + exhibit.width);
      const onVert =
        x >= exhibit.tileX &&
        x < exhibit.tileX + exhibit.width &&
        (y === exhibit.tileY - 1 || y === exhibit.tileY + exhibit.height);
      if (!onHoriz && !onVert) continue;

      if (isWalkableTile(grid[y]?.[x]) && !blocked.has(`${x},${y}`)) {
        candidates.push({ x, y });
      }
    }
  }
  return candidates;
}

export function validatePlacement(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
  defId: ExhibitVisualId,
  tileX: number,
  tileY: number,
  rotation: 0 | 90 | 180 | 270,
  ignoreUid?: string | null,
): { valid: boolean; reason: string | null } {
  const { width, height } = getRotatedSize(defId, rotation);

  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      const tx = tileX + dx;
      const ty = tileY + dy;
      const tile = grid[ty]?.[tx];
      if (!tile || tile.kind !== 'floor') {
        return { valid: false, reason: 'Must be placed inside gallery floor' };
      }
      if (tile.isDoorway) {
        return { valid: false, reason: 'Keep archway corridors clear' };
      }
      // Keep entrance approach open (directly north of turnstiles)
      if (ty === 13 && (tx === 11 || tx === 12)) {
        return { valid: false, reason: 'Keep turnstile entrance unobstructed' };
      }
      const existing = tileOccupiedByExhibit(tx, ty, exhibits, ignoreUid);
      if (existing) {
        return { valid: false, reason: 'Space already occupied' };
      }
    }
  }

  return { valid: true, reason: null };
}
