import * as THREE from 'three';
import { CORNER_ZONES, GRID_SIZE, TEAM_PALETTES, TeamId } from './types';
import { getBasePads, getGateWorldPos, getTrapSlots, localToGrid } from './rules';
import { TILE_SIZE } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createPlayMatTexture(maxAnisotropy: number, activeTeams: TeamId[]): THREE.CanvasTexture {
  const size = 1024;
  const [canvas, ctx] = makeCanvas(size, size);
  const cell = size / GRID_SIZE;

  // Rich sunlit valley meadow felt base
  ctx.fillStyle = '#5da141';
  ctx.fillRect(0, 0, size, size);

  // Subtle checkerboard painted-toy meadow variation
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    for (let gz = 0; gz < GRID_SIZE; gz++) {
      ctx.fillStyle = (gx + gz) % 2 === 0 ? '#64aa47' : '#55963a';
      ctx.fillRect(gx * cell, gz * cell, cell, cell);
    }
  }

  // Wide painted sandy dirt avenues connecting all 4 corner Gates straight to the Center Gold Hill
  ctx.save();
  ctx.strokeStyle = '#b4874c';
  ctx.lineWidth = cell * 3.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cell * 5.2, cell * 5.2);
  ctx.lineTo(size - cell * 5.2, size - cell * 5.2);
  ctx.moveTo(size - cell * 5.2, cell * 5.2);
  ctx.lineTo(cell * 5.2, size - cell * 5.2);
  ctx.stroke();

  ctx.strokeStyle = '#d8b071';
  ctx.lineWidth = cell * 2.55;
  ctx.beginPath();
  ctx.moveTo(cell * 5.2, cell * 5.2);
  ctx.lineTo(size - cell * 5.2, size - cell * 5.2);
  ctx.moveTo(size - cell * 5.2, cell * 5.2);
  ctx.lineTo(cell * 5.2, size - cell * 5.2);
  ctx.stroke();
  ctx.restore();

  // Subtle woven felt noise dots
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(28,48,14,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Corner Pocket Courtyards (no manual grid clutter — clean sandy stone courtyards + crisp foundation pads!)
  for (const team of Object.values(TeamId)) {
    const zone = CORNER_ZONES[team];
    const palette = TEAM_PALETTES[team];
    const active = activeTeams.includes(team);

    const a = localToGrid(team, 0, 0);
    const b = localToGrid(team, 9, 9);
    const minGx = Math.min(a.gx, b.gx);
    const minGz = Math.min(a.gz, b.gz);
    const x = minGx * cell;
    const z = minGz * cell;
    const w = 10 * cell;
    const h = 10 * cell;

    if (!active) {
      ctx.fillStyle = 'rgba(76, 122, 54, 0.35)';
      ctx.fillRect(x, z, w, h);
      continue;
    }

    // Warm sunlit courtyard stone wash
    ctx.fillStyle = 'rgba(239, 224, 194, 0.88)';
    ctx.fillRect(x, z, w, h);

    // Subtle team tint around outer courtyard border
    ctx.fillStyle = palette.zoneTint;
    ctx.fillRect(x, z, w, h);

    // Painted courtyard border line
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 7;
    ctx.strokeRect(x + 3.5, z + 3.5, w - 7, h - 7);

    // Town-style orthogonal cobblestone/cream avenues connecting both districts to central Keep -> Spawn -> Gate boulevard
    const worldToCanvas = (wx: number, wz: number) => ({
      cx: (wx / TILE_SIZE + GRID_SIZE / 2) * cell,
      cy: (wz / TILE_SIZE + GRID_SIZE / 2) * cell,
    });
    const pt = (u: number, v: number) => {
      const c = localToGrid(team, u, v);
      return { cx: (c.gx + 0.5) * cell, cy: (c.gz + 0.5) * cell };
    };
    const gateW = getGateWorldPos(team);
    const gateC = worldToCanvas(gateW.x, gateW.z);
    const keepC = pt(1.5, 1.5);

    ctx.save();
    // Subtle orthogonal town lanes behind North & West rows
    ctx.strokeStyle = 'rgba(248, 236, 206, 0.72)';
    ctx.lineWidth = cell * 0.62;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // North district lane (v = 1, 3, 5)
    for (const v of [1, 3]) {
      const s = pt(3.2, v);
      const e = pt(8.4, v);
      ctx.moveTo(s.cx, s.cy);
      ctx.lineTo(e.cx, e.cy);
    }
    const nCross = pt(6, 1);
    const nCrossE = pt(6, 5.2);
    ctx.moveTo(nCross.cx, nCross.cy);
    ctx.lineTo(nCrossE.cx, nCrossE.cy);
    const nOuter = pt(8, 1);
    const nOuterE = pt(8, 5.4);
    ctx.moveTo(nOuter.cx, nOuter.cy);
    ctx.lineTo(nOuterE.cx, nOuterE.cy);
    // West district lane (u = 1, 3, 5)
    for (const u of [1, 3]) {
      const s = pt(u, 3.2);
      const e = pt(u, 8.4);
      ctx.moveTo(s.cx, s.cy);
      ctx.lineTo(e.cx, e.cy);
    }
    const wCross = pt(1, 6);
    const wCrossE = pt(5.2, 6);
    ctx.moveTo(wCross.cx, wCross.cy);
    ctx.lineTo(wCrossE.cx, wCrossE.cy);
    const wOuter = pt(1, 8);
    const wOuterE = pt(5.4, 8);
    ctx.moveTo(wOuter.cx, wOuter.cy);
    ctx.lineTo(wOuterE.cx, wOuterE.cy);
    ctx.stroke();

    // Wide central sandy-stone boulevard from Keep -> Spawn Pad -> Wide Gate
    ctx.strokeStyle = 'rgba(216, 176, 113, 0.96)';
    ctx.lineWidth = cell * 2.1;
    ctx.beginPath();
    ctx.moveTo(keepC.cx, keepC.cy);
    ctx.lineTo(gateC.cx, gateC.cy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(249, 239, 214, 0.9)';
    ctx.lineWidth = cell * 1.4;
    ctx.beginPath();
    ctx.moveTo(keepC.cx, keepC.cy);
    ctx.lineTo(gateC.cx, gateC.cy);
    ctx.stroke();
    ctx.restore();

    // Draw clean painted bases for all 12 symmetrical Town Foundation Pads
    for (const pad of getBasePads(team)) {
      const px = pad.gx * cell + 3;
      const pz = pad.gz * cell + 3;
      const pw = cell - 6;
      ctx.fillStyle = 'rgba(255, 249, 235, 0.94)';
      ctx.strokeStyle = palette.dark;
      ctx.lineWidth = 2.2;
      ctx.fillRect(px, pz, pw, pw);
      ctx.strokeRect(px, pz, pw, pw);
    }

    // Gate Trap slots outside the front gate
    for (const slot of getTrapSlots(team)) {
      const tx = (slot.gx + 0.5) * cell;
      const tz = (slot.gz + 0.5) * cell;
      ctx.save();
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.55)';
      ctx.fillStyle = 'rgba(254, 226, 226, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(tx, tz, cell * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    void zone;
  }

  // Golden painted halo around Center Hill base
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 168, 28, 0.72)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, cell * 3.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodTexture(maxAnisotropy: number, light = true): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = light ? '#b8834b' : '#8a5b2f';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.04) * 10 + Math.sin(y * 0.13) * 4;
    const alpha = 0.05 + (Math.sin(y * 0.08 + wave * 0.02) + 1) * 0.045;
    ctx.fillStyle = light ? `rgba(82, 46, 18, ${alpha})` : `rgba(48, 26, 10, ${alpha * 1.4})`;
    ctx.fillRect(0, y, 512, 2 + Math.random() * 2);
  }

  // Subtle plank grain lines
  ctx.strokeStyle = light ? 'rgba(92, 54, 22, 0.22)' : 'rgba(42, 22, 8, 0.26)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (512 / 6) * i);
    ctx.lineTo(512, (512 / 6) * i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTableClothTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#e0c9a6';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm craft-room plaid/linen grain
  ctx.fillStyle = 'rgba(182, 148, 102, 0.24)';
  for (let i = 0; i < 512; i += 64) {
    ctx.fillRect(i, 0, 24, 512);
    ctx.fillRect(0, i, 512, 24);
  }
  ctx.fillStyle = 'rgba(148, 114, 72, 0.16)';
  for (let i = 0; i < 512; i += 64) {
    ctx.fillRect(i, 0, 4, 512);
    ctx.fillRect(0, i, 512, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCurtainTexture(team: TeamId, maxAnisotropy: number): THREE.CanvasTexture {
  const pal = TEAM_PALETTES[team];
  const [canvas, ctx] = makeCanvas(256, 256);

  // Soft toy-tent fabric stripes (warmer & less stark than thick white gift-box borders)
  ctx.fillStyle = pal.light;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = pal.primary;
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 232, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle warm wood/fabric hem border
  ctx.strokeStyle = pal.dark;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  // Playful central emblem badge with '?'
  ctx.fillStyle = '#fff8e8';
  ctx.strokeStyle = '#3a2415';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.dark;
  ctx.font = 'bold 62px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(38, 28, 16, 0.5)');
  grad.addColorStop(0.55, 'rgba(38, 28, 16, 0.22)');
  grad.addColorStop(1, 'rgba(38, 28, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
