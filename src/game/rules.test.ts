import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePractice, createPracticeProgress } from './practice';
import { stepCameraState, CameraLimits, CameraPose, CameraVelocities } from './camera';
import {
  BOSS_COOLDOWN,
  BOSS_COST,
  BUILDING_DEFS,
  BuildingEntity,
  GRID_SIZE,
  MatchPhase,
  POP_CAP,
  SIEGE_STRIKE_INTERVAL,
  SUDDEN_DEATH_START,
  Stance,
  TeamId,
  UnitEntity,
} from './types';
import {
  calculateBounty,
  calculateDamage,
  canPlaceBuilding,
  canSpawnUnit,
  checkWinner,
  determineCrownHolder,
  getActiveTeams,
  getBasePads,
  getBuildingCooldownMult,
  getBuildingDamageMult,
  getBuildingHpMult,
  getDefendOutsideWorldPos,
  getFormationWorldPos,
  getGateCell,
  getGatePassageCells,
  getOpenSlotForType,
  getRefundAmount,
  getStarterLayout,
  getTrapSlots,
  getUnitFormationRow,
  getUnitLevelMults,
  getUpgradeCost,
  getWallSlots,
  gridToWorld,
  groundHeightAt,
  hasEnemyBreach,
  isInsideCornerZone,
  isUnitBehindFrontLine,
  isWallMounted,
  localToGrid,
  worldToGrid,
} from './rules';
import { buildWalkGrid, findGridPath } from './pathfinding';
import { ToyBoxSimulation } from './simulation';

function mkBuilding(
  id: number,
  team: TeamId,
  type: BuildingEntity['type'],
  gx: number,
  gz: number,
  preBuilt = false,
): BuildingEntity {
  const w = gridToWorld(gx, gz, BUILDING_DEFS[type].footprint);
  return {
    id,
    team,
    type,
    level: 1,
    gx,
    gz,
    x: w.x,
    z: w.z,
    hp: BUILDING_DEFS[type].maxHp,
    maxHp: BUILDING_DEFS[type].maxHp,
    cooldown: 0,
    healCooldown: 0,
    spawnTimers: [],
    spawnedUnitIds: [],
    hitFlash: 0,
    wobble: 0,
    aimAngle: 0,
    fireRecoil: 0,
    buildBounce: 0,
    preBuilt,
    mountedOnWall: BUILDING_DEFS[type].placement === 'wall',
  };
}

function mkUnit(id: number, team: TeamId, x: number, z: number, type: UnitEntity['type'] = 'swordsman'): UnitEntity {
  return {
    id,
    team,
    type,
    parentBuildingId: 1,
    x,
    z,
    vx: 0,
    vz: 0,
    facing: 0,
    hp: 100,
    maxHp: 100,
    cooldown: 0,
    targetId: null,
    targetIsBuilding: false,
    walkPhase: 0,
    attackAnim: 0,
    hitFlash: 0,
    wobble: 0,
    koTimer: 0,
    dead: false,
    spikeTimer: 0,
    releasedFromGate: true,
    isInsideBase: true,
  };
}

test('getActiveTeams maps 2, 3, and 4 player matches properly', () => {
  assert.deepEqual(getActiveTeams(2), [TeamId.Blue, TeamId.Red]);
  assert.deepEqual(getActiveTeams(3), [TeamId.Blue, TeamId.Red, TeamId.Yellow]);
  assert.deepEqual(getActiveTeams(4), [TeamId.Blue, TeamId.Red, TeamId.Yellow, TeamId.Green]);
});

test('gridToWorld and worldToGrid round-trip cleanly across 30x30 arena', () => {
  for (const gx of [0, 5, 14, GRID_SIZE - 1]) {
    for (const gz of [0, 9, 19, GRID_SIZE - 1]) {
      const w = gridToWorld(gx, gz, 1);
      const back = worldToGrid(w.x, w.z);
      assert.equal(back.gx, gx);
      assert.equal(back.gz, gz);
    }
  }
});

test('starter layouts stay inside corner zones with pre-built Keep, centered wide Gate, 10 walls, and 12 empty town pads', () => {
  for (const team of Object.values(TeamId)) {
    const layout = getStarterLayout(team);
    const gateCell = getGateCell(team);
    const placed: BuildingEntity[] = [];
    let id = 1;
    for (const item of layout) {
      const fp = BUILDING_DEFS[item.type].footprint;
      assert.equal(
        isInsideCornerZone(team, item.gx, item.gz, fp),
        true,
        `${team} starter ${item.type} must be inside zone`,
      );
      if (item.type === 'gate') {
        assert.equal(item.gx, gateCell.gx);
        assert.equal(item.gz, gateCell.gz);
        assert.equal(item.preBuilt, true);
      }
      placed.push(mkBuilding(id++, team, item.type, item.gx, item.gz, item.preBuilt));
    }
    assert.equal(placed.filter((b) => b.type === 'wall' && b.preBuilt).length, 10);
    assert.equal(placed.filter((b) => b.type === 'barracks').length, 0);
    assert.equal(placed.filter((b) => BUILDING_DEFS[b.type].placement === 'pad').length, 0);
    assert.equal(getGatePassageCells(team).length, 3);
  }
});

test('strict slot rules enforce 12 town pads, wall-mount, and gate-trap placement', () => {
  const starter = getStarterLayout(TeamId.Blue).map((it, i) =>
    mkBuilding(i + 1, TeamId.Blue, it.type, it.gx, it.gz, it.preBuilt),
  );
  const pads = getBasePads(TeamId.Blue);
  const wallSlots = getWallSlots(TeamId.Blue);
  const trapSlots = getTrapSlots(TeamId.Blue);

  assert.equal(pads.length, 12);
  assert.equal(wallSlots.length, 4);
  assert.equal(trapSlots.length, 2);

  // Walls and gates are no longer purchasable
  assert.equal(BUILDING_DEFS.wall.buildable, false);
  assert.equal(BUILDING_DEFS.gate.buildable, false);
  assert.equal(canPlaceBuilding(TeamId.Blue, 'wall', pads[0].gx, pads[0].gz, 999, starter).ok, false);

  // All 12 town pads start completely open
  for (const pad of pads) {
    assert.equal(canPlaceBuilding(TeamId.Blue, 'barracks', pad.gx, pad.gz, 999, starter).ok, true);
  }
  assert.equal(canPlaceBuilding(TeamId.Blue, 'archery', wallSlots[0].gx, wallSlots[0].gz, 999, starter).ok, false);

  // Wall turrets snap strictly onto wall slots (allowed atop pre-built wall)
  assert.equal(canPlaceBuilding(TeamId.Blue, 'wall_archer', wallSlots[0].gx, wallSlots[0].gz, 999, starter).ok, true);
  assert.equal(canPlaceBuilding(TeamId.Blue, 'cannon', wallSlots[1].gx, wallSlots[1].gz, 999, starter).ok, true);
  assert.equal(canPlaceBuilding(TeamId.Blue, 'ballista', pads[0].gx, pads[0].gz, 999, starter).ok, false);

  // Spike traps snap strictly onto gate trap slots
  assert.equal(canPlaceBuilding(TeamId.Blue, 'spike', trapSlots[0].gx, trapSlots[0].gz, 999, starter).ok, true);
  assert.equal(canPlaceBuilding(TeamId.Blue, 'spike', pads[0].gx, pads[0].gz, 999, starter).ok, false);

  // Auto-slot picks pad 0 first when all pads are empty
  const openPad = getOpenSlotForType(TeamId.Blue, 'barracks', starter);
  assert.deepEqual(openPad, pads[0]);
});

test('gate closed formation places cavalry/knights front, swordsmen/sappers mid, archers/mages/rams back', () => {
  assert.equal(getUnitFormationRow('cavalry'), 0);
  assert.equal(getUnitFormationRow('knight'), 0);
  assert.equal(getUnitFormationRow('swordsman'), 1);
  assert.equal(getUnitFormationRow('sapper'), 1);
  assert.equal(getUnitFormationRow('archer'), 2);
  assert.equal(getUnitFormationRow('mage'), 2);
  assert.equal(getUnitFormationRow('ram'), 2);

  const gateCell = getGateCell(TeamId.Blue);
  const gateW = gridToWorld(gateCell.gx, gateCell.gz, 1);

  const squad = [
    mkUnit(1, TeamId.Blue, 0, 0, 'knight'),
    mkUnit(2, TeamId.Blue, 0, 0, 'swordsman'),
    mkUnit(3, TeamId.Blue, 0, 0, 'archer'),
  ];
  const dFront = Math.hypot(
    getFormationWorldPos(TeamId.Blue, squad[0], squad).x - gateW.x,
    getFormationWorldPos(TeamId.Blue, squad[0], squad).z - gateW.z,
  );
  const dMid = Math.hypot(
    getFormationWorldPos(TeamId.Blue, squad[1], squad).x - gateW.x,
    getFormationWorldPos(TeamId.Blue, squad[1], squad).z - gateW.z,
  );
  const dBack = Math.hypot(
    getFormationWorldPos(TeamId.Blue, squad[2], squad).x - gateW.x,
    getFormationWorldPos(TeamId.Blue, squad[2], squad).z - gateW.z,
  );
  assert.ok(dFront < dMid && dMid < dBack, `Expected front < mid < back (${dFront}, ${dMid}, ${dBack})`);
});

test('grid A* routes cleanly through the wide 3-cell Gate opening and blocks all 3 when closed', () => {
  const starter = getStarterLayout(TeamId.Blue).map((it, i) =>
    mkBuilding(i + 1, TeamId.Blue, it.type, it.gx, it.gz, it.preBuilt),
  );
  const spawn = localToGrid(TeamId.Blue, 5, 5);
  const spawnW = gridToWorld(spawn.gx, spawn.gz, 1);

  const openGrid = buildWalkGrid(starter, [TeamId.Blue], TeamId.Blue, true);
  const closedGrid = buildWalkGrid(starter, [TeamId.Blue], TeamId.Blue, false);

  // All 3 passage cells unblocked when Gate OPEN, blocked when Gate CLOSED
  for (const cell of getGatePassageCells(TeamId.Blue)) {
    const idx = cell.gz * GRID_SIZE + cell.gx;
    assert.equal(openGrid.blocked[idx], 0, `Gate passage cell (${cell.gx},${cell.gz}) must be open`);
    assert.equal(closedGrid.blocked[idx], 1, `Gate passage cell (${cell.gx},${cell.gz}) must be closed`);
  }

  // Open gate allows path to center hill with clear space past remaining wall ends [7,9] and [9,7]
  const openPath = findGridPath(spawnW.x, spawnW.z, 0, 0, openGrid, TeamId.Blue, true);
  assert.ok(openPath.length > 0, 'Path to center hill should succeed with Gate open');
  const last = openPath[openPath.length - 1];
  assert.ok(Math.hypot(last.x, last.z) < 2.5, 'Open-gate path should reach near Center Hill');

  // Verify diagonal wall end gap is wide enough for a Battering Ram (radius 0.92 -> diameter 1.84)
  const wA = localToGrid(TeamId.Blue, 7, 9);
  const wB = localToGrid(TeamId.Blue, 9, 7);
  const pA = gridToWorld(wA.gx, wA.gz, 1);
  const pB = gridToWorld(wB.gx, wB.gz, 1);
  const clearCenterDist = Math.hypot(pA.x - pB.x, pA.z - pB.z);
  assert.ok(clearCenterDist > 4.8, `Wall end center distance (${clearCenterDist.toFixed(2)}) must fit Battering Rams easily`);

  // Closed gate stops path before reaching center hill
  const closedPath = findGridPath(spawnW.x, spawnW.z, 0, 0, closedGrid, TeamId.Blue, false);
  const endDist = closedPath.length > 0 ? Math.hypot(closedPath[closedPath.length - 1].x, closedPath[closedPath.length - 1].z) : 99;
  assert.ok(endDist > 10, `Closed-gate pocket must prevent walking directly out to Center Hill (got ${endDist})`);
});

test('refunds are 100% during Prep and 50% during War', () => {
  assert.equal(getRefundAmount('cannon', MatchPhase.Prep), BUILDING_DEFS.cannon.cost);
  assert.equal(getRefundAmount('cannon', MatchPhase.War), Math.floor(BUILDING_DEFS.cannon.cost * 0.5));
  assert.equal(getRefundAmount('keep', MatchPhase.Prep), 0);
});

test('rock-paper-scissors multipliers behave as balanced', () => {
  assert.ok(calculateDamage(50, 'explosion', true, 'wall') > 100);
  assert.ok(calculateDamage(50, 'siege', true, 'gate') > 90);
  assert.ok(calculateDamage(20, 'arrow', false, 'ram') < 5);
  assert.ok(calculateDamage(20, 'arrow', false, 'knight') < 10);
  assert.ok(calculateDamage(30, 'bolt', false, 'cavalry') > 55);
  assert.ok(calculateDamage(20, 'spike', false, 'cavalry') > 45);
  assert.ok(calculateDamage(25, 'magic', false, 'knight') > 30);
});

test('anti-snowball bounty rewards extra gold for beating the Crown leader', () => {
  const normal = calculateBounty(50, TeamId.Red, null, 100, 100);
  const leader = calculateBounty(50, TeamId.Red, TeamId.Red, 400, 100);
  assert.ok(leader > normal);
});

test('center hill height & crown control work deterministically', () => {
  assert.ok(groundHeightAt(0, 0) > 1.0);
  assert.equal(groundHeightAt(15, 15), 0);

  const units = [mkUnit(1, TeamId.Blue, 0.5, 0.5, 'knight'), mkUnit(2, TeamId.Red, 0.2, 0.2, 'swordsman')];
  assert.equal(determineCrownHolder(units, null, [TeamId.Blue, TeamId.Red]), TeamId.Blue);
});

test('population cap and win condition checks work', () => {
  const many: UnitEntity[] = Array.from({ length: POP_CAP }, (_, i) => mkUnit(i + 1, TeamId.Blue, 0, 0, 'swordsman'));
  assert.equal(canSpawnUnit(TeamId.Blue, 'swordsman', many), false);
  assert.equal(canSpawnUnit(TeamId.Red, 'swordsman', many), true);
  assert.equal(checkWinner([TeamId.Blue, TeamId.Red]), null);
  assert.equal(checkWinner([TeamId.Blue]), TeamId.Blue);
});

test('isUnitBehindFrontLine distinguishes inside pocket from outside arena', () => {
  const insideCell = localToGrid(TeamId.Blue, 4, 4);
  const insideW = gridToWorld(insideCell.gx, insideCell.gz, 1);
  assert.equal(isUnitBehindFrontLine(TeamId.Blue, insideW.x, insideW.z), true);

  // Center Gold Hill is strictly outside every team's front line
  assert.equal(isUnitBehindFrontLine(TeamId.Blue, 0, 0), false);
  assert.equal(isUnitBehindFrontLine(TeamId.Red, 0, 0), false);
});

test('DEFEND stance rallies troops strictly outside the front wall/gate', () => {
  const squad = [
    mkUnit(1, TeamId.Blue, 0, 0, 'knight'),
    mkUnit(2, TeamId.Blue, 0, 0, 'swordsman'),
    mkUnit(3, TeamId.Blue, 0, 0, 'archer'),
  ];
  for (const unit of squad) {
    const pos = getDefendOutsideWorldPos(TeamId.Blue, unit, squad);
    assert.equal(
      isUnitBehindFrontLine(TeamId.Blue, pos.x, pos.z),
      false,
      `DEFEND rally point for ${unit.type} must sit outside the front wall/gate`,
    );
  }
});

test('hasEnemyBreach and isWallMounted detect breaches and armed wall segments accurately', () => {
  const starter = getStarterLayout(TeamId.Red).map((it, i) =>
    mkBuilding(i + 1, TeamId.Red, it.type, it.gx, it.gz, it.preBuilt),
  );
  assert.equal(hasEnemyBreach(TeamId.Red, starter), false);

  const wallSlots = getWallSlots(TeamId.Red);
  const bareWall = starter.find((b) => b.type === 'wall' && (b.gx !== wallSlots[0].gx || b.gz !== wallSlots[0].gz))!;
  const turretWall = starter.find((b) => b.type === 'wall' && b.gx === wallSlots[0].gx && b.gz === wallSlots[0].gz)!;
  starter.push(mkBuilding(999, TeamId.Red, 'wall_archer', wallSlots[0].gx, wallSlots[0].gz, false));

  assert.equal(isWallMounted(bareWall, starter), false);
  assert.equal(isWallMounted(turretWall, starter), true);

  // Removing a single wall segment opens a breach
  const breached = starter.filter((b) => b.id !== bareWall.id);
  assert.equal(hasEnemyBreach(TeamId.Red, breached), true);
});

test('closing the Gate keeps outside troops outside while newly spawned troops stay inside', () => {
  const sim = new ToyBoxSimulation(2);
  sim.readyUp();
  sim.toggleGate(TeamId.Blue, true);

  const keep = sim.buildings.find((b) => b.team === TeamId.Blue && b.type === 'keep')!;
  const outsideUnit = (sim as unknown as { spawnUnit: (p: BuildingEntity, t: UnitEntity['type']) => UnitEntity | null }).spawnUnit(
    keep,
    'swordsman',
  )!;
  outsideUnit.x = 0;
  outsideUnit.z = 0;
  outsideUnit.isInsideBase = false;
  outsideUnit.releasedFromGate = true;

  sim.toggleGate(TeamId.Blue, false);
  assert.equal(outsideUnit.isInsideBase, false);
  assert.equal(outsideUnit.releasedFromGate, true);

  sim.setStance(TeamId.Blue, Stance.Defend);
  assert.equal(outsideUnit.isInsideBase, false);
  assert.equal(outsideUnit.releasedFromGate, true);

  // Newly spawned troop inside a closed gate stays inside & unreleased
  const insideUnit = (sim as unknown as { spawnUnit: (p: BuildingEntity, t: UnitEntity['type']) => UnitEntity | null }).spawnUnit(
    keep,
    'archer',
  )!;
  assert.equal(insideUnit.isInsideBase, true);
  assert.equal(insideUnit.releasedFromGate, false);
});

test('destroying a wall segment immediately destroys its wall-mounted turret', () => {
  const sim = new ToyBoxSimulation(2);
  const wallSlot = getWallSlots(TeamId.Red)[0];
  sim.players[TeamId.Red].gold = 1000;
  // Clear any turret the AI bot may have placed on wallSlot[0] during prep
  sim.buildings = sim.buildings.filter(
    (b) => !(b.team === TeamId.Red && BUILDING_DEFS[b.type].placement === 'wall' && b.gx === wallSlot.gx && b.gz === wallSlot.gz),
  );
  const wall = sim.buildings.find(
    (b) => b.team === TeamId.Red && b.type === 'wall' && b.gx === wallSlot.gx && b.gz === wallSlot.gz,
  )!;
  assert.ok(wall, 'Expected a pre-built Red wall at wallSlot[0]');

  const placed = sim.placeBuilding(TeamId.Red, 'wall_archer', wallSlot.gx, wallSlot.gz);
  assert.equal(placed.ok, true, placed.reason);
  const turretId = placed.id!;
  assert.ok(sim.buildings.some((b) => b.id === turretId));

  // Deal lethal siege damage to the supporting wall
  (
    sim as unknown as {
      applyDamageToEntity: (
        attackerTeam: TeamId,
        targetId: number,
        isBuilding: boolean,
        rawDamage: number,
        damageClass: 'explosion',
        sourceX: number,
        sourceZ: number,
      ) => void;
    }
  ).applyDamageToEntity(TeamId.Blue, wall.id, true, 5000, 'explosion', 0, 0);

  assert.equal(sim.buildings.some((b) => b.id === wall.id), false, 'Wall should be destroyed');
  assert.equal(
    sim.buildings.some((b) => b.id === turretId),
    false,
    'Wall-mounted turret must collapse immediately when its wall breaks',
  );
});

test('breach targeting skips empty wall segments and prioritizes interior buildings', () => {
  const sim = new ToyBoxSimulation(2);
  sim.readyUp();
  sim.setStance(TeamId.Blue, Stance.Attack, TeamId.Red);

  // Breach Red's gate so Red has a breach
  const redGate = sim.buildings.find((b) => b.team === TeamId.Red && b.type === 'gate')!;
  sim.buildings = sim.buildings.filter((b) => b.id !== redGate.id);

  // Strip Red turrets so walls are empty, place a Barracks inside Red's base
  sim.buildings = sim.buildings.filter((b) => !(b.team === TeamId.Red && BUILDING_DEFS[b.type].placement === 'wall'));
  const redPad = getBasePads(TeamId.Red)[0];
  sim.players[TeamId.Red].gold = 1000;
  sim.placeBuilding(TeamId.Red, 'barracks', redPad.gx, redPad.gz);

  const emptyWall = sim.buildings.find((b) => b.team === TeamId.Red && b.type === 'wall')!;
  const attacker = mkUnit(5000, TeamId.Blue, emptyWall.x + 1.2, emptyWall.z + 1.2, 'swordsman');
  attacker.isInsideBase = false;
  sim.units.push(attacker);

  const target = (
    sim as unknown as {
      findTargetForUnit: (
        u: UnitEntity,
        p: { stance: Stance; attackTarget: TeamId },
        outside: boolean,
      ) => { id: number; isBuilding: boolean } | null;
    }
  ).findTargetForUnit(attacker, sim.players[TeamId.Blue], true);

  assert.ok(target && target.isBuilding, 'Should pick an enemy building');
  const chosen = sim.buildings.find((b) => b.id === target!.id)!;
  assert.notEqual(chosen.type, 'wall', 'Breach targeting must ignore undefended empty walls');
});

test('rapid overlapping +gold popups merge into one combined popup', () => {
  const sim = new ToyBoxSimulation(2);
  const addPopup = (sim as unknown as { addPopup: (x: number, y: number, z: number, t: string, c: string) => void }).addPopup.bind(sim);
  addPopup(2, 2, 2, '+25g', '#FDE047');
  addPopup(2.8, 2.1, 2.4, '+15g', '#FDE047');
  assert.equal(sim.popups.length, 1);
  assert.equal(sim.popups[0].text, '+40g');
});

test('building upgrade helpers scale HP, turret damage, fire rate, and troop stats without changing respawn times', () => {
  assert.ok(getUpgradeCost('keep', 1)! > 0);
  assert.ok(getUpgradeCost('keep', 2)! > getUpgradeCost('keep', 1)!);
  assert.equal(getUpgradeCost('keep', 3), null);
  assert.ok(getBuildingHpMult(2) > getBuildingHpMult(1) && getBuildingHpMult(3) > getBuildingHpMult(2));
  assert.ok(getBuildingDamageMult(2) > 1 && getBuildingDamageMult(3) > getBuildingDamageMult(2));
  assert.ok(getBuildingCooldownMult(2) < 1 && getBuildingCooldownMult(3) < getBuildingCooldownMult(2));
  assert.ok(getUnitLevelMults(3).hp > getUnitLevelMults(2).hp && getUnitLevelMults(2).hp > 1);
  assert.ok(getUnitLevelMults(3).damage > getUnitLevelMults(2).damage && getUnitLevelMults(2).damage > 1);
});

test('upgradeBuilding upgrades Lv1->Lv2->Lv3, boosts HP/refund, and rejects max level or low gold', () => {
  const sim = new ToyBoxSimulation(2);
  const pad = getBasePads(TeamId.Blue)[0];
  sim.players[TeamId.Blue].gold = 2000;
  const placed = sim.placeBuilding(TeamId.Blue, 'barracks', pad.gx, pad.gz);
  assert.equal(placed.ok, true);
  const b = sim.buildings.find((it) => it.id === placed.id)!;
  const baseHp = b.maxHp;

  assert.equal(sim.upgradeBuilding(TeamId.Blue, b.id).ok, true);
  assert.equal(b.level, 2);
  assert.ok(b.maxHp > baseHp);

  const lv2Hp = b.maxHp;
  assert.equal(sim.upgradeBuilding(TeamId.Blue, b.id).ok, true);
  assert.equal(b.level, 3);
  assert.ok(b.maxHp > lv2Hp);

  // Max level rejected
  assert.equal(sim.upgradeBuilding(TeamId.Blue, b.id).ok, false);

  // Refund accounts for invested upgrade gold
  const refundPrep = getRefundAmount('barracks', MatchPhase.Prep, b.investedGold);
  assert.ok(refundPrep > BUILDING_DEFS.barracks.cost);

  // Low gold rejected on Keep upgrade
  const keep = sim.buildings.find((it) => it.team === TeamId.Blue && it.type === 'keep')!;
  sim.players[TeamId.Blue].gold = 5;
  assert.equal(sim.upgradeBuilding(TeamId.Blue, keep.id).ok, false);
});

test('Golden Titan boss unlocks at Keep Lv3, enforces cooldown, and is repeatable', () => {
  const sim = new ToyBoxSimulation(2);
  sim.readyUp();
  sim.players[TeamId.Blue].gold = 5000;

  // Locked at Keep Lv1
  assert.equal(sim.summonBoss(TeamId.Blue).ok, false);

  const keep = sim.buildings.find((b) => b.team === TeamId.Blue && b.type === 'keep')!;
  assert.equal(sim.upgradeBuilding(TeamId.Blue, keep.id).ok, true);
  assert.equal(sim.summonBoss(TeamId.Blue).ok, false); // still locked at Lv2
  assert.equal(sim.upgradeBuilding(TeamId.Blue, keep.id).ok, true);
  assert.equal(keep.level, 3);

  // Succeeds at Keep Lv3!
  const beforeGold = sim.players[TeamId.Blue].gold;
  assert.equal(sim.summonBoss(TeamId.Blue).ok, true);
  assert.equal(sim.players[TeamId.Blue].gold, beforeGold - BOSS_COST);
  assert.equal(sim.players[TeamId.Blue].bossCooldown, BOSS_COOLDOWN);
  assert.equal(sim.units.filter((u) => u.team === TeamId.Blue && u.type === 'golem').length, 1);

  // Rejected while cooling down
  assert.equal(sim.summonBoss(TeamId.Blue).ok, false);

  // Repeatable once cooldown finishes
  sim.players[TeamId.Blue].bossCooldown = 0;
  assert.equal(sim.summonBoss(TeamId.Blue).ok, true);
  assert.equal(sim.units.filter((u) => u.team === TeamId.Blue && u.type === 'golem').length, 2);
  assert.equal(getUnitFormationRow('golem'), 0);
});

test('Sudden Death activates at 4:00 war time and fires golden_strike from crownHolder at enemy Keep', () => {
  const sim = new ToyBoxSimulation(2);
  sim.readyUp();
  sim.crownHolder = TeamId.Blue;
  sim.elapsedWarTime = SUDDEN_DEATH_START - 0.5;
  sim.suddenDeathActive = false;

  const updateSD = (sim as unknown as { updateSuddenDeath: (dt: number) => void }).updateSuddenDeath.bind(sim);
  sim.elapsedWarTime = SUDDEN_DEATH_START + 0.1;
  updateSD(0.2);

  assert.equal(sim.suddenDeathActive, true);
  assert.ok(sim.suddenDeathBannerTimer > 0);
  assert.equal(sim.siegeStrikeTimer, SIEGE_STRIKE_INTERVAL - 0.2);

  // First strike fires after the initial SIEGE_STRIKE_INTERVAL scramble window
  updateSD(SIEGE_STRIKE_INTERVAL + 0.1);
  assert.ok(
    sim.projectiles.some((p) => p.kind === 'golden_strike' && p.team === TeamId.Blue),
    'Golden Siege Strike should launch from Crown Holder after interval',
  );

  // Subsequent strike fires every SIEGE_STRIKE_INTERVAL
  sim.projectiles = [];
  updateSD(SIEGE_STRIKE_INTERVAL + 0.1);
  assert.ok(
    sim.projectiles.some((p) => p.kind === 'golden_strike' && p.team === TeamId.Blue),
    'Subsequent Golden Siege Strike should launch every interval',
  );
});

test('practice match state machine gates every step on real player actions in order', () => {
  let p = createPracticeProgress();
  assert.equal(p.step, 'pan_pad');

  // Partial step 1 stays on pan_pad
  p = advancePractice(p, { type: 'camera_moved' });
  assert.equal(p.step, 'pan_pad');
  p = advancePractice(p, { type: 'pad_selected' });
  assert.equal(p.step, 'build_upgrade');

  // Step 2 requires built + upgraded
  p = advancePractice(p, { type: 'built' });
  assert.equal(p.step, 'build_upgrade');
  p = advancePractice(p, { type: 'upgraded' });
  assert.equal(p.step, 'gate_push');

  // Step 3 requires opening the Gate
  p = advancePractice(p, { type: 'gate_toggled', open: true });
  assert.equal(p.step, 'stances');

  // Step 4 requires all three stances
  p = advancePractice(p, { type: 'stance_changed', stance: 'defend' });
  p = advancePractice(p, { type: 'stance_changed', stance: 'claim' });
  assert.equal(p.step, 'stances');
  p = advancePractice(p, { type: 'stance_changed', stance: 'attack' });
  assert.equal(p.step, 'boss_sudden_death');

  // Step 5 requires Golden Titan summon + Sudden Death preview
  p = advancePractice(p, { type: 'sudden_death_previewed' });
  assert.equal(p.step, 'boss_sudden_death');
  p = advancePractice(p, { type: 'boss_summoned' });
  assert.equal(p.step, 'complete');
});

test('resetPractice creates a non-real match with generous gold, Red breach, waiting troops, and indestructible Keeps', () => {
  const sim = new ToyBoxSimulation(4);
  sim.resetPractice();
  assert.equal(sim.isPractice, true);
  assert.equal(sim.phase, MatchPhase.War);
  assert.equal(sim.activeTeams.length, 2);
  assert.ok(sim.players[TeamId.Blue].gold >= 2000);
  assert.equal(sim.players[TeamId.Blue].gateOpen, false);
  assert.ok(sim.units.filter((u) => u.team === TeamId.Blue && u.isInsideBase).length >= 3);
  assert.equal(hasEnemyBreach(TeamId.Red, sim.buildings), true);

  // Preview Sudden Death launches a golden_strike projectile
  sim.previewSuddenDeathStrike();
  assert.equal(sim.suddenDeathActive, true);
  assert.ok(sim.projectiles.some((p) => p.kind === 'golden_strike'));

  // Lethal blow against Red Keep must NOT end the practice match
  const redKeep = sim.buildings.find((b) => b.team === TeamId.Red && b.type === 'keep')!;
  (
    sim as unknown as {
      applyDamageToEntity: (
        attackerTeam: TeamId,
        targetId: number,
        isBuilding: boolean,
        rawDamage: number,
        damageClass: 'siege',
        sx: number,
        sz: number,
      ) => void;
    }
  ).applyDamageToEntity(TeamId.Blue, redKeep.id, true, 99999, 'siege', 0, 0);
  assert.equal(sim.phase, MatchPhase.War);
  assert.equal(sim.winner, null);
  assert.ok(redKeep.hp >= 80);
});

test('advancePractice returns the same object reference on redundant camera and selection actions', () => {
  const initial = createPracticeProgress();
  const moved = advancePractice(initial, { type: 'camera_moved' });
  assert.notEqual(moved, initial);
  assert.equal(advancePractice(moved, { type: 'camera_moved' }), moved);

  const selected = advancePractice(moved, { type: 'pad_selected' });
  assert.equal(selected.step, 'build_upgrade');
  assert.equal(advancePractice(selected, { type: 'camera_moved' }), selected);
  assert.equal(advancePractice(selected, { type: 'pad_selected' }), selected);
});

test('stepCameraState coasts identically at 30Hz, 60Hz, and 120Hz without braking surges', () => {
  const limits: CameraLimits = {
    minDistance: 16,
    maxDistance: 68,
    minPolarAngle: 0.28,
    maxPolarAngle: Math.PI * 0.34,
    targetBoundX: 17,
    targetBoundZ: 17,
    maxHorizRadius: 64,
    isSoftwareGl: false,
  };

  const runFor = (fps: number) => {
    const pose: CameraPose = { targetX: 0, targetY: 0.4, targetZ: 0, theta: 0, phi: 0.7, radius: 44 };
    const vel: CameraVelocities = { panX: 24, panZ: -12, theta: 1.2, phi: 0, zoom: 18 };
    const dt = 1 / fps;
    const steps = Math.round(fps * 0.3);
    const stepDists: number[] = [];
    for (let i = 0; i < steps; i++) {
      const prevX = pose.targetX;
      stepCameraState(pose, vel, { panX: 0, panZ: 0, dTheta: 0, dPhi: 0, dZoom: 0, dragging: false }, dt, limits);
      stepDists.push(pose.targetX - prevX);
    }
    return { pose, vel, stepDists };
  };

  const r30 = runFor(30);
  const r60 = runFor(60);
  const r120 = runFor(120);

  // Exact analytical exponential integral -> identical travel distance regardless of frame rate!
  assert.ok(Math.abs(r30.pose.targetX - r60.pose.targetX) < 0.005);
  assert.ok(Math.abs(r60.pose.targetX - r120.pose.targetX) < 0.005);
  assert.ok(Math.abs(r30.pose.theta - r120.pose.theta) < 0.005);
  assert.ok(Math.abs(r30.pose.radius - r120.pose.radius) < 0.005);

  // Strictly monotonic deceleration while coasting (never surging or braking erratically!)
  for (let i = 1; i < r60.stepDists.length; i++) {
    assert.ok(r60.stepDists[i] < r60.stepDists[i - 1], `Expected smooth deceleration at step ${i}`);
  }
});

test('stepCameraState stops outward velocity cleanly at valley edges and keeps camera above mountains', () => {
  const limits: CameraLimits = {
    minDistance: 16,
    maxDistance: 68,
    minPolarAngle: 0.28,
    maxPolarAngle: Math.PI * 0.34,
    targetBoundX: 17,
    targetBoundZ: 17,
    maxHorizRadius: 64,
    isSoftwareGl: false,
  };
  const pose: CameraPose = { targetX: 16.9, targetY: 0.4, targetZ: 16.9, theta: 0.78, phi: 1.06, radius: 68 };
  const vel: CameraVelocities = { panX: 40, panZ: 40, theta: 0, phi: 2, zoom: 25 };

  stepCameraState(pose, vel, { panX: 0, panZ: 0, dTheta: 0, dPhi: 0, dZoom: 0, dragging: false }, 1 / 60, limits);

  assert.equal(pose.targetX, 17);
  assert.equal(pose.targetZ, 17);
  assert.equal(vel.panX, 0, 'Outward pan velocity must zero cleanly against boundary');
  assert.equal(vel.panZ, 0);
  assert.equal(vel.zoom, 0);
});

