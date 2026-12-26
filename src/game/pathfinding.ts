import { BUILDING_DEFS, BuildingEntity, GRID_SIZE, TeamId } from './types';
import { getAllCliffCells, getGatePassageCells, getOccupiedCells, gridToWorld, worldToGrid } from './rules';

export interface WalkGrid {
  blocked: Uint8Array;
  gateTeam: Map<number, TeamId>;
}

const idxOf = (gx: number, gz: number) => gz * GRID_SIZE + gx;

export function buildWalkGrid(
  buildings: BuildingEntity[],
  activeTeams: TeamId[],
  team: TeamId,
  teamGateOpen: boolean,
  allowEnemyGates = false,
): WalkGrid {
  const blocked = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const gateTeam = new Map<number, TeamId>();

  // Mountain flanking cliffs are always impassable
  for (const cliff of getAllCliffCells(activeTeams)) {
    if (cliff.gx >= 0 && cliff.gz >= 0 && cliff.gx < GRID_SIZE && cliff.gz < GRID_SIZE) {
      blocked[idxOf(cliff.gx, cliff.gz)] = 1;
    }
  }

  for (const b of buildings) {
    const def = BUILDING_DEFS[b.type];
    if (!def.blocksMovement) continue;
    if (def.isGate) {
      const passage = getGatePassageCells(b.team);
      for (const pc of passage) {
        gateTeam.set(idxOf(pc.gx, pc.gz), b.team);
      }
      const isOpenForUs = (b.team === team && teamGateOpen) || (b.team !== team && allowEnemyGates);
      if (!isOpenForUs) {
        for (const pc of passage) {
          if (pc.gx >= 0 && pc.gz >= 0 && pc.gx < GRID_SIZE && pc.gz < GRID_SIZE) {
            blocked[idxOf(pc.gx, pc.gz)] = 1;
          }
        }
      }
      continue;
    }
    for (const c of getOccupiedCells(b)) {
      if (c.gx >= 0 && c.gz >= 0 && c.gx < GRID_SIZE && c.gz < GRID_SIZE) {
        blocked[idxOf(c.gx, c.gz)] = 1;
      }
    }
  }

  return { blocked, gateTeam };
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

/**
 * Fast 30x30 Grid A* pathfinder with diagonal corner-cut guard
 * (except explicitly traversing an open friendly Gate cell diagonally).
 */
export function findGridPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  walk: WalkGrid,
  myTeam: TeamId,
  myGateOpen: boolean,
): Array<{ x: number; z: number }> {
  const start = worldToGrid(startX, startZ);
  const goal = worldToGrid(goalX, goalZ);

  const sx = Math.max(0, Math.min(GRID_SIZE - 1, start.gx));
  const sz = Math.max(0, Math.min(GRID_SIZE - 1, start.gz));
  let ex = Math.max(0, Math.min(GRID_SIZE - 1, goal.gx));
  let ez = Math.max(0, Math.min(GRID_SIZE - 1, goal.gz));

  const sIdx = idxOf(sx, sz);
  let eIdx = idxOf(ex, ez);
  if (sIdx === eIdx) return [{ x: goalX, z: goalZ }];

  // If the exact goal tile is blocked (e.g., an enemy Keep/wall), stop at the closest reachable neighbor
  const goalBlocked = walk.blocked[eIdx] === 1;
  const openGateIdxs = new Set<number>();
  if (myGateOpen) {
    for (const gc of getGatePassageCells(myTeam)) {
      openGateIdxs.add(idxOf(gc.gx, gc.gz));
    }
  }

  const total = GRID_SIZE * GRID_SIZE;
  const gScore = new Float32Array(total);
  const fScore = new Float32Array(total);
  const cameFrom = new Int32Array(total);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  gScore.fill(1e9);
  fScore.fill(1e9);
  cameFrom.fill(-1);

  const openList: number[] = [sIdx];
  gScore[sIdx] = 0;
  fScore[sIdx] = Math.hypot(ex - sx, ez - sz);
  inOpen[sIdx] = 1;

  let bestPartial = sIdx;
  let bestPartialDist = Math.hypot(ex - sx, ez - sz);
  let iterations = 0;

  while (openList.length > 0 && iterations++ < 420) {
    // Pick lowest fScore node
    let bestPos = 0;
    let current = openList[0];
    let bestF = fScore[current];
    for (let i = 1; i < openList.length; i++) {
      const n = openList[i];
      if (fScore[n] < bestF) {
        bestF = fScore[n];
        current = n;
        bestPos = i;
      }
    }

    if (current === eIdx) {
      bestPartial = current;
      break;
    }

    openList.splice(bestPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;

    const cx = current % GRID_SIZE;
    const cz = (current - cx) / GRID_SIZE;

    const dToGoal = Math.hypot(ex - cx, ez - cz);
    if (dToGoal < bestPartialDist) {
      bestPartialDist = dToGoal;
      bestPartial = current;
      if (goalBlocked && dToGoal <= 1.55) {
        break;
      }
    }

    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      const nIdx = idxOf(nx, nz);
      if (closed[nIdx]) continue;
      if (walk.blocked[nIdx] === 1 && nIdx !== eIdx) continue;

      // Prevent diagonal corner cutting between two solid wall/cliff cells,
      // EXCEPT when stepping directly into/out of the team's wide open Gate passage!
      if (dx !== 0 && dz !== 0) {
        const throughOpenGate =
          openGateIdxs.size > 0 && (openGateIdxs.has(current) || openGateIdxs.has(nIdx));
        if (!throughOpenGate) {
          const b1 = walk.blocked[idxOf(cx + dx, cz)] === 1;
          const b2 = walk.blocked[idxOf(cx, cz + dz)] === 1;
          if (b1 || b2) continue;
        }
      }

      const tentative = gScore[current] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(ex - nx, ez - nz);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  // Reconstruct path from bestPartial back to start
  const cells: number[] = [];
  let trace = bestPartial;
  while (trace !== -1 && trace !== sIdx) {
    cells.push(trace);
    trace = cameFrom[trace];
  }
  cells.reverse();

  if (cells.length === 0) {
    return [];
  }

  const waypoints = cells.map((cellIdx) => {
    const gx = cellIdx % GRID_SIZE;
    const gz = (cellIdx - gx) / GRID_SIZE;
    return gridToWorld(gx, gz, 1);
  });

  if (bestPartial === eIdx && !goalBlocked) {
    waypoints[waypoints.length - 1] = { x: goalX, z: goalZ };
  }
  return waypoints;
}
