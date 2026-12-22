import assert from 'node:assert/strict';
import test from 'node:test';
import { EXHIBIT_CATALOG, EXHIBIT_MAP, LEVEL_CONFIGS } from '../src/game/catalog';
import { createMuseumMap, ENTRANCE_TILES } from '../src/game/museumMap';
import {
  computeReachableSet,
  findPath,
  getRotatedSize,
  validatePlacement,
} from '../src/game/pathfinding';
import { checkWingSynergy, evaluateGallery } from '../src/game/scoring';
import { PlacedExhibit } from '../src/game/types';

test('catalog contains all major museum categories and 20+ exhibits', () => {
  assert.ok(EXHIBIT_CATALOG.length >= 20, 'Expected at least 20 exhibits');
  const cats = new Set(EXHIBIT_CATALOG.map((e) => e.category));
  assert.ok(cats.has('painting'));
  assert.ok(cats.has('fossil'));
  assert.ok(cats.has('antiquity'));
  assert.ok(cats.has('sculpture'));
  assert.ok(cats.has('amenity'));
  assert.equal(EXHIBIT_MAP.mona_lisa.preferredWing, 'north_gallery');
  assert.equal(EXHIBIT_MAP.trex_skull.width, 2);
  assert.equal(EXHIBIT_MAP.trex_skull.height, 2);
});

test('museum map has connected path from entrance to all three wings', () => {
  const grid = createMuseumMap();
  const reachable = computeReachableSet(grid, []);

  assert.ok(reachable.has('11,2'), 'North Gallery should be reachable');
  assert.ok(reachable.has('3,8'), 'West Wing should be reachable');
  assert.ok(reachable.has('20,8'), 'East Wing should be reachable');
  assert.ok(reachable.has('11,11'), 'Grand Rotunda should be reachable');

  const path = findPath(grid, [], ENTRANCE_TILES[0], { x: 11, y: 2 });
  assert.ok(path.length > 0, 'A* path from entrance to North Gallery should exist');
});

test('placement validation blocks fountain, walls, doorways, and overlaps', () => {
  const grid = createMuseumMap();
  const existing: PlacedExhibit[] = [
    {
      uid: 't1',
      defId: 'the_thinker',
      tileX: 9,
      tileY: 11,
      width: 1,
      height: 1,
      rotation: 0,
      hasSynergy: true,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
  ];

  // Valid tile in West Wing
  assert.equal(validatePlacement(grid, existing, 'trex_skull', 2, 6, 0).valid, true);
  // Blocked: fountain tile
  assert.equal(validatePlacement(grid, existing, 'the_thinker', 11, 8, 0).valid, false);
  // Blocked: doorway archway
  assert.equal(validatePlacement(grid, existing, 'the_thinker', 7, 8, 0).valid, false);
  // Blocked: already occupied
  assert.equal(validatePlacement(grid, existing, 'the_thinker', 9, 11, 0).valid, false);
  // Valid when relocating same uid
  assert.equal(validatePlacement(grid, existing, 'the_thinker', 9, 11, 0, 't1').valid, true);
});

test('rotation swaps asymmetric dimensions accurately', () => {
  assert.deepEqual(getRotatedSize('oak_bench', 0), { width: 2, height: 1 });
  assert.deepEqual(getRotatedSize('oak_bench', 90), { width: 1, height: 2 });
  assert.deepEqual(getRotatedSize('pharaoh_sarcophagus', 0), { width: 1, height: 2 });
  assert.deepEqual(getRotatedSize('pharaoh_sarcophagus', 270), { width: 2, height: 1 });
});

test('wing synergy and 5-pillar scoring engine evaluate correctly', () => {
  const grid = createMuseumMap();
  const exhibits: PlacedExhibit[] = [
    {
      uid: 'e1',
      defId: 'mona_lisa',
      tileX: 8,
      tileY: 1,
      width: 1,
      height: 1,
      rotation: 0,
      hasSynergy: false,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
    {
      uid: 'e2',
      defId: 'trex_skull',
      tileX: 2,
      tileY: 7,
      width: 2,
      height: 2,
      rotation: 0,
      hasSynergy: false,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
    {
      uid: 'e3',
      defId: 'pharaoh_sarcophagus',
      tileX: 19,
      tileY: 7,
      width: 1,
      height: 2,
      rotation: 0,
      hasSynergy: false,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
    {
      uid: 'e4',
      defId: 'venus_de_milo',
      tileX: 14,
      tileY: 11,
      width: 1,
      height: 1,
      rotation: 0,
      hasSynergy: false,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
    {
      uid: 'e5',
      defId: 'oak_bench',
      tileX: 10,
      tileY: 11,
      width: 2,
      height: 1,
      rotation: 0,
      hasSynergy: false,
      installedAt: 0,
      timesViewed: 0,
      photoCount: 0,
      isConnected: true,
      hasBreathingRoom: true,
    },
  ];

  assert.equal(checkWingSynergy(exhibits[0], grid), true);
  assert.equal(checkWingSynergy(exhibits[1], grid), true);
  assert.equal(checkWingSynergy(exhibits[2], grid), true);
  assert.equal(checkWingSynergy(exhibits[3], grid), true);

  const score = evaluateGallery(grid, exhibits);
  assert.equal(score.synergyCount, 4);
  assert.equal(score.distinctCategories, 4);
  assert.equal(score.accessibility, 100);
  assert.ok(score.stars >= 3.5, `Expected strong star rating, got ${score.stars}`);
  assert.equal(LEVEL_CONFIGS.grand_exhibition.hasPatrols, true);
});
