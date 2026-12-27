import * as THREE from 'three';
import {
  ARENA_SIZE,
  BuildingType,
  CORNER_ZONES,
  HILL_HEIGHT,
  HILL_RADIUS,
  TEAM_PALETTES,
  TILE_SIZE,
  TeamId,
  UnitType,
} from './types';
import {
  WALL_MOUNT_HEIGHT,
  getBasePads,
  getCliffCells,
  getGateWorldPos,
  getSpawnPadWorld,
  getWallSlots,
  gridToWorld,
  localToGrid,
} from './rules';

export interface ToyMaterials {
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  silver: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  horseBrown: THREE.MeshStandardMaterial;
  magicPurple: THREE.MeshStandardMaterial;
  fuseRed: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  rockLight: THREE.MeshStandardMaterial;
  snowCap: THREE.MeshStandardMaterial;
  team: Record<TeamId, THREE.MeshStandardMaterial>;
  teamDark: Record<TeamId, THREE.MeshStandardMaterial>;
  teamLight: Record<TeamId, THREE.MeshStandardMaterial>;
  teamRoof: Record<TeamId, THREE.MeshStandardMaterial>;
  shadowMat: THREE.MeshBasicMaterial;
}

export function createToyMaterials(shadowTex: THREE.CanvasTexture): ToyMaterials {
  const team = {} as Record<TeamId, THREE.MeshStandardMaterial>;
  const teamDark = {} as Record<TeamId, THREE.MeshStandardMaterial>;
  const teamLight = {} as Record<TeamId, THREE.MeshStandardMaterial>;
  const teamRoof = {} as Record<TeamId, THREE.MeshStandardMaterial>;

  for (const id of Object.values(TeamId)) {
    const p = TEAM_PALETTES[id];
    // Satin molded plastic for trims/uniforms
    team[id] = new THREE.MeshStandardMaterial({
      color: p.primaryHex,
      roughness: 0.3,
      metalness: 0.05,
    });
    teamDark[id] = new THREE.MeshStandardMaterial({
      color: p.darkHex,
      roughness: 0.38,
      metalness: 0.05,
    });
    teamLight[id] = new THREE.MeshStandardMaterial({
      color: p.lightHex,
      roughness: 0.25,
      metalness: 0.04,
    });
    // Glossy injection-molded plastic for roofs, spires & turret canopies (mobile-friendly PBR!)
    teamRoof[id] = new THREE.MeshStandardMaterial({
      color: p.primaryHex,
      roughness: 0.16,
      metalness: 0.1,
      envMapIntensity: 1.3,
    });
  }

  return {
    stone: new THREE.MeshStandardMaterial({ color: 0xd3c7b0, roughness: 0.82, metalness: 0.02 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x9b8e77, roughness: 0.86, metalness: 0.04 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9e6334, roughness: 0.68, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x623a1c, roughness: 0.76, metalness: 0.03 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3b434f, roughness: 0.35, metalness: 0.78 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xdbe3ee, roughness: 0.22, metalness: 0.9 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xeeb51d, roughness: 0.22, metalness: 0.85 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf2e3c4, roughness: 0.56, metalness: 0.02 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf7bd8b, roughness: 0.44, metalness: 0.0 }),
    horseBrown: new THREE.MeshStandardMaterial({ color: 0x7d451c, roughness: 0.48, metalness: 0.02 }),
    magicPurple: new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.1,
    }),
    fuseRed: new THREE.MeshStandardMaterial({
      color: 0xf24a24,
      emissive: 0xc2410c,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
    foliage: new THREE.MeshStandardMaterial({ color: 0x458e34, roughness: 0.68, metalness: 0.0 }),
    foliageDark: new THREE.MeshStandardMaterial({ color: 0x2c6623, roughness: 0.76, metalness: 0.0 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x8b939d, roughness: 0.72, metalness: 0.04, flatShading: true }),
    rockLight: new THREE.MeshStandardMaterial({ color: 0xaab2bd, roughness: 0.64, metalness: 0.04, flatShading: true }),
    snowCap: new THREE.MeshStandardMaterial({ color: 0xf4f8fb, roughness: 0.34, metalness: 0.02, flatShading: true }),
    team,
    teamDark,
    teamLight,
    teamRoof,
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    }),
  };
}

function addShadowDisc(parent: THREE.Group, mat: THREE.MeshBasicMaterial, radius: number) {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  parent.add(disc);
}

function castRec(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.userData.noShadow) return;
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
}

function makeFlag(teamMat: THREE.MeshStandardMaterial, poleMat: THREE.MeshStandardMaterial, height = 1.0): THREE.Group {
  const flagGroup = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, height, 6), poleMat);
  pole.position.y = height / 2;
  flagGroup.add(pole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), poleMat);
  finial.position.y = height + 0.04;
  flagGroup.add(finial);

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.55, -0.11);
  shape.lineTo(0.42, -0.2);
  shape.lineTo(0.55, -0.29);
  shape.lineTo(0, -0.36);
  shape.closePath();

  const clothGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  const cloth = new THREE.Mesh(clothGeo, teamMat);
  cloth.position.set(0.02, height, -0.015);
  flagGroup.add(cloth);
  flagGroup.userData.cloth = cloth;
  return flagGroup;
}

function makeCrenellations(group: THREE.Group, mat: THREE.MeshStandardMaterial, w: number, y: number, d: number) {
  const count = Math.max(2, Math.round(w / 0.48));
  const tooth = new THREE.BoxGeometry(0.26, 0.24, 0.22);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1) - 0.5) * (w - 0.28);
    const front = new THREE.Mesh(tooth, mat);
    front.position.set(t, y + 0.12, d / 2 - 0.11);
    group.add(front);
    const back = new THREE.Mesh(tooth, mat);
    back.position.set(t, y + 0.12, -d / 2 + 0.11);
    group.add(back);
  }
}

function makeHealthBar(y: number, width = 1.65, height = 0.28): { group: THREE.Group; fill: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(0, y, 0);
  g.visible = false;
  g.userData.noShadow = true;

  // High-contrast dark outer border frame
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.18, height + 0.14),
    new THREE.MeshBasicMaterial({
      color: 0x1a1008,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    }),
  );
  bg.renderOrder = 20;
  bg.userData.noShadow = true;
  g.add(bg);

  // Dark inner trough so empty HP reads crisply against bright grass
  const trough = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.04, height + 0.02),
    new THREE.MeshBasicMaterial({
      color: 0x453124,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    }),
  );
  trough.position.z = 0.005;
  trough.renderOrder = 21;
  trough.userData.noShadow = true;
  g.add(trough);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  fillGeo.translate(width / 2, 0, 0);
  const fill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    }),
  );
  fill.position.set(-width / 2, 0, 0.01);
  fill.renderOrder = 22;
  fill.userData.noShadow = true;
  g.add(fill);

  return { group: g, fill };
}

// ===== Building Models =====

export function createBuildingMesh(type: BuildingType, team: TeamId, mats: ToyMaterials): THREE.Group {
  const root = new THREE.Group();
  const tm = mats.team[team];
  const td = mats.teamDark[team];
  const tl = mats.teamLight[team];
  const tr = mats.teamRoof[team];

  if (type === 'keep') {
    addShadowDisc(root, mats.shadowMat, 2.35);
    // Molded square base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.36, 3.25), mats.stoneDark);
    plinth.position.y = 0.18;
    root.add(plinth);
    // Main fortress body
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.6), mats.stone);
    body.position.y = 1.3;
    root.add(body);
    // Team trim band
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 2.7), tm);
    band.position.y = 2.08;
    root.add(band);
    // Arched toy door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.95, 0.14), mats.woodDark);
    door.position.set(0, 0.84, 1.3);
    root.add(door);
    const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 12, 1, false, 0, Math.PI), mats.woodDark);
    doorArch.rotation.z = Math.PI / 2;
    doorArch.rotation.y = Math.PI / 2;
    doorArch.position.set(0, 1.3, 1.3);
    root.add(doorArch);
    // Four chunky corner turrets with conical plastic roofs
    const corners: [number, number][] = [
      [-1.22, -1.22],
      [1.22, -1.22],
      [-1.22, 1.22],
      [1.22, 1.22],
    ];
    for (const [cx, cz] of corners) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 2.65, 10), mats.stone);
      tower.position.set(cx, 1.5, cz);
      root.add(tower);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.46, 0.24, 10), mats.stoneDark);
      collar.position.set(cx, 2.75, cz);
      root.add(collar);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.95, 10), tr);
      roof.position.set(cx, 3.34, cz);
      root.add(roof);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mats.gold);
      tip.position.set(cx, 3.84, cz);
      root.add(tip);
    }
    // Central grand spire
    const central = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 1.3), mats.stone);
    central.position.y = 2.82;
    root.add(central);
    const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.35, 4), tr);
    mainRoof.rotation.y = Math.PI / 4;
    mainRoof.position.y = 4.05;
    root.add(mainRoof);

    const flag = makeFlag(tm, mats.gold, 1.1);
    flag.position.set(0, 4.68, 0);
    root.add(flag);
    root.userData.flag = flag;

    const hb = makeHealthBar(6.05, 3.2, 0.34);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'wall') {
    addShadowDisc(root, mats.shadowMat, 1.08);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.28, 1.56), mats.stoneDark);
    base.position.y = 0.14;
    root.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.15, 1.38), mats.stone);
    body.position.y = 0.85;
    root.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.18, 1.46), tm);
    trim.position.y = 1.35;
    root.add(trim);
    makeCrenellations(root, mats.stone, 1.72, 1.42, 1.42);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.12), tl);
    shield.position.set(0, 0.86, 0.72);
    root.add(shield);
    const hb = makeHealthBar(2.35, 1.75, 0.28);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'gate') {
    addShadowDisc(root, mats.shadowMat, 2.05);
    // Stone threshold flush with dirt road so troops & rams cross smoothly
    const threshold = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 1.65), mats.stoneDark);
    threshold.position.y = 0.04;
    root.add(threshold);
    // Compact wing buttresses visually bridging the narrower proportional gate into wall ends [7,9] and [9,7]
    for (const sx of [-2.32, 2.32]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.44, 1.24), mats.stone);
      wing.position.set(sx, 0.72, 0);
      root.add(wing);
      const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 1.32), tm);
      wingTrim.position.set(sx, 1.32, 0);
      root.add(wingTrim);
    }
    // Proportional double-pillar archway (2.76m clear opening — fits Battering Rams smoothly without looking oversized)
    for (const sx of [-1.72, 1.72]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.15, 1.4), mats.stone);
      pillar.position.set(sx, 1.1, 0);
      root.add(pillar);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 1.5), mats.stoneDark);
      collar.position.set(sx, 2.12, 0);
      root.add(collar);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.68, 4), tr);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(sx, 2.55, 0);
      root.add(cap);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), mats.gold);
      tip.position.set(sx, 2.91, 0);
      root.add(tip);
    }
    // Overhead beam spanning 4.18m cleanly across the proportional archway
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.44, 1.46), mats.stoneDark);
    lintel.position.y = 2.02;
    root.add(lintel);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 1.52), tm);
    emblem.position.y = 2.04;
    root.add(emblem);
    // Animated double swinging castle doors (leave archway & sky 100% clear when open!)
    const doorPivotL = new THREE.Group();
    doorPivotL.position.set(-1.38, 0, 0);
    const slabL = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.72, 0.2), mats.wood);
    slabL.position.set(0.67, 0.9, 0);
    doorPivotL.add(slabL);
    for (const gy of [0.4, 0.92, 1.42]) {
      const bandL = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.24), mats.iron);
      bandL.position.set(0.67, gy, 0);
      doorPivotL.add(bandL);
    }
    const hingeL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.72, 6), mats.iron);
    hingeL.position.set(0.04, 0.9, 0);
    doorPivotL.add(hingeL);
    root.add(doorPivotL);

    const doorPivotR = new THREE.Group();
    doorPivotR.position.set(1.38, 0, 0);
    const slabR = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.72, 0.2), mats.wood);
    slabR.position.set(-0.67, 0.9, 0);
    doorPivotR.add(slabR);
    for (const gy of [0.4, 0.92, 1.42]) {
      const bandR = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.24), mats.iron);
      bandR.position.set(-0.67, gy, 0);
      doorPivotR.add(bandR);
    }
    const hingeR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.72, 6), mats.iron);
    hingeR.position.set(-0.04, 0.9, 0);
    doorPivotR.add(hingeR);
    root.add(doorPivotR);

    root.userData.doorL = doorPivotL;
    root.userData.doorR = doorPivotR;

    const hb = makeHealthBar(3.25, 2.35, 0.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'barracks') {
    addShadowDisc(root, mats.shadowMat, 1.12);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.18, 1.68), mats.stoneDark);
    pad.position.y = 0.09;
    root.add(pad);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.96, 1.36), mats.cream);
    body.position.y = 0.65;
    root.add(body);
    // Pitched glossy plastic roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.88, 4), tr);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.55;
    root.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.12), mats.woodDark);
    door.position.set(0, 0.49, 0.68);
    root.add(door);
    // Crossed sword plaque above door
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), mats.iron);
    s1.position.set(0, 0.94, 0.72);
    s1.rotation.z = Math.PI / 4;
    root.add(s1);
    const s2 = s1.clone();
    s2.rotation.z = -Math.PI / 4;
    root.add(s2);
    const flag = makeFlag(tm, mats.gold, 0.65);
    flag.position.set(0, 1.98, 0);
    root.add(flag);
    root.userData.flag = flag;
    const hb = makeHealthBar(2.85, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'archery') {
    addShadowDisc(root, mats.shadowMat, 1.1);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 1.66), mats.stoneDark);
    pad.position.y = 0.08;
    root.add(pad);
    const shed = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.82, 0.95), mats.wood);
    shed.position.set(0, 0.56, -0.2);
    root.add(shed);
    // Striped glossy awning roof
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.18), tr);
    awning.rotation.x = 0.24;
    awning.position.set(0, 1.05, -0.05);
    root.add(awning);
    // Cute bullseye target stand!
    const targetPole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), mats.woodDark);
    targetPole.position.set(0.32, 0.42, 0.52);
    root.add(targetPole);
    const discOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14), mats.cream);
    discOuter.rotation.x = Math.PI / 2;
    discOuter.position.set(0.32, 0.64, 0.54);
    root.add(discOuter);
    const discMid = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14), tm);
    discMid.rotation.x = Math.PI / 2;
    discMid.position.set(0.32, 0.64, 0.54);
    root.add(discMid);
    const discCore = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), mats.gold);
    discCore.rotation.x = Math.PI / 2;
    discCore.position.set(0.32, 0.64, 0.54);
    root.add(discCore);
    const hb = makeHealthBar(2.05, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'spike') {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 1.46), mats.woodDark);
    plank.position.y = 0.07;
    root.add(plank);
    const spikeGeo = new THREE.ConeGeometry(0.12, 0.66, 6);
    const offsets: [number, number][] = [
      [-0.45, -0.45],
      [0, -0.45],
      [0.45, -0.45],
      [-0.45, 0],
      [0, 0],
      [0.45, 0],
      [-0.45, 0.45],
      [0, 0.45],
      [0.45, 0.45],
    ];
    for (const [ox, oz] of offsets) {
      const sp = new THREE.Mesh(spikeGeo, mats.wood);
      sp.position.set(ox, 0.42, oz);
      sp.rotation.x = oz * 0.22;
      sp.rotation.z = -ox * 0.22;
      root.add(sp);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), mats.iron);
      tip.position.set(ox, 0.72, oz);
      root.add(tip);
    }
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.14), tm);
    rim.position.set(0, 0.12, 0.72);
    root.add(rim);
    const hb = makeHealthBar(1.3, 1.1);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'knight_hall') {
    addShadowDisc(root, mats.shadowMat, 1.15);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 1.72), mats.stoneDark);
    base.position.y = 0.12;
    root.add(base);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.25, 1.4), mats.stone);
    hall.position.y = 0.85;
    root.add(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.0, 4), tr);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.98;
    root.add(roof);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.14), mats.gold);
    crest.position.set(0, 1.18, 0.72);
    root.add(crest);
    const shieldIn = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.16), tm);
    shieldIn.position.set(0, 1.18, 0.73);
    root.add(shieldIn);
    const hb = makeHealthBar(2.9, 1.35);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'stable') {
    addShadowDisc(root, mats.shadowMat, 1.12);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 1.68), mats.woodDark);
    pad.position.y = 0.07;
    root.add(pad);
    const barn = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.85, 1.05), mats.wood);
    barn.position.set(0, 0.56, -0.18);
    root.add(barn);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.58, 8, 1, false, 0, Math.PI), tr);
    roof.rotation.z = Math.PI / 2;
    roof.position.set(0, 0.96, -0.18);
    root.add(roof);
    // Cute hay bale + wooden fence posts
    const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 10), mats.gold);
    hay.rotation.z = Math.PI / 2;
    hay.position.set(0.42, 0.34, 0.55);
    root.add(hay);
    for (const fx of [-0.66, -0.18, 0.66]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.11), mats.woodDark);
      post.position.set(fx, 0.34, 0.68);
      root.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.08), mats.wood);
    rail.position.set(0, 0.46, 0.68);
    root.add(rail);
    const hb = makeHealthBar(2.2, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'wall_archer') {
    // Wall-mounted archer turret sits elevated cleanly on top of the pre-built front wall
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.24, 10), mats.woodDark);
    deck.position.y = 0.12;
    root.add(deck);
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.14, 10), tr);
    trim.position.y = 0.24;
    root.add(trim);
    const turret = new THREE.Group();
    turret.position.y = 0.3;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 8), tm);
    torso.position.y = 0.22;
    turret.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), mats.skin);
    head.position.y = 0.56;
    turret.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.24, 8), td);
    hat.position.y = 0.74;
    turret.add(hat);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 10, Math.PI), mats.woodDark);
    bow.position.set(0, 0.34, 0.28);
    bow.rotation.y = Math.PI / 2;
    turret.add(bow);
    root.add(turret);
    root.userData.turret = turret;
    const hb = makeHealthBar(2.65, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'watchtower') {
    addShadowDisc(root, mats.shadowMat, 1.15);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.45, 8), mats.stoneDark);
    base.position.y = 0.225;
    root.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.66, 2.0, 8), mats.stone);
    shaft.position.y = 1.4;
    root.add(shaft);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 1.42), mats.woodDark);
    deck.position.y = 2.45;
    root.add(deck);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 1.48), tm);
    band.position.y = 2.55;
    root.add(band);
    for (const [px, pz] of [
      [-0.56, -0.56],
      [0.56, -0.56],
      [-0.56, 0.56],
      [0.56, 0.56],
    ]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), mats.woodDark);
      p.position.set(px, 2.95, pz);
      root.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.82, 4), tr);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.68;
    root.add(roof);
    const hb = makeHealthBar(4.4, 1.35);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'repair_hut') {
    addShadowDisc(root, mats.shadowMat, 1.05);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.56), mats.woodDark);
    pad.position.y = 0.08;
    root.add(pad);
    const hut = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.92, 1.24), mats.cream);
    hut.position.y = 0.62;
    root.add(hut);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.06, 0.76, 4), tr);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.44;
    root.add(roof);
    // Friendly green cross sign
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.09), mats.foliageDark);
    crossH.position.set(0, 0.82, 0.64);
    root.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.09), mats.foliageDark);
    crossV.position.set(0, 0.82, 0.64);
    root.add(crossV);
    // Team trim band
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.3), tm);
    trim.position.y = 0.24;
    root.add(trim);
    const hb = makeHealthBar(2.25, 1.25);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'mage_tower') {
    addShadowDisc(root, mats.shadowMat, 1.12);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.86, 0.5, 8), mats.stoneDark);
    base.position.y = 0.25;
    root.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.66, 1.9, 8), mats.stone);
    shaft.position.y = 1.4;
    root.add(shaft);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 16), mats.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.25;
    root.add(ring);
    // Tall wizard hat glossy plastic roof!
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.4, 10), tr);
    hat.position.y = 3.0;
    root.add(hat);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.magicPurple);
    crystal.position.y = 3.95;
    root.add(crystal);
    root.userData.crystal = crystal;
    const hb = makeHealthBar(4.65, 1.35);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'workshop') {
    addShadowDisc(root, mats.shadowMat, 1.12);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 1.66), mats.stoneDark);
    pad.position.y = 0.08;
    root.add(pad);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.94, 1.24), mats.wood);
    body.position.y = 0.62;
    root.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.42), tr);
    roof.rotation.z = 0.14;
    roof.position.y = 1.16;
    root.add(roof);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 8), mats.iron);
    chimney.position.set(0.42, 1.56, -0.3);
    root.add(chimney);
    // Little toy bomb barrel outside
    const bomb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mats.iron);
    bomb.position.set(-0.46, 0.36, 0.66);
    root.add(bomb);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mats.fuseRed);
    spark.position.set(-0.46, 0.63, 0.66);
    root.add(spark);
    const hb = makeHealthBar(2.35, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'siege_yard') {
    addShadowDisc(root, mats.shadowMat, 1.2);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 1.74), mats.woodDark);
    pad.position.y = 0.09;
    root.add(pad);
    // Open-frame gantry shed for Battering Rams
    for (const [px, pz] of [
      [-0.64, -0.58],
      [0.64, -0.58],
      [-0.64, 0.58],
      [0.64, 0.58],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.28, 0.18), mats.woodDark);
      post.position.set(px, 0.78, pz);
      root.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.22, 1.54), tr);
    roof.position.y = 1.48;
    root.add(roof);
    // Mini log display inside yard
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.05, 10), mats.wood);
    log.rotation.x = Math.PI / 2;
    log.position.y = 0.6;
    root.add(log);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.28, 8), mats.gold);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, 0.6, 0.62);
    root.add(cap);
    const hb = makeHealthBar(2.25, 1.4);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'cannon') {
    // Wall-mounted cannon turret sits flush atop pre-built front wall
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.82, 0.34, 10), mats.stoneDark);
    base.position.y = 0.17;
    root.add(base);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.76, 0.14, 10), tr);
    rim.position.y = 0.38;
    root.add(rim);

    // Rotating cannon turret
    const turret = new THREE.Group();
    turret.position.y = 0.56;
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.3, 0.8), mats.woodDark);
    turret.add(carriage);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.32, 12), mats.iron);
    barrel.rotation.x = Math.PI / 2 - 0.12;
    barrel.position.set(0, 0.28, 0.34);
    turret.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 8, 12), mats.gold);
    ring.position.set(0, 0.35, 0.94);
    turret.add(ring);
    root.add(turret);
    root.userData.turret = turret;
    const hb = makeHealthBar(2.45, 1.35);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'catapult') {
    addShadowDisc(root, mats.shadowMat, 1.2);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 1.48), mats.woodDark);
    frame.position.y = 0.24;
    root.add(frame);
    // Chunky toy wheels
    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12);
    for (const [wx, wz] of [
      [-0.76, -0.48],
      [0.76, -0.48],
      [-0.76, 0.48],
      [0.76, 0.48],
    ]) {
      const wheel = new THREE.Mesh(wGeo, mats.wood);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.24, wz);
      root.add(wheel);
    }
    const turret = new THREE.Group();
    turret.position.y = 0.4;
    // Upright A-frame posts
    for (const sx of [-0.45, 0.45]) {
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.22), mats.wood);
      up.position.set(sx, 0.48, 0.15);
      turret.add(up);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.2), tm);
    cross.position.set(0, 0.88, 0.15);
    turret.add(cross);
    // Throwing arm + cup
    const arm = new THREE.Group();
    arm.position.set(0, 0.28, 0.15);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.45), mats.wood);
    beam.position.set(0, 0.26, -0.45);
    beam.rotation.x = 0.45;
    arm.add(beam);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.18, 10), tm);
    cup.position.set(0, 0.56, -1.0);
    arm.add(cup);
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), mats.stoneDark);
    boulder.position.set(0, 0.72, -1.0);
    arm.add(boulder);
    turret.add(arm);
    root.add(turret);
    root.userData.turret = turret;
    root.userData.arm = arm;
    const hb = makeHealthBar(2.35, 1.35);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  } else if (type === 'ballista') {
    // Wall-mounted ballista turret sits flush atop pre-built front wall
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.36, 8), mats.stoneDark);
    base.position.y = 0.18;
    root.add(base);
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.74, 0.14, 8), tr);
    trim.position.y = 0.4;
    root.add(trim);
    const turret = new THREE.Group();
    turret.position.y = 0.58;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 1.3), mats.woodDark);
    stock.position.set(0, 0.16, 0.12);
    turret.add(stock);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.13, 0.15), tr);
    prod.position.set(0, 0.2, 0.44);
    turret.add(prod);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 6), mats.gold);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 0.3, 0.32);
    turret.add(bolt);
    root.add(turret);
    root.userData.turret = turret;
    const hb = makeHealthBar(2.45, 1.3);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
  }

  // Upgrade visual trims (Lv2 Silver Trim, Lv3 Gold Trim & Crown Finials)
  const trimLv2 = new THREE.Group();
  const trimLv3 = new THREE.Group();
  trimLv2.visible = false;
  trimLv3.visible = false;

  if (type === 'keep') {
    const sBand = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.24, 2.84), mats.silver);
    sBand.position.y = 1.48;
    trimLv2.add(sBand);
    for (const [cx, cz] of [
      [-1.22, -1.22],
      [1.22, -1.22],
      [-1.22, 1.22],
      [1.22, 1.22],
    ]) {
      const sRing = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.52, 0.16, 10), mats.silver);
      sRing.position.set(cx, 2.86, cz);
      trimLv2.add(sRing);
      const gSpike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 8), mats.gold);
      gSpike.position.set(cx, 4.02, cz);
      trimLv3.add(gSpike);
    }
    const gBand = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.24, 2.96), mats.gold);
    gBand.position.y = 2.26;
    trimLv3.add(gBand);
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.28, 8), mats.gold);
    crownBase.position.y = 4.95;
    trimLv3.add(crownBase);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), mats.gold);
      prong.position.set(Math.cos(a) * 0.36, 5.2, Math.sin(a) * 0.36);
      trimLv3.add(prong);
    }
  } else if (type === 'gate') {
    const sArch = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.2, 1.56), mats.silver);
    sArch.position.y = 2.26;
    trimLv2.add(sArch);
    const gArch = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.18, 1.62), mats.gold);
    gArch.position.y = 1.82;
    trimLv3.add(gArch);
    for (const sx of [-1.72, 1.72]) {
      const gFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.gold);
      gFinial.position.set(sx, 3.12, 0);
      trimLv3.add(gFinial);
    }
  } else if (type === 'wall') {
    const sBand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.52), mats.silver);
    sBand.position.y = 0.56;
    trimLv2.add(sBand);
    const gBand = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 1.56), mats.gold);
    gBand.position.y = 1.24;
    trimLv3.add(gBand);
    const gCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mats.gold);
    gCrest.position.set(0, 1.04, 0.78);
    trimLv3.add(gCrest);
  } else if (type === 'spike') {
    const sEdge = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 1.56), mats.silver);
    sEdge.position.y = 0.09;
    trimLv2.add(sEdge);
    const gEdge = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 1.62), mats.gold);
    gEdge.position.y = 0.16;
    trimLv3.add(gEdge);
  } else if (type === 'wall_archer' || type === 'cannon' || type === 'ballista') {
    const sRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.075, 6, 16), mats.silver);
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = 0.28;
    trimLv2.add(sRing);
    const gRing = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.085, 6, 16), mats.gold);
    gRing.rotation.x = Math.PI / 2;
    gRing.position.y = 0.44;
    trimLv3.add(gRing);
    const gStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.gold);
    gStar.position.set(0, 1.28, 0.56);
    trimLv3.add(gStar);
  } else {
    // Pad buildings: clean molded silver & gold perimeter collars + floating crest
    const sCollar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 1.78), mats.silver);
    sCollar.position.y = 0.18;
    trimLv2.add(sCollar);
    for (const [cx, cz] of [
      [-0.84, -0.84],
      [0.84, -0.84],
      [-0.84, 0.84],
      [0.84, 0.84],
    ]) {
      const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.45, 6), mats.silver);
      sPost.position.set(cx, 0.34, cz);
      trimLv2.add(sPost);
      const gCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.gold);
      gCap.position.set(cx, 0.62, cz);
      trimLv3.add(gCap);
    }
    const gCollar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.15, 1.86), mats.gold);
    gCollar.position.y = 0.32;
    trimLv3.add(gCollar);
    const gChevron = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.gold);
    gChevron.position.set(0, 2.35, 0);
    trimLv3.add(gChevron);
  }

  root.add(trimLv2);
  root.add(trimLv3);
  root.userData.trimLv2 = trimLv2;
  root.userData.trimLv3 = trimLv3;

  castRec(root);
  return root;
}

// ===== Troop Models (Multi-part stylized plastic army toys!) =====

export function createUnitMesh(type: UnitType, team: TeamId, mats: ToyMaterials): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const tm = mats.team[team];
  const td = mats.teamDark[team];
  const tl = mats.teamLight[team];

  if (type === 'golem') {
    addShadowDisc(root, mats.shadowMat, 1.38);
    // Heavy molded golden boss stand
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.12, 16), mats.gold);
    stand.position.y = 0.06;
    body.add(stand);

    // Armored heavy legs
    for (const sx of [-0.4, 0.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.52), mats.gold);
      leg.position.set(sx, 0.46, 0);
      body.add(leg);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.56), td);
      knee.position.set(sx, 0.56, 0.02);
      body.add(knee);
    }

    // Massive golden torso + glowing core
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.12, 0.88), mats.gold);
    torso.position.set(0, 1.36, 0);
    body.add(torso);
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 0.96), tm);
    chestPlate.position.set(0, 1.4, 0.04);
    body.add(chestPlate);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.magicPurple);
    core.position.set(0, 1.42, 0.52);
    body.add(core);
    root.userData.core = core;

    // Wide shoulder pauldrons
    for (const sx of [-0.88, 0.88]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mats.gold);
      pauldron.position.set(sx, 1.82, 0);
      body.add(pauldron);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 12), tm);
      trim.rotation.z = Math.PI / 2;
      trim.position.set(sx, 1.82, 0);
      body.add(trim);
    }

    // Giant articulated gauntlets (right arm swings as weapon)
    const armL = new THREE.Group();
    armL.position.set(-0.98, 1.48, 0);
    const fistL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.88, 0.52), mats.silver);
    fistL.position.set(0, -0.32, 0.14);
    armL.add(fistL);
    const cuffL = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.58), mats.gold);
    cuffL.position.set(0, -0.62, 0.14);
    armL.add(cuffL);
    body.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.98, 1.48, 0);
    const fistR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.88, 0.52), mats.silver);
    fistR.position.set(0, -0.32, 0.14);
    armR.add(fistR);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.5), mats.gold);
    hammer.position.set(0, -0.78, 0.34);
    armR.add(hammer);
    body.add(armR);
    root.userData.weapon = armR;

    // Crowned golden helmet head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.62), mats.gold);
    head.position.set(0, 2.22, 0.04);
    body.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.1), mats.teamLight[team]);
    visor.position.set(0, 2.24, 0.36);
    body.add(visor);
    for (const cx of [-0.2, 0, 0.2]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, cx === 0 ? 0.42 : 0.28, 5), mats.gold);
      spike.position.set(cx, cx === 0 ? 2.66 : 2.58, 0.04);
      body.add(spike);
    }

    const hb = makeHealthBar(3.25, 2.4, 0.34);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
    castRec(root);
    return root;
  }

  if (type === 'ram') {
    addShadowDisc(root, mats.shadowMat, 1.15);
    // Wheeled armored siege carriage
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.55), mats.woodDark);
    hull.position.y = 0.56;
    body.add(hull);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.96, 0.52, 4), tm);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.95, 1, 1.3);
    roof.position.y = 1.15;
    body.add(roof);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.85, 10), mats.wood);
    log.rotation.x = Math.PI / 2;
    log.position.set(0, 0.56, 0.24);
    body.add(log);
    const ramHead = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.38, 8), mats.gold);
    ramHead.rotation.x = Math.PI / 2;
    ramHead.position.set(0, 0.56, 1.24);
    body.add(ramHead);
    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12);
    for (const [wx, wz] of [
      [-0.64, -0.45],
      [0.64, -0.45],
      [-0.64, 0.45],
      [0.64, 0.45],
    ]) {
      const wheel = new THREE.Mesh(wGeo, mats.iron);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.28, wz);
      body.add(wheel);
    }
    const hb = makeHealthBar(1.95, 1.75, 0.28);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
    castRec(root);
    return root;
  }

  if (type === 'cavalry') {
    addShadowDisc(root, mats.shadowMat, 0.72);
    // Cute toy horse + mounted rider
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.92), mats.horseBrown);
    torso.position.y = 0.58;
    body.add(torso);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.28), mats.horseBrown);
    neck.position.set(0, 0.86, 0.38);
    neck.rotation.x = 0.35;
    body.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), mats.horseBrown);
    head.position.set(0, 1.02, 0.56);
    body.add(head);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.46), tm);
    saddle.position.set(0, 0.78, -0.02);
    body.add(saddle);
    // Rider
    const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.44, 8), tm);
    rBody.position.set(0, 1.06, -0.04);
    body.add(rBody);
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), mats.skin);
    rHead.position.set(0, 1.38, -0.04);
    body.add(rHead);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 8), mats.gold);
    plume.position.set(0, 1.6, -0.04);
    body.add(plume);
    const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 6), mats.iron);
    lance.rotation.x = Math.PI / 2 - 0.1;
    lance.position.set(0.28, 1.05, 0.42);
    body.add(lance);
    root.userData.weapon = lance;

    const legGeo = new THREE.BoxGeometry(0.12, 0.38, 0.12);
    const legPos: [number, number][] = [
      [-0.16, -0.32],
      [0.16, -0.32],
      [-0.16, 0.32],
      [0.16, 0.32],
    ];
    for (const [lx, lz] of legPos) {
      const leg = new THREE.Mesh(legGeo, mats.woodDark);
      leg.position.set(lx, 0.2, lz);
      body.add(leg);
    }
    const hb = makeHealthBar(2.15, 1.32, 0.24);
    root.add(hb.group);
    root.userData.hpGroup = hb.group;
    root.userData.hpFill = hb.fill;
    castRec(root);
    return root;
  }

  // Standard plastic toy figure base (Swordsman, Knight, Archer, Mage, Sapper)
  const scale = type === 'knight' ? 1.18 : 1.0;
  addShadowDisc(root, mats.shadowMat, 0.48 * scale);

  // Molded circular toy stand (classic army-men base!)
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * scale, 0.36 * scale, 0.07, 12), td);
  stand.position.y = 0.035;
  body.add(stand);

  // Chunky torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2 * scale, 0.25 * scale, 0.52 * scale, 10),
    type === 'mage' ? tm : type === 'knight' ? mats.iron : tm,
  );
  torso.position.y = 0.33 * scale;
  body.add(torso);

  // Toy head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19 * scale, 10, 10), mats.skin);
  head.position.y = 0.72 * scale;
  body.add(head);

  if (type === 'swordsman') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.iron);
    helmet.position.y = 0.75;
    body.add(helmet);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.08), tl);
    shield.position.set(-0.24, 0.38, 0.14);
    body.add(shield);
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.06), mats.iron);
    sword.position.set(0.26, 0.46, 0.18);
    sword.rotation.x = 0.45;
    body.add(sword);
    root.userData.weapon = sword;
  } else if (type === 'knight') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.24 * scale, 0.26 * scale, 10), mats.iron);
    helm.position.y = 0.78 * scale;
    body.add(helm);
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.28), tm);
    plume.position.set(0, 1.0 * scale, 0);
    body.add(plume);
    const bigShield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.1), tm);
    bigShield.position.set(-0.28, 0.46, 0.22);
    body.add(bigShield);
    const goldCross = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.12), mats.gold);
    goldCross.position.set(-0.28, 0.46, 0.23);
    body.add(goldCross);
    const mace = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.58, 6), mats.iron);
    mace.position.set(0.34, 0.56, 0.2);
    mace.rotation.x = 0.4;
    body.add(mace);
    root.userData.weapon = mace;
  } else if (type === 'archer') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.28, 8), td);
    hood.position.y = 0.88;
    body.add(hood);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 6, 12, Math.PI), mats.woodDark);
    bow.rotation.y = Math.PI / 2;
    bow.position.set(0.16, 0.42, 0.22);
    body.add(bow);
    root.userData.weapon = bow;
  } else if (type === 'mage') {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 10), td);
    hat.position.y = 1.02;
    body.add(hat);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.92, 6), mats.woodDark);
    staff.position.set(0.28, 0.52, 0.15);
    body.add(staff);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mats.magicPurple);
    orb.position.set(0.28, 1.0, 0.15);
    body.add(orb);
    root.userData.weapon = staff;
  } else if (type === 'sapper') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 12), mats.fuseRed);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.8;
    body.add(band);
    // Big round toy bomb held overhead!
    const bomb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mats.iron);
    bomb.position.set(0, 0.55, 0.24);
    body.add(bomb);
    const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), mats.fuseRed);
    fuse.position.set(0, 0.8, 0.24);
    body.add(fuse);
    root.userData.weapon = bomb;
  }

  const hb = makeHealthBar(1.48 * scale, 1.15, 0.22);
  root.add(hb.group);
  root.userData.hpGroup = hb.group;
  root.userData.hpFill = hb.fill;
  root.scale.setScalar(1.22);
  castRec(root);
  return root;
}

// ===== Mountain-Valley Diorama, Center Gold Hill, Pads, Cliffs & Curtains =====

export interface SlotMarker {
  gx: number;
  gz: number;
  mesh: THREE.Mesh;
}

export interface DioramaHandles {
  group: THREE.Group;
  crownGroup: THREE.Group;
  crownRing: THREE.Mesh;
  curtains: Record<TeamId, THREE.Mesh>;
  padMarkers: Record<TeamId, SlotMarker[]>;
  wallMarkers: Record<TeamId, SlotMarker[]>;
  trapMarkers: Record<TeamId, SlotMarker[]>;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface InstanceEntry {
  mat4: THREE.Matrix4;
  tint: number;
}

class SceneryBatch {
  private entries: InstanceEntry[] = [];
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpScale = new THREE.Vector3();

  add(
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = sx,
    sz = sx,
    tint = 0xffffff,
  ) {
    this.tmpPos.set(x, y, z);
    this.tmpEuler.set(rx, ry, rz);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(sx, sy, sz);
    const mat4 = new THREE.Matrix4().compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    this.entries.push({ mat4, tint });
  }

  build(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean,
    ownedGeos: THREE.BufferGeometry[],
  ): THREE.InstancedMesh | null {
    if (this.entries.length === 0) return null;
    ownedGeos.push(geo);
    const mesh = new THREE.InstancedMesh(geo, mat, this.entries.length);
    const color = new THREE.Color();
    for (let i = 0; i < this.entries.length; i++) {
      mesh.setMatrixAt(i, this.entries[i].mat4);
      mesh.setColorAt(i, color.setHex(this.entries[i].tint));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.computeBoundingSphere();
    return mesh;
  }
}

export function createToyBoxDiorama(
  playMatTex: THREE.CanvasTexture,
  curtainTextures: Record<TeamId, THREE.CanvasTexture>,
  mats: ToyMaterials,
  activeTeams: TeamId[],
): DioramaHandles {
  const group = new THREE.Group();
  const rand = seededRand(4207);
  const half = ARENA_SIZE / 2;
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Seamless sunlit meadow floor blending naturally outward into the rolling toy valley (NO wooden border!)
  const valleyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5da141,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const valleyFloor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(148, 36)), valleyMat);
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.y = -0.04;
  valleyFloor.receiveShadow = true;
  group.add(valleyFloor);

  // Arena playmat sits seamlessly flush on the valley meadow
  const matMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: playMatTex,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE)), matMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // ===== Lush Natural Low-Poly Toy Valley (Instanced for silky mobile frame rates!) =====
  const outerR = half + 1.2;

  // Helper: ensure any outer hill, tree, or rock stays strictly outside the playable square arena
  const clampOutsideSquare = (x: number, z: number, pad: number): [number, number] => {
    const lim = half + pad;
    if (Math.abs(x) < lim && Math.abs(z) < lim) {
      if (Math.abs(x) >= Math.abs(z)) {
        return [Math.sign(x || 1) * lim, z];
      }
      return [x, Math.sign(z || 1) * lim];
    }
    return [x, z];
  };

  const subtleTint = (r: () => number) => {
    const v = 0.9 + r() * 0.1;
    const c = Math.round(v * 255);
    return (c << 16) | (c << 8) | c;
  };

  // Instanced scenery buckets (slashing ~750+ static meshes down to ~14 draw calls!)
  const hillsBatch = new SceneryBatch();
  const mtnPeak6Rock = new SceneryBatch();
  const mtnPeak6Light = new SceneryBatch();
  const mtnPeak7Rock = new SceneryBatch();
  const mtnPeak7Light = new SceneryBatch();
  const mtnShoulderBatch = new SceneryBatch();
  const mtnCap6Batch = new SceneryBatch();
  const mtnCap7Batch = new SceneryBatch();
  const mtnSkirtBatch = new SceneryBatch();
  const trunkBatch = new SceneryBatch();
  const pineC1Batch = new SceneryBatch();
  const pineC2Batch = new SceneryBatch();
  const roundFoliageBatch = new SceneryBatch();
  const roundDarkBatch = new SceneryBatch();
  const rockBatch = new SceneryBatch();
  const rockLightBatch = new SceneryBatch();

  const queueMountain = (px: number, py: number, pz: number, rad: number, h: number, hasSnow: boolean) => {
    const is6 = rand() > 0.5;
    const useRock = rand() > 0.45;
    const peakRot = rand() * Math.PI * 2;
    const peakTint = subtleTint(rand);
    const peakY = py + h * 0.5 - 0.8;

    if (is6) {
      (useRock ? mtnPeak6Rock : mtnPeak6Light).add(px, peakY, pz, 0, peakRot, 0, rad, h, rad, peakTint);
    } else {
      (useRock ? mtnPeak7Rock : mtnPeak7Light).add(px, peakY, pz, 0, peakRot, 0, rad, h, rad, peakTint);
    }

    const shR = rad * (0.58 + rand() * 0.16);
    const shH = h * (0.48 + rand() * 0.2);
    const shA = rand() * Math.PI * 2;
    mtnShoulderBatch.add(
      px + Math.cos(shA) * rad * 0.48,
      py + shH * 0.5 - 0.8,
      pz + Math.sin(shA) * rad * 0.48,
      0,
      rand() * Math.PI,
      0,
      shR,
      shH,
      shR,
      subtleTint(rand),
    );

    if (hasSnow) {
      const capH = h * 0.34;
      const capR = rad * 0.35;
      const capY = py + h - capH * 0.5 - 0.72;
      (is6 ? mtnCap6Batch : mtnCap7Batch).add(px, capY, pz, 0, peakRot, 0, capR, capH, capR, 0xffffff);
    }

    mtnSkirtBatch.add(px, py - 0.35, pz, 0, peakRot, 0, rad, 1, rad, subtleTint(rand));
  };

  const queuePine = (x: number, y: number, z: number, s: number) => {
    const tint = subtleTint(rand);
    trunkBatch.add(x, y + 0.52 * s, z, 0, 0, 0, s, 1.05 * s, s, tint);
    pineC1Batch.add(x, y + 1.55 * s, z, 0, 0, 0, 0.95 * s, 1.55 * s, 0.95 * s, tint);
    pineC2Batch.add(x, y + 2.4 * s, z, 0, 0, 0, 0.7 * s, 1.25 * s, 0.7 * s, tint);
    pineC2Batch.add(x, y + 3.1 * s, z, 0, 0, 0, 0.45 * s, 0.85 * s, 0.45 * s, tint);
  };

  const queueRoundTree = (x: number, y: number, z: number, s: number) => {
    const tint = subtleTint(rand);
    trunkBatch.add(x, y + 0.6 * s, z, 0, 0, 0, s, 1.2 * s, s, tint);
    const primary = rand() > 0.4 ? roundFoliageBatch : roundDarkBatch;
    primary.add(x, y + 1.75 * s, z, 0, 0, 0, 1.0 * s, 0.87 * s, 1.0 * s, tint);
    roundFoliageBatch.add(x + 0.55 * s, y + 1.45 * s, z + 0.35 * s, 0, 0, 0, 0.68 * s, 0.68 * s, 0.68 * s, tint);
    roundDarkBatch.add(x - 0.5 * s, y + 1.5 * s, z - 0.3 * s, 0, 0, 0, 0.62 * s, 0.62 * s, 0.62 * s, tint);
  };

  const queueBush = (x: number, y: number, z: number, s: number) => {
    const tint = subtleTint(rand);
    const useLight = rand() > 0.5;
    (useLight ? roundFoliageBatch : roundDarkBatch).add(
      x,
      y + 0.32 * s,
      z,
      0,
      0,
      0,
      0.67 * s,
      0.42 * s,
      0.61 * s,
      tint,
    );
    (useLight ? roundDarkBatch : roundFoliageBatch).add(
      x + 0.46 * s,
      y + 0.24 * s,
      z + 0.18 * s,
      0,
      0,
      0,
      0.42 * s,
      0.32 * s,
      0.42 * s,
      tint,
    );
    roundFoliageBatch.add(
      x - 0.42 * s,
      y + 0.22 * s,
      z - 0.16 * s,
      0,
      0,
      0,
      0.4 * s,
      0.26 * s,
      0.38 * s,
      tint,
    );
  };

  // Gentle rolling grassy hills cradling strictly OUTSIDE the 4 square sides & behind corners
  const outerHillEdges: Array<{ ax: number; az: number; dx: number; dz: number; nx: number; nz: number }> = [
    { ax: -half - 2, az: -half, dx: 1, dz: 0, nx: 0, nz: -1 },
    { ax: -half - 2, az: half, dx: 1, dz: 0, nx: 0, nz: 1 },
    { ax: -half, az: -half + 2, dx: 0, dz: 1, nx: -1, nz: 0 },
    { ax: half, az: -half + 2, dx: 0, dz: 1, nx: 1, nz: 0 },
  ];
  for (const edge of outerHillEdges) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const r = 4.0 + rand() * 2.2;
      const h = 1.4 + rand() * 1.9;
      const out = r * 1.15 + 1.2 + rand() * 3.8;
      const px = edge.ax + edge.dx * t * (half * 2 + (edge.dx ? 4 : -4)) + edge.nx * out;
      const pz = edge.az + edge.dz * t * (half * 2 + (edge.dz ? 4 : -4)) + edge.nz * out;
      const [cx, cz] = clampOutsideSquare(px, pz, r * 1.18 + 0.8);
      hillsBatch.add(cx, -0.32, cz, 0, rand() * Math.PI * 2, 0, r * 1.25, h, r, subtleTint(rand));
    }
  }
  // 4 extra corner backdrop hills behind each Keep (never overlapping Keep or pads!)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    hillsBatch.add(sx * (half + 6.4), -0.32, sz * (half + 6.4), 0, 0, 0, 5.2 * 1.25, 2.5, 5.2, subtleTint(rand));
  }

  // Inner ring of tiered Alpine mountains pushed slightly further out and lower along the rim so cameras stay unobstructed
  const sides: Array<{ ax: number; az: number; dx: number; dz: number; nx: number; nz: number }> = [
    { ax: -outerR - 9, az: -outerR - 10, dx: 1, dz: 0, nx: 0, nz: -1 },
    { ax: -outerR - 9, az: outerR + 10, dx: 1, dz: 0, nx: 0, nz: 1 },
    { ax: -outerR - 10, az: -outerR + 2, dx: 0, dz: 1, nx: -1, nz: 0 },
    { ax: outerR + 10, az: -outerR + 2, dx: 0, dz: 1, nx: 1, nz: 0 },
  ];

  for (const side of sides) {
    const span = (outerR + 9) * 2;
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const distOut = 5.4 + rand() * 5.2;
      const px = side.ax + side.dx * t * span + side.nx * distOut;
      const pz = side.az + side.dz * t * span + side.nz * distOut;
      const isCorner = i <= 1 || i >= steps - 1;
      const rad = isCorner ? 7.8 + rand() * 2.8 : 5.8 + rand() * 2.6;
      const h = isCorner ? 10.5 + rand() * 4.2 : 6.6 + rand() * 3.8;
      queueMountain(px, -0.35, pz, rad, h, h > 9.4);
    }
  }

  // Far backdrop mountain ridge ring framing the valley horizon cleanly
  const farCount = 30;
  for (let i = 0; i < farCount; i++) {
    const a = (i / farCount) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    const r = outerR + 26 + rand() * 11;
    const rad = 12.2 + rand() * 5.2;
    const h = 13.5 + rand() * 9.0;
    queueMountain(Math.cos(a) * r, -0.6, Math.sin(a) * r, rad, h, h > 14.5);
  }

  // Mixed pine & round deciduous tree clusters hugging strictly OUTSIDE the arena perimeter
  for (let i = 0; i < 64; i++) {
    const edge = i % 4;
    const posAlong = (rand() - 0.5) * (ARENA_SIZE + 14);
    const out = half + 1.4 + rand() * 5.4;
    const tx = edge === 0 ? posAlong : edge === 1 ? posAlong : edge === 2 ? -out : out;
    const tz = edge === 0 ? -out : edge === 1 ? out : posAlong;
    const [cx, cz] = clampOutsideSquare(tx, tz, 1.4);
    if (rand() > 0.45) queuePine(cx, -0.05, cz, 0.85 + rand() * 0.7);
    else queueRoundTree(cx, -0.05, cz, 0.85 + rand() * 0.55);
  }

  // Soft bush & boulder clusters tucked naturally along the outer seam (outside Keeps & pads!)
  for (let i = 0; i < 48; i++) {
    const edge = i % 4;
    const posAlong = (rand() - 0.5) * (ARENA_SIZE + 8);
    const out = half + 0.9 + rand() * 3.4;
    const bx = edge === 0 ? posAlong : edge === 1 ? posAlong : edge === 2 ? -out : out;
    const bz = edge === 0 ? -out : edge === 1 ? out : posAlong;
    const [cx, cz] = clampOutsideSquare(bx, bz, 0.9);
    if (rand() > 0.35) {
      queueBush(cx, -0.02, cz, 0.75 + rand() * 0.55);
    } else {
      const rs = 0.48 + rand() * 0.52;
      (rand() > 0.5 ? rockBatch : rockLightBatch).add(
        cx,
        rs * 0.3,
        cz,
        rand(),
        rand(),
        0,
        rs * 1.2,
        rs * 0.78,
        rs * 1.05,
        subtleTint(rand),
      );
    }
  }

  // Natural meadow hills, pines, round trees, bushes & boulders between the 4 corner bases (off all playable roads!)
  const midEdgeSpots: Array<[number, number]> = [
    [-half + 1.8, -5.0],
    [-half + 2.5, -1.8],
    [-half + 1.9, 1.6],
    [-half + 2.4, 4.9],
    [half - 1.8, -4.9],
    [half - 2.6, -1.7],
    [half - 1.9, 1.5],
    [half - 2.4, 5.1],
    [-5.0, -half + 1.8],
    [-1.8, -half + 2.6],
    [1.6, -half + 1.9],
    [4.9, -half + 2.4],
    [-4.9, half - 1.8],
    [-1.7, half - 2.6],
    [1.5, half - 1.9],
    [5.1, half - 2.4],
  ];
  for (let i = 0; i < midEdgeSpots.length; i++) {
    const [tx, tz] = midEdgeSpots[i];
    if (i % 3 === 0) queueRoundTree(tx, -0.02, tz, 0.8 + rand() * 0.38);
    else queuePine(tx, -0.02, tz, 0.78 + rand() * 0.36);
    queueBush(tx + (rand() - 0.5) * 1.9, -0.02, tz + (rand() - 0.5) * 1.9, 0.7 + rand() * 0.4);
  }

  // Gentle grassy mounds anchoring the 4 mid-edge clearings outside the base zones
  for (const [hx, hz] of [
    [-half + 0.6, 0],
    [half - 0.6, 0],
    [0, -half + 0.6],
    [0, half - 0.6],
  ]) {
    hillsBatch.add(hx, -0.25, hz, 0, 0, 0, 3.6 * 1.25, 1.25, 3.6, subtleTint(rand));
    rockLightBatch.add(hx * 0.96, 0.45, hz * 0.96, rand(), rand(), 0, 0.95 * 1.25, 0.95 * 0.82, 0.95 * 1.05, 0xffffff);
  }

  // Emit all static outer scenery as InstancedMeshes (castShadow OFF outside arena shadow frustum!)
  const emit = (mesh: THREE.InstancedMesh | null) => {
    if (mesh) group.add(mesh);
  };
  emit(hillsBatch.build(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.foliage, false, true, ownedGeos));
  emit(mtnPeak6Rock.build(new THREE.ConeGeometry(1, 1, 6), mats.rock, false, false, ownedGeos));
  emit(mtnPeak6Light.build(new THREE.ConeGeometry(1, 1, 6), mats.rockLight, false, false, ownedGeos));
  emit(mtnPeak7Rock.build(new THREE.ConeGeometry(1, 1, 7), mats.rock, false, false, ownedGeos));
  emit(mtnPeak7Light.build(new THREE.ConeGeometry(1, 1, 7), mats.rockLight, false, false, ownedGeos));
  emit(mtnShoulderBatch.build(new THREE.ConeGeometry(1, 1, 6), mats.rock, false, false, ownedGeos));
  emit(mtnCap6Batch.build(new THREE.ConeGeometry(1, 1, 6), mats.snowCap, false, false, ownedGeos));
  emit(mtnCap7Batch.build(new THREE.ConeGeometry(1, 1, 7), mats.snowCap, false, false, ownedGeos));
  emit(mtnSkirtBatch.build(new THREE.CylinderGeometry(0.86, 1.12, 1.3, 7), mats.foliageDark, false, false, ownedGeos));
  emit(trunkBatch.build(new THREE.CylinderGeometry(0.2, 0.28, 1, 7), mats.woodDark, false, false, ownedGeos));
  emit(pineC1Batch.build(new THREE.ConeGeometry(1, 1, 7), mats.foliageDark, false, false, ownedGeos));
  emit(pineC2Batch.build(new THREE.ConeGeometry(1, 1, 7), mats.foliage, false, false, ownedGeos));
  emit(roundFoliageBatch.build(new THREE.DodecahedronGeometry(1, 1), mats.foliage, false, false, ownedGeos));
  emit(roundDarkBatch.build(new THREE.DodecahedronGeometry(1, 1), mats.foliageDark, false, false, ownedGeos));
  emit(rockBatch.build(new THREE.DodecahedronGeometry(1, 0), mats.rock, false, false, ownedGeos));
  emit(rockLightBatch.build(new THREE.DodecahedronGeometry(1, 0), mats.rockLight, false, false, ownedGeos));

  // ===== Raised Stepped Center Gold Hill (King of the Hill!) =====
  const hillBase = new THREE.Mesh(
    new THREE.CylinderGeometry(HILL_RADIUS * 0.88, HILL_RADIUS, HILL_HEIGHT * 0.55, 24),
    new THREE.MeshStandardMaterial({ color: 0xb08f5c, roughness: 0.78, metalness: 0.04 }),
  );
  hillBase.position.y = HILL_HEIGHT * 0.275;
  hillBase.receiveShadow = true;
  hillBase.castShadow = true;
  group.add(hillBase);

  const hillBand = new THREE.Mesh(
    new THREE.TorusGeometry(HILL_RADIUS * 0.88, 0.14, 8, 28),
    mats.gold,
  );
  hillBand.rotation.x = Math.PI / 2;
  hillBand.position.y = HILL_HEIGHT * 0.54;
  group.add(hillBand);

  const hillTop = new THREE.Mesh(
    new THREE.CylinderGeometry(HILL_RADIUS * 0.58, HILL_RADIUS * 0.72, HILL_HEIGHT * 0.45, 24),
    new THREE.MeshStandardMaterial({ color: 0xe6ca89, roughness: 0.62, metalness: 0.08 }),
  );
  hillTop.position.y = HILL_HEIGHT * 0.775;
  hillTop.receiveShadow = true;
  hillTop.castShadow = true;
  group.add(hillTop);

  // Painted golden territory ring around hilltop
  const crownRing = new THREE.Mesh(
    new THREE.RingGeometry(HILL_RADIUS * 0.44, HILL_RADIUS * 0.56, 32),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
  );
  crownRing.rotation.x = -Math.PI / 2;
  crownRing.position.y = HILL_HEIGHT + 0.04;
  group.add(crownRing);

  // Ornate rotating golden Crown monument floating above Center Hill
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, HILL_HEIGHT + 1.5, 0);
  const cBand = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.86, 0.58, 16, 1, true), mats.gold);
  cBand.material = mats.gold.clone();
  cBand.material.side = THREE.DoubleSide;
  crownGroup.add(cBand);
  const cRim = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.11, 8, 20), mats.gold);
  cRim.rotation.x = Math.PI / 2;
  cRim.position.y = -0.26;
  crownGroup.add(cRim);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 6), mats.gold);
    spike.position.set(Math.cos(a) * 0.89, 0.44, Math.sin(a) * 0.89);
    crownGroup.add(spike);
    const jewel = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      i % 2 === 0 ? mats.teamRoof[TeamId.Red] : mats.teamRoof[TeamId.Blue],
    );
    jewel.position.set(Math.cos(a) * 0.92, 0.02, Math.sin(a) * 0.92);
    crownGroup.add(jewel);
  }
  castRec(crownGroup);
  group.add(crownGroup);

  // ===== Per-Corner Cliffs, Foundation Pads, Wall Mount Sockets & Spawn Rally Pad =====
  const padMarkers = {} as Record<TeamId, SlotMarker[]>;
  const wallMarkers = {} as Record<TeamId, SlotMarker[]>;
  const trapMarkers = {} as Record<TeamId, SlotMarker[]>;

  for (const team of Object.values(TeamId)) {
    padMarkers[team] = [];
    wallMarkers[team] = [];
    trapMarkers[team] = [];
  }

  for (const team of activeTeams) {
    const zone = CORNER_ZONES[team];
    const teamAccent = mats.team[team];

    // 1. Flanking low-poly rock cliff blocks sealing each base pocket to the arena border
    const cliffs = getCliffCells(team);
    for (let i = 0; i < cliffs.length; i++) {
      const c = cliffs[i];
      const w = gridToWorld(c.gx, c.gz, 1);
      const cliffGroup = new THREE.Group();
      const h = 2.6 + (i % 3 === 0 ? 1.1 : i % 3 === 1 ? 0.55 : 0.15);
      const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 0), mats.rock);
      baseRock.scale.set(0.92, h * 0.58, 0.92);
      baseRock.position.y = h * 0.36;
      baseRock.rotation.y = rand() * Math.PI;
      cliffGroup.add(baseRock);

      const topRock = new THREE.Mesh(new THREE.ConeGeometry(0.96, h * 0.65, 6), mats.rockLight);
      topRock.position.set((rand() - 0.5) * 0.25, h * 0.68, (rand() - 0.5) * 0.25);
      topRock.rotation.y = rand() * Math.PI;
      cliffGroup.add(topRock);

      cliffGroup.position.set(w.x, 0, w.z);
      castRec(cliffGroup);
      group.add(cliffGroup);
    }

    // 2. Pre-determined 3D foundation pads inside corner base
    const padPlateGeo = new THREE.BoxGeometry(TILE_SIZE * 0.92, 0.08, TILE_SIZE * 0.92);
    const padTrimGeo = new THREE.RingGeometry(TILE_SIZE * 0.33, TILE_SIZE * 0.46, 4);
    for (const p of getBasePads(team)) {
      const w = gridToWorld(p.gx, p.gz, 1);
      const plate = new THREE.Mesh(padPlateGeo, mats.cream);
      plate.position.set(w.x, 0.03, w.z);
      plate.receiveShadow = true;
      group.add(plate);

      const ring = new THREE.Mesh(
        padTrimGeo,
        new THREE.MeshBasicMaterial({
          color: TEAM_PALETTES[team].primaryHex,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.set(w.x, 0.09, w.z);
      group.add(ring);
      padMarkers[team].push({ gx: p.gx, gz: p.gz, mesh: ring });
    }

    // 3. Turret mount sockets atop the pre-built front wall
    const wallRingGeo = new THREE.RingGeometry(0.42, 0.86, 20);
    for (const ws of getWallSlots(team)) {
      const w = gridToWorld(ws.gx, ws.gz, 1);
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 0.08, 12), mats.gold);
      socket.position.set(w.x, WALL_MOUNT_HEIGHT - 0.02, w.z);
      socket.receiveShadow = true;
      group.add(socket);

      const ring = new THREE.Mesh(
        wallRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(w.x, WALL_MOUNT_HEIGHT + 0.28, w.z);
      ring.renderOrder = 4;
      ring.visible = false;
      group.add(ring);
      wallMarkers[team].push({ gx: ws.gx, gz: ws.gz, mesh: ring });
    }

    // 4. Designated Trap slots just outside the centered Gate
    const trapRingGeo = new THREE.RingGeometry(0.55, 0.76, 4);
    for (const ts of [localToGrid(team, 10, 9), localToGrid(team, 9, 10)]) {
      const w = gridToWorld(ts.gx, ts.gz, 1);
      const ring = new THREE.Mesh(
        trapRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.set(w.x, 0.06, w.z);
      ring.visible = false;
      group.add(ring);
      trapMarkers[team].push({ gx: ts.gx, gz: ts.gz, mesh: ring });
    }

    // 5. Designated Spawn / Rally Pad with inlaid arrow pointing straight toward Gate
    const sp = getSpawnPadWorld(team);
    const spawnPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.15, 0.07, 20),
      mats.cream,
    );
    spawnPad.position.set(sp.x, 0.035, sp.z);
    spawnPad.receiveShadow = true;
    group.add(spawnPad);

    const spawnOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 0.96, 24),
      new THREE.MeshBasicMaterial({
        color: TEAM_PALETTES[team].primaryHex,
        side: THREE.DoubleSide,
      }),
    );
    spawnOuter.rotation.x = -Math.PI / 2;
    spawnOuter.position.set(sp.x, 0.08, sp.z);
    group.add(spawnOuter);

    const gateW = getGateWorldPos(team);
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 3), teamAccent);
    chevron.rotation.x = Math.PI / 2;
    const angleToGate = Math.atan2(gateW.x - sp.x, gateW.z - sp.z);
    chevron.rotation.z = -angleToGate;
    chevron.position.set(sp.x, 0.09, sp.z);
    group.add(chevron);

    void zone;
  }

  // ===== Prep-Phase Fog-of-War striped toy-box privacy covers over enemy corners =====
  const curtains = {} as Record<TeamId, THREE.Mesh>;
  for (const team of Object.values(TeamId)) {
    const c1 = localToGrid(team, 0, 0);
    const c2 = localToGrid(team, 9, 9);
    const w1 = gridToWorld(c1.gx, c1.gz, 1);
    const w2 = gridToWorld(c2.gx, c2.gz, 1);
    const cx = (w1.x + w2.x) * 0.5;
    const cz = (w1.z + w2.z) * 0.5;
    const cSize = TILE_SIZE * 10.6;
    const cGeo = new THREE.BoxGeometry(cSize, 8.2, cSize);
    const mat = new THREE.MeshStandardMaterial({
      map: curtainTextures[team],
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(cGeo, mat);
    mesh.position.set(cx, 4.1, cz);
    mesh.castShadow = true;
    mesh.visible = team !== TeamId.Blue && activeTeams.includes(team);
    group.add(mesh);
    curtains[team] = mesh;
  }

  const dispose = () => {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
  };

  return { group, crownGroup, crownRing, curtains, padMarkers, wallMarkers, trapMarkers, dispose };
}
