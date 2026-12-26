import {
  BUILDING_DEFS,
  BuildingEntity,
  BuildingType,
  CORNER_ZONES,
  DamageClass,
  GRID_SIZE,
  HILL_HEIGHT,
  HILL_RADIUS,
  MatchPhase,
  POP_CAP,
  TEAM_PALETTES,
  TILE_SIZE,
  TeamId,
  UNIT_DEFS,
  UnitEntity,
  UnitType,
} from './types';

export interface GridCell {
  gx: number;
  gz: number;
}

export function getActiveTeams(playerCount: number): TeamId[] {
  if (playerCount <= 2) return [TeamId.Blue, TeamId.Red];
  if (playerCount === 3) return [TeamId.Blue, TeamId.Red, TeamId.Yellow];
  return [TeamId.Blue, TeamId.Red, TeamId.Yellow, TeamId.Green];
}

export function gridToWorld(gx: number, gz: number, footprint: 1 | 2 = 1): { x: number; z: number } {
  const offset = footprint === 2 ? 0.5 : 0;
  return {
    x: (gx + offset - (GRID_SIZE - 1) / 2) * TILE_SIZE,
    z: (gz + offset - (GRID_SIZE - 1) / 2) * TILE_SIZE,
  };
}

export function worldToGrid(x: number, z: number): GridCell {
  const gx = Math.floor(x / TILE_SIZE + GRID_SIZE / 2);
  const gz = Math.floor(z / TILE_SIZE + GRID_SIZE / 2);
  return { gx, gz };
}

/**
 * Maps corner-local coordinates (u, v in 0..10, where 0 is back edge and 10 faces center valley)
 * into absolute grid coordinates (gx, gz).
 */
export function localToGrid(team: TeamId, u: number, v: number): GridCell {
  const z = CORNER_ZONES[team];
  return {
    gx: z.dirToCenterX > 0 ? u : GRID_SIZE - 1 - u,
    gz: z.dirToCenterZ > 0 ? v : GRID_SIZE - 1 - v,
  };
}

/**
 * 12 neat, symmetrical town-style foundation pads arranged in orthogonal rows/avenues
 * flanking the central boulevard leading straight from Keep -> Spawn Pad -> Wide Gate.
 */
const LOCAL_BASE_PADS: Array<[number, number]> = [
  // North town district (exact rows v = 1, 3, 5; cols u = 4, 6, 8)
  [4, 1],
  [6, 1],
  [8, 1],
  [6, 3],
  [8, 3],
  [8, 5],
  // West town district (exact cols u = 1, 3, 5; rows v = 4, 6, 8)
  [1, 4],
  [1, 6],
  [1, 8],
  [3, 6],
  [3, 8],
  [5, 8],
];

/** Pre-determined turret mount slots along the top of the pre-built front wall (2 on each side of wide Gate) */
const LOCAL_WALL_SLOTS: Array<[number, number]> = [
  [4, 9],
  [6, 9],
  [9, 6],
  [9, 4],
];

/** Gate approach trap slots (for Spike Traps guarding the wide front entrance) */
const LOCAL_TRAP_SLOTS: Array<[number, number]> = [
  [10, 9],
  [9, 10],
];

/** Solid rock cliff cells flanking the outer edges of each team's front wall */
const LOCAL_CLIFF_CELLS: Array<[number, number]> = [
  [0, 9],
  [1, 9],
  [2, 9],
  [9, 0],
  [9, 1],
  [9, 2],
];

/** Pre-built perimeter wall cells forming a pocket with a WIDE carved opening at [8,9], [9,9], [9,8] */
const LOCAL_WALL_CELLS: Array<[number, number]> = [
  [3, 9],
  [4, 9],
  [5, 9],
  [6, 9],
  [7, 9],
  [9, 7],
  [9, 6],
  [9, 5],
  [9, 4],
  [9, 3],
];

/** Cells spanning the wide carved Gate opening (all unblocked when Gate is OPEN, blocked when CLOSED) */
const LOCAL_GATE_PASSAGE_CELLS: Array<[number, number]> = [
  [8, 9],
  [9, 9],
  [9, 8],
];

export const LOCAL_GATE_CELL: [number, number] = [9, 9];
export const WALL_MOUNT_HEIGHT = 1.48;

export function getBasePads(team: TeamId): GridCell[] {
  return LOCAL_BASE_PADS.map(([u, v]) => localToGrid(team, u, v));
}

export function getWallSlots(team: TeamId): GridCell[] {
  return LOCAL_WALL_SLOTS.map(([u, v]) => localToGrid(team, u, v));
}

export function getTrapSlots(team: TeamId): GridCell[] {
  return LOCAL_TRAP_SLOTS.map(([u, v]) => localToGrid(team, u, v));
}

export function getCliffCells(team: TeamId): GridCell[] {
  return LOCAL_CLIFF_CELLS.map(([u, v]) => localToGrid(team, u, v));
}

export function getAllCliffCells(activeTeams: TeamId[]): GridCell[] {
  const out: GridCell[] = [];
  for (const t of activeTeams) {
    for (const c of getCliffCells(t)) out.push(c);
  }
  return out;
}

export function getGateCell(team: TeamId): GridCell {
  return localToGrid(team, LOCAL_GATE_CELL[0], LOCAL_GATE_CELL[1]);
}

export function getGatePassageCells(team: TeamId): GridCell[] {
  return LOCAL_GATE_PASSAGE_CELLS.map(([u, v]) => localToGrid(team, u, v));
}

/** Exact world position of the centered wide Gatehouse archway bridging wall ends [7,9] and [9,7]. */
export function getGateWorldPos(team: TeamId): { x: number; z: number } {
  const a = localToGrid(team, 7.5, 9);
  const b = localToGrid(team, 9, 7.5);
  const wa = gridToWorld(a.gx, a.gz, 1);
  const wb = gridToWorld(b.gx, b.gz, 1);
  return { x: (wa.x + wb.x) * 0.5, z: (wa.z + wb.z) * 0.5 };
}

export function getSpawnPadWorld(team: TeamId): { x: number; z: number } {
  const c = localToGrid(team, 5, 5);
  return gridToWorld(c.gx, c.gz, 1);
}

export function isWallSlot(team: TeamId, gx: number, gz: number): boolean {
  return getWallSlots(team).some((c) => c.gx === gx && c.gz === gz);
}

export function isBasePad(team: TeamId, gx: number, gz: number): boolean {
  return getBasePads(team).some((c) => c.gx === gx && c.gz === gz);
}

export function isTrapSlot(team: TeamId, gx: number, gz: number): boolean {
  return getTrapSlots(team).some((c) => c.gx === gx && c.gz === gz);
}

export function isInsideCornerZone(team: TeamId, gx: number, gz: number, footprint: 1 | 2 = 1): boolean {
  const zone = CORNER_ZONES[team];
  const endX = gx + footprint - 1;
  const endZ = gz + footprint - 1;
  return gx >= zone.minX && endX <= zone.maxX && gz >= zone.minZ && endZ <= zone.maxZ;
}

/** True if cell is strictly inside the corner pocket walls (behind perimeter wall & cliffs). */
export function isInsidePocketInterior(team: TeamId, gx: number, gz: number): boolean {
  const z = CORNER_ZONES[team];
  const u = z.dirToCenterX > 0 ? gx : GRID_SIZE - 1 - gx;
  const v = z.dirToCenterZ > 0 ? gz : GRID_SIZE - 1 - gz;
  return u >= 0 && u <= 8 && v >= 0 && v <= 8;
}

/**
 * Continuous world-space check: true if position (x,z) sits strictly behind the
 * team's pre-built front wall & Gatehouse diagonal (u + v <= 16.35).
 */
export function isUnitBehindFrontLine(team: TeamId, x: number, z: number): boolean {
  const zone = CORNER_ZONES[team];
  const gxF = x / TILE_SIZE + (GRID_SIZE - 1) / 2;
  const gzF = z / TILE_SIZE + (GRID_SIZE - 1) / 2;
  const u = zone.dirToCenterX > 0 ? gxF : GRID_SIZE - 1 - gxF;
  const v = zone.dirToCenterZ > 0 ? gzF : GRID_SIZE - 1 - gzF;
  return u <= 8.65 && v <= 8.65 && u + v <= 16.35;
}

/** True if a wall segment currently supports a mounted turret (Archer Post, Cannon, Ballista). */
export function isWallMounted(wall: BuildingEntity, buildings: BuildingEntity[]): boolean {
  if (wall.type !== 'wall') return false;
  return buildings.some(
    (m) =>
      m.team === wall.team &&
      m.gx === wall.gx &&
      m.gz === wall.gz &&
      BUILDING_DEFS[m.type].placement === 'wall',
  );
}

/** True if at least one pre-built wall segment or the Gatehouse of `team` has been destroyed. */
export function hasEnemyBreach(team: TeamId, buildings: BuildingEntity[]): boolean {
  let wallCount = 0;
  let hasGate = false;
  for (const b of buildings) {
    if (b.team !== team) continue;
    if (b.type === 'wall') wallCount++;
    else if (b.type === 'gate') hasGate = true;
  }
  return !hasGate || wallCount < LOCAL_WALL_CELLS.length;
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= HILL_RADIUS * 0.56) {
    return HILL_HEIGHT;
  }
  if (dist <= HILL_RADIUS * 0.8) {
    return HILL_HEIGHT * 0.55;
  }
  if (dist <= HILL_RADIUS) {
    const t = (HILL_RADIUS - dist) / (HILL_RADIUS * 0.2);
    return Math.max(0, t * HILL_HEIGHT * 0.55);
  }
  return 0;
}

export function isOnCenterHill(x: number, z: number): boolean {
  return Math.hypot(x, z) <= HILL_RADIUS * 0.92;
}

export function getOccupiedCells(building: { gx: number; gz: number; type: BuildingType }): GridCell[] {
  const fp = BUILDING_DEFS[building.type].footprint;
  const cells: GridCell[] = [];
  for (let dx = 0; dx < fp; dx++) {
    for (let dz = 0; dz < fp; dz++) {
      cells.push({ gx: building.gx + dx, gz: building.gz + dz });
    }
  }
  return cells;
}

export function getOpenSlotForType(
  team: TeamId,
  type: BuildingType,
  buildings: BuildingEntity[],
): GridCell | null {
  const def = BUILDING_DEFS[type];
  if (!def || !def.buildable) return null;

  const candidates =
    def.placement === 'wall'
      ? getWallSlots(team)
      : def.placement === 'trap'
        ? getTrapSlots(team)
        : getBasePads(team);

  for (const c of candidates) {
    if (canPlaceBuilding(team, type, c.gx, c.gz, 99999, buildings).ok) {
      return c;
    }
  }
  return null;
}

export function canPlaceBuilding(
  team: TeamId,
  type: BuildingType,
  gx: number,
  gz: number,
  gold: number,
  buildings: BuildingEntity[],
  ignoreBuildingId?: number,
): { ok: boolean; reason?: string } {
  const def = BUILDING_DEFS[type];
  if (!def) return { ok: false, reason: 'Unknown building' };
  if (ignoreBuildingId === undefined && !def.buildable) {
    return { ok: false, reason: 'Cannot build this' };
  }
  if (gx < 0 || gz < 0 || gx + def.footprint > GRID_SIZE || gz + def.footprint > GRID_SIZE) {
    return { ok: false, reason: 'Out of bounds' };
  }
  if (ignoreBuildingId === undefined && gold < def.cost) {
    return { ok: false, reason: 'Not enough gold' };
  }

  // Strict slot validation by placement type
  if (def.placement === 'wall') {
    if (!isWallSlot(team, gx, gz)) {
      return { ok: false, reason: 'Place on a front wall slot' };
    }
    // Check there isn't already a wall turret mounted here
    const occupied = buildings.some(
      (b) =>
        b.id !== ignoreBuildingId &&
        b.gx === gx &&
        b.gz === gz &&
        BUILDING_DEFS[b.type].placement === 'wall',
    );
    if (occupied) {
      return { ok: false, reason: 'Wall slot occupied' };
    }
    return { ok: true };
  }

  if (def.placement === 'trap') {
    if (!isTrapSlot(team, gx, gz)) {
      return { ok: false, reason: 'Place on a gate trap slot' };
    }
    const occupied = buildings.some(
      (b) => b.id !== ignoreBuildingId && b.gx === gx && b.gz === gz && b.type === 'spike',
    );
    if (occupied) {
      return { ok: false, reason: 'Trap slot occupied' };
    }
    return { ok: true };
  }

  if (def.placement === 'pad') {
    if (!isBasePad(team, gx, gz)) {
      return { ok: false, reason: 'Place on an open base pad' };
    }
    const occupied = buildings.some(
      (b) => b.id !== ignoreBuildingId && b.gx === gx && b.gz === gz && BUILDING_DEFS[b.type].placement === 'pad',
    );
    if (occupied) {
      return { ok: false, reason: 'Pad occupied — delete first to swap' };
    }
    return { ok: true };
  }

  // Fixed buildings (only used for starter layout checks)
  if (!isInsideCornerZone(team, gx, gz, def.footprint)) {
    return { ok: false, reason: 'Place inside your corner' };
  }

  for (let dx = 0; dx < def.footprint; dx++) {
    for (let dz = 0; dz < def.footprint; dz++) {
      const cx = gx + dx;
      const cz = gz + dz;
      for (const b of buildings) {
        if (b.id === ignoreBuildingId) continue;
        const cells = getOccupiedCells(b);
        if (cells.some((c) => c.gx === cx && c.gz === cz)) {
          return { ok: false, reason: 'Tile occupied' };
        }
      }
    }
  }

  return { ok: true };
}

export function getUpgradeCost(type: BuildingType, currentLevel: 1 | 2 | 3): number | null {
  if (currentLevel >= 3) return null;
  if (type === 'keep') {
    return currentLevel === 1 ? 260 : 420;
  }
  if (type === 'wall' || type === 'gate') {
    return currentLevel === 1 ? 85 : 145;
  }
  const base = BUILDING_DEFS[type].cost;
  if (base <= 0) return null;
  return currentLevel === 1
    ? Math.max(55, Math.round(base * 0.85))
    : Math.max(95, Math.round(base * 1.45));
}

export function getBuildingHpMult(level: 1 | 2 | 3): number {
  return level === 3 ? 1.9 : level === 2 ? 1.4 : 1.0;
}

export function getBuildingDamageMult(level: 1 | 2 | 3): number {
  return level === 3 ? 1.72 : level === 2 ? 1.32 : 1.0;
}

export function getBuildingCooldownMult(level: 1 | 2 | 3): number {
  return level === 3 ? 0.66 : level === 2 ? 0.82 : 1.0;
}

export function getUnitLevelMults(level: 1 | 2 | 3): { hp: number; damage: number } {
  if (level === 3) return { hp: 1.68, damage: 1.6 };
  if (level === 2) return { hp: 1.32, damage: 1.28 };
  return { hp: 1.0, damage: 1.0 };
}

export function getRefundAmount(type: BuildingType, phase: MatchPhase, investedGold?: number): number {
  const total = investedGold !== undefined && investedGold > 0 ? investedGold : BUILDING_DEFS[type].cost;
  if (total <= 0) return 0;
  return phase === MatchPhase.Prep ? total : Math.floor(total * 0.5);
}

/**
 * Clean tactical formation slot inside a base when Gate is CLOSED (or defending inside):
 * - Front row (closest to Gate): Cavalry & Shieldbearers/Knights
 * - Middle row: Swordsmen & Sappers
 * - Back row: Archers, Mages & Rams
 */
export function getUnitFormationRow(unitType: UnitType): 0 | 1 | 2 {
  if (unitType === 'cavalry' || unitType === 'knight' || unitType === 'golem') return 0; // Front
  if (unitType === 'swordsman' || unitType === 'sapper') return 1; // Middle
  return 2; // Back (archer, mage, ram)
}

export function getFormationWorldPos(
  team: TeamId,
  unit: UnitEntity,
  teamUnits: UnitEntity[],
): { x: number; z: number } {
  const row = getUnitFormationRow(unit.type);
  const sameRow = teamUnits
    .filter((u) => !u.dead && u.koTimer <= 0 && getUnitFormationRow(u.type) === row)
    .sort((a, b) => a.id - b.id);
  const idx = Math.max(0, sameRow.findIndex((u) => u.id === unit.id));
  const count = Math.max(1, sameRow.length);

  // Diagonal axis toward Gate and perpendicular axis across the courtyard
  const z = CORNER_ZONES[team];
  const fX = z.dirToCenterX * Math.SQRT1_2;
  const fZ = z.dirToCenterZ * Math.SQRT1_2;
  // Perpendicular vector
  const pX = -fZ;
  const pZ = fX;

  const anchor = localToGrid(team, 7.2, 7.2);
  const anchorW = gridToWorld(anchor.gx, anchor.gz, 1);

  const rowDepth = row === 0 ? 0.4 : row === 1 ? -1.4 : -3.2;
  const spacing = 1.28;
  const perRow = Math.min(7, count);
  const subRow = Math.floor(idx / 7);
  const col = idx % 7;
  const rowCols = subRow === Math.floor((count - 1) / 7) ? ((count - 1) % 7) + 1 : perRow;
  const lateral = (col - (rowCols - 1) / 2) * spacing;
  const depth = rowDepth - subRow * 0.9;

  return {
    x: anchorW.x + fX * depth + pX * lateral,
    z: anchorW.z + fZ * depth + pZ * lateral,
  };
}

/**
 * Defensive rally line just OUTSIDE the team's front wall & Gatehouse so
 * selecting DEFEND actively intercepts enemies in front of the base.
 */
export function getDefendOutsideWorldPos(
  team: TeamId,
  unit: UnitEntity,
  teamUnits: UnitEntity[],
): { x: number; z: number } {
  const row = getUnitFormationRow(unit.type);
  const sameRow = teamUnits
    .filter((u) => !u.dead && u.koTimer <= 0 && getUnitFormationRow(u.type) === row)
    .sort((a, b) => a.id - b.id);
  const idx = Math.max(0, sameRow.findIndex((u) => u.id === unit.id));
  const count = Math.max(1, sameRow.length);

  const z = CORNER_ZONES[team];
  const fX = z.dirToCenterX * Math.SQRT1_2;
  const fZ = z.dirToCenterZ * Math.SQRT1_2;
  const pX = -fZ;
  const pZ = fX;

  const gateW = getGateWorldPos(team);
  // Front row holds ~4.6m ahead of gate, middle ~3.2m, ranged back ~1.9m
  const rowDepth = row === 0 ? 4.6 : row === 1 ? 3.2 : 1.9;
  const spacing = 1.38;
  const perRow = Math.min(8, count);
  const subRow = Math.floor(idx / 8);
  const col = idx % 8;
  const rowCols = subRow === Math.floor((count - 1) / 8) ? ((count - 1) % 8) + 1 : perRow;
  const lateral = (col - (rowCols - 1) / 2) * spacing;
  const depth = rowDepth + subRow * 0.9;

  return {
    x: gateW.x + fX * depth + pX * lateral,
    z: gateW.z + fZ * depth + pZ * lateral,
  };
}

/**
 * Rock-Paper-Scissors damage multiplier.
 */
export function calculateDamage(
  baseDamage: number,
  damageClass: DamageClass,
  targetIsBuilding: boolean,
  targetType: BuildingType | UnitType,
): number {
  if (targetIsBuilding) {
    const bDef = BUILDING_DEFS[targetType as BuildingType];
    if (damageClass === 'explosion') {
      return Math.round(baseDamage * (bDef.isWall || bDef.isGate ? 2.4 : 1.7));
    }
    if (damageClass === 'siege') {
      return Math.round(baseDamage * (bDef.isWall || bDef.isGate ? 2.1 : 1.55));
    }
    if (damageClass === 'arrow' || damageClass === 'bolt') {
      return Math.max(2, Math.round(baseDamage * 0.45));
    }
    if (damageClass === 'magic') {
      return Math.round(baseDamage * 0.75);
    }
    return Math.round(baseDamage);
  }

  const uDef = UNIT_DEFS[targetType as UnitType];
  let mult = 1;
  if (damageClass === 'arrow' && uDef.arrowResist !== undefined) {
    mult *= uDef.arrowResist;
  } else if (damageClass === 'bolt') {
    if (uDef.isCavalry || uDef.type === 'mage') mult *= 2.1;
    else if (uDef.type === 'ram') mult *= 0.4;
  } else if (damageClass === 'spike') {
    if (uDef.isCavalry) mult *= 2.6;
    else if (uDef.type === 'sapper') mult *= 2.0;
    else if (uDef.type === 'ram') mult *= 0.25;
  } else if (damageClass === 'siege') {
    if (uDef.type === 'knight') mult *= 1.35;
    if (uDef.type === 'ram') mult *= 1.4;
  } else if (damageClass === 'magic') {
    if (uDef.type === 'knight') mult *= 1.4;
  }
  return Math.max(1, Math.round(baseDamage * mult));
}

export function calculateBounty(
  baseBounty: number,
  victimTeam: TeamId,
  crownHolder: TeamId | null,
  victimGold: number,
  killerGold: number,
): number {
  let mult = 1;
  if (crownHolder && crownHolder === victimTeam) {
    mult += 0.35;
  }
  if (victimGold > killerGold + 180) {
    mult += 0.2;
  }
  return Math.round(baseBounty * mult);
}

export function getTeamPopUsed(team: TeamId, units: UnitEntity[]): number {
  let total = 0;
  for (const u of units) {
    if (u.team === team && !u.dead && u.koTimer <= 0) {
      total += UNIT_DEFS[u.type].popCost;
    }
  }
  return total;
}

export function canSpawnUnit(team: TeamId, unitType: UnitType, units: UnitEntity[], cap = POP_CAP): boolean {
  return getTeamPopUsed(team, units) + UNIT_DEFS[unitType].popCost <= cap;
}

export function determineCrownHolder(
  units: UnitEntity[],
  currentHolder: TeamId | null,
  activeTeams: TeamId[],
): TeamId | null {
  const counts = new Map<TeamId, number>();
  for (const t of activeTeams) counts.set(t, 0);

  for (const u of units) {
    if (u.dead || u.koTimer > 0) continue;
    if (!counts.has(u.team)) continue;
    if (isOnCenterHill(u.x, u.z)) {
      counts.set(u.team, (counts.get(u.team) ?? 0) + UNIT_DEFS[u.type].popCost);
    }
  }

  let bestTeam: TeamId | null = null;
  let bestCount = 0;
  let tied = false;

  for (const [team, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestTeam = team;
      tied = false;
    } else if (count === bestCount && count > 0) {
      tied = true;
    }
  }

  if (bestCount === 0) return null;
  if (tied && currentHolder && counts.get(currentHolder) === bestCount) {
    return currentHolder;
  }
  if (tied) return null;
  return bestTeam;
}

export function checkWinner(aliveTeams: TeamId[]): TeamId | null {
  if (aliveTeams.length === 1) return aliveTeams[0];
  return null;
}

export function getNextAliveEnemy(myTeam: TeamId, aliveTeams: TeamId[], preferred?: TeamId): TeamId {
  if (preferred && preferred !== myTeam && aliveTeams.includes(preferred)) {
    return preferred;
  }
  return aliveTeams.find((t) => t !== myTeam) ?? myTeam;
}

/**
 * Starter layout for every corner pocket:
 * - Main Keep (2x2) in the back corner
 * - Pre-built perimeter wall flanked by rock cliffs with a wide carved Gate opening
 * - All 12 town foundation pads start EMPTY so players choose every building!
 */
export function getStarterLayout(team: TeamId): Array<{ type: BuildingType; gx: number; gz: number; preBuilt?: boolean }> {
  const keepA = localToGrid(team, 1, 1);
  const keepB = localToGrid(team, 2, 2);
  const keepGx = Math.min(keepA.gx, keepB.gx);
  const keepGz = Math.min(keepA.gz, keepB.gz);

  const items: Array<{ type: BuildingType; gx: number; gz: number; preBuilt?: boolean }> = [
    { type: 'keep', gx: keepGx, gz: keepGz, preBuilt: true },
  ];

  // Centered wide pre-built Gate facing the Center Gold Hill
  const gate = getGateCell(team);
  items.push({ type: 'gate', gx: gate.gx, gz: gate.gz, preBuilt: true });

  // Pre-built perimeter wall segments (wide opening carved at [8,9], [9,9], [9,8])
  for (const [u, v] of LOCAL_WALL_CELLS) {
    const wc = localToGrid(team, u, v);
    items.push({ type: 'wall', gx: wc.gx, gz: wc.gz, preBuilt: true });
  }

  return items;
}

export function getTeamColorCss(team: TeamId): string {
  return TEAM_PALETTES[team].primary;
}

export function isPointInsideCornerWorld(team: TeamId, x: number, z: number): boolean {
  const { gx, gz } = worldToGrid(x, z);
  return isInsideCornerZone(team, gx, gz, 1);
}
