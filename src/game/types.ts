export type GameMode = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type LevelId = 'training' | 'grand_exhibition' | 'freeplay';

export type WingId = 'north_gallery' | 'west_wing' | 'east_wing' | 'rotunda' | 'foyer';

export type ExhibitCategory =
  | 'painting'
  | 'fossil'
  | 'antiquity'
  | 'sculpture'
  | 'amenity';

export type ExhibitVisualId =
  | 'mona_lisa'
  | 'starry_night'
  | 'the_scream'
  | 'pearl_earring'
  | 'great_wave'
  | 'sunflowers'
  | 'trex_skull'
  | 'mosquito_amber'
  | 'mammoth_tusk'
  | 'trilobite'
  | 'raptor_claw'
  | 'pharaoh_sarcophagus'
  | 'rosetta_stone'
  | 'ming_vase'
  | 'greek_amphora'
  | 'terracotta_sentinel'
  | 'the_thinker'
  | 'venus_de_milo'
  | 'winged_victory'
  | 'bust_of_caesar'
  | 'oak_bench'
  | 'audio_kiosk'
  | 'velvet_plant';

export interface ExhibitDef {
  id: ExhibitVisualId;
  name: string;
  subtitle: string;
  category: ExhibitCategory;
  cost: number;
  width: number;
  height: number;
  prestige: number;
  appeal: number;
  preferredWing: WingId | null;
  wallPreferred?: boolean;
  canRotate?: boolean;
  staminaRestore?: number;
  accentColor: string;
  description: string;
  era: string;
  ticketBonus: number;
}

export interface PlacedExhibit {
  uid: string;
  defId: ExhibitVisualId;
  tileX: number;
  tileY: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  hasSynergy: boolean;
  installedAt: number;
  timesViewed: number;
  photoCount: number;
  isConnected: boolean;
  hasBreathingRoom: boolean;
}

export type TileKind = 'void' | 'wall' | 'floor' | 'fountain' | 'turnstile';

export interface TileCell {
  x: number;
  y: number;
  kind: TileKind;
  wing: WingId | null;
  isPictureRail: boolean;
  isCarpet: boolean;
  isDoorway: boolean;
  wetTimer: number;
}

export type VisitorPersona =
  | 'art_lover'
  | 'historian'
  | 'dino_kid'
  | 'tourist'
  | 'vip_critic';

export type VisitorState =
  | 'entering'
  | 'walking_to_exhibit'
  | 'viewing'
  | 'seeking_bench'
  | 'resting'
  | 'exiting';

export interface Visitor {
  id: string;
  name: string;
  persona: VisitorPersona;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  walkPhase: number;
  state: VisitorState;
  stamina: number;
  maxStamina: number;
  satisfaction: number;
  targetExhibitUid: string | null;
  path: Array<{ x: number; y: number }>;
  stateTimer: number;
  visitedUids: string[];
  desiredVisits: number;
  coatColor: string;
  hatColor: string;
  skinColor: string;
  emote: string | null;
  emoteTimer: number;
  flashTimer: number;
  paidTicket: boolean;
  seatIndex: number;
}

export type PatrolRole = 'janitor' | 'guard';

export interface PatrolAgent {
  id: string;
  role: PatrolRole;
  x: number;
  y: number;
  facing: number;
  walkPhase: number;
  waypoints: Array<{ x: number; y: number }>;
  waypointIndex: number;
  speed: number;
  pauseTimer: number;
  waxCooldown: number;
}

export interface Curator {
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  walkPhase: number;
  isMoving: boolean;
  stepTimer: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'sparkle' | 'dust' | 'water' | 'flash' | 'coin' | 'heart' | 'star';
  text?: string;
}

export interface MissionStep {
  id: string;
  label: string;
  completed: boolean;
  current?: number;
  target?: number;
}

export interface ScoringBreakdown {
  accessibility: number;
  breathingRoom: number;
  harmony: number;
  variety: number;
  amenities: number;
  overall: number;
  stars: number;
  synergyCount: number;
  connectedCount: number;
  totalExhibits: number;
  distinctCategories: number;
  bottleneckUids: string[];
  disconnectedUids: string[];
}

export interface LevelConfig {
  id: LevelId;
  name: string;
  subtitle: string;
  startingFunds: number;
  timeLimitSeconds: number | null;
  targetVisitors: number | null;
  targetRating: number | null;
  targetExhibits: number | null;
  hasPatrols: boolean;
  baseTicketPrice: number;
  spawnIntervalSec: number;
  maxConcurrentVisitors: number;
  unlimitedFunds: boolean;
  description: string;
  initialExhibits: Array<{
    defId: ExhibitVisualId;
    tileX: number;
    tileY: number;
    rotation?: 0 | 90 | 180 | 270;
  }>;
}

export interface SavedProgress {
  bestScores: Partial<Record<LevelId, number>>;
  bestStars: Partial<Record<LevelId, number>>;
  completedLevels: LevelId[];
  muted: boolean;
}

export interface HudSnapshot {
  mode: GameMode;
  levelId: LevelId;
  levelName: string;
  funds: number;
  unlimitedFunds: boolean;
  totalEarned: number;
  visitorsServed: number;
  activeVisitors: number;
  targetVisitors: number | null;
  timeRemaining: number | null;
  elapsedTime: number;
  speed: 1 | 2;
  showGrid: boolean;
  muted: boolean;
  scoring: ScoringBreakdown;
  missions: MissionStep[];
  selectedCatalogId: ExhibitVisualId | null;
  relocatingUid: string | null;
  placementRotation: 0 | 90 | 180 | 270;
  inspectedExhibit: PlacedExhibit | null;
  placementValid: boolean;
  placementReason: string | null;
  statusBanner: string | null;
  patrolAlert: string | null;
  vipVisited: boolean;
  recentPhotos: number;
  bestScore: number;
  bestStars: number;
  failReason: string | null;
  finalScore: number;
}
