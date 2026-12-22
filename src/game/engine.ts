import { museumAudio } from './audio';
import { EXHIBIT_MAP, LEVEL_CONFIGS } from './catalog';
import {
  CURATOR_SPAWN,
  createMuseumMap,
  ENTRANCE_TILES,
  FOUNTAIN_ORIGIN,
  isWalkableTile,
  MAP_COLS,
  MAP_ROWS,
  TILE_SIZE,
} from './museumMap';
import {
  buildBlockedSet,
  findPath,
  getRotatedSize,
  getViewingTiles,
  tileOccupiedByExhibit,
  validatePlacement,
} from './pathfinding';
import { renderMuseum, ViewportTransform } from './renderer';
import { buildMissions, checkWingSynergy, evaluateGallery } from './scoring';
import {
  Curator,
  ExhibitVisualId,
  GameMode,
  HudSnapshot,
  LevelId,
  Particle,
  PatrolAgent,
  PlacedExhibit,
  SavedProgress,
  ScoringBreakdown,
  TileCell,
  Visitor,
  VisitorPersona,
} from './types';

const STORAGE_KEY = 'curators_gallery_progress_v1';

const VISITOR_NAMES = [
  'Clara', 'Julian', 'Mateo', 'Mei', 'Arthur', 'Nadia', 'Leo', 'Sofia',
  'Oliver', 'Priya', 'Theo', 'Elena', 'Marcus', 'Hana', 'Felix', 'Amara',
];

const PERSONA_PALETTE: Record<
  VisitorPersona,
  { coats: string[]; hats: string[] }
> = {
  art_lover: { coats: ['#7f1d1d', '#4c1d95', '#1e3a8a'], hats: ['#1c1917', '#7f1d1d'] },
  historian: { coats: ['#713f12', '#57534e', '#44403c'], hats: ['#57534e', '#3f3f46'] },
  dino_kid: { coats: ['#15803d', '#ca8a04', '#0369a1'], hats: ['#f59e0b', '#16a34a'] },
  tourist: { coats: ['#0284c7', '#db2777', '#0d9488'], hats: ['#fde68a', '#f5f5f4'] },
  vip_critic: { coats: ['#18181b', '#27272a'], hats: ['#d4af37'] },
};

const SKIN_TONES = ['#f1c27d', '#e0ac69', '#c68642', '#ffdbac', '#8d5524'];

function loadProgress(): SavedProgress {
  if (typeof window === 'undefined') {
    return { bestScores: {}, bestStars: {}, completedLevels: [], muted: false };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScores: {}, bestStars: {}, completedLevels: [], muted: false };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      bestScores: parsed.bestScores ?? {},
      bestStars: parsed.bestStars ?? {},
      completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { bestScores: {}, bestStars: {}, completedLevels: [], muted: false };
  }
}

function saveProgress(progress: SavedProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export class MuseumEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private viewport: ViewportTransform = { offsetX: 0, offsetY: 0, scale: 1 };

  private mode: GameMode = 'TITLE';
  private levelId: LevelId = 'training';
  private grid: TileCell[][] = createMuseumMap();
  private exhibits: PlacedExhibit[] = [];
  private visitors: Visitor[] = [];
  private patrols: PatrolAgent[] = [];
  private particles: Particle[] = [];
  private curator: Curator = {
    x: CURATOR_SPAWN.x,
    y: CURATOR_SPAWN.y,
    facingX: 0,
    facingY: -1,
    walkPhase: 0,
    isMoving: false,
    stepTimer: 0,
  };

  private keys = new Set<string>();
  private hoverTile: { x: number; y: number } | null = null;
  private selectedCatalogId: ExhibitVisualId | null = null;
  private relocatingUid: string | null = null;
  private placementRotation: 0 | 90 | 180 | 270 = 0;
  private inspectedUid: string | null = null;

  private funds = 4800;
  private totalEarned = 0;
  private visitorsServed = 0;
  private spawnTimer = 1.6;
  private vipTimer = 26;
  private vipVisited = false;
  private recentPhotos = 0;
  private time = 0;
  private elapsedTime = 0;
  private timeRemaining: number | null = null;
  private speed: 1 | 2 = 1;
  private showGrid = false;
  private hasMovedCurator = false;
  private failReason: string | null = null;
  private finalScore = 0;

  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private patrolAlert: string | null = null;
  private patrolAlertTimer = 0;

  private uidSeq = 1;
  private progress: SavedProgress = loadProgress();
  private scoring: ScoringBreakdown = evaluateGallery(this.grid, this.exhibits);

  constructor(onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    museumAudio.setMuted(this.progress.muted);
    this.setupLevel('training', 'TITLE');
  }

  public attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.handleResize();
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
    this.emitHud();
  }

  public detachCanvas(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas = null;
    this.ctx = null;
  }

  public handleResize(): void {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public startLevel(levelId: LevelId): void {
    museumAudio.unlock();
    this.setupLevel(levelId, 'PLAYING');
    this.showBanner(`Welcome to ${LEVEL_CONFIGS[levelId].name}`);
    this.emitHud();
  }

  public returnToTitle(): void {
    this.setupLevel(this.levelId, 'TITLE');
    this.emitHud();
  }

  public restartLevel(): void {
    museumAudio.unlock();
    this.setupLevel(this.levelId, 'PLAYING');
    this.emitHud();
  }

  private setupLevel(levelId: LevelId, targetMode: GameMode): void {
    const cfg = LEVEL_CONFIGS[levelId];
    this.levelId = levelId;
    this.mode = targetMode;
    this.grid = createMuseumMap();
    this.exhibits = [];
    this.visitors = [];
    this.particles = [];
    this.patrols = [];
    this.curator = {
      x: CURATOR_SPAWN.x,
      y: CURATOR_SPAWN.y,
      facingX: 0,
      facingY: -1,
      walkPhase: 0,
      isMoving: false,
      stepTimer: 0,
    };

    this.keys.clear();
    this.selectedCatalogId = null;
    this.relocatingUid = null;
    this.placementRotation = 0;
    this.inspectedUid = null;

    this.funds = cfg.startingFunds;
    this.totalEarned = 0;
    this.visitorsServed = 0;
    this.spawnTimer = targetMode === 'TITLE' ? 0.5 : 1.4;
    this.vipTimer = 24;
    this.vipVisited = false;
    this.recentPhotos = 0;
    this.elapsedTime = 0;
    this.timeRemaining = cfg.timeLimitSeconds;
    this.speed = 1;
    this.hasMovedCurator = false;
    this.failReason = null;
    this.finalScore = 0;
    this.statusBanner = null;
    this.statusBannerTimer = 0;
    this.patrolAlert = null;
    this.patrolAlertTimer = 0;

    // Seed initial museum exhibits
    for (const seed of cfg.initialExhibits) {
      const rot = seed.rotation ?? 0;
      const { width, height } = getRotatedSize(seed.defId, rot);
      const ex: PlacedExhibit = {
        uid: `ex_${this.uidSeq++}`,
        defId: seed.defId,
        tileX: seed.tileX,
        tileY: seed.tileY,
        width,
        height,
        rotation: rot,
        hasSynergy: false,
        installedAt: 0,
        timesViewed: 0,
        photoCount: 0,
        isConnected: true,
        hasBreathingRoom: true,
      };
      ex.hasSynergy = checkWingSynergy(ex, this.grid);
      this.exhibits.push(ex);
    }

    // Spawn patrols for Grand Exhibition and Freeplay
    if (cfg.hasPatrols) {
      this.patrols.push({
        id: 'patrol_janitor',
        role: 'janitor',
        x: 9.5,
        y: 6.5,
        facing: 0,
        walkPhase: 0,
        waypoints: [
          { x: 9.5, y: 6.5 },
          { x: 14.5, y: 6.5 },
          { x: 14.5, y: 11.2 },
          { x: 9.5, y: 11.2 },
        ],
        waypointIndex: 1,
        speed: 1.45,
        pauseTimer: 0,
        waxCooldown: 0.4,
      });

      this.patrols.push({
        id: 'patrol_guard',
        role: 'guard',
        x: 4.5,
        y: 8.5,
        facing: 0,
        walkPhase: 0,
        waypoints: [
          { x: 4.5, y: 8.5 },
          { x: 11.5, y: 8.5 }, // will stop cleanly east/west of fountain
          { x: 9.5, y: 10.5 },
          { x: 14.5, y: 10.5 },
          { x: 19.5, y: 8.5 },
          { x: 14.5, y: 6.5 },
          { x: 11.5, y: 2.5 },
          { x: 9.5, y: 6.5 },
        ],
        waypointIndex: 2,
        speed: 1.7,
        pauseTimer: 0,
        waxCooldown: 0,
      });
      // Clean waypoint loop avoiding fountain at 11..12, 8..9
      this.patrols[1].waypoints = [
        { x: 4.5, y: 8.5 },
        { x: 9.5, y: 8.5 },
        { x: 9.5, y: 6.5 },
        { x: 11.5, y: 2.5 },
        { x: 14.5, y: 6.5 },
        { x: 14.5, y: 8.5 },
        { x: 19.5, y: 8.5 },
        { x: 14.5, y: 10.5 },
        { x: 9.5, y: 10.5 },
      ];
      this.patrols[1].waypointIndex = 1;
    }

    // Seed a couple lively background visitors on the title screen
    if (targetMode === 'TITLE') {
      this.spawnVisitor('art_lover', 9.5, 2.6);
      this.spawnVisitor('tourist', 13.5, 6.8);
      this.spawnVisitor('historian', 11.5, 11.5);
    }

    this.scoring = evaluateGallery(this.grid, this.exhibits);
  }

  public togglePause(): void {
    if (this.mode === 'PLAYING') {
      this.mode = 'PAUSED';
      this.keys.clear();
      this.emitHud();
    } else if (this.mode === 'PAUSED') {
      this.mode = 'PLAYING';
      this.emitHud();
    }
  }

  public toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : 1;
    this.emitHud();
  }

  public toggleGrid(): void {
    this.showGrid = !this.showGrid;
    this.emitHud();
  }

  public toggleMute(): void {
    const muted = museumAudio.toggleMute();
    this.progress.muted = muted;
    saveProgress(this.progress);
    this.emitHud();
  }

  public selectCatalogExhibit(defId: ExhibitVisualId | null): void {
    museumAudio.unlock();
    this.selectedCatalogId = defId;
    this.relocatingUid = null;
    this.placementRotation = 0;
    this.inspectedUid = null;
    if (defId && !this.hoverTile) {
      this.hoverTile = {
        x: Math.max(1, Math.min(MAP_COLS - 2, Math.floor(this.curator.x))),
        y: Math.max(1, Math.min(MAP_ROWS - 2, Math.floor(this.curator.y))),
      };
    }
    this.emitHud();
  }

  public rotatePlacement(): void {
    if (!this.selectedCatalogId) return;
    const def = EXHIBIT_MAP[this.selectedCatalogId];
    if (def.canRotate === false) return;
    this.placementRotation = (((this.placementRotation + 90) % 360) as 0 | 90 | 180 | 270);
    museumAudio.playRotate();
    this.emitHud();
  }

  public cancelPlacement(): void {
    this.selectedCatalogId = null;
    this.relocatingUid = null;
    this.emitHud();
  }

  public inspectExhibit(uid: string | null): void {
    this.inspectedUid = uid;
    this.emitHud();
  }

  public startRelocate(uid: string): void {
    const ex = this.exhibits.find((e) => e.uid === uid);
    if (!ex) return;
    this.selectedCatalogId = ex.defId;
    this.relocatingUid = uid;
    this.placementRotation = ex.rotation;
    this.inspectedUid = null;
    this.hoverTile = { x: ex.tileX, y: ex.tileY };
    this.emitHud();
  }

  public sellExhibit(uid: string): void {
    const idx = this.exhibits.findIndex((e) => e.uid === uid);
    if (idx === -1) return;
    const ex = this.exhibits[idx];
    const def = EXHIBIT_MAP[ex.defId];
    const refund = Math.round(def.cost * 0.75);
    this.exhibits.splice(idx, 1);
    if (!LEVEL_CONFIGS[this.levelId].unlimitedFunds) {
      this.funds += refund;
    }
    this.inspectedUid = null;
    this.relocatingUid = null;
    this.scoring = evaluateGallery(this.grid, this.exhibits);
    museumAudio.playSell();
    this.spawnTextParticle(
      (ex.tileX + ex.width * 0.5) * TILE_SIZE,
      ex.tileY * TILE_SIZE,
      `+$${refund}`,
      '#fde047',
    );
    this.showBanner(`Sold ${def.name} for $${refund}`);
    this.emitHud();
  }

  public handleKeyDown(key: string): void {
    const lower = key.toLowerCase();
    this.keys.add(lower);

    if (this.mode !== 'PLAYING' && this.mode !== 'PAUSED') return;

    if (lower === 'm') {
      this.toggleMute();
      return;
    }
    if (lower === 'g') {
      this.toggleGrid();
      return;
    }
    if (lower === 'r' && this.selectedCatalogId) {
      this.rotatePlacement();
      return;
    }
    if ((lower === ' ' || lower === 'enter') && this.selectedCatalogId && this.hoverTile) {
      this.tryPlaceAt(this.hoverTile.x, this.hoverTile.y);
      return;
    }
    if (lower === 'escape') {
      if (this.selectedCatalogId) {
        this.cancelPlacement();
      } else if (this.inspectedUid) {
        this.inspectExhibit(null);
      } else {
        this.togglePause();
      }
    }
  }

  public handleKeyUp(key: string): void {
    this.keys.delete(key.toLowerCase());
  }

  public clearKeys(): void {
    this.keys.clear();
  }

  public handlePointerMove(clientX: number, clientY: number): void {
    const tile = this.screenToTile(clientX, clientY);
    if (tile) {
      this.hoverTile = tile;
    } else {
      this.hoverTile = null;
    }
  }

  public handleCanvasClick(
    clientX: number,
    clientY: number,
    shiftKey: boolean,
    isRightClick: boolean,
  ): void {
    museumAudio.unlock();
    if (this.mode !== 'PLAYING') return;

    const tile = this.screenToTile(clientX, clientY);
    if (!tile) return;

    // Right-click or cancel placement
    if (isRightClick) {
      if (this.selectedCatalogId) {
        this.cancelPlacement();
        return;
      }
      const existing = tileOccupiedByExhibit(tile.x, tile.y, this.exhibits);
      if (existing) {
        this.inspectExhibit(existing.uid);
        return;
      }
      this.inspectExhibit(null);
      return;
    }

    // Active placement mode
    if (this.selectedCatalogId) {
      this.tryPlaceAt(tile.x, tile.y);
      return;
    }

    // Shift + Click on existing exhibit immediately starts relocation
    const existing = tileOccupiedByExhibit(tile.x, tile.y, this.exhibits);
    if (existing) {
      if (shiftKey) {
        this.startRelocate(existing.uid);
      } else {
        this.inspectExhibit(existing.uid);
      }
      return;
    }

    this.inspectExhibit(null);
  }

  private screenToTile(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const wx = (lx - this.viewport.offsetX) / this.viewport.scale;
    const wy = (ly - this.viewport.offsetY) / this.viewport.scale;
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_COLS || ty >= MAP_ROWS) return null;
    return { x: tx, y: ty };
  }

  private tryPlaceAt(tileX: number, tileY: number): void {
    if (!this.selectedCatalogId) return;
    const def = EXHIBIT_MAP[this.selectedCatalogId];
    const check = validatePlacement(
      this.grid,
      this.exhibits,
      this.selectedCatalogId,
      tileX,
      tileY,
      this.placementRotation,
      this.relocatingUid,
    );

    if (!check.valid) {
      museumAudio.playError();
      this.showBanner(check.reason ?? 'Cannot place here');
      return;
    }

    const cfg = LEVEL_CONFIGS[this.levelId];
    if (!this.relocatingUid && !cfg.unlimitedFunds && this.funds < def.cost) {
      museumAudio.playError();
      this.showBanner(`Insufficient funds — need $${def.cost.toLocaleString()}`);
      return;
    }

    const { width, height } = getRotatedSize(this.selectedCatalogId, this.placementRotation);

    if (this.relocatingUid) {
      const existing = this.exhibits.find((e) => e.uid === this.relocatingUid);
      if (existing) {
        existing.tileX = tileX;
        existing.tileY = tileY;
        existing.width = width;
        existing.height = height;
        existing.rotation = this.placementRotation;
        existing.hasSynergy = checkWingSynergy(existing, this.grid);
        this.spawnBurst(
          (tileX + width * 0.5) * TILE_SIZE,
          (tileY + height * 0.5) * TILE_SIZE,
          existing.hasSynergy ? '#facc15' : '#e7e5e4',
          existing.hasSynergy ? 14 : 8,
        );
        museumAudio.playPlace(existing.hasSynergy);
        this.showBanner(
          existing.hasSynergy
            ? `Relocated ${def.name} · +20% Harmony Synergy!`
            : `Relocated ${def.name}`,
        );
      }
      this.relocatingUid = null;
      this.selectedCatalogId = null;
    } else {
      if (!cfg.unlimitedFunds) {
        this.funds -= def.cost;
      }
      const ex: PlacedExhibit = {
        uid: `ex_${this.uidSeq++}`,
        defId: def.id,
        tileX,
        tileY,
        width,
        height,
        rotation: this.placementRotation,
        hasSynergy: false,
        installedAt: this.elapsedTime,
        timesViewed: 0,
        photoCount: 0,
        isConnected: true,
        hasBreathingRoom: true,
      };
      ex.hasSynergy = checkWingSynergy(ex, this.grid);
      this.exhibits.push(ex);

      this.spawnBurst(
        (tileX + width * 0.5) * TILE_SIZE,
        (tileY + height * 0.5) * TILE_SIZE,
        ex.hasSynergy ? '#facc15' : '#6ee7b7',
        ex.hasSynergy ? 16 : 9,
      );
      if (ex.hasSynergy) {
        this.spawnTextParticle(
          (tileX + width * 0.5) * TILE_SIZE,
          tileY * TILE_SIZE - 8,
          '+20% HARMONY',
          '#fde047',
        );
      }
      museumAudio.playPlace(ex.hasSynergy);
      this.showBanner(
        ex.hasSynergy
          ? `Installed ${def.name} · Wing Synergy Active!`
          : `Installed ${def.name}`,
      );

      // Keep tool armed only for affordable amenities like benches/plants, otherwise clear
      if (def.category !== 'amenity' || (!cfg.unlimitedFunds && this.funds < def.cost)) {
        this.selectedCatalogId = null;
      }
    }

    this.scoring = evaluateGallery(this.grid, this.exhibits);
    // Reroute any walking visitors so new obstacles don't cause clipping
    for (const v of this.visitors) {
      if (v.state === 'walking_to_exhibit' || v.state === 'exiting' || v.state === 'seeking_bench') {
        v.path = [];
      }
    }
    this.emitHud();
  }

  private showBanner(msg: string): void {
    this.statusBanner = msg;
    this.statusBannerTimer = 3.2;
  }

  private loop = (ts: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.time += rawDt;

    if (this.mode === 'PLAYING' || this.mode === 'TITLE') {
      const simDt = rawDt * (this.mode === 'PLAYING' ? this.speed : 1);
      this.updateSimulation(simDt);
    }

    this.render();

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.14) {
      this.hudEmitTimer = 0;
      if (this.mode === 'PLAYING') {
        this.emitHud();
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateSimulation(dt: number): void {
    // Decay wet tiles
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        if (this.grid[y][x].wetTimer > 0) {
          this.grid[y][x].wetTimer = Math.max(0, this.grid[y][x].wetTimer - dt);
        }
      }
    }

    // Ambient fountain droplets
    if (Math.random() < dt * 10) {
      const fx = (FOUNTAIN_ORIGIN.x + 1) * TILE_SIZE;
      const fy = (FOUNTAIN_ORIGIN.y + 1) * TILE_SIZE;
      const ang = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 18;
      this.particles.push({
        x: fx,
        y: fy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        life: 0.45,
        maxLife: 0.45,
        size: 2.2,
        color: '#e0f2fe',
        kind: 'water',
      });
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'water') pt.vy += 38 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }
    if (this.patrolAlertTimer > 0) {
      this.patrolAlertTimer -= dt;
      if (this.patrolAlertTimer <= 0) this.patrolAlert = null;
    }

    if (this.mode === 'PLAYING') {
      this.elapsedTime += dt;
      this.updateCurator(dt);

      const cfg = LEVEL_CONFIGS[this.levelId];
      if (this.timeRemaining !== null) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining <= 0) {
          this.failReason = `Closing bell sounded! Welcomed ${this.visitorsServed}/${cfg.targetVisitors ?? 0} visitors (${this.scoring.stars.toFixed(1)}★ rating).`;
          this.finalScore = this.computeFinalScore();
          this.mode = 'GAME_OVER';
          museumAudio.playGameOver();
          this.emitHud();
          return;
        }
      }

      // Check victory conditions (non-sandbox)
      if (cfg.targetVisitors !== null && cfg.targetRating !== null) {
        const exhibitsOk = cfg.targetExhibits === null || this.exhibits.length >= cfg.targetExhibits;
        const visitorsOk = this.visitorsServed >= cfg.targetVisitors;
        const ratingOk = this.scoring.stars >= cfg.targetRating;
        if (exhibitsOk && visitorsOk && ratingOk) {
          this.finalScore = this.computeFinalScore();
          this.recordVictory();
          this.mode = 'VICTORY';
          museumAudio.playVictory();
          this.emitHud();
          return;
        }
      }

      // Visitor spawning
      this.spawnTimer -= dt;
      const ratingFactor = 0.72 + (this.scoring.stars / 5) * 0.55;
      if (
        this.spawnTimer <= 0 &&
        this.visitors.length < cfg.maxConcurrentVisitors &&
        this.exhibits.length > 0
      ) {
        this.spawnVisitor();
        this.spawnTimer = Math.max(1.8, cfg.spawnIntervalSec / ratingFactor);
      }

      // Periodic VIP Art Critic arrival
      this.vipTimer -= dt;
      if (this.vipTimer <= 0 && this.exhibits.length >= 2) {
        const hasVip = this.visitors.some((v) => v.persona === 'vip_critic');
        if (!hasVip) {
          this.spawnVisitor('vip_critic');
          this.showBanner('VIP Art Critic has entered the museum!');
        }
        this.vipTimer = 38;
      }
    }

    this.updatePatrols(dt);
    this.updateVisitors(dt);
  }

  private updateCurator(dt: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.curator.facingX = dx;
      this.curator.facingY = dy;
      this.curator.isMoving = true;
      this.curator.walkPhase += dt * 1.4;
      this.hasMovedCurator = true;

      const curTile = this.grid[Math.floor(this.curator.y)]?.[Math.floor(this.curator.x)];
      const speedMult = curTile && curTile.wetTimer > 0 ? 0.68 : 1;
      const moveSpeed = 4.2 * speedMult;

      const nextX = this.curator.x + dx * moveSpeed * dt;
      const nextY = this.curator.y + dy * moveSpeed * dt;

      const blocked = buildBlockedSet(this.grid, this.exhibits);

      if (this.canEntityStand(nextX, this.curator.y, blocked)) {
        this.curator.x = nextX;
      }
      if (this.canEntityStand(this.curator.x, nextY, blocked)) {
        this.curator.y = nextY;
      }

      // Soft footstep audio
      this.curator.stepTimer -= dt;
      if (this.curator.stepTimer <= 0) {
        museumAudio.playStep();
        this.curator.stepTimer = 0.28;
      }

      // Keyboard-friendly placement cursor follows curator when moving
      if (this.selectedCatalogId) {
        const aheadX = Math.max(1, Math.min(MAP_COLS - 2, Math.floor(this.curator.x + dx * 0.9)));
        const aheadY = Math.max(1, Math.min(MAP_ROWS - 2, Math.floor(this.curator.y + dy * 0.9)));
        this.hoverTile = { x: aheadX, y: aheadY };
      }
    } else {
      this.curator.isMoving = false;
    }
  }

  private canEntityStand(x: number, y: number, blocked: Set<string>): boolean {
    const r = 0.24;
    const corners = [
      { x: x - r, y: y - r },
      { x: x + r, y: y - r },
      { x: x - r, y: y + r },
      { x: x + r, y: y + r },
    ];
    for (const c of corners) {
      const tx = Math.floor(c.x);
      const ty = Math.floor(c.y);
      const tile = this.grid[ty]?.[tx];
      if (!isWalkableTile(tile)) return false;
      if (blocked.has(`${tx},${ty}`)) return false;
    }
    return true;
  }

  private updatePatrols(dt: number): void {
    for (const p of this.patrols) {
      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        continue;
      }
      const target = p.waypoints[p.waypointIndex];
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.14) {
        p.waypointIndex = (p.waypointIndex + 1) % p.waypoints.length;
        p.pauseTimer = 0.45;
        continue;
      }

      const nx = dx / dist;
      const ny = dy / dist;
      p.facing = Math.atan2(ny, nx);
      p.x += nx * p.speed * dt;
      p.y += ny * p.speed * dt;
      p.walkPhase += dt * 1.1;

      if (p.role === 'janitor') {
        p.waxCooldown -= dt;
        if (p.waxCooldown <= 0) {
          const tx = Math.floor(p.x);
          const ty = Math.floor(p.y);
          const tile = this.grid[ty]?.[tx];
          if (tile && tile.kind === 'floor') {
            tile.wetTimer = 5.5;
          }
          p.waxCooldown = 0.55;
        }
      }

      // Friendly nudge alert when curator crosses very close to active patrol
      if (this.mode === 'PLAYING') {
        const cDist = Math.hypot(this.curator.x - p.x, this.curator.y - p.y);
        if (cDist < 0.72) {
          this.patrolAlert =
            p.role === 'janitor'
              ? 'Mind the freshly waxed floor!'
              : 'Security patrol passing through.';
          this.patrolAlertTimer = 1.6;
        }
      }
    }
  }

  private spawnVisitor(
    forcedPersona?: VisitorPersona,
    spawnX?: number,
    spawnY?: number,
  ): void {
    const personas: VisitorPersona[] = [
      'art_lover',
      'art_lover',
      'historian',
      'historian',
      'dino_kid',
      'tourist',
      'tourist',
    ];
    const persona =
      forcedPersona ?? personas[Math.floor(Math.random() * personas.length)];
    const pal = PERSONA_PALETTE[persona];
    const coatColor = pal.coats[Math.floor(Math.random() * pal.coats.length)];
    const hatColor = pal.hats[Math.floor(Math.random() * pal.hats.length)];
    const skinColor = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
    const name = VISITOR_NAMES[Math.floor(Math.random() * VISITOR_NAMES.length)];

    const entrance = ENTRANCE_TILES[Math.floor(Math.random() * ENTRANCE_TILES.length)];
    const x = spawnX ?? entrance.x + 0.5;
    const y = spawnY ?? entrance.y + 0.2;

    const v: Visitor = {
      id: `vis_${this.uidSeq++}`,
      name,
      persona,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2,
      walkPhase: Math.random() * 6,
      state: 'entering',
      stamina: 85 + Math.random() * 15,
      maxStamina: 100,
      satisfaction: 68,
      targetExhibitUid: null,
      path: [],
      stateTimer: 0.4,
      visitedUids: [],
      desiredVisits: Math.max(
        1,
        Math.min(4, this.exhibits.filter((e) => EXHIBIT_MAP[e.defId].category !== 'amenity').length || 1),
      ),
      coatColor,
      hatColor,
      skinColor,
      emote: persona === 'vip_critic' ? '⭐' : null,
      emoteTimer: persona === 'vip_critic' ? 3 : 0,
      flashTimer: 0,
      paidTicket: false,
      seatIndex: 0,
    };

    // Charge ticket revenue on entering (not on title demo)
    if (this.mode === 'PLAYING') {
      const cfg = LEVEL_CONFIGS[this.levelId];
      const exhibitBonus = this.exhibits.reduce((sum, e) => {
        const def = EXHIBIT_MAP[e.defId];
        return sum + Math.round(def.ticketBonus * (e.hasSynergy ? 1.25 : 1));
      }, 0);
      const vipMult = persona === 'vip_critic' ? 2.8 : 1;
      const ticket = Math.round(
        (cfg.baseTicketPrice + exhibitBonus * 0.35 + this.scoring.stars * 8) * vipMult,
      );
      if (!cfg.unlimitedFunds) {
        this.funds += ticket;
      }
      this.totalEarned += ticket;
      v.paidTicket = true;
      museumAudio.playCoin();
      this.spawnTextParticle(x * TILE_SIZE, (y - 0.5) * TILE_SIZE, `+$${ticket}`, '#fde047');
    }

    this.visitors.push(v);
  }

  private chooseNextExhibitForVisitor(v: Visitor): PlacedExhibit | null {
    const candidates = this.exhibits.filter((e) => {
      if (v.visitedUids.includes(e.uid)) return false;
      const def = EXHIBIT_MAP[e.defId];
      if (def.category === 'amenity') return def.id === 'audio_kiosk';
      return e.isConnected;
    });

    if (candidates.length === 0) return null;

    let best: PlacedExhibit | null = null;
    let bestWeight = -1;

    for (const ex of candidates) {
      const def = EXHIBIT_MAP[ex.defId];
      let w = def.appeal + Math.random() * 26;
      if (ex.hasSynergy) w += 22;

      if (v.persona === 'art_lover' && (def.category === 'painting' || def.category === 'sculpture')) {
        w += 38;
      } else if (v.persona === 'historian' && def.category === 'antiquity') {
        w += 42;
      } else if (v.persona === 'dino_kid' && def.category === 'fossil') {
        w += 55;
      } else if (v.persona === 'vip_critic' && ex.hasSynergy) {
        w += 40;
      }

      if (w > bestWeight) {
        bestWeight = w;
        best = ex;
      }
    }

    return best;
  }

  private findNearestBench(v: Visitor): PlacedExhibit | null {
    const benches = this.exhibits.filter((e) => e.defId === 'oak_bench' && e.isConnected);
    if (benches.length === 0) return null;
    benches.sort(
      (a, b) =>
        Math.hypot(a.tileX - v.x, a.tileY - v.y) - Math.hypot(b.tileX - v.x, b.tileY - v.y),
    );
    return benches[0];
  }

  private updateVisitors(dt: number): void {
    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];

      if (v.emoteTimer > 0) {
        v.emoteTimer -= dt;
        if (v.emoteTimer <= 0) v.emote = null;
      }
      if (v.flashTimer > 0) {
        v.flashTimer = Math.max(0, v.flashTimer - dt * 2.5);
      }

      const curTile = this.grid[Math.floor(v.y)]?.[Math.floor(v.x)];
      const speedMult = curTile && curTile.wetTimer > 0 ? 0.62 : 1;
      const walkSpeed = (v.persona === 'dino_kid' ? 2.5 : 2.15) * speedMult;

      if (v.state === 'entering') {
        v.stateTimer -= dt;
        if (v.stateTimer <= 0) {
          this.assignVisitorNextGoal(v);
        }
        continue;
      }

      if (v.state === 'viewing') {
        v.stateTimer -= dt;
        if (v.persona === 'tourist' && v.flashTimer === 0 && Math.random() < dt * 0.85) {
          v.flashTimer = 0.45;
          v.emote = '📸';
          v.emoteTimer = 1.1;
          if (this.mode === 'PLAYING') {
            this.recentPhotos++;
            museumAudio.playShutter();
            const target = this.exhibits.find((e) => e.uid === v.targetExhibitUid);
            if (target) target.photoCount++;
          }
        }
        if (v.stateTimer <= 0) {
          const ex = this.exhibits.find((e) => e.uid === v.targetExhibitUid);
          if (ex) {
            ex.timesViewed++;
            v.visitedUids.push(ex.uid);
            const def = EXHIBIT_MAP[ex.defId];
            v.satisfaction = Math.min(100, v.satisfaction + (ex.hasSynergy ? 14 : 9));

            if (v.persona === 'vip_critic') {
              const tip = Math.round(
                (ex.hasSynergy ? 65 : 30) + (ex.hasBreathingRoom ? 25 : -10),
              );
              if (tip > 0 && this.mode === 'PLAYING') {
                if (!LEVEL_CONFIGS[this.levelId].unlimitedFunds) {
                  this.funds += tip;
                }
                this.totalEarned += tip;
                this.spawnTextParticle(v.x * TILE_SIZE, (v.y - 0.8) * TILE_SIZE, `VIP +$${tip}`, '#fde047');
                museumAudio.playCoin();
              }
              v.emote = ex.hasSynergy && ex.hasBreathingRoom ? '⭐' : '📝';
              v.emoteTimer = 1.8;
              this.vipVisited = true;
            } else if (def.category === 'painting' && v.persona === 'art_lover') {
              v.emote = '♥';
              v.emoteTimer = 1.2;
            } else if (def.category === 'fossil' && v.persona === 'dino_kid') {
              v.emote = '🦴';
              v.emoteTimer = 1.2;
            } else if (def.category === 'antiquity' && v.persona === 'historian') {
              v.emote = '📜';
              v.emoteTimer = 1.2;
            } else if (ex.hasSynergy) {
              v.emote = '✨';
              v.emoteTimer = 1.2;
            }
          }

          this.assignVisitorNextGoal(v);
        }
        continue;
      }

      if (v.state === 'resting') {
        v.stamina = Math.min(v.maxStamina, v.stamina + 34 * dt);
        v.satisfaction = Math.min(100, v.satisfaction + 12 * dt);
        v.stateTimer -= dt;
        if (v.stateTimer <= 0 || v.stamina >= 96) {
          v.emote = '☕';
          v.emoteTimer = 1.1;
          this.assignVisitorNextGoal(v);
        }
        continue;
      }

      // Walking states
      v.stamina = Math.max(0, v.stamina - 4.2 * dt);

      if (v.path.length === 0) {
        if (v.state === 'walking_to_exhibit') {
          const ex = this.exhibits.find((e) => e.uid === v.targetExhibitUid);
          if (!ex) {
            this.assignVisitorNextGoal(v);
            continue;
          }
          const spots = getViewingTiles(this.grid, this.exhibits, ex);
          if (spots.length === 0) {
            this.assignVisitorNextGoal(v);
            continue;
          }
          const goal = spots[Math.floor(Math.random() * spots.length)];
          const p = findPath(this.grid, this.exhibits, { x: v.x, y: v.y }, goal);
          if (p.length === 0) {
            v.visitedUids.push(ex.uid);
            this.assignVisitorNextGoal(v);
            continue;
          }
          v.path = p;
        } else if (v.state === 'seeking_bench') {
          const bench = this.exhibits.find((e) => e.uid === v.targetExhibitUid);
          if (!bench) {
            this.assignVisitorNextGoal(v);
            continue;
          }
          const spots = getViewingTiles(this.grid, this.exhibits, bench);
          if (spots.length === 0) {
            this.assignVisitorNextGoal(v);
            continue;
          }
          const p = findPath(this.grid, this.exhibits, { x: v.x, y: v.y }, spots[0]);
          if (p.length === 0) {
            this.assignVisitorNextGoal(v);
            continue;
          }
          v.path = p;
        } else if (v.state === 'exiting') {
          const exit = ENTRANCE_TILES[0];
          const p = findPath(this.grid, this.exhibits, { x: v.x, y: v.y }, exit);
          if (p.length === 0 || Math.hypot(v.x - (exit.x + 0.5), v.y - (exit.y + 0.5)) < 0.7) {
            this.visitors.splice(i, 1);
            if (this.mode === 'PLAYING') {
              this.visitorsServed++;
            }
            continue;
          }
          v.path = p;
        }
      }

      const next = v.path[0];
      if (!next) continue;
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const dx = tx - v.x;
      const dy = ty - v.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.14) {
        v.x = tx;
        v.y = ty;
        v.path.shift();
        if (v.path.length === 0) {
          if (v.state === 'walking_to_exhibit') {
            v.state = 'viewing';
            v.stateTimer = v.persona === 'art_lover' || v.persona === 'vip_critic' ? 3.2 : 2.3;
          } else if (v.state === 'seeking_bench') {
            v.state = 'resting';
            v.stateTimer = 2.6;
            v.emote = '♥';
            v.emoteTimer = 1.4;
            if (this.mode === 'PLAYING') museumAudio.playRest();
          } else if (v.state === 'exiting') {
            this.visitors.splice(i, 1);
            if (this.mode === 'PLAYING') {
              this.visitorsServed++;
            }
          }
        }
      } else {
        const nx = dx / dist;
        const ny = dy / dist;
        v.facing = Math.atan2(ny, nx);
        v.x += nx * walkSpeed * dt;
        v.y += ny * walkSpeed * dt;
        v.walkPhase += dt * 1.3;
      }
    }
  }

  private assignVisitorNextGoal(v: Visitor): void {
    // On title screen keep guests gently wandering
    if (this.mode === 'TITLE') {
      v.visitedUids = [];
    }

    // Rest if tired and a bench exists
    if (v.stamina < 42) {
      const bench = this.findNearestBench(v);
      if (bench) {
        v.state = 'seeking_bench';
        v.targetExhibitUid = bench.uid;
        v.path = [];
        return;
      } else if (v.stamina < 22) {
        v.emote = '😮‍💨';
        v.emoteTimer = 1.4;
      }
    }

    if (v.visitedUids.length < v.desiredVisits) {
      const nextEx = this.chooseNextExhibitForVisitor(v);
      if (nextEx) {
        v.state = 'walking_to_exhibit';
        v.targetExhibitUid = nextEx.uid;
        v.path = [];
        return;
      }
    }

    // Done touring — head to exit turnstiles
    v.state = 'exiting';
    v.targetExhibitUid = null;
    v.path = [];
  }

  private computeFinalScore(): number {
    return Math.round(
      this.scoring.overall * 15 +
        this.visitorsServed * 120 +
        this.scoring.synergyCount * 180 +
        this.recentPhotos * 25 +
        (this.timeRemaining ? Math.round(this.timeRemaining * 8) : 0),
    );
  }

  private recordVictory(): void {
    const prevScore = this.progress.bestScores[this.levelId] ?? 0;
    const prevStars = this.progress.bestStars[this.levelId] ?? 0;
    if (this.finalScore > prevScore) {
      this.progress.bestScores[this.levelId] = this.finalScore;
    }
    if (this.scoring.stars > prevStars) {
      this.progress.bestStars[this.levelId] = this.scoring.stars;
    }
    if (!this.progress.completedLevels.includes(this.levelId)) {
      this.progress.completedLevels.push(this.levelId);
    }
    saveProgress(this.progress);
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 28 + Math.random() * 52;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        size: 3.2 + Math.random() * 2,
        color,
        kind: i % 2 === 0 ? 'star' : 'sparkle',
      });
    }
  }

  private spawnTextParticle(x: number, y: number, text: string, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: -28,
      life: 1.25,
      maxLife: 1.25,
      size: 12,
      color,
      kind: 'coin',
      text,
    });
  }

  private render(): void {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));

    let placementValid = false;
    if (this.selectedCatalogId && this.hoverTile) {
      placementValid = validatePlacement(
        this.grid,
        this.exhibits,
        this.selectedCatalogId,
        this.hoverTile.x,
        this.hoverTile.y,
        this.placementRotation,
        this.relocatingUid,
      ).valid;
    }

    this.viewport = renderMuseum(this.ctx, w, h, {
      grid: this.grid,
      exhibits: this.exhibits,
      visitors: this.visitors,
      patrols: this.patrols,
      curator: this.curator,
      particles: this.particles,
      time: this.time,
      showGrid: this.showGrid,
      hoverTile: this.hoverTile,
      selectedCatalogId: this.selectedCatalogId,
      relocatingUid: this.relocatingUid,
      placementRotation: this.placementRotation,
      placementValid,
      inspectedUid: this.inspectedUid,
    });
  }

  public getSnapshot(): HudSnapshot {
    const cfg = LEVEL_CONFIGS[this.levelId];
    const inspected = this.inspectedUid
      ? this.exhibits.find((e) => e.uid === this.inspectedUid) ?? null
      : null;

    let placementValid = false;
    let placementReason: string | null = null;
    if (this.selectedCatalogId && this.hoverTile) {
      const check = validatePlacement(
        this.grid,
        this.exhibits,
        this.selectedCatalogId,
        this.hoverTile.x,
        this.hoverTile.y,
        this.placementRotation,
        this.relocatingUid,
      );
      placementValid = check.valid;
      placementReason = check.reason;
    }

    return {
      mode: this.mode,
      levelId: this.levelId,
      levelName: cfg.name,
      funds: this.funds,
      unlimitedFunds: cfg.unlimitedFunds,
      totalEarned: this.totalEarned,
      visitorsServed: this.visitorsServed,
      activeVisitors: this.visitors.length,
      targetVisitors: cfg.targetVisitors,
      timeRemaining: this.timeRemaining,
      elapsedTime: this.elapsedTime,
      speed: this.speed,
      showGrid: this.showGrid,
      muted: museumAudio.isMuted(),
      scoring: this.scoring,
      missions: buildMissions(
        cfg,
        this.exhibits,
        this.scoring,
        this.visitorsServed,
        this.hasMovedCurator,
      ),
      selectedCatalogId: this.selectedCatalogId,
      relocatingUid: this.relocatingUid,
      placementRotation: this.placementRotation,
      inspectedExhibit: inspected ? { ...inspected } : null,
      placementValid,
      placementReason,
      statusBanner: this.statusBanner,
      patrolAlert: this.patrolAlert,
      vipVisited: this.vipVisited,
      recentPhotos: this.recentPhotos,
      bestScore: this.progress.bestScores[this.levelId] ?? 0,
      bestStars: this.progress.bestStars[this.levelId] ?? 0,
      failReason: this.failReason,
      finalScore: this.finalScore,
    };
  }

  private emitHud(): void {
    this.onHudUpdate(this.getSnapshot());
  }
}
