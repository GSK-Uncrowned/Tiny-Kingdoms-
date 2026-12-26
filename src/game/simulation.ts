import {
  BASE_PASSIVE_GOLD_PER_SEC,
  BOSS_COOLDOWN,
  BOSS_COST,
  BUILDING_DEFS,
  BotPersonality,
  BuildingEntity,
  BuildingType,
  CORNER_ZONES,
  FloatingPopup,
  GameEvent,
  GRID_SIZE,
  HILL_GOLD_MULTIPLIER,
  MatchPhase,
  MatchSnapshot,
  POP_CAP,
  PREP_DURATION,
  PlayerState,
  ProjectileEntity,
  SIEGE_STRIKE_DAMAGE,
  SIEGE_STRIKE_INTERVAL,
  STARTING_GOLD,
  SUDDEN_DEATH_START,
  Stance,
  TEAM_PALETTES,
  TILE_SIZE,
  TeamId,
  UNIT_DEFS,
  UnitEntity,
  UnitType,
} from './types';
import {
  WALL_MOUNT_HEIGHT,
  calculateBounty,
  calculateDamage,
  canPlaceBuilding,
  canSpawnUnit,
  checkWinner,
  determineCrownHolder,
  getActiveTeams,
  getAllCliffCells,
  getBuildingCooldownMult,
  getBuildingDamageMult,
  getBuildingHpMult,
  getDefendOutsideWorldPos,
  getFormationWorldPos,
  getGateWorldPos,
  getNextAliveEnemy,
  getOpenSlotForType,
  getRefundAmount,
  getSpawnPadWorld,
  getStarterLayout,
  getTeamPopUsed,
  getUnitLevelMults,
  getUpgradeCost,
  gridToWorld,
  groundHeightAt,
  hasEnemyBreach,
  isInsidePocketInterior,
  isOnCenterHill,
  isUnitBehindFrontLine,
  isWallMounted,
} from './rules';
import { WalkGrid, buildWalkGrid, findGridPath } from './pathfinding';

export interface SimCallbacks {
  onEvent?: (ev: GameEvent) => void;
}

const ALL_PERSONALITIES: BotPersonality[] = [
  BotPersonality.Turtle,
  BotPersonality.Rusher,
  BotPersonality.HillChaser,
];

export class ToyBoxSimulation {
  phase: MatchPhase = MatchPhase.Prep;
  isPractice = false;
  playerCount = 4;
  activeTeams: TeamId[] = [];
  humanTeam: TeamId = TeamId.Blue;
  prepTimer = PREP_DURATION;
  elapsedWarTime = 0;
  suddenDeathActive = false;
  siegeStrikeTimer = SIEGE_STRIKE_INTERVAL;
  suddenDeathBannerTimer = 0;
  timeScale: 1 | 2 = 1;
  paused = false;
  winner: TeamId | null = null;
  crownHolder: TeamId | null = null;
  hitstopTimer = 0;
  shakeTrauma = 0;
  curtainProgress = 0; // 0 = up hiding corners in Prep, 1 = fully dropped in War
  selectedBuildingId: number | null = null;

  players: Record<TeamId, PlayerState> = {} as Record<TeamId, PlayerState>;
  buildings: BuildingEntity[] = [];
  units: UnitEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  popups: FloatingPopup[] = [];
  events: GameEvent[] = [];

  private nextId = 1;
  private goldAccum = 0;
  private callbacks: SimCallbacks;

  constructor(playerCount = 4, callbacks: SimCallbacks = {}) {
    this.callbacks = callbacks;
    this.reset(playerCount);
  }

  reset(playerCount = this.playerCount) {
    this.playerCount = Math.max(2, Math.min(4, playerCount));
    this.activeTeams = getActiveTeams(this.playerCount);
    this.humanTeam = TeamId.Blue;
    this.phase = MatchPhase.Prep;
    this.isPractice = false;
    this.prepTimer = PREP_DURATION;
    this.elapsedWarTime = 0;
    this.suddenDeathActive = false;
    this.siegeStrikeTimer = SIEGE_STRIKE_INTERVAL;
    this.suddenDeathBannerTimer = 0;
    this.timeScale = 1;
    this.paused = false;
    this.winner = null;
    this.crownHolder = null;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.curtainProgress = 0;
    this.selectedBuildingId = null;
    this.goldAccum = 0;

    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.popups = [];
    this.events = [];
    this.nextId = 1;

    // Shuffle bot personalities
    const shuffled = [...ALL_PERSONALITIES].sort(() => Math.random() - 0.5);
    let pIdx = 0;

    for (const team of Object.values(TeamId)) {
      const isActive = this.activeTeams.includes(team);
      const isHuman = team === this.humanTeam;
      const personality = isHuman ? undefined : shuffled[pIdx++ % shuffled.length];
      this.players[team] = {
        id: team,
        isHuman,
        personality,
        alive: isActive,
        gold: isActive ? STARTING_GOLD : 0,
        stance: personality === BotPersonality.HillChaser ? Stance.Claim : Stance.Defend,
        attackTarget: getNextAliveEnemy(team, this.activeTeams),
        gateOpen: false,
        kills: 0,
        goldEarned: 0,
        buildingsDestroyed: 0,
        buildingsLost: 0,
        aiBuildTimer: 0.6 + Math.random() * 0.9,
        aiStanceTimer: 4 + Math.random() * 4,
        aiGateTimer: 6 + Math.random() * 4,
        bossCooldown: 0,
      };
    }

    // Place starter bases for all active teams
    for (const team of this.activeTeams) {
      const starter = getStarterLayout(team);
      for (const s of starter) {
        this.spawnBuildingInternal(team, s.type, s.gx, s.gz, true, Boolean(s.preBuilt));
      }
      // AI bots spend part of their prep budget immediately so corners feel alive when curtains drop
      if (team !== this.humanTeam) {
        this.runBotPrepBuild(team);
      }
    }
  }

  /**
   * Non-real hands-on practice match:
   * - Passive Red Keep with a pre-opened breach so breach targeting is immediately visible.
   * - Scripted generous gold so the player can never soft-lock.
   * - Pre-spawned Blue vanguard waiting behind Blue's CLOSED gate.
   * - Never records wins, losses, or real stats.
   */
  resetPractice() {
    this.reset(2);
    this.isPractice = true;
    this.phase = MatchPhase.War;
    this.prepTimer = 0;
    this.curtainProgress = 1;
    this.players[TeamId.Blue].gold = 2400;
    this.players[TeamId.Blue].gateOpen = false;
    this.players[TeamId.Blue].stance = Stance.Defend;
    this.players[TeamId.Red].gold = 0;
    this.players[TeamId.Red].gateOpen = false;
    this.players[TeamId.Red].stance = Stance.Defend;

    // Remove Red's gate so Red has a clean breach next to intact empty wall segments
    this.buildings = this.buildings.filter((b) => !(b.team === TeamId.Red && b.type === 'gate'));
    // Strip Red's auto-built turrets/buildings so empty walls stay visibly empty
    this.buildings = this.buildings.filter((b) => !(b.team === TeamId.Red && !b.preBuilt && b.type !== 'keep'));

    // Spawn 3 Blue practice troops inside behind the CLOSED gate so Step 3 is immediately lively
    const blueKeep = this.buildings.find((b) => b.team === TeamId.Blue && b.type === 'keep');
    if (blueKeep) {
      this.spawnUnit(blueKeep, 'knight');
      this.spawnUnit(blueKeep, 'swordsman');
      this.spawnUnit(blueKeep, 'archer');
    }
    this.invalidateAllPaths();
  }

  previewSuddenDeathStrike() {
    if (this.phase === MatchPhase.Ended) return;
    this.suddenDeathActive = true;
    this.suddenDeathBannerTimer = 3.8;
    this.siegeStrikeTimer = SIEGE_STRIKE_INTERVAL;
    this.crownHolder = this.humanTeam;
    this.emit({ type: 'sudden_death', x: 0, y: 2.5, z: 0, color: 0xfacc15 });

    const targetKeep = this.buildings.find((b) => b.type === 'keep' && b.team !== this.humanTeam);
    if (targetKeep) {
      this.fireProjectile(
        this.humanTeam,
        'golden_strike',
        0,
        3.8,
        0,
        targetKeep.x,
        2.2,
        targetKeep.z,
        targetKeep.id,
        true,
        SIEGE_STRIKE_DAMAGE,
        'siege',
        0,
      );
      this.addPopup(0, 4.8, 0, 'PRACTICE STRIKE!', '#FACC15');
      this.emit({ type: 'golden_strike', x: 0, y: 3.8, z: 0, color: 0xfacc15 });
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.4);
    }
  }

  private emit(ev: GameEvent) {
    this.events.push(ev);
    if (this.callbacks.onEvent) this.callbacks.onEvent(ev);
  }

  private spawnBuildingInternal(
    team: TeamId,
    type: BuildingType,
    gx: number,
    gz: number,
    isStarter = false,
    preBuilt = false,
  ): BuildingEntity {
    const def = BUILDING_DEFS[type];
    const pos = type === 'gate' ? getGateWorldPos(team) : gridToWorld(gx, gz, def.footprint);
    const zone = CORNER_ZONES[team];
    const aimAngle = Math.atan2(zone.dirToCenterX, zone.dirToCenterZ);
    const maxUnits = def.maxUnits ?? 0;

    const entity: BuildingEntity = {
      id: this.nextId++,
      team,
      type,
      level: 1,
      investedGold: def.cost,
      gx,
      gz,
      x: pos.x,
      z: pos.z,
      hp: def.maxHp,
      maxHp: def.maxHp,
      cooldown: Math.random() * 0.35,
      healCooldown: 0,
      spawnTimers: Array.from({ length: maxUnits }, (_, i) => (isStarter ? i * 0.45 : 0.35 + i * 0.45)),
      spawnedUnitIds: [],
      hitFlash: 0,
      wobble: 0,
      aimAngle,
      fireRecoil: 0,
      isStarter,
      preBuilt,
      mountedOnWall: def.placement === 'wall',
      buildBounce: 1,
    };
    this.buildings.push(entity);
    return entity;
  }

  private spawnUnit(parent: BuildingEntity, unitType: UnitType): UnitEntity | null {
    const team = parent.team;
    if (!canSpawnUnit(team, unitType, this.units, POP_CAP)) return null;
    const def = UNIT_DEFS[unitType];
    const zone = CORNER_ZONES[team];
    const level = parent.level;
    const mults = getUnitLevelMults(level);
    const maxHp = Math.round(def.hp * mults.hp);
    // Always spawn strictly at the team's designated Spawn / Rally Pad (never under/inside buildings!)
    const pad = getSpawnPadWorld(team);
    const jitterAngle = (this.nextId * 2.3999) % (Math.PI * 2);
    const jitterDist = 0.25 + ((this.nextId % 4) * 0.22);
    const sx = pad.x + Math.cos(jitterAngle) * jitterDist;
    const sz = pad.z + Math.sin(jitterAngle) * jitterDist;
    const owner = this.players[team];

    const unit: UnitEntity = {
      id: this.nextId++,
      team,
      type: unitType,
      level,
      parentBuildingId: parent.id,
      x: sx,
      z: sz,
      vx: 0,
      vz: 0,
      facing: Math.atan2(zone.dirToCenterX, zone.dirToCenterZ),
      hp: maxHp,
      maxHp,
      cooldown: Math.random() * 0.25,
      targetId: null,
      targetIsBuilding: false,
      walkPhase: Math.random() * Math.PI * 2,
      attackAnim: 0,
      hitFlash: 0,
      wobble: 0,
      koTimer: 0,
      dead: false,
      spikeTimer: 0,
      releasedFromGate: owner.gateOpen,
      isInsideBase: true,
      path: [],
      pathTimer: 0,
    };
    this.units.push(unit);
    parent.spawnedUnitIds.push(unit.id);
    this.emit({ type: 'pop', x: sx, y: 0.6, z: sz, color: TEAM_PALETTES[team].primaryHex });
    return unit;
  }

  private addPopup(x: number, y: number, z: number, text: string, color: string) {
    // Merge rapid overlapping +gold popups in the same neighborhood to prevent text clutter
    const goldMatch = /^\+(\d+)g$/.exec(text);
    if (goldMatch && color === '#FDE047') {
      const amount = Number(goldMatch[1]);
      for (const existing of this.popups) {
        if (existing.color !== '#FDE047' || existing.age > 0.55) continue;
        const exMatch = /^\+(\d+)g$/.exec(existing.text);
        if (!exMatch) continue;
        if (Math.hypot(existing.x - x, existing.z - z) <= 3.0) {
          existing.text = `+${Number(exMatch[1]) + amount}g`;
          existing.age = Math.max(0, existing.age - 0.12);
          existing.y = Math.max(existing.y, y) + 0.12;
          return;
        }
      }
    }

    // Gently nudge apart any nearby non-merged popups
    let ox = x;
    let oy = y;
    for (const existing of this.popups) {
      if (Math.hypot(existing.x - ox, existing.z - z) < 2.1 && Math.abs(existing.y - oy) < 0.85) {
        oy += 0.68;
        ox += (this.nextId % 2 === 0 ? 1 : -1) * 0.45;
      }
    }

    if (this.popups.length >= 18) this.popups.shift();
    this.popups.push({
      id: this.nextId++,
      x: ox,
      y: oy,
      z,
      text,
      color,
      age: 0,
      maxAge: 0.95,
    });
  }

  // ===== Public Player Actions =====

  placeBuilding(team: TeamId, type: BuildingType, gx: number, gz: number): { ok: boolean; reason?: string; id?: number } {
    if (this.phase === MatchPhase.Ended) return { ok: false, reason: 'Match ended' };
    const p = this.players[team];
    if (!p || !p.alive) return { ok: false, reason: 'Eliminated' };

    const check = canPlaceBuilding(team, type, gx, gz, p.gold, this.buildings);
    if (!check.ok) return check;

    const cost = BUILDING_DEFS[type].cost;
    p.gold -= cost;
    const b = this.spawnBuildingInternal(team, type, gx, gz, false, false);
    this.invalidateAllPaths();
    this.emit({ type: 'place', x: b.x, y: b.mountedOnWall ? WALL_MOUNT_HEIGHT : 0.5, z: b.z, color: TEAM_PALETTES[team].primaryHex });
    return { ok: true, id: b.id };
  }

  /** Instantly snaps a buildable structure onto the next open foundation pad / wall slot / trap slot. */
  placeBuildingAuto(team: TeamId, type: BuildingType): { ok: boolean; reason?: string; id?: number } {
    if (this.phase === MatchPhase.Ended) return { ok: false, reason: 'Match ended' };
    const p = this.players[team];
    if (!p || !p.alive) return { ok: false, reason: 'Eliminated' };
    const def = BUILDING_DEFS[type];
    if (!def || !def.buildable) return { ok: false, reason: 'Cannot build this' };
    if (p.gold < def.cost) return { ok: false, reason: 'Not enough gold' };
    const slot = getOpenSlotForType(team, type, this.buildings);
    if (!slot) {
      const label = def.placement === 'wall' ? 'All wall slots full' : def.placement === 'trap' ? 'Gate traps full' : 'All pads full — delete a building to swap';
      return { ok: false, reason: label };
    }
    return this.placeBuilding(team, type, slot.gx, slot.gz);
  }

  moveBuilding(team: TeamId, buildingId: number, gx: number, gz: number): { ok: boolean; reason?: string } {
    if (this.phase !== MatchPhase.Prep) return { ok: false, reason: 'Only during Prep' };
    const b = this.buildings.find((item) => item.id === buildingId);
    if (!b || b.team !== team) return { ok: false, reason: 'Not found' };
    if (b.preBuilt || b.type === 'keep') return { ok: false, reason: 'Cannot move pre-built structure' };
    const check = canPlaceBuilding(team, b.type, gx, gz, 99999, this.buildings, buildingId);
    if (!check.ok) return check;

    const def = BUILDING_DEFS[b.type];
    const pos = gridToWorld(gx, gz, def.footprint);
    b.gx = gx;
    b.gz = gz;
    b.x = pos.x;
    b.z = pos.z;
    b.buildBounce = 1;
    this.invalidateAllPaths();
    this.emit({ type: 'place', x: b.x, y: b.mountedOnWall ? WALL_MOUNT_HEIGHT : 0.5, z: b.z, color: TEAM_PALETTES[team].primaryHex });
    return { ok: true };
  }

  refundBuilding(team: TeamId, buildingId: number): boolean {
    if (this.phase === MatchPhase.Ended) return false;
    const idx = this.buildings.findIndex((item) => item.id === buildingId);
    if (idx === -1) return false;
    const b = this.buildings[idx];
    if (b.team !== team || b.preBuilt || b.type === 'keep') return false;

    const refund = getRefundAmount(b.type, this.phase, b.investedGold);
    this.players[team].gold += refund;
    this.buildings.splice(idx, 1);

    if (this.selectedBuildingId === buildingId) {
      this.selectedBuildingId = null;
    }

    // Pop units spawned from demolished building cleanly
    for (const u of this.units) {
      if (u.parentBuildingId === b.id && !u.dead && u.koTimer <= 0) {
        u.koTimer = 0.35;
      }
    }

    this.invalidateAllPaths();
    if (refund > 0) {
      this.addPopup(b.x, b.mountedOnWall ? WALL_MOUNT_HEIGHT + 1.4 : 1.8, b.z, `+${refund}g`, '#FDE047');
    }
    this.emit({ type: 'refund', x: b.x, y: b.mountedOnWall ? WALL_MOUNT_HEIGHT + 0.5 : 0.8, z: b.z, color: 0xfde047 });
    return true;
  }

  /** Upgrades any owned building (including Main Keep) from Lv1 -> Lv2 (Silver) -> Lv3 (Gold). */
  upgradeBuilding(team: TeamId, buildingId: number): { ok: boolean; reason?: string; level?: 1 | 2 | 3 } {
    if (this.phase === MatchPhase.Ended) return { ok: false, reason: 'Match ended' };
    const p = this.players[team];
    if (!p || !p.alive) return { ok: false, reason: 'Eliminated' };
    const b = this.buildings.find((item) => item.id === buildingId);
    if (!b || b.team !== team) return { ok: false, reason: 'Not found' };
    const cost = getUpgradeCost(b.type, b.level);
    if (cost === null) return { ok: false, reason: 'Already max level' };
    if (p.gold < cost) return { ok: false, reason: 'Not enough gold' };

    const prevMaxHp = b.maxHp;
    p.gold -= cost;
    b.level = (b.level + 1) as 2 | 3;
    b.investedGold = (b.investedGold ?? BUILDING_DEFS[b.type].cost) + cost;
    const newMaxHp = Math.round(BUILDING_DEFS[b.type].maxHp * getBuildingHpMult(b.level));
    b.maxHp = newMaxHp;
    b.hp = Math.min(newMaxHp, b.hp + (newMaxHp - prevMaxHp));
    b.buildBounce = 1.25;

    const popupY = b.mountedOnWall ? WALL_MOUNT_HEIGHT + 2.1 : b.type === 'keep' ? 4.4 : 2.6;
    const color = b.level === 3 ? '#FACC15' : '#E2E8F0';
    this.addPopup(b.x, popupY, b.z, `LV${b.level}!`, color);
    this.emit({
      type: 'upgrade',
      x: b.x,
      y: b.mountedOnWall ? WALL_MOUNT_HEIGHT + 0.9 : 1.0,
      z: b.z,
      color: b.level === 3 ? 0xfacc15 : 0xe2e8f0,
    });
    if (b.type === 'keep' && b.level === 3) {
      this.addPopup(b.x, popupY + 0.75, b.z, 'TITAN UNLOCKED!', '#FDE047');
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
    }
    return { ok: true, level: b.level };
  }

  /** Repeatable Boss Toy call-in unlocked when the player's Main Keep reaches Level 3. */
  summonBoss(team: TeamId): { ok: boolean; reason?: string; id?: number } {
    if (this.phase !== MatchPhase.War) return { ok: false, reason: 'Available during War' };
    const p = this.players[team];
    if (!p || !p.alive) return { ok: false, reason: 'Eliminated' };
    const keep = this.buildings.find((b) => b.team === team && b.type === 'keep');
    if (!keep || keep.level < 3) return { ok: false, reason: 'Upgrade Keep to Lv3 first' };
    if (p.bossCooldown > 0) return { ok: false, reason: `Cooling down (${Math.ceil(p.bossCooldown)}s)` };
    if (p.gold < BOSS_COST) return { ok: false, reason: `Need ${BOSS_COST}g` };

    p.gold -= BOSS_COST;
    p.bossCooldown = BOSS_COOLDOWN;
    const def = UNIT_DEFS.golem;
    const pad = getSpawnPadWorld(team);
    const zone = CORNER_ZONES[team];

    const boss: UnitEntity = {
      id: this.nextId++,
      team,
      type: 'golem',
      level: 3,
      parentBuildingId: keep.id,
      x: pad.x,
      z: pad.z,
      vx: 0,
      vz: 0,
      facing: Math.atan2(zone.dirToCenterX, zone.dirToCenterZ),
      hp: def.hp,
      maxHp: def.hp,
      cooldown: 0.4,
      targetId: null,
      targetIsBuilding: false,
      walkPhase: 0,
      attackAnim: 0,
      hitFlash: 0,
      wobble: 0,
      koTimer: 0,
      dead: false,
      spikeTimer: 0,
      releasedFromGate: p.gateOpen,
      isInsideBase: true,
      dropTimer: 0.55,
      path: [],
      pathTimer: 0,
    };
    this.units.push(boss);
    this.addPopup(pad.x, 3.6, pad.z, 'GOLDEN TITAN!', '#FDE047');
    this.emit({ type: 'boss_drop', x: pad.x, y: 1.0, z: pad.z, color: 0xfacc15, intensity: 1.8 });
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
    return { ok: true, id: boss.id };
  }

  private invalidateAllPaths() {
    for (const u of this.units) {
      u.path = [];
      u.pathTimer = 0;
    }
  }

  setStance(team: TeamId, stance: Stance, attackTarget?: TeamId) {
    const p = this.players[team];
    if (!p || !p.alive) return;
    p.stance = stance;
    if (attackTarget && attackTarget !== team && this.players[attackTarget]?.alive) {
      p.attackTarget = attackTarget;
    } else if (stance === Stance.Attack && (!this.players[p.attackTarget]?.alive || p.attackTarget === team)) {
      const aliveList = this.activeTeams.filter((t) => this.players[t].alive);
      p.attackTarget = getNextAliveEnemy(team, aliveList);
    }

    // Strict stance override: immediately cancel prior orders & clear cached paths!
    // Outside troops STAY outside (never pulled/teleported back behind closed gates).
    for (const u of this.units) {
      if (u.team !== team || u.dead || u.koTimer > 0) continue;
      u.targetId = null;
      u.path = [];
      u.pathTimer = 0;
      if (!u.isInsideBase) {
        u.releasedFromGate = true;
      } else {
        u.releasedFromGate = p.gateOpen;
      }
    }
  }

  toggleGate(team: TeamId, open?: boolean) {
    const p = this.players[team];
    if (!p || !p.alive) return;
    const next = open !== undefined ? open : !p.gateOpen;
    if (next === p.gateOpen) return;
    p.gateOpen = next;
    this.emit({ type: next ? 'gate_open' : 'gate_close' });
    for (const u of this.units) {
      if (u.team !== team || u.dead || u.koTimer > 0) continue;
      // Troops already outside remain completely unaffected and keep holding/fighting!
      if (!u.isInsideBase) {
        u.releasedFromGate = true;
        continue;
      }
      u.path = [];
      u.pathTimer = 0;
      u.releasedFromGate = next;
      if (!next) u.targetId = null;
    }
  }

  readyUp() {
    if (this.phase !== MatchPhase.Prep) return;
    this.startWarPhase();
  }

  private startWarPhase() {
    this.phase = MatchPhase.War;
    this.prepTimer = 0;
    this.selectedBuildingId = null;
    this.emit({ type: 'curtain_drop' });
    // Release an initial vanguard wave for bots that chase the hill
    for (const team of this.activeTeams) {
      if (team === this.humanTeam) continue;
      if (this.players[team].personality === BotPersonality.HillChaser) {
        this.players[team].stance = Stance.Claim;
        this.players[team].gateOpen = true;
      }
    }
  }

  setTimeScale(scale: 1 | 2) {
    this.timeScale = scale;
  }

  setPaused(p: boolean) {
    this.paused = p;
  }

  // ===== Simulation Tick =====

  step(rawDt: number) {
    const clampedDt = Math.min(rawDt, 0.05);
    this.events.length = 0;

    // Visual-only timers tick even during hitstop/pause (shake decay)
    this.shakeTrauma = Math.max(0, this.shakeTrauma - clampedDt * 2.2);

    if (this.paused || this.phase === MatchPhase.Ended) {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      return;
    }

    const dt = clampedDt * this.timeScale;

    if (this.phase === MatchPhase.Prep) {
      this.prepTimer -= clampedDt; // Prep countdown runs in real time
      this.curtainProgress = Math.max(0, this.curtainProgress - dt * 2.5);
      // Animate subtle building bounce
      for (const b of this.buildings) {
        if (b.buildBounce > 0) b.buildBounce = Math.max(0, b.buildBounce - clampedDt * 4.5);
      }
      if (this.prepTimer <= 0) {
        this.startWarPhase();
      }
      return;
    }

    // War phase!
    this.curtainProgress = Math.min(1, this.curtainProgress + clampedDt * 1.9);
    this.elapsedWarTime += dt;
    if (this.suddenDeathBannerTimer > 0) {
      this.suddenDeathBannerTimer = Math.max(0, this.suddenDeathBannerTimer - clampedDt);
    }
    for (const team of this.activeTeams) {
      if (this.players[team].bossCooldown > 0) {
        this.players[team].bossCooldown = Math.max(0, this.players[team].bossCooldown - dt);
      }
    }

    this.updateEconomy(dt);
    this.updateSuddenDeath(dt);
    this.updateBots(dt);
    this.updateBuildings(dt);
    this.updateUnits(dt);
    this.updateProjectiles(dt);
    this.updatePopups(clampedDt);
    this.updateCrownControl();
  }

  private updateSuddenDeath(dt: number) {
    if (!this.suddenDeathActive && this.elapsedWarTime >= SUDDEN_DEATH_START) {
      this.suddenDeathActive = true;
      this.suddenDeathBannerTimer = 4.6;
      this.siegeStrikeTimer = SIEGE_STRIKE_INTERVAL;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.5);
      this.emit({ type: 'sudden_death', x: 0, y: 2.5, z: 0, color: 0xfacc15 });
    }
    if (!this.suddenDeathActive) return;

    this.siegeStrikeTimer -= dt;
    if (this.siegeStrikeTimer > 0) return;

    if (!this.crownHolder || !this.players[this.crownHolder]?.alive) {
      // Wait briefly until a team claims the Golden Hill
      this.siegeStrikeTimer = 2.0;
      return;
    }

    const holder = this.crownHolder;
    const enemyKeeps = this.buildings.filter((b) => b.type === 'keep' && b.team !== holder && this.players[b.team].alive);
    if (enemyKeeps.length === 0) return;

    // Target the enemy Keep with highest HP so Golden Strikes accelerate stalemates dramatically
    enemyKeeps.sort((a, b) => b.hp - a.hp);
    const targetKeep = enemyKeeps[0];
    this.siegeStrikeTimer = SIEGE_STRIKE_INTERVAL;

    this.fireProjectile(
      holder,
      'golden_strike',
      0,
      3.8,
      0,
      targetKeep.x,
      2.2,
      targetKeep.z,
      targetKeep.id,
      true,
      SIEGE_STRIKE_DAMAGE,
      'siege',
      0,
    );
    this.addPopup(0, 4.8, 0, `${TEAM_PALETTES[holder].name.toUpperCase()} STRIKE!`, '#FACC15');
    this.emit({ type: 'golden_strike', x: 0, y: 3.8, z: 0, color: 0xfacc15 });
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
  }

  private updateEconomy(dt: number) {
    if (this.isPractice && this.players[this.humanTeam].gold < 1200) {
      this.players[this.humanTeam].gold = 1800;
    }
    this.goldAccum += dt;
    if (this.goldAccum < 0.25) return;
    const step = this.goldAccum;
    this.goldAccum = 0;

    for (const team of this.activeTeams) {
      const p = this.players[team];
      if (!p.alive) continue;
      const mult = this.crownHolder === team ? HILL_GOLD_MULTIPLIER : 1;
      const gain = BASE_PASSIVE_GOLD_PER_SEC * mult * step;
      p.gold += gain;
      p.goldEarned += gain;
    }
  }

  private updateCrownControl() {
    const prev = this.crownHolder;
    const next = determineCrownHolder(this.units, this.crownHolder, this.activeTeams.filter((t) => this.players[t].alive));
    this.crownHolder = next;
    if (next && next !== prev) {
      this.addPopup(0, 3.6, 0, `${TEAM_PALETTES[next].name.toUpperCase()} CROWN!`, TEAM_PALETTES[next].primary);
      this.emit({ type: 'crown', x: 0, y: 2.5, z: 0, color: 0xfacc15 });
    }
  }

  private updateBuildings(dt: number) {
    for (const b of this.buildings) {
      if (b.buildBounce > 0) b.buildBounce = Math.max(0, b.buildBounce - dt * 4.5);
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5.0);
      if (b.wobble > 0) b.wobble = Math.max(0, b.wobble - dt * 4.0);
      if (b.fireRecoil > 0) b.fireRecoil = Math.max(0, b.fireRecoil - dt * 4.5);

      const def = BUILDING_DEFS[b.type];
      const owner = this.players[b.team];
      if (!owner || !owner.alive) continue;

      // 1. Troop spawning with respawn timer per slot
      if (def.spawnsUnit && def.maxUnits && def.respawnTime) {
        // Prune dead units from tracking list
        b.spawnedUnitIds = b.spawnedUnitIds.filter((uid) =>
          this.units.some((u) => u.id === uid && !u.dead && u.koTimer <= 0),
        );
        const missing = def.maxUnits - b.spawnedUnitIds.length;
        for (let i = 0; i < b.spawnTimers.length; i++) {
          if (i < missing) {
            b.spawnTimers[i] -= dt;
            if (b.spawnTimers[i] <= 0) {
              const spawned = this.spawnUnit(b, def.spawnsUnit);
              if (spawned) {
                b.spawnTimers[i] = def.respawnTime;
              } else {
                // Pop cap reached; retry briefly
                b.spawnTimers[i] = 0.8;
              }
            }
          } else {
            b.spawnTimers[i] = def.respawnTime;
          }
        }
      }

      // 2. Repair Hut healing nearby friendly structures
      if (def.healRange && def.healPerSec) {
        b.healCooldown -= dt;
        if (b.healCooldown <= 0) {
          b.healCooldown = 0.5;
          for (const ally of this.buildings) {
            if (ally.team !== b.team || ally.id === b.id || ally.hp >= ally.maxHp) continue;
            if (Math.hypot(ally.x - b.x, ally.z - b.z) <= def.healRange) {
              ally.hp = Math.min(ally.maxHp, ally.hp + def.healPerSec * 0.5);
            }
          }
        }
      }

      // 3. Tower / Cannon / Catapult / Ballista / Keep attacks
      if (def.attackRange && def.attackDamage && def.attackCooldown && def.projectile) {
        b.cooldown -= dt;
        const target = this.findNearestEnemyForBuilding(b, def.attackRange);
        if (target) {
          const desiredAngle = Math.atan2(target.x - b.x, target.z - b.z);
          b.aimAngle = lerpAngle(b.aimAngle, desiredAngle, Math.min(1, dt * (b.type === 'cannon' ? 3.5 : 8)));
          if (b.cooldown <= 0) {
            b.cooldown = def.attackCooldown * getBuildingCooldownMult(b.level);
            b.fireRecoil = 1;
            const muzzleH = b.mountedOnWall
              ? WALL_MOUNT_HEIGHT + 1.15
              : b.type === 'keep'
                ? 3.3
                : b.type === 'watchtower'
                  ? 2.8
                  : b.type === 'catapult'
                    ? 2.2
                    : 1.7;
            this.fireProjectile(
              b.team,
              def.projectile,
              b.x + Math.sin(b.aimAngle) * 0.65,
              muzzleH,
              b.z + Math.cos(b.aimAngle) * 0.65,
              target.x,
              target.isBuilding ? 1.0 : groundHeightAt(target.x, target.z) + 0.55,
              target.z,
              target.id,
              target.isBuilding,
              Math.round(def.attackDamage * getBuildingDamageMult(b.level)),
              def.damageClass ?? 'arrow',
              def.splashRadius ?? 0,
            );
            if (b.type === 'cannon') {
              this.emit({ type: 'cannon', x: b.x, y: muzzleH, z: b.z });
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
            } else if (b.type === 'catapult') {
              this.emit({ type: 'catapult', x: b.x, y: muzzleH, z: b.z });
            } else if (b.type === 'ballista') {
              this.emit({ type: 'bolt', x: b.x, y: muzzleH, z: b.z });
            } else {
              this.emit({ type: 'arrow', x: b.x, y: muzzleH, z: b.z });
            }
          }
        }
      }
    }
  }

  private findNearestEnemyForBuilding(
    b: BuildingEntity,
    range: number,
  ): { id: number; x: number; z: number; isBuilding: boolean } | null {
    let best: { id: number; x: number; z: number; isBuilding: boolean; score: number } | null = null;
    for (const u of this.units) {
      if (u.team === b.team || u.dead || u.koTimer > 0) continue;
      const d = Math.hypot(u.x - b.x, u.z - b.z);
      if (d <= range) {
        // Ballistas prefer cavalry & mages; cannons prefer rams & clumps
        let weight = d;
        if (b.type === 'ballista' && (u.type === 'cavalry' || u.type === 'mage')) weight -= 5;
        if (b.type === 'cannon' && u.type === 'ram') weight -= 6;
        if (!best || weight < best.score) {
          best = { id: u.id, x: u.x, z: u.z, isBuilding: false, score: weight };
        }
      }
    }
    if (best) return best;
    // Siege buildings can also shell enemy buildings in range
    if (b.type === 'catapult' || b.type === 'cannon') {
      for (const eb of this.buildings) {
        if (eb.team === b.team) continue;
        const d = Math.hypot(eb.x - b.x, eb.z - b.z);
        if (d <= range && (!best || d < best.score)) {
          best = { id: eb.id, x: eb.x, z: eb.z, isBuilding: true, score: d };
        }
      }
    }
    return best;
  }

  private updateUnits(dt: number) {
    const halfBound = GRID_SIZE * TILE_SIZE * 0.485;
    const cliffs = getAllCliffCells(this.activeTeams).map((c) => gridToWorld(c.gx, c.gz, 1));

    // Precompute walkability grids per active team (tiny 30x30 Uint8Array)
    const walkCache = new Map<string, WalkGrid>();
    const getWalk = (team: TeamId, gateOpen: boolean, allowEnemyGates: boolean): WalkGrid => {
      const key = `${team}_${gateOpen ? 1 : 0}_${allowEnemyGates ? 1 : 0}`;
      let w = walkCache.get(key);
      if (!w) {
        w = buildWalkGrid(this.buildings, this.activeTeams, team, gateOpen, allowEnemyGates);
        walkCache.set(key, w);
      }
      return w;
    };

    // Group living units per team once for crisp formation row assignment
    const teamUnitLists = new Map<TeamId, UnitEntity[]>();
    for (const u of this.units) {
      if (u.dead || u.koTimer > 0) continue;
      let list = teamUnitLists.get(u.team);
      if (!list) {
        list = [];
        teamUnitLists.set(u.team, list);
      }
      list.push(u);
    }

    for (const u of this.units) {
      if (u.dead) continue;
      if (u.koTimer > 0) {
        u.koTimer -= dt;
        if (u.koTimer <= 0) u.dead = true;
        continue;
      }

      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 5.5);
      if (u.wobble > 0) u.wobble = Math.max(0, u.wobble - dt * 4.5);
      if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 4.0);
      if (u.cooldown > 0) u.cooldown -= dt;
      if (u.spikeTimer > 0) u.spikeTimer -= dt;
      if (u.pathTimer && u.pathTimer > 0) u.pathTimer -= dt;
      if (u.dropTimer && u.dropTimer > 0) {
        u.dropTimer = Math.max(0, u.dropTimer - dt);
        if (u.dropTimer === 0) {
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
          this.emit({ type: 'explosion', x: u.x, y: 0.4, z: u.z, color: 0xfacc15, intensity: 1.5 });
        }
        continue;
      }

      const owner = this.players[u.team];
      if (!owner || !owner.alive) {
        u.koTimer = 0.35;
        continue;
      }

      const def = UNIT_DEFS[u.type];
      const zone = CORNER_ZONES[u.team];
      const teamUnits = teamUnitLists.get(u.team) ?? [u];

      // Once a troop crosses past its front wall/gate, it stays classified as OUTSIDE!
      if (u.isInsideBase && !isUnitBehindFrontLine(u.team, u.x, u.z)) {
        u.isInsideBase = false;
      }

      const formPos = getFormationWorldPos(u.team, u, teamUnits);
      const defendOutPos = getDefendOutsideWorldPos(u.team, u, teamUnits);

      // Strict Gate & Stance routing:
      // - Troops INSIDE behind a CLOSED gate hold inside formation waiting for gate open.
      // - Troops OUTSIDE ALWAYS stay outside (never pulled back inside on gate close!).
      // - DEFEND stance rallies outside troops (and inside troops when gate is open) just OUTSIDE the front wall/gate!
      let goalX = formPos.x;
      let goalZ = formPos.z;
      let allowOutside = false;

      if (u.isInsideBase && !owner.gateOpen) {
        allowOutside = false;
        u.releasedFromGate = false;
      } else {
        allowOutside = true;
        u.releasedFromGate = true;
        if (owner.stance === Stance.Defend) {
          goalX = defendOutPos.x;
          goalZ = defendOutPos.z;
        } else if (owner.stance === Stance.Claim) {
          goalX = Math.sin(u.id * 1.7) * 2.5;
          goalZ = Math.cos(u.id * 2.3) * 2.5;
        } else {
          const targetTeam = getNextAliveEnemy(
            u.team,
            this.activeTeams.filter((t) => this.players[t].alive),
            owner.attackTarget,
          );
          owner.attackTarget = targetTeam;
          const enemyKeep = this.buildings.find((b) => b.team === targetTeam && b.type === 'keep');
          if (enemyKeep) {
            goalX = enemyKeep.x;
            goalZ = enemyKeep.z;
          } else {
            goalX = 0;
            goalZ = 0;
          }
        }
      }

      // Target acquisition: inside troops with closed gate only fire ranged defensively; outside troops actively engage!
      const target = !allowOutside
        ? this.findDefensiveRangedTarget(u)
        : this.findTargetForUnit(u, true);

      let steerTargetX = goalX;
      let steerTargetZ = goalZ;
      let shouldMove = true;
      let moveDirX = 0;
      let moveDirZ = 0;

      if (target) {
        const tx = target.x;
        const tz = target.z;
        const targetRadius = target.radius;
        const dist = Math.hypot(tx - u.x, tz - u.z);
        const effRange = def.attackRange + targetRadius;

        if (dist <= effRange) {
          shouldMove = false;
          u.facing = Math.atan2(tx - u.x, tz - u.z);
          if (u.cooldown <= 0) {
            u.cooldown = def.attackCooldown;
            u.attackAnim = 1;
            const unitDmg = Math.round(def.damage * getUnitLevelMults(u.level ?? 1).damage);
            if (def.selfDestruct) {
              this.applySplashDamage(u.team, u.x, u.z, def.splashRadius ?? 2.8, unitDmg, def.damageClass);
              this.emit({ type: 'explosion', x: u.x, y: 0.7, z: u.z, color: 0xf97316, intensity: 1.2 });
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
              u.hp = 0;
              u.koTimer = 0.25;
              continue;
            } else if (def.projectile) {
              const sy = groundHeightAt(u.x, u.z) + 0.95;
              this.fireProjectile(
                u.team,
                def.projectile,
                u.x + Math.sin(u.facing) * 0.45,
                sy,
                u.z + Math.cos(u.facing) * 0.45,
                tx,
                target.isBuilding ? 1.0 : groundHeightAt(tx, tz) + 0.55,
                tz,
                target.id,
                target.isBuilding,
                unitDmg,
                def.damageClass,
                def.splashRadius ?? 0,
              );
              this.emit({
                type: def.projectile === 'orb' ? 'orb' : 'arrow',
                x: u.x,
                y: sy,
                z: u.z,
              });
            } else if (def.splashRadius && def.splashRadius > 0) {
              // Heavy Boss Toy cleave splash against walls, buildings & clustered troops!
              this.applySplashDamage(u.team, tx, tz, def.splashRadius, unitDmg, def.damageClass);
              this.emit({ type: 'explosion', x: tx, y: 0.65, z: tz, color: 0xfacc15, intensity: 1.15 });
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
            } else {
              this.applyDamageToEntity(
                u.team,
                target.id,
                target.isBuilding,
                unitDmg,
                def.damageClass,
                u.x,
                u.z,
              );
              this.emit({
                type: def.isSiege ? 'crumble' : 'sword',
                x: tx,
                y: 0.6,
                z: tz,
              });
              if (def.isSiege) {
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
              }
            }
          }
        } else if (allowOutside) {
          steerTargetX = tx;
          steerTargetZ = tz;
        } else {
          // Gate closed or strict DEFEND: hold formation slot!
          steerTargetX = goalX;
          steerTargetZ = goalZ;
        }
      }

      if (shouldMove) {
        const distToGoal = Math.hypot(steerTargetX - u.x, steerTargetZ - u.z);
        if (distToGoal <= (allowOutside ? 0.85 : 0.42)) {
          shouldMove = false;
          // Face cleanly outward through the Gate when standing in formation!
          u.facing = lerpAngle(u.facing, Math.atan2(zone.dirToCenterX, zone.dirToCenterZ), Math.min(1, dt * 8));
        } else {
          // Obstacle-aware Grid A* pathfinding
          const needsPath = !u.path || u.path.length === 0 || (u.pathTimer ?? 0) <= 0;
          if (needsPath) {
            const walk = getWalk(u.team, owner.gateOpen, false);
            u.path = findGridPath(u.x, u.z, steerTargetX, steerTargetZ, walk, u.team, owner.gateOpen);
            u.pathTimer = 0.55 + (u.id % 5) * 0.08;
          }
          // Follow next waypoint
          while (u.path && u.path.length > 1) {
            const wp = u.path[0];
            if (Math.hypot(wp.x - u.x, wp.z - u.z) < 0.95) {
              u.path.shift();
            } else {
              break;
            }
          }
          const wp = u.path && u.path.length > 0 ? u.path[0] : { x: steerTargetX, z: steerTargetZ };
          const wdx = wp.x - u.x;
          const wdz = wp.z - u.z;
          const wdist = Math.hypot(wdx, wdz) || 1;
          moveDirX = wdx / wdist;
          moveDirZ = wdz / wdist;
        }
      }

      // Soft separation steering from nearby units so formations & armies stay neat
      let sepX = 0;
      let sepZ = 0;
      for (const other of this.units) {
        if (other.id === u.id || other.dead || other.koTimer > 0) continue;
        const dx = u.x - other.x;
        const dz = u.z - other.z;
        const minSep = def.radius + UNIT_DEFS[other.type].radius + 0.14;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push * 2.0;
          sepZ += (dz / d) * push * 2.0;
        }
      }

      if (shouldMove) {
        const speed = def.moveSpeed;
        const vx = moveDirX * speed + sepX;
        const vz = moveDirZ * speed + sepZ;
        u.vx = vx;
        u.vz = vz;
        u.x += vx * dt;
        u.z += vz * dt;
        if (Math.hypot(moveDirX, moveDirZ) > 0.1) {
          u.facing = lerpAngle(u.facing, Math.atan2(moveDirX, moveDirZ), Math.min(1, dt * 10));
        }
        u.walkPhase += Math.hypot(vx, vz) * dt * 2.8;
      } else {
        u.vx = 0;
        u.vz = 0;
        u.x += sepX * dt * 0.45;
        u.z += sepZ * dt * 0.45;
      }

      // ONLY keep newly spawned INSIDE troops behind their CLOSED gate (never pull outside troops back in!)
      if (u.isInsideBase && !owner.gateOpen) {
        const cgx = Math.floor(u.x / TILE_SIZE + GRID_SIZE / 2);
        const cgz = Math.floor(u.z / TILE_SIZE + GRID_SIZE / 2);
        if (!isInsidePocketInterior(u.team, cgx, cgz)) {
          const backX = formPos.x - u.x;
          const backZ = formPos.z - u.z;
          const d = Math.hypot(backX, backZ) || 1;
          u.x += (backX / d) * def.moveSpeed * dt * 1.6;
          u.z += (backZ / d) * def.moveSpeed * dt * 1.6;
        }
      }

      // Solid collisions with flanking cliffs
      const halfCliff = TILE_SIZE * 0.5;
      for (const cliff of cliffs) {
        const closestX = Math.max(cliff.x - halfCliff, Math.min(u.x, cliff.x + halfCliff));
        const closestZ = Math.max(cliff.z - halfCliff, Math.min(u.z, cliff.z + halfCliff));
        const dx = u.x - closestX;
        const dz = u.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < def.radius * def.radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.001) {
            u.x += (dx / dist) * (def.radius - dist);
            u.z += (dz / dist) * (def.radius - dist);
          } else {
            const outX = u.x - cliff.x;
            const outZ = u.z - cliff.z;
            const od = Math.hypot(outX, outZ) || 1;
            u.x = cliff.x + (outX / od) * (halfCliff + def.radius);
            u.z = cliff.z + (outZ / od) * (halfCliff + def.radius);
          }
        }
      }

      // Resolve collisions with solid buildings & closed gates + Spike traps!
      for (const b of this.buildings) {
        const bDef = BUILDING_DEFS[b.type];
        if (b.type === 'spike' && b.team !== u.team && u.spikeTimer <= 0) {
          const d = Math.hypot(u.x - b.x, u.z - b.z);
          if (d < TILE_SIZE * 0.65) {
            u.spikeTimer = 0.65;
            this.applyDamageToEntity(b.team, u.id, false, bDef.spikeDamage ?? 28, 'spike', b.x, b.z);
            this.emit({ type: 'sword', x: u.x, y: 0.4, z: u.z });
          }
          continue;
        }
        if (!bDef.blocksMovement) continue;
        // Open Gate completely disables its collision collider so troops march smoothly without snagging!
        if (bDef.isGate && this.players[b.team].gateOpen) continue;

        // Closed Gate acts as a clean diagonal barrier spanning the proportional archway
        if (bDef.isGate) {
          const zOwner = CORNER_ZONES[b.team];
          const fX = zOwner.dirToCenterX * Math.SQRT1_2;
          const fZ = zOwner.dirToCenterZ * Math.SQRT1_2;
          const pX = -fZ;
          const pZ = fX;
          const rx = u.x - b.x;
          const rz = u.z - b.z;
          const along = rx * fX + rz * fZ;
          const lateral = rx * pX + rz * pZ;
          const halfSpan = 2.45;
          const halfThick = 0.56 + def.radius;
          if (Math.abs(lateral) < halfSpan && Math.abs(along) < halfThick) {
            // Inside friendly troops stay inside (-1); outside friendly troops stay outside (+1)!
            const side = u.team === b.team ? (u.isInsideBase ? -1 : 1) : along >= 0 ? 1 : -1;
            const targetAlong = side * halfThick;
            u.x += (targetAlong - along) * fX;
            u.z += (targetAlong - along) * fZ;
          }
          continue;
        }

        const halfB = bDef.footprint * TILE_SIZE * 0.46;
        const closestX = Math.max(b.x - halfB, Math.min(u.x, b.x + halfB));
        const closestZ = Math.max(b.z - halfB, Math.min(u.z, b.z + halfB));
        const dx = u.x - closestX;
        const dz = u.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < def.radius * def.radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.001) {
            const push = def.radius - dist;
            u.x += (dx / dist) * push;
            u.z += (dz / dist) * push;
          } else {
            const outX = u.x - b.x;
            const outZ = u.z - b.z;
            const od = Math.hypot(outX, outZ) || 1;
            u.x = b.x + (outX / od) * (halfB + def.radius);
            u.z = b.z + (outZ / od) * (halfB + def.radius);
          }
        }
      }

      // Arena valley wall clamp
      u.x = Math.max(-halfBound, Math.min(halfBound, u.x));
      u.z = Math.max(-halfBound, Math.min(halfBound, u.z));
    }

    // Remove finished dead units periodically
    this.units = this.units.filter((u) => !u.dead);
  }

  private findDefensiveRangedTarget(
    u: UnitEntity,
  ): { id: number; x: number; z: number; isBuilding: boolean; radius: number } | null {
    const def = UNIT_DEFS[u.type];
    if (!def.projectile) return null;
    let best: { id: number; x: number; z: number; isBuilding: boolean; radius: number; d: number } | null = null;
    for (const other of this.units) {
      if (other.team === u.team || other.dead || other.koTimer > 0) continue;
      const d = Math.hypot(other.x - u.x, other.z - u.z);
      if (d <= def.attackRange + UNIT_DEFS[other.type].radius && (!best || d < best.d)) {
        best = { id: other.id, x: other.x, z: other.z, isBuilding: false, radius: UNIT_DEFS[other.type].radius, d };
      }
    }
    return best;
  }

  private findTargetForUnit(
    u: UnitEntity,
    allowOutside: boolean,
  ): { id: number; x: number; z: number; isBuilding: boolean; radius: number } | null {
    const owner = this.players[u.team];
    const unitDef = UNIT_DEFS[u.type];
    const aggroRange = !allowOutside ? 10.5 : unitDef.isSiege || u.type === 'sapper' ? 16 : 12.5;

    let best: { id: number; x: number; z: number; isBuilding: boolean; radius: number; score: number } | null = null;

    // Cache breach state per enemy team so attackers skip empty walls once a gap exists
    const breachedCache = new Map<TeamId, boolean>();
    const isTeamBreached = (t: TeamId): boolean => {
      let val = breachedCache.get(t);
      if (val === undefined) {
        val = hasEnemyBreach(t, this.buildings);
        breachedCache.set(t, val);
      }
      return val;
    };

    const buildingPriorityBonus = (b: BuildingEntity): number => {
      if (b.type === 'keep') return -9;
      if (BUILDING_DEFS[b.type].spawnsUnit) return -7;
      if (b.type === 'catapult' || b.type === 'watchtower') return -5;
      if (BUILDING_DEFS[b.type].isGate || BUILDING_DEFS[b.type].isWall) {
        return isTeamBreached(b.team) ? 0 : -6;
      }
      return -2;
    };

    // Sappers, Battering Rams & Golden Titans prioritize walls/gates BEFORE breach, then pour INSIDE for Keep & spawners!
    if (u.type === 'sapper' || u.type === 'ram' || u.type === 'golem') {
      for (const b of this.buildings) {
        if (b.team === u.team || b.type === 'spike') continue;
        // Once enemy perimeter is breached, IGNORE undefended/empty walls completely!
        if (isTeamBreached(b.team) && b.type === 'wall' && !isWallMounted(b, this.buildings)) continue;
        const d = Math.hypot(b.x - u.x, b.z - u.z);
        if (!allowOutside && d > 12) continue;
        const bDef = BUILDING_DEFS[b.type];
        const score = d + buildingPriorityBonus(b);
        if (!best || score < best.score) {
          best = {
            id: b.id,
            x: b.x,
            z: b.z,
            isBuilding: true,
            radius: bDef.footprint * TILE_SIZE * 0.48,
            score,
          };
        }
      }
      if (best && (owner.stance === Stance.Attack || best.score < 8)) return best;
    }

    // Look for nearby enemy units first
    for (const other of this.units) {
      if (other.team === u.team || other.dead || other.koTimer > 0) continue;
      const d = Math.hypot(other.x - u.x, other.z - u.z);
      if (d > aggroRange) continue;
      // Cavalry flanks archers/siege units preferentially
      let score = d;
      if (unitDef.isCavalry && (other.type === 'archer' || other.type === 'mage')) score -= 3.5;
      if (!best || score < best.score) {
        best = {
          id: other.id,
          x: other.x,
          z: other.z,
          isBuilding: false,
          radius: UNIT_DEFS[other.type].radius,
          score,
        };
      }
    }
    if (best) return best;

    // Then check enemy buildings within aggro range (or along attack path)
    const targetTeam = getNextAliveEnemy(
      u.team,
      this.activeTeams.filter((t) => this.players[t].alive),
      owner.attackTarget,
    );

    for (const b of this.buildings) {
      if (b.team === u.team || b.type === 'spike') continue;
      // Once enemy wall/gate is breached, IGNORE empty walls and march straight inside!
      if (isTeamBreached(b.team) && b.type === 'wall' && !isWallMounted(b, this.buildings)) continue;
      const d = Math.hypot(b.x - u.x, b.z - u.z);
      const isPreferredTarget = owner.stance === Stance.Attack && b.team === targetTeam;
      if (d <= aggroRange || isPreferredTarget) {
        const bDef = BUILDING_DEFS[b.type];
        const score = d + (isPreferredTarget ? -12 : 0) + buildingPriorityBonus(b);
        if (!best || score < best.score) {
          best = {
            id: b.id,
            x: b.x,
            z: b.z,
            isBuilding: true,
            radius: bDef.footprint * TILE_SIZE * 0.48,
            score,
          };
        }
      }
    }

    return best;
  }

  private fireProjectile(
    team: TeamId,
    kind: ProjectileEntity['kind'],
    startX: number,
    startY: number,
    startZ: number,
    targetX: number,
    targetY: number,
    targetZ: number,
    targetId: number | null,
    targetIsBuilding: boolean,
    damage: number,
    damageClass: ProjectileEntity['damageClass'],
    splashRadius: number,
  ) {
    const dist = Math.hypot(targetX - startX, targetZ - startZ);
    const speed =
      kind === 'bolt'
        ? 28
        : kind === 'cannonball'
          ? 19
          : kind === 'golden_strike'
            ? 14
            : kind === 'boulder'
              ? 11.5
              : kind === 'orb'
                ? 13
                : 20;
    const duration = Math.max(kind === 'golden_strike' ? 1.1 : 0.18, dist / speed);
    const arcHeight =
      kind === 'golden_strike'
        ? Math.max(13, dist * 0.55)
        : kind === 'boulder'
          ? Math.max(7.2, Math.min(12.5, dist * 0.48))
          : kind === 'cannonball'
            ? Math.max(1.4, dist * 0.16)
            : kind === 'arrow'
              ? Math.max(1.1, dist * 0.18)
              : 0.55;

    this.projectiles.push({
      id: this.nextId++,
      kind,
      team,
      startX,
      startY,
      startZ,
      targetX,
      targetY,
      targetZ,
      targetId,
      targetIsBuilding,
      x: startX,
      y: startY,
      z: startZ,
      progress: 0,
      duration,
      arcHeight,
      damage,
      damageClass,
      splashRadius,
    });
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      // Light homing for non-artillery projectiles so moving toys feel crisp
      if (p.kind !== 'boulder' && p.targetId !== null) {
        if (p.targetIsBuilding) {
          const tb = this.buildings.find((b) => b.id === p.targetId);
          if (tb) {
            p.targetX = tb.x;
            p.targetZ = tb.z;
          }
        } else {
          const tu = this.units.find((u) => u.id === p.targetId && !u.dead && u.koTimer <= 0);
          if (tu) {
            p.targetX = tu.x;
            p.targetZ = tu.z;
            p.targetY = groundHeightAt(tu.x, tu.z) + 0.55;
          }
        }
      }

      p.progress += dt / p.duration;
      const t = Math.min(1, p.progress);
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.z = p.startZ + (p.targetZ - p.startZ) * t;
      const baseLineY = p.startY + (p.targetY - p.startY) * t;
      p.y = baseLineY + Math.sin(t * Math.PI) * p.arcHeight;

      if (p.progress >= 1) {
        if (p.splashRadius > 0) {
          this.applySplashDamage(p.team, p.targetX, p.targetZ, p.splashRadius, p.damage, p.damageClass);
          if (p.kind === 'boulder' || p.kind === 'cannonball') {
            this.emit({ type: 'explosion', x: p.targetX, y: p.targetY, z: p.targetZ, color: 0xfb923c, intensity: 0.9 });
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
          } else if (p.kind === 'orb') {
            this.emit({ type: 'explosion', x: p.targetX, y: p.targetY, z: p.targetZ, color: 0xc084fc, intensity: 0.65 });
          }
        } else if (p.targetId !== null) {
          this.applyDamageToEntity(p.team, p.targetId, p.targetIsBuilding, p.damage, p.damageClass, p.startX, p.startZ);
          if (p.kind === 'golden_strike') {
            this.addPopup(p.targetX, 4.6, p.targetZ, `-${p.damage}!`, '#FDE047');
            this.emit({ type: 'explosion', x: p.targetX, y: 1.5, z: p.targetZ, color: 0xfacc15, intensity: 2.3 });
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.72);
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
          }
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  private applySplashDamage(
    attackerTeam: TeamId,
    cx: number,
    cz: number,
    radius: number,
    damage: number,
    damageClass: ProjectileEntity['damageClass'],
  ) {
    for (const u of this.units) {
      if (u.team === attackerTeam || u.dead || u.koTimer > 0) continue;
      const d = Math.hypot(u.x - cx, u.z - cz);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.45;
        this.applyDamageToEntity(attackerTeam, u.id, false, damage * falloff, damageClass, cx, cz);
      }
    }
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (!b || b.team === attackerTeam) continue;
      const bDef = BUILDING_DEFS[b.type];
      const d = Math.hypot(b.x - cx, b.z - cz) - bDef.footprint * 0.55;
      if (d <= radius) {
        this.applyDamageToEntity(attackerTeam, b.id, true, damage, damageClass, cx, cz);
      }
    }
  }

  private applyDamageToEntity(
    attackerTeam: TeamId,
    targetId: number,
    isBuilding: boolean,
    rawDamage: number,
    damageClass: ProjectileEntity['damageClass'],
    sourceX: number,
    sourceZ: number,
  ) {
    const attacker = this.players[attackerTeam];
    if (!attacker) return;

    if (isBuilding) {
      const idx = this.buildings.findIndex((b) => b.id === targetId);
      if (idx === -1) return;
      const b = this.buildings[idx];
      const finalDmg = calculateDamage(rawDamage, damageClass, true, b.type);
      b.hp -= finalDmg;
      b.hitFlash = 1;
      b.wobble = 1;

      if (b.hp <= 0) {
        const victim = this.players[b.team];
        const bDef = BUILDING_DEFS[b.type];
        const bounty = calculateBounty(bDef.bounty, b.team, this.crownHolder, victim.gold, attacker.gold);
        attacker.gold += bounty;
        attacker.goldEarned += bounty;
        attacker.buildingsDestroyed += 1;
        victim.buildingsLost += 1;

        this.buildings.splice(idx, 1);
        if (this.selectedBuildingId === b.id) this.selectedBuildingId = null;

        // Immediately collapse any turret/mount sitting atop a destroyed wall (never leave floating mounts!)
        if (b.type === 'wall') {
          for (let mi = this.buildings.length - 1; mi >= 0; mi--) {
            const m = this.buildings[mi];
            if (
              m.team === b.team &&
              m.gx === b.gx &&
              m.gz === b.gz &&
              BUILDING_DEFS[m.type].placement === 'wall'
            ) {
              const mDef = BUILDING_DEFS[m.type];
              const mBounty = calculateBounty(mDef.bounty, m.team, this.crownHolder, victim.gold, attacker.gold);
              attacker.gold += mBounty;
              attacker.goldEarned += mBounty;
              attacker.buildingsDestroyed += 1;
              victim.buildingsLost += 1;
              this.buildings.splice(mi, 1);
              if (this.selectedBuildingId === m.id) this.selectedBuildingId = null;
              this.addPopup(m.x, WALL_MOUNT_HEIGHT + 1.8, m.z, `+${mBounty}g`, '#FDE047');
              this.emit({
                type: 'crumble',
                x: m.x,
                y: WALL_MOUNT_HEIGHT + 0.5,
                z: m.z,
                color: TEAM_PALETTES[m.team].primaryHex,
                intensity: 1.0,
              });
            }
          }
        }

        // Re-route armies promptly whenever a wall, gate, or structure falls (pour through fresh breaches!)
        this.invalidateAllPaths();

        this.addPopup(b.x, 2.3, b.z, `+${bounty}g`, '#FDE047');
        this.emit({
          type: 'crumble',
          x: b.x,
          y: 1.0,
          z: b.z,
          color: TEAM_PALETTES[b.team].primaryHex,
          intensity: b.type === 'keep' ? 2.4 : 1.0,
        });
        this.emit({ type: 'coin' });
        this.shakeTrauma = Math.min(1, this.shakeTrauma + (b.type === 'keep' ? 0.65 : 0.25));

        if (b.type === 'keep') {
          if (this.isPractice) {
            b.hp = Math.max(80, b.maxHp * 0.25);
            this.addPopup(b.x, 3.2, b.z, 'PRACTICE KEEP', '#FDE047');
            return;
          }
          this.hitstopTimer = 0.07;
          this.eliminateTeam(b.team);
        }
      }
      return;
    }

    const u = this.units.find((item) => item.id === targetId && !item.dead && item.koTimer <= 0);
    if (!u) return;
    const finalDmg = calculateDamage(rawDamage, damageClass, false, u.type);
    u.hp -= finalDmg;
    u.hitFlash = 1;
    u.wobble = 1;

    // Subtle knockback impulse
    const kx = u.x - sourceX;
    const kz = u.z - sourceZ;
    const kd = Math.hypot(kx, kz) || 1;
    const kb = UNIT_DEFS[u.type].isSiege ? 0.04 : 0.18;
    u.x += (kx / kd) * kb;
    u.z += (kz / kd) * kb;

    if (u.hp <= 0) {
      u.hp = 0;
      u.koTimer = 0.38;
      const victim = this.players[u.team];
      const bounty = calculateBounty(UNIT_DEFS[u.type].bounty, u.team, this.crownHolder, victim.gold, attacker.gold);
      attacker.gold += bounty;
      attacker.goldEarned += bounty;
      attacker.kills += 1;
      this.addPopup(u.x, groundHeightAt(u.x, u.z) + 1.4, u.z, `+${bounty}g`, '#FDE047');
      if (attacker.isHuman) {
        this.emit({ type: 'coin' });
      }
    }
  }

  private eliminateTeam(team: TeamId) {
    if (this.isPractice) return;
    const p = this.players[team];
    if (!p || !p.alive) return;
    p.alive = false;
    this.emit({ type: 'eliminate', color: TEAM_PALETTES[team].primaryHex });
    this.addPopup(
      CORNER_ZONES[team].rallyX ? gridToWorld(CORNER_ZONES[team].keepX, CORNER_ZONES[team].keepZ, 2).x : 0,
      3.5,
      CORNER_ZONES[team].rallyZ ? gridToWorld(CORNER_ZONES[team].keepX, CORNER_ZONES[team].keepZ, 2).z : 0,
      `${TEAM_PALETTES[team].name.toUpperCase()} OUT!`,
      TEAM_PALETTES[team].primary,
    );

    // Crumble remaining buildings
    for (const b of this.buildings) {
      if (b.team === team) {
        this.emit({ type: 'crumble', x: b.x, y: 0.9, z: b.z, color: TEAM_PALETTES[team].primaryHex, intensity: 0.8 });
      }
    }
    this.buildings = this.buildings.filter((b) => b.team !== team);
    for (const u of this.units) {
      if (u.team === team && !u.dead) u.koTimer = 0.35;
    }

    // Re-target everyone attacking the eliminated team
    const aliveTeams = this.activeTeams.filter((t) => this.players[t].alive);
    for (const t of aliveTeams) {
      if (this.players[t].attackTarget === team) {
        this.players[t].attackTarget = getNextAliveEnemy(t, aliveTeams);
      }
    }

    const winner = checkWinner(aliveTeams);
    if (winner) {
      this.winner = winner;
      this.phase = MatchPhase.Ended;
      this.emit({ type: winner === this.humanTeam ? 'victory' : 'defeat' });
    }
  }

  private updatePopups(dt: number) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      pop.y += dt * 1.4;
      if (pop.age >= pop.maxAge) {
        this.popups.splice(i, 1);
      }
    }
  }

  // ===== AI Bot Personalities =====

  private runBotPrepBuild(team: TeamId) {
    const p = this.players[team];
    const desired = this.getBotBuildOrder(p.personality ?? BotPersonality.Turtle);
    for (const type of desired) {
      if (p.gold < BUILDING_DEFS[type].cost) continue;
      this.tryBotPlace(team, type);
    }
  }

  private getBotBuildOrder(personality: BotPersonality): BuildingType[] {
    if (personality === BotPersonality.Turtle) {
      return ['wall_archer', 'archery', 'watchtower', 'repair_hut', 'knight_hall', 'ballista', 'cannon', 'catapult', 'mage_tower', 'wall_archer', 'spike'];
    }
    if (personality === BotPersonality.Rusher) {
      return ['stable', 'workshop', 'barracks', 'archery', 'wall_archer', 'spike', 'siege_yard', 'cannon', 'knight_hall'];
    }
    // HillChaser
    return ['archery', 'barracks', 'knight_hall', 'stable', 'ballista', 'watchtower', 'mage_tower', 'catapult', 'siege_yard', 'wall_archer'];
  }

  private tryBotPlace(team: TeamId, type: BuildingType): boolean {
    return this.placeBuildingAuto(team, type).ok;
  }

  private updateBots(dt: number) {
    if (this.isPractice) return;
    const aliveTeams = this.activeTeams.filter((t) => this.players[t].alive);

    for (const team of aliveTeams) {
      if (team === this.humanTeam) continue;
      const p = this.players[team];
      const pers = p.personality ?? BotPersonality.Turtle;

      // Building decisions
      p.aiBuildTimer -= dt;
      if (p.aiBuildTimer <= 0) {
        p.aiBuildTimer = 2.4 + Math.random() * 1.8;
        const order = this.getBotBuildOrder(pers);
        const ownedCounts = new Map<BuildingType, number>();
        for (const b of this.buildings) {
          if (b.team === team) ownedCounts.set(b.type, (ownedCounts.get(b.type) ?? 0) + 1);
        }
        const affordable = order.filter((t) => p.gold >= BUILDING_DEFS[t].cost);
        let didAct = false;
        if (affordable.length > 0 && Math.random() < 0.7) {
          // Prefer types we have fewer of
          affordable.sort((a, b) => (ownedCounts.get(a) ?? 0) - (ownedCounts.get(b) ?? 0));
          didAct = this.tryBotPlace(team, affordable[0]);
        }
        // Late-game bot upgrades & Golden Titan boss call-ins
        if (!didAct && this.elapsedWarTime > 30) {
          const keep = this.buildings.find((b) => b.team === team && b.type === 'keep');
          if (keep && keep.level >= 3 && p.bossCooldown <= 0 && p.gold >= BOSS_COST) {
            this.summonBoss(team);
          } else if (keep && keep.level < 3 && p.gold >= (getUpgradeCost('keep', keep.level) ?? 99999)) {
            this.upgradeBuilding(team, keep.id);
          } else {
            const upgradables = this.buildings
              .filter((b) => b.team === team && b.level < 3 && b.type !== 'wall' && b.type !== 'gate')
              .sort((a, b) => a.level - b.level);
            for (const cand of upgradables) {
              const cost = getUpgradeCost(cand.type, cand.level);
              if (cost !== null && p.gold >= cost) {
                this.upgradeBuilding(team, cand.id);
                break;
              }
            }
          }
        }
      }

      // Gate wave cycle (Turtle gathers big wave before opening; Rusher opens often!)
      p.aiGateTimer -= dt;
      const myPop = getTeamPopUsed(team, this.units);
      if (p.aiGateTimer <= 0) {
        if (pers === BotPersonality.Turtle) {
          p.aiGateTimer = 6.5;
          if (!p.gateOpen && myPop >= 8) this.toggleGate(team, true);
          else if (p.gateOpen && myPop < 4) this.toggleGate(team, false);
        } else if (pers === BotPersonality.Rusher) {
          p.aiGateTimer = 4.2;
          if (myPop >= 4) this.toggleGate(team, true);
        } else {
          p.aiGateTimer = 4.8;
          if (myPop >= 5) this.toggleGate(team, true);
        }
      }

      // Stance decisions
      p.aiStanceTimer -= dt;
      if (p.aiStanceTimer <= 0) {
        p.aiStanceTimer = 6 + Math.random() * 5;
        const enemies = aliveTeams.filter((t) => t !== team);
        if (enemies.length === 0) continue;
        const target =
          this.crownHolder && this.crownHolder !== team && Math.random() < 0.65
            ? this.crownHolder
            : enemies[Math.floor(Math.random() * enemies.length)];

        if (pers === BotPersonality.HillChaser) {
          if (this.crownHolder === team && myPop >= 14) {
            this.setStance(team, Stance.Attack, target);
          } else {
            this.setStance(team, Stance.Claim);
          }
        } else if (pers === BotPersonality.Rusher) {
          if (myPop >= 7 || this.elapsedWarTime > 12) {
            this.setStance(team, Stance.Attack, target);
          } else {
            this.setStance(team, Stance.Claim);
          }
        } else {
          // Turtle
          if (myPop >= 15) {
            this.setStance(team, Stance.Attack, target);
          } else if (this.elapsedWarTime > 20 && this.crownHolder !== team) {
            this.setStance(team, Stance.Claim);
          } else {
            this.setStance(team, Stance.Defend);
          }
        }
      }
    }
  }

  getSnapshot(): MatchSnapshot {
    const playersSnap = {} as MatchSnapshot['players'];
    const hillProgress = {
      [TeamId.Blue]: 0,
      [TeamId.Red]: 0,
      [TeamId.Yellow]: 0,
      [TeamId.Green]: 0,
    };

    for (const u of this.units) {
      if (!u.dead && u.koTimer <= 0 && isOnCenterHill(u.x, u.z)) {
        hillProgress[u.team] += UNIT_DEFS[u.type].popCost;
      }
    }

    for (const team of Object.values(TeamId)) {
      const p = this.players[team];
      const keep = this.buildings.find((b) => b.team === team && b.type === 'keep');
      const keepLevel = keep ? keep.level : 1;
      playersSnap[team] = {
        id: team,
        isHuman: p.isHuman,
        alive: p.alive,
        gold: Math.floor(p.gold),
        popUsed: getTeamPopUsed(team, this.units),
        popCap: POP_CAP,
        stance: p.stance,
        attackTarget: p.attackTarget,
        gateOpen: p.gateOpen,
        kills: p.kills,
        goldEarned: Math.floor(p.goldEarned),
        buildingsDestroyed: p.buildingsDestroyed,
        buildingsLost: p.buildingsLost,
        keepHp: keep ? Math.ceil(keep.hp) : 0,
        keepMaxHp: keep ? keep.maxHp : BUILDING_DEFS.keep.maxHp,
        keepLevel,
        bossCooldown: Math.ceil(p.bossCooldown),
        bossCost: BOSS_COST,
        bossUnlocked: keepLevel >= 3,
        personality: p.personality,
      };
    }

    let selectedSnap: MatchSnapshot['selectedBuilding'] = null;
    if (this.selectedBuildingId !== null) {
      const b = this.buildings.find((item) => item.id === this.selectedBuildingId);
      if (b) {
        const def = BUILDING_DEFS[b.type];
        const canModify = b.team === this.humanTeam && !b.preBuilt && b.type !== 'keep' && this.phase !== MatchPhase.Ended;
        const canMove = canModify && this.phase === MatchPhase.Prep;
        const upgradeCost = b.team === this.humanTeam ? getUpgradeCost(b.type, b.level) : null;
        const canUpgrade =
          b.team === this.humanTeam &&
          this.phase !== MatchPhase.Ended &&
          upgradeCost !== null &&
          this.players[this.humanTeam].gold >= upgradeCost;
        const nextRespawn = b.spawnTimers.length > 0 ? Math.max(0, Math.min(...b.spawnTimers)) : 0;
        selectedSnap = {
          id: b.id,
          type: b.type,
          level: b.level,
          upgradeCost,
          canUpgrade,
          team: b.team,
          hp: Math.ceil(b.hp),
          maxHp: b.maxHp,
          gx: b.gx,
          gz: b.gz,
          refundAmount: getRefundAmount(b.type, this.phase, b.investedGold),
          canModify,
          canMove,
          activeUnits: b.spawnedUnitIds.length,
          maxUnits: def.maxUnits ?? 0,
          nextRespawn,
        };
      }
    }

    return {
      phase: this.phase,
      isPractice: this.isPractice,
      playerCount: this.playerCount,
      prepTimer: Math.max(0, Math.ceil(this.prepTimer)),
      elapsedWarTime: this.elapsedWarTime,
      suddenDeathActive: this.suddenDeathActive,
      suddenDeathCountdown: Math.max(0, Math.ceil(SUDDEN_DEATH_START - this.elapsedWarTime)),
      siegeStrikeTimer: Math.max(0, Math.ceil(this.siegeStrikeTimer)),
      suddenDeathBannerTimer: this.suddenDeathBannerTimer,
      timeScale: this.timeScale,
      paused: this.paused,
      humanTeam: this.humanTeam,
      humanAlive: this.players[this.humanTeam].alive,
      winner: this.winner,
      crownHolder: this.crownHolder,
      hillProgress,
      players: playersSnap,
      activeTeams: [...this.activeTeams],
      selectedBuilding: selectedSnap,
      spectating: !this.players[this.humanTeam].alive && this.phase !== MatchPhase.Ended,
    };
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}
