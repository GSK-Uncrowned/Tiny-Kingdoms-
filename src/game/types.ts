export enum TeamId {
  Blue = 'blue',
  Red = 'red',
  Yellow = 'yellow',
  Green = 'green',
}

export enum MatchPhase {
  Prep = 'prep',
  War = 'war',
  Ended = 'ended',
}

export enum Stance {
  Defend = 'defend',
  Claim = 'claim',
  Attack = 'attack',
}

export enum BotPersonality {
  Turtle = 'turtle',
  Rusher = 'rusher',
  HillChaser = 'hill_chaser',
}

export type BuildingType =
  | 'keep'
  | 'wall'
  | 'gate'
  | 'barracks'
  | 'archery'
  | 'spike'
  | 'knight_hall'
  | 'stable'
  | 'wall_archer'
  | 'watchtower'
  | 'repair_hut'
  | 'mage_tower'
  | 'workshop'
  | 'siege_yard'
  | 'cannon'
  | 'catapult'
  | 'ballista';

export type UnitType =
  | 'swordsman'
  | 'knight'
  | 'archer'
  | 'cavalry'
  | 'mage'
  | 'sapper'
  | 'ram'
  | 'golem';

export type ProjectileKind =
  | 'arrow'
  | 'bolt'
  | 'cannonball'
  | 'boulder'
  | 'orb'
  | 'golden_strike';

export type DamageClass =
  | 'melee'
  | 'arrow'
  | 'bolt'
  | 'siege'
  | 'magic'
  | 'explosion'
  | 'spike';

export interface TeamPalette {
  id: TeamId;
  name: string;
  primary: string;
  primaryHex: number;
  dark: string;
  darkHex: number;
  light: string;
  lightHex: number;
  zoneTint: string;
  zoneHex: number;
}

export const TEAM_PALETTES: Record<TeamId, TeamPalette> = {
  [TeamId.Blue]: {
    id: TeamId.Blue,
    name: 'Blue',
    primary: '#2F80ED',
    primaryHex: 0x2f80ed,
    dark: '#1A4E99',
    darkHex: 0x1a4e99,
    light: '#8EC5FF',
    lightHex: 0x8ec5ff,
    zoneTint: 'rgba(47, 128, 237, 0.22)',
    zoneHex: 0x60a5fa,
  },
  [TeamId.Red]: {
    id: TeamId.Red,
    name: 'Red',
    primary: '#EB5757',
    primaryHex: 0xeb5757,
    dark: '#A32A2A',
    darkHex: 0xa32a2a,
    light: '#FF9E9E',
    lightHex: 0xff9e9e,
    zoneTint: 'rgba(235, 87, 87, 0.22)',
    zoneHex: 0xf87171,
  },
  [TeamId.Yellow]: {
    id: TeamId.Yellow,
    name: 'Yellow',
    primary: '#F2C94C',
    primaryHex: 0xf2c94c,
    dark: '#B5850B',
    darkHex: 0xb5850b,
    light: '#FFE999',
    lightHex: 0xffe999,
    zoneTint: 'rgba(242, 201, 76, 0.24)',
    zoneHex: 0xfacc15,
  },
  [TeamId.Green]: {
    id: TeamId.Green,
    name: 'Green',
    primary: '#27AE60',
    primaryHex: 0x27ae60,
    dark: '#166E3B',
    darkHex: 0x166e3b,
    light: '#7CE8A5',
    lightHex: 0x7ce8a5,
    zoneTint: 'rgba(39, 174, 96, 0.22)',
    zoneHex: 0x4ade80,
  },
};

export const GRID_SIZE = 30;
export const TILE_SIZE = 1.8;
export const ARENA_SIZE = GRID_SIZE * TILE_SIZE; // 54.0
export const HILL_RADIUS = 6.2;
export const HILL_HEIGHT = 1.25;
export const POP_CAP = 35;
export const PREP_DURATION = 50; // seconds
export const STARTING_GOLD = 420;
export const BASE_PASSIVE_GOLD_PER_SEC = 7;
export const HILL_GOLD_MULTIPLIER = 2;
export const SUDDEN_DEATH_START = 240; // 4:00 war time
export const SIEGE_STRIKE_INTERVAL = 15; // seconds between Golden Hill strikes
export const SIEGE_STRIKE_DAMAGE = 280;
export const BOSS_COST = 520;
export const BOSS_COOLDOWN = 45; // seconds (repeatable)

export type PlacementKind = 'fixed' | 'pad' | 'wall' | 'trap';

export interface BuildZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  keepX: number; // 2x2 top-left corner gx
  keepZ: number; // 2x2 top-left corner gz
  rallyX: number; // grid coordinate of designated Spawn/Rally pad
  rallyZ: number;
  dirToCenterX: number;
  dirToCenterZ: number;
}

export const CORNER_ZONES: Record<TeamId, BuildZone> = {
  [TeamId.Blue]: {
    minX: 0,
    maxX: 10,
    minZ: 19,
    maxZ: 29,
    keepX: 1,
    keepZ: 27,
    rallyX: 5.5,
    rallyZ: 23.5,
    dirToCenterX: 1,
    dirToCenterZ: -1,
  },
  [TeamId.Red]: {
    minX: 19,
    maxX: 29,
    minZ: 0,
    maxZ: 10,
    keepX: 27,
    keepZ: 1,
    rallyX: 23.5,
    rallyZ: 5.5,
    dirToCenterX: -1,
    dirToCenterZ: 1,
  },
  [TeamId.Yellow]: {
    minX: 0,
    maxX: 10,
    minZ: 0,
    maxZ: 10,
    keepX: 1,
    keepZ: 1,
    rallyX: 5.5,
    rallyZ: 5.5,
    dirToCenterX: 1,
    dirToCenterZ: 1,
  },
  [TeamId.Green]: {
    minX: 19,
    maxX: 29,
    minZ: 19,
    maxZ: 29,
    keepX: 27,
    keepZ: 27,
    rallyX: 23.5,
    rallyZ: 23.5,
    dirToCenterX: -1,
    dirToCenterZ: -1,
  },
};

export interface BuildingDef {
  type: BuildingType;
  name: string;
  shortName: string;
  tier: 1 | 2 | 3;
  cost: number;
  maxHp: number;
  footprint: 1 | 2;
  role: string;
  bounty: number;
  placement: PlacementKind;
  // Spawner stats
  spawnsUnit?: UnitType;
  maxUnits?: number;
  respawnTime?: number;
  // Combat / Tower stats
  attackRange?: number;
  attackDamage?: number;
  attackCooldown?: number;
  projectile?: ProjectileKind;
  damageClass?: DamageClass;
  splashRadius?: number;
  // Support stats
  healRange?: number;
  healPerSec?: number;
  // Spike damage
  spikeDamage?: number;
  // Flags
  blocksMovement?: boolean;
  isGate?: boolean;
  isWall?: boolean;
  buildable?: boolean;
}

export interface UnitDef {
  type: UnitType;
  name: string;
  hp: number;
  damage: number;
  damageClass: DamageClass;
  attackRange: number;
  attackCooldown: number;
  moveSpeed: number;
  radius: number;
  popCost: number;
  bounty: number;
  projectile?: ProjectileKind;
  splashRadius?: number;
  selfDestruct?: boolean;
  arrowResist?: number; // multiplier applied to incoming arrow dmg
  isCavalry?: boolean;
  isSiege?: boolean;
}

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  keep: {
    type: 'keep',
    name: 'Main Keep',
    shortName: 'Keep',
    tier: 1,
    cost: 0,
    maxHp: 1500,
    footprint: 2,
    role: 'Protect your base',
    bounty: 250,
    placement: 'fixed',
    attackRange: 11.5,
    attackDamage: 18,
    attackCooldown: 1.5,
    projectile: 'arrow',
    damageClass: 'arrow',
    blocksMovement: true,
    buildable: false,
  },
  wall: {
    type: 'wall',
    name: 'Fort Wall',
    shortName: 'Wall',
    tier: 1,
    cost: 0,
    maxHp: 650,
    footprint: 1,
    role: 'Pre-built wall segment',
    bounty: 25,
    placement: 'fixed',
    blocksMovement: true,
    isWall: true,
    buildable: false,
  },
  gate: {
    type: 'gate',
    name: 'Gatehouse',
    shortName: 'Gate',
    tier: 1,
    cost: 0,
    maxHp: 720,
    footprint: 1,
    role: 'Opens & closes army',
    bounty: 35,
    placement: 'fixed',
    blocksMovement: true,
    isGate: true,
    isWall: true,
    buildable: false,
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    shortName: 'Swords',
    tier: 1,
    cost: 90,
    maxHp: 380,
    footprint: 1,
    role: '3 Swordsmen',
    bounty: 45,
    placement: 'pad',
    spawnsUnit: 'swordsman',
    maxUnits: 3,
    respawnTime: 5.5,
    blocksMovement: true,
    buildable: true,
  },
  archery: {
    type: 'archery',
    name: 'Archery Range',
    shortName: 'Archers',
    tier: 1,
    cost: 110,
    maxHp: 320,
    footprint: 1,
    role: '3 Archers',
    bounty: 55,
    placement: 'pad',
    spawnsUnit: 'archer',
    maxUnits: 3,
    respawnTime: 6.0,
    blocksMovement: true,
    buildable: true,
  },
  spike: {
    type: 'spike',
    name: 'Spike Trap',
    shortName: 'Spikes',
    tier: 1,
    cost: 40,
    maxHp: 220,
    footprint: 1,
    role: 'Gate trap vs Cavalry',
    bounty: 15,
    placement: 'trap',
    spikeDamage: 28,
    blocksMovement: false,
    buildable: true,
  },
  knight_hall: {
    type: 'knight_hall',
    name: 'Knight Hall',
    shortName: 'Knights',
    tier: 2,
    cost: 165,
    maxHp: 460,
    footprint: 1,
    role: '2 Shieldbearers',
    bounty: 80,
    placement: 'pad',
    spawnsUnit: 'knight',
    maxUnits: 2,
    respawnTime: 7.5,
    blocksMovement: true,
    buildable: true,
  },
  stable: {
    type: 'stable',
    name: 'Stable',
    shortName: 'Cavalry',
    tier: 2,
    cost: 160,
    maxHp: 360,
    footprint: 1,
    role: '2 Cavalry',
    bounty: 80,
    placement: 'pad',
    spawnsUnit: 'cavalry',
    maxUnits: 2,
    respawnTime: 7.0,
    blocksMovement: true,
    buildable: true,
  },
  wall_archer: {
    type: 'wall_archer',
    name: 'Archer Post',
    shortName: 'Post',
    tier: 1,
    cost: 95,
    maxHp: 340,
    footprint: 1,
    role: 'Wall mount · Rapid bow',
    bounty: 45,
    placement: 'wall',
    attackRange: 13.5,
    attackDamage: 17,
    attackCooldown: 0.92,
    projectile: 'arrow',
    damageClass: 'arrow',
    blocksMovement: false,
    buildable: true,
  },
  watchtower: {
    type: 'watchtower',
    name: 'Watchtower',
    shortName: 'Tower',
    tier: 2,
    cost: 140,
    maxHp: 420,
    footprint: 1,
    role: 'Pad · Long-range bow',
    bounty: 65,
    placement: 'pad',
    attackRange: 17.5,
    attackDamage: 25,
    attackCooldown: 1.12,
    projectile: 'arrow',
    damageClass: 'arrow',
    blocksMovement: true,
    buildable: true,
  },
  repair_hut: {
    type: 'repair_hut',
    name: 'Repair Hut',
    shortName: 'Repair',
    tier: 2,
    cost: 120,
    maxHp: 320,
    footprint: 1,
    role: 'Pad · Heals wall & base',
    bounty: 55,
    placement: 'pad',
    healRange: 11.5,
    healPerSec: 20,
    blocksMovement: true,
    buildable: true,
  },
  mage_tower: {
    type: 'mage_tower',
    name: 'Mage Tower',
    shortName: 'Mages',
    tier: 3,
    cost: 210,
    maxHp: 350,
    footprint: 1,
    role: '2 Splash Mages',
    bounty: 95,
    placement: 'pad',
    spawnsUnit: 'mage',
    maxUnits: 2,
    respawnTime: 8.5,
    blocksMovement: true,
    buildable: true,
  },
  workshop: {
    type: 'workshop',
    name: 'Bomber Shop',
    shortName: 'Sappers',
    tier: 3,
    cost: 150,
    maxHp: 320,
    footprint: 1,
    role: '2 Wall Sappers',
    bounty: 70,
    placement: 'pad',
    spawnsUnit: 'sapper',
    maxUnits: 2,
    respawnTime: 8.0,
    blocksMovement: true,
    buildable: true,
  },
  siege_yard: {
    type: 'siege_yard',
    name: 'Siege Yard',
    shortName: 'Ram',
    tier: 3,
    cost: 260,
    maxHp: 460,
    footprint: 1,
    role: '1 Battering Ram',
    bounty: 115,
    placement: 'pad',
    spawnsUnit: 'ram',
    maxUnits: 1,
    respawnTime: 13.0,
    blocksMovement: true,
    buildable: true,
  },
  cannon: {
    type: 'cannon',
    name: 'Wall Cannon',
    shortName: 'Cannon',
    tier: 3,
    cost: 220,
    maxHp: 440,
    footprint: 1,
    role: 'Wall mount · Splash',
    bounty: 100,
    placement: 'wall',
    attackRange: 19.5,
    attackDamage: 66,
    attackCooldown: 2.5,
    projectile: 'cannonball',
    damageClass: 'siege',
    splashRadius: 2.4,
    blocksMovement: false,
    buildable: true,
  },
  catapult: {
    type: 'catapult',
    name: 'Slingshot',
    shortName: 'Catapult',
    tier: 3,
    cost: 240,
    maxHp: 360,
    footprint: 1,
    role: 'Back pad · High-arc',
    bounty: 110,
    placement: 'pad',
    attackRange: 27.0,
    attackDamage: 78,
    attackCooldown: 3.3,
    projectile: 'boulder',
    damageClass: 'siege',
    splashRadius: 3.6,
    blocksMovement: true,
    buildable: true,
  },
  ballista: {
    type: 'ballista',
    name: 'Ballista',
    shortName: 'Ballista',
    tier: 2,
    cost: 185,
    maxHp: 380,
    footprint: 1,
    role: 'Wall mount · Anti-Cav',
    bounty: 90,
    placement: 'wall',
    attackRange: 18.5,
    attackDamage: 50,
    attackCooldown: 1.4,
    projectile: 'bolt',
    damageClass: 'bolt',
    blocksMovement: false,
    buildable: true,
  },
};

export const ARMORY_BY_TIER: Record<1 | 2 | 3, BuildingType[]> = {
  1: ['barracks', 'archery', 'wall_archer', 'spike'],
  2: ['knight_hall', 'stable', 'ballista', 'watchtower', 'repair_hut'],
  3: ['mage_tower', 'workshop', 'siege_yard', 'cannon', 'catapult'],
};

export const UNIT_DEFS: Record<UnitType, UnitDef> = {
  swordsman: {
    type: 'swordsman',
    name: 'Swordsman',
    hp: 95,
    damage: 14,
    damageClass: 'melee',
    attackRange: 1.25,
    attackCooldown: 0.95,
    moveSpeed: 3.6,
    radius: 0.44,
    popCost: 1,
    bounty: 12,
  },
  knight: {
    type: 'knight',
    name: 'Shieldbearer',
    hp: 225,
    damage: 20,
    damageClass: 'melee',
    attackRange: 1.35,
    attackCooldown: 1.15,
    moveSpeed: 2.7,
    radius: 0.52,
    popCost: 2,
    bounty: 24,
    arrowResist: 0.42,
  },
  archer: {
    type: 'archer',
    name: 'Archer',
    hp: 58,
    damage: 14,
    damageClass: 'arrow',
    attackRange: 9.8,
    attackCooldown: 1.25,
    moveSpeed: 3.3,
    radius: 0.4,
    popCost: 1,
    bounty: 14,
    projectile: 'arrow',
  },
  cavalry: {
    type: 'cavalry',
    name: 'Cavalry',
    hp: 150,
    damage: 28,
    damageClass: 'melee',
    attackRange: 1.65,
    attackCooldown: 1.0,
    moveSpeed: 6.2,
    radius: 0.62,
    popCost: 2,
    bounty: 28,
    isCavalry: true,
  },
  mage: {
    type: 'mage',
    name: 'Mage',
    hp: 65,
    damage: 28,
    damageClass: 'magic',
    attackRange: 10.4,
    attackCooldown: 1.9,
    moveSpeed: 3.1,
    radius: 0.44,
    popCost: 2,
    bounty: 30,
    projectile: 'orb',
    splashRadius: 2.4,
  },
  sapper: {
    type: 'sapper',
    name: 'Sapper',
    hp: 68,
    damage: 135,
    damageClass: 'explosion',
    attackRange: 1.4,
    attackCooldown: 0.8,
    moveSpeed: 5.5,
    radius: 0.42,
    popCost: 1,
    bounty: 20,
    splashRadius: 2.8,
    selfDestruct: true,
  },
  ram: {
    type: 'ram',
    name: 'Battering Ram',
    hp: 460,
    damage: 78,
    damageClass: 'siege',
    attackRange: 2.0,
    attackCooldown: 1.85,
    moveSpeed: 2.25,
    radius: 0.92,
    popCost: 3,
    bounty: 55,
    arrowResist: 0.15,
    isSiege: true,
  },
  golem: {
    type: 'golem',
    name: 'Golden Titan',
    hp: 1180,
    damage: 115,
    damageClass: 'siege',
    attackRange: 2.3,
    attackCooldown: 1.5,
    moveSpeed: 2.45,
    radius: 0.98,
    popCost: 0,
    bounty: 180,
    splashRadius: 3.1,
    arrowResist: 0.35,
    isSiege: true,
  },
};

export interface PlayerState {
  id: TeamId;
  isHuman: boolean;
  personality?: BotPersonality;
  alive: boolean;
  gold: number;
  stance: Stance;
  attackTarget: TeamId;
  gateOpen: boolean;
  kills: number;
  goldEarned: number;
  buildingsDestroyed: number;
  buildingsLost: number;
  aiBuildTimer: number;
  aiStanceTimer: number;
  aiGateTimer: number;
  bossCooldown: number;
}

export interface BuildingEntity {
  id: number;
  team: TeamId;
  type: BuildingType;
  level: 1 | 2 | 3;
  investedGold?: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  healCooldown: number;
  spawnTimers: number[]; // one slot per unit capacity
  spawnedUnitIds: number[];
  hitFlash: number;
  wobble: number;
  aimAngle: number;
  fireRecoil: number;
  isStarter?: boolean;
  preBuilt?: boolean;
  mountedOnWall?: boolean;
  buildBounce: number;
}

export interface UnitEntity {
  id: number;
  team: TeamId;
  type: UnitType;
  level?: 1 | 2 | 3;
  parentBuildingId: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  targetId: number | null;
  targetIsBuilding: boolean;
  walkPhase: number;
  attackAnim: number;
  hitFlash: number;
  wobble: number;
  koTimer: number; // >0 means popping/fading KO animation
  dead: boolean;
  spikeTimer: number;
  releasedFromGate: boolean;
  isInsideBase: boolean;
  dropTimer?: number;
  path?: Array<{ x: number; z: number }>;
  pathTimer?: number;
}

export interface ProjectileEntity {
  id: number;
  kind: ProjectileKind;
  team: TeamId;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetId: number | null;
  targetIsBuilding: boolean;
  x: number;
  y: number;
  z: number;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  damageClass: DamageClass;
  splashRadius: number;
}

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
}

export type GameEventType =
  | 'place'
  | 'refund'
  | 'cannon'
  | 'catapult'
  | 'arrow'
  | 'bolt'
  | 'orb'
  | 'sword'
  | 'explosion'
  | 'gate_open'
  | 'gate_close'
  | 'coin'
  | 'crumble'
  | 'crown'
  | 'curtain_drop'
  | 'eliminate'
  | 'victory'
  | 'defeat'
  | 'pop'
  | 'upgrade'
  | 'boss_drop'
  | 'sudden_death'
  | 'golden_strike';

export interface GameEvent {
  type: GameEventType;
  x?: number;
  y?: number;
  z?: number;
  color?: number;
  intensity?: number;
  text?: string;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  isPractice: boolean;
  playerCount: number;
  prepTimer: number;
  elapsedWarTime: number;
  suddenDeathActive: boolean;
  suddenDeathCountdown: number;
  siegeStrikeTimer: number;
  suddenDeathBannerTimer: number;
  timeScale: 1 | 2;
  paused: boolean;
  humanTeam: TeamId;
  humanAlive: boolean;
  winner: TeamId | null;
  crownHolder: TeamId | null;
  hillProgress: Record<TeamId, number>;
  players: Record<
    TeamId,
    {
      id: TeamId;
      isHuman: boolean;
      alive: boolean;
      gold: number;
      popUsed: number;
      popCap: number;
      stance: Stance;
      attackTarget: TeamId;
      gateOpen: boolean;
      kills: number;
      goldEarned: number;
      buildingsDestroyed: number;
      buildingsLost: number;
      keepHp: number;
      keepMaxHp: number;
      keepLevel: 1 | 2 | 3;
      bossCooldown: number;
      bossCost: number;
      bossUnlocked: boolean;
      personality?: BotPersonality;
    }
  >;
  activeTeams: TeamId[];
  selectedBuilding: {
    id: number;
    type: BuildingType;
    level: 1 | 2 | 3;
    upgradeCost: number | null;
    canUpgrade: boolean;
    team: TeamId;
    hp: number;
    maxHp: number;
    gx: number;
    gz: number;
    refundAmount: number;
    canModify: boolean;
    canMove: boolean;
    activeUnits: number;
    maxUnits: number;
    nextRespawn: number;
  } | null;
  spectating: boolean;
}
