import * as THREE from 'three';

// Animated 4x4 (16-Frame) Flipbook Vehicle Skins (UV-Guided PBR Texturing Skill)
export const SKIN_CATALOG = [
  {
    id: 'factory',
    name: 'Factory Clearcoat',
    desc: 'Showroom automotive metallic clearcoat finish with zero emissive overlay.',
    price: 0,
    colors: null,
    intensity: 0,
  },
  {
    id: 'lava',
    name: 'Molten Lava Pulse',
    desc: '16-frame animated magma veins pulsing across body panels with HDR bloom.',
    price: 120,
    colors: ['#1a0400', '#b91c1c', '#f97316', '#fde047'],
    intensity: 1.45,
  },
  {
    id: 'electric',
    name: 'Cyber Electric Arc',
    desc: '16-frame animated cyan plasma arcs crackling over dark carbon paint.',
    price: 180,
    colors: ['#020617', '#0284c7', '#38bdf8', '#e0f2fe'],
    intensity: 1.55,
  },
  {
    id: 'toxic',
    name: 'Toxic Neon Flow',
    desc: '16-frame animated acid-green bio-luminescent ripples for night runs.',
    price: 220,
    colors: ['#041a0d', '#15803d', '#4ade80', '#d9f99d'],
    intensity: 1.4,
  },
];

function buildFlipbookTexture(colors) {
  const size = 512;
  const cells = 4;
  const cell = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  for (let frame = 0; frame < 16; frame++) {
    const cx = (frame % cells) * cell;
    const cy = Math.floor(frame / cells) * cell;
    const phase = (frame / 16) * Math.PI * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cell, cell);
    ctx.clip();

    ctx.fillStyle = colors[0];
    ctx.fillRect(cx, cy, cell, cell);

    for (let s = 0; s < 7; s++) {
      ctx.beginPath();
      const baseY = cy + ((s + 0.5) / 7) * cell;
      for (let x = 0; x <= cell; x += 8) {
        const wave = Math.sin((x / cell) * Math.PI * 2 + phase + s * 1.1) * 14
                   + Math.cos((x / cell) * Math.PI * 4 - phase * 2 + s) * 6;
        const py = baseY + wave;
        if (x === 0) ctx.moveTo(cx + x, py);
        else ctx.lineTo(cx + x, py);
      }
      ctx.strokeStyle = s % 2 === 0 ? colors[2] : colors[1];
      ctx.lineWidth = s % 2 === 0 ? 5 : 9;
      ctx.stroke();

      ctx.strokeStyle = colors[3];
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.25, 0.25);
  return tex;
}

export class AaaVfxEngine {
  constructor(scene) {
    this.scene = scene;
    this.activeSkinId = 'factory';
    this.activeFlipbookTex = null;
    this.skinFrameTimer = 0;
    this.skinFrameIdx = 0;
    this.flipbookCache = new Map();

    this.rainEnabled = false;
    this._buildRainSystem();
    this._buildSteamSystem();
  }

  _buildRainSystem() {
    const count = 420;
    const positions = new Float32Array(count * 6);
    this.rainDrops = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 18;
      const rz = (Math.random() - 0.5) * 44;
      const speed = 22 + Math.random() * 10;
      this.rainDrops.push({ rx, ry, rz, speed });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  _buildSteamSystem() {
    this.steamPuffs = [];
    const geo = new THREE.SphereGeometry(0.16, 7, 5);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.steamPuffs.push({ mesh: m, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    }
    this.steamTimer = 0;
  }

  setRainMode(enabled) {
    this.rainEnabled = enabled;
    this.rainLines.visible = enabled;
  }

  applySkinToVehicle(vehicleRoot, skinId) {
    this.activeSkinId = skinId || 'factory';
    const spec = SKIN_CATALOG.find((s) => s.id === this.activeSkinId) || SKIN_CATALOG[0];

    let tex = null;
    if (spec.colors) {
      if (!this.flipbookCache.has(spec.id)) {
        this.flipbookCache.set(spec.id, buildFlipbookTexture(spec.colors));
      }
      tex = this.flipbookCache.get(spec.id);
    }
    this.activeFlipbookTex = tex;

    vehicleRoot.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) continue;
        const name = `${o.name || ''} ${m.name || ''}`.toLowerCase();
        const isGlassOrTire = name.includes('glass') || name.includes('window') || name.includes('tire') || name.includes('wheel');
        if (isGlassOrTire) continue;

        if (tex) {
          m.emissive = new THREE.Color('#ffffff');
          m.emissiveMap = tex;
          m.emissiveIntensity = spec.intensity;
        } else {
          m.emissive = new THREE.Color('#000000');
          m.emissiveMap = null;
          m.emissiveIntensity = 0;
        }
        m.needsUpdate = true;
      }
    });
  }

  update(dt, playerPos, cargoTemp) {
    if (this.activeFlipbookTex) {
      this.skinFrameTimer += dt;
      if (this.skinFrameTimer >= 1 / 18) {
        this.skinFrameTimer = 0;
        this.skinFrameIdx = (this.skinFrameIdx + 1) % 16;
        const col = this.skinFrameIdx % 4;
        const row = Math.floor(this.skinFrameIdx / 4);
        this.activeFlipbookTex.offset.set(col * 0.25, 1 - (row + 1) * 0.25);
      }
    }

    if (this.rainEnabled && playerPos) {
      const posAttr = this.rainLines.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        d.ry -= d.speed * dt;
        if (d.ry < 0) d.ry = 16 + Math.random() * 4;
        const wx = playerPos.x + d.rx;
        const wy = d.ry;
        const wz = playerPos.z + d.rz;
        const idx = i * 6;
        arr[idx]     = wx;
        arr[idx + 1] = wy;
        arr[idx + 2] = wz;
        arr[idx + 3] = wx - 0.08;
        arr[idx + 4] = wy + 0.85;
        arr[idx + 5] = wz;
      }
      posAttr.needsUpdate = true;
    }

    if (playerPos && cargoTemp > 60) {
      this.steamTimer += dt;
      if (this.steamTimer >= 0.14) {
        this.steamTimer = 0;
        const p = this.steamPuffs.find((s) => s.life <= 0);
        if (p) {
          p.life = 0.85;
          p.maxLife = 0.85;
          p.mesh.visible = true;
          p.mesh.position.set(
            playerPos.x + (Math.random() - 0.5) * 0.8,
            playerPos.y + 1.25,
            playerPos.z + (Math.random() - 0.5) * 0.8
          );
          p.vx = (Math.random() - 0.5) * 0.45;
          p.vy = 1.2 + Math.random() * 0.55;
          p.vz = (Math.random() - 0.5) * 0.45;
        }
      }
    }

    for (const p of this.steamPuffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const k = p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.65 + (1 - k) * 1.45);
      p.mesh.material.opacity = k * 0.28;
    }
  }
}
