import { EXHIBIT_MAP } from './catalog';
import { computeReachableSet, getViewingTiles } from './pathfinding';
import {
  ExhibitCategory,
  LevelConfig,
  MissionStep,
  PlacedExhibit,
  ScoringBreakdown,
  TileCell,
  WingId,
} from './types';

export function checkWingSynergy(exhibit: PlacedExhibit, grid: TileCell[][]): boolean {
  const def = EXHIBIT_MAP[exhibit.defId];
  if (!def.preferredWing) return false;

  const tile = grid[exhibit.tileY]?.[exhibit.tileX];
  if (!tile || !tile.wing) return false;

  // Fine Art paintings earn synergy on the North Gallery picture rail
  if (def.wallPreferred) {
    return tile.wing === 'north_gallery' && tile.isPictureRail;
  }

  // Check if any tile covered by the exhibit sits in its preferred wing
  for (let dy = 0; dy < exhibit.height; dy++) {
    for (let dx = 0; dx < exhibit.width; dx++) {
      const t = grid[exhibit.tileY + dy]?.[exhibit.tileX + dx];
      if (t?.wing === def.preferredWing) return true;
    }
  }

  return false;
}

export function evaluateGallery(
  grid: TileCell[][],
  exhibits: PlacedExhibit[],
): ScoringBreakdown {
  const reachable = computeReachableSet(grid, exhibits);

  if (exhibits.length === 0) {
    return {
      accessibility: 100,
      breathingRoom: 100,
      harmony: 0,
      variety: 0,
      amenities: 0,
      overall: 20,
      stars: 1.0,
      synergyCount: 0,
      connectedCount: 0,
      totalExhibits: 0,
      distinctCategories: 0,
      bottleneckUids: [],
      disconnectedUids: [],
    };
  }

  let connectedCount = 0;
  let synergyCount = 0;
  let artCount = 0;
  let breathingHits = 0;
  let benchCount = 0;
  let kioskCount = 0;
  let plantCount = 0;

  const categories = new Set<ExhibitCategory>();
  const bottleneckUids: string[] = [];
  const disconnectedUids: string[] = [];

  for (const ex of exhibits) {
    const def = EXHIBIT_MAP[ex.defId];
    categories.add(def.category);

    // Synergy status
    const hasSyn = checkWingSynergy(ex, grid);
    ex.hasSynergy = hasSyn;
    if (hasSyn) synergyCount++;

    // Reachability check
    const viewTiles = getViewingTiles(grid, exhibits, ex);
    const isConn = viewTiles.some((pt) => reachable.has(`${pt.x},${pt.y}`));
    ex.isConnected = isConn;
    if (isConn) connectedCount++;
    else disconnectedUids.push(ex.uid);

    // Breathing room: check distance to other exhibits
    let crowded = false;
    for (const other of exhibits) {
      if (other.uid === ex.uid) continue;
      // Don't penalize paintings placed on adjacent wall rail slots (classic salon style)
      if (def.category === 'painting' && EXHIBIT_MAP[other.defId].category === 'painting') {
        const sameRail =
          grid[ex.tileY]?.[ex.tileX]?.isPictureRail &&
          grid[other.tileY]?.[other.tileX]?.isPictureRail;
        if (sameRail) continue;
      }
      // Don't penalize tiny accent planters next to benches
      if (def.id === 'velvet_plant' || EXHIBIT_MAP[other.defId].id === 'velvet_plant') {
        continue;
      }

      const dx = Math.max(
        0,
        other.tileX - (ex.tileX + ex.width),
        ex.tileX - (other.tileX + other.width),
      );
      const dy = Math.max(
        0,
        other.tileY - (ex.tileY + ex.height),
        ex.tileY - (other.tileY + other.height),
      );
      if (dx === 0 && dy === 0) {
        crowded = true;
        break;
      }
    }

    ex.hasBreathingRoom = !crowded;
    if (!crowded) breathingHits++;
    else bottleneckUids.push(ex.uid);

    if (def.category !== 'amenity') {
      artCount++;
    } else if (def.id === 'oak_bench') {
      benchCount++;
    } else if (def.id === 'audio_kiosk') {
      kioskCount++;
    } else if (def.id === 'velvet_plant') {
      plantCount++;
    }
  }

  // Pillar 1: Corridor Accessibility (ensure each wing has reachable space)
  const wingTargets: Array<{ wing: WingId; points: Array<{ x: number; y: number }> }> = [
    { wing: 'north_gallery', points: [{ x: 11, y: 2 }, { x: 12, y: 2 }, { x: 10, y: 3 }] },
    { wing: 'west_wing', points: [{ x: 4, y: 8 }, { x: 5, y: 8 }, { x: 3, y: 10 }] },
    { wing: 'east_wing', points: [{ x: 19, y: 8 }, { x: 18, y: 8 }, { x: 20, y: 10 }] },
    { wing: 'rotunda', points: [{ x: 11, y: 12 }, { x: 12, y: 12 }, { x: 10, y: 6 }, { x: 13, y: 6 }] },
  ];
  const wingsOpen = wingTargets.filter((wt) =>
    wt.points.some((pt) => reachable.has(`${pt.x},${pt.y}`)),
  ).length;
  const wingScore = (wingsOpen / wingTargets.length) * 100;
  const exhibitConnScore = (connectedCount / exhibits.length) * 100;
  const accessibility = Math.round(exhibitConnScore * 0.65 + wingScore * 0.35);

  // Pillar 2: Breathing Room
  const breathingRoom = Math.round((breathingHits / exhibits.length) * 100);

  // Pillar 3: Thematic Wing Harmony
  const artTotal = Math.max(1, artCount);
  const harmonyRatio = Math.min(1, synergyCount / artTotal);
  const harmony = Math.round(
    artCount === 0 ? 0 : Math.min(100, harmonyRatio * 100 + Math.min(20, synergyCount * 5)),
  );

  // Pillar 4: Category Variety (out of 5 categories, 4 art categories ideal)
  const nonAmenityCats = [...categories].filter((c) => c !== 'amenity').length;
  const varietyBase = (nonAmenityCats / 4) * 75;
  const countBonus = Math.min(25, (exhibits.length / 8) * 25);
  const variety = Math.round(Math.min(100, varietyBase + countBonus));

  // Pillar 5: Amenities (benches, kiosks, plants)
  const amenities = Math.round(
    Math.min(100, benchCount * 42 + kioskCount * 35 + plantCount * 16),
  );

  // Overall weighted score
  const overall = Math.round(
    accessibility * 0.25 +
      breathingRoom * 0.18 +
      harmony * 0.22 +
      variety * 0.22 +
      amenities * 0.13,
  );

  // Convert 0..100 score to 1.0..5.0 star rating rounded to nearest 0.1
  const rawStars = 1 + (overall / 100) * 4;
  const stars = Math.round(Math.max(1, Math.min(5, rawStars)) * 10) / 10;

  return {
    accessibility,
    breathingRoom,
    harmony,
    variety,
    amenities,
    overall,
    stars,
    synergyCount,
    connectedCount,
    totalExhibits: exhibits.length,
    distinctCategories: nonAmenityCats,
    bottleneckUids,
    disconnectedUids,
  };
}

export function buildMissions(
  level: LevelConfig,
  exhibits: PlacedExhibit[],
  scoring: ScoringBreakdown,
  visitorsServed: number,
  hasMovedCurator: boolean,
): MissionStep[] {
  if (level.id === 'training') {
    const paintingsOnRail = exhibits.filter(
      (e) => EXHIBIT_MAP[e.defId].category === 'painting' && e.hasSynergy,
    ).length;
    const sculptures = exhibits.filter(
      (e) => EXHIBIT_MAP[e.defId].category === 'sculpture',
    ).length;
    const benches = exhibits.filter((e) => e.defId === 'oak_bench').length;

    return [
      {
        id: 'move',
        label: 'Walk the museum halls (WASD / Arrows)',
        completed: hasMovedCurator,
      },
      {
        id: 'rail',
        label: 'Hang 2 paintings on North Gallery rail',
        completed: paintingsOnRail >= 2,
        current: Math.min(2, paintingsOnRail),
        target: 2,
      },
      {
        id: 'sculpture',
        label: 'Install a classical sculpture in Rotunda',
        completed: sculptures >= 1,
        current: Math.min(1, sculptures),
        target: 1,
      },
      {
        id: 'bench',
        label: 'Place a Gallery Oak Bench for guests',
        completed: benches >= 1,
        current: Math.min(1, benches),
        target: 1,
      },
      {
        id: 'guests',
        label: `Welcome ${level.targetVisitors} visitors`,
        completed: visitorsServed >= (level.targetVisitors ?? 8),
        current: Math.min(level.targetVisitors ?? 8, visitorsServed),
        target: level.targetVisitors ?? 8,
      },
      {
        id: 'stars',
        label: `Reach ${level.targetRating?.toFixed(1)} star prestige`,
        completed: scoring.stars >= (level.targetRating ?? 3.5),
      },
    ];
  }

  if (level.id === 'grand_exhibition') {
    return [
      {
        id: 'exhibits',
        label: `Display ${level.targetExhibits} exhibits`,
        completed: exhibits.length >= (level.targetExhibits ?? 8),
        current: Math.min(level.targetExhibits ?? 8, exhibits.length),
        target: level.targetExhibits ?? 8,
      },
      {
        id: 'wings',
        label: 'Achieve 3+ wing synergy matches',
        completed: scoring.synergyCount >= 3,
        current: Math.min(3, scoring.synergyCount),
        target: 3,
      },
      {
        id: 'guests',
        label: `Welcome ${level.targetVisitors} gala visitors`,
        completed: visitorsServed >= (level.targetVisitors ?? 15),
        current: Math.min(level.targetVisitors ?? 15, visitorsServed),
        target: level.targetVisitors ?? 15,
      },
      {
        id: 'stars',
        label: `Reach ${level.targetRating?.toFixed(1)} star prestige`,
        completed: scoring.stars >= (level.targetRating ?? 4.0),
      },
    ];
  }

  // Freeplay goals (gentle inspiration, never ends game)
  return [
    {
      id: 'all_cats',
      label: 'Feature all 4 exhibit categories',
      completed: scoring.distinctCategories >= 4,
      current: scoring.distinctCategories,
      target: 4,
    },
    {
      id: 'synergy_master',
      label: 'Achieve 6 thematic wing synergies',
      completed: scoring.synergyCount >= 6,
      current: Math.min(6, scoring.synergyCount),
      target: 6,
    },
    {
      id: 'five_stars',
      label: 'Attain 5.0 star museum mastery',
      completed: scoring.stars >= 5.0,
    },
  ];
}
