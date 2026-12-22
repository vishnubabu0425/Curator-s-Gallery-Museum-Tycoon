import { TileCell, WingId } from './types';

export const MAP_COLS = 24;
export const MAP_ROWS = 16;
export const TILE_SIZE = 52;

export const FOUNTAIN_ORIGIN = { x: 11, y: 8, width: 2, height: 2 };
export const ENTRANCE_TILES = [
  { x: 11, y: 14 },
  { x: 12, y: 14 },
];
export const CURATOR_SPAWN = { x: 11.5, y: 12.2 };

export function getWingAt(x: number, y: number): WingId | null {
  if (y >= 1 && y <= 4 && x >= 5 && x <= 18) return 'north_gallery';
  if (y >= 5 && y <= 12 && x >= 1 && x <= 6) return 'west_wing';
  if (y >= 5 && y <= 12 && x >= 17 && x <= 22) return 'east_wing';
  if (y >= 5 && y <= 12 && x >= 7 && x <= 16) return 'rotunda';
  if (y >= 13 && y <= 14 && x >= 8 && x <= 15) return 'foyer';
  return null;
}

export function createMuseumMap(): TileCell[][] {
  const grid: TileCell[][] = [];

  for (let y = 0; y < MAP_ROWS; y++) {
    const row: TileCell[] = [];
    for (let x = 0; x < MAP_COLS; x++) {
      let kind: TileCell['kind'] = 'void';
      let wing: WingId | null = null;
      let isPictureRail = false;
      let isCarpet = false;
      let isDoorway = false;

      // Exterior corners left as void for classical cruciform footprint
      const inNorthBlock = y >= 0 && y <= 4 && x >= 4 && x <= 19;
      const inMainCross = y >= 4 && y <= 13 && x >= 0 && x <= 23;
      const inFoyerBlock = y >= 13 && y <= 15 && x >= 7 && x <= 16;

      if (inNorthBlock || inMainCross || inFoyerBlock) {
        kind = 'wall';
      }

      // North Gallery floor (rows 1..3, cols 5..18)
      if (y >= 1 && y <= 3 && x >= 5 && x <= 18) {
        kind = 'floor';
        wing = 'north_gallery';
        if (y === 1 && x >= 6 && x <= 17) {
          isPictureRail = true;
        }
      }

      // North Gallery archway doorway (row 4, cols 9..14)
      if (y === 4 && x >= 9 && x <= 14) {
        kind = 'floor';
        wing = 'north_gallery';
        isDoorway = true;
        if (x === 11 || x === 12) isCarpet = true;
      }

      // West Wing floor (rows 5..12, cols 1..6)
      if (y >= 5 && y <= 12 && x >= 1 && x <= 6) {
        kind = 'floor';
        wing = 'west_wing';
      }

      // West Wing archway (col 7, rows 7..10)
      if (x === 7 && y >= 7 && y <= 10) {
        kind = 'floor';
        wing = 'rotunda';
        isDoorway = true;
      }

      // Grand Central Rotunda floor (rows 5..12, cols 8..15)
      if (y >= 5 && y <= 12 && x >= 8 && x <= 15) {
        kind = 'floor';
        wing = 'rotunda';
        // Subtle carpet cross leading to fountain
        if ((x === 11 || x === 12) && y >= 5 && y <= 12) {
          isCarpet = true;
        }
      }

      // East Wing archway (col 16, rows 7..10)
      if (x === 16 && y >= 7 && y <= 10) {
        kind = 'floor';
        wing = 'rotunda';
        isDoorway = true;
      }

      // East Wing floor (rows 5..12, cols 17..22)
      if (y >= 5 && y <= 12 && x >= 17 && x <= 22) {
        kind = 'floor';
        wing = 'east_wing';
      }

      // Central Italian Water Fountain (2x2 at 11..12, 8..9)
      if (
        x >= FOUNTAIN_ORIGIN.x &&
        x < FOUNTAIN_ORIGIN.x + FOUNTAIN_ORIGIN.width &&
        y >= FOUNTAIN_ORIGIN.y &&
        y < FOUNTAIN_ORIGIN.y + FOUNTAIN_ORIGIN.height
      ) {
        kind = 'fountain';
        wing = 'rotunda';
        isCarpet = false;
      }

      // South Foyer (rows 13..14, cols 8..15)
      if (y >= 13 && y <= 14 && x >= 8 && x <= 15) {
        kind = 'floor';
        wing = 'foyer';
        if (x === 11 || x === 12) isCarpet = true;
      }

      // Turnstiles on south entrance (row 14, cols 10..13)
      if (y === 14 && (x === 11 || x === 12)) {
        kind = 'turnstile';
        wing = 'foyer';
        isCarpet = true;
      }

      row.push({
        x,
        y,
        kind,
        wing,
        isPictureRail,
        isCarpet,
        isDoorway,
        wetTimer: 0,
      });
    }
    grid.push(row);
  }

  return grid;
}

export function isWalkableTile(tile: TileCell | undefined): boolean {
  if (!tile) return false;
  return tile.kind === 'floor' || tile.kind === 'turnstile';
}
