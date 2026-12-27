export type PracticeStepId =
  | 'pan_pad'
  | 'build_upgrade'
  | 'gate_push'
  | 'stances'
  | 'boss_sudden_death'
  | 'complete';

export interface PracticeProgress {
  step: PracticeStepId;
  cameraMoved: boolean;
  padSelected: boolean;
  builtCount: number;
  upgradedCount: number;
  gateOpened: boolean;
  gateClosedAfterOpen: boolean;
  usedDefend: boolean;
  usedClaim: boolean;
  usedAttack: boolean;
  keepLv3Reached: boolean;
  bossSummoned: boolean;
  suddenDeathPreviewed: boolean;
}

export type PracticeAction =
  | { type: 'camera_moved' }
  | { type: 'pad_selected' }
  | { type: 'built' }
  | { type: 'upgraded'; isKeep?: boolean; newLevel?: number }
  | { type: 'gate_toggled'; open: boolean }
  | { type: 'stance_changed'; stance: 'defend' | 'claim' | 'attack' }
  | { type: 'boss_summoned' }
  | { type: 'sudden_death_previewed' };

export const PRACTICE_STEP_ORDER: PracticeStepId[] = [
  'pan_pad',
  'build_upgrade',
  'gate_push',
  'stances',
  'boss_sudden_death',
];

export function createPracticeProgress(): PracticeProgress {
  return {
    step: 'pan_pad',
    cameraMoved: false,
    padSelected: false,
    builtCount: 0,
    upgradedCount: 0,
    gateOpened: false,
    gateClosedAfterOpen: false,
    usedDefend: false,
    usedClaim: false,
    usedAttack: false,
    keepLv3Reached: false,
    bossSummoned: false,
    suddenDeathPreviewed: false,
  };
}

export function isPracticeStepDone(p: PracticeProgress, step: PracticeStepId): boolean {
  switch (step) {
    case 'pan_pad':
      return p.cameraMoved && p.padSelected;
    case 'build_upgrade':
      return p.builtCount >= 1 && p.upgradedCount >= 1;
    case 'gate_push':
      return p.gateOpened;
    case 'stances':
      return p.usedDefend && p.usedClaim && p.usedAttack;
    case 'boss_sudden_death':
      return p.bossSummoned && p.suddenDeathPreviewed;
    case 'complete':
      return true;
  }
}

export function advancePractice(prev: PracticeProgress, action: PracticeAction): PracticeProgress {
  let changed = false;
  const next: PracticeProgress = { ...prev };

  switch (action.type) {
    case 'camera_moved':
      if (!next.cameraMoved) {
        next.cameraMoved = true;
        changed = true;
      }
      break;
    case 'pad_selected':
      if (!next.padSelected) {
        next.padSelected = true;
        changed = true;
      }
      break;
    case 'built':
      next.builtCount += 1;
      next.padSelected = true;
      changed = true;
      break;
    case 'upgraded':
      next.upgradedCount += 1;
      changed = true;
      if (action.isKeep && action.newLevel === 3) {
        next.keepLv3Reached = true;
      }
      break;
    case 'gate_toggled':
      if (action.open) {
        if (!next.gateOpened) {
          next.gateOpened = true;
          changed = true;
        }
      } else if (next.gateOpened && !next.gateClosedAfterOpen) {
        next.gateClosedAfterOpen = true;
        changed = true;
      }
      break;
    case 'stance_changed':
      if (action.stance === 'defend' && !next.usedDefend) {
        next.usedDefend = true;
        changed = true;
      }
      if (action.stance === 'claim' && !next.usedClaim) {
        next.usedClaim = true;
        changed = true;
      }
      if (action.stance === 'attack' && !next.usedAttack) {
        next.usedAttack = true;
        changed = true;
      }
      break;
    case 'boss_summoned':
      if (!next.keepLv3Reached || !next.bossSummoned) {
        next.keepLv3Reached = true;
        next.bossSummoned = true;
        changed = true;
      }
      break;
    case 'sudden_death_previewed':
      if (!next.suddenDeathPreviewed) {
        next.suddenDeathPreviewed = true;
        changed = true;
      }
      break;
  }

  // Advance step sequentially whenever the current step's required real actions are complete
  while (next.step !== 'complete' && isPracticeStepDone(next, next.step)) {
    const idx = PRACTICE_STEP_ORDER.indexOf(next.step);
    next.step = idx >= 0 && idx < PRACTICE_STEP_ORDER.length - 1 ? PRACTICE_STEP_ORDER[idx + 1] : 'complete';
    changed = true;
  }

  return changed ? next : prev;
}

export function getPracticeStepMeta(step: PracticeStepId): {
  index: number;
  total: number;
  title: string;
  body: string;
  anchor: 'canvas' | 'armory' | 'gate' | 'stance' | 'boss';
} {
  switch (step) {
    case 'pan_pad':
      return {
        index: 1,
        total: 5,
        title: 'Pan, Zoom & Pick a Pad',
        body: 'Drag to pan or scroll to zoom, then tap any empty Town Pad inside your blue fortress.',
        anchor: 'canvas',
      };
    case 'build_upgrade':
      return {
        index: 2,
        total: 5,
        title: 'Build & Upgrade',
        body: 'Tap a Barracks or Wall Turret in the Armory to place it. Tap the built structure and press Upgrade to Lv2!',
        anchor: 'armory',
      };
    case 'gate_push':
      return {
        index: 3,
        total: 5,
        title: 'Form Behind Gate & Push',
        body: 'Watch fresh troops line up behind your CLOSED gate, then tap Gate Open to push out! Troops already outside stay outside if you close it.',
        anchor: 'gate',
      };
    case 'stances':
      return {
        index: 4,
        total: 5,
        title: 'Command All 3 Stances',
        body: 'Try DEFEND (rally outside your wall), CLAIM (take the 2x Gold Hill), and ATTACK (march through Red’s breach past empty walls to the Keep).',
        anchor: 'stance',
      };
    case 'boss_sudden_death':
      return {
        index: 5,
        total: 5,
        title: 'Golden Titan & Sudden Death',
        body: 'Upgrade your Keep to Lv3 to summon the Golden Titan boss, and preview a Sudden Death Siege Strike from the Center Hill!',
        anchor: 'boss',
      };
    case 'complete':
      return {
        index: 5,
        total: 5,
        title: 'Practice Complete!',
        body: 'You mastered pads, upgrades, gates, stances, and late-game siege tools. Ready for a real battle?',
        anchor: 'canvas',
      };
  }
}
