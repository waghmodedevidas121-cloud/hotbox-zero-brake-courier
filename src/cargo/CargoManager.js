import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows } from '../core/Engine.js';

export class CargoManager {
  constructor(world, scene, assets, matCargo, sound) {
    this.world = world;
    this.scene = scene;
    this.assets = assets;
    this.matCargo = matCargo;
    this.sound = sound;
    this.items = [];
    this.activeOffset = { y: 0.42, z: -1.18 };
    this.strapLevel = 0;

    this._invQ = new CANNON.Quaternion();
    this._localRel = new CANNON.Vec3();
    this._q1 = new THREE.Quaternion();
    this._v1 = new THREE.Vector3();

    this._initSteam();
  }

  _initSteam() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);

    this.steamParticles = [];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.22, depthWrite: false });
      const m = new THREE.Sprite(mat);
      this.scene.add(m);
      this.steamParticles.push({ mesh: m, life: Math.random(), ox: (Math.random() - 0.5) * 0.72, oz: (Math.random() - 0.5) * 0.72 });
    }
  }

  clear() {
    for (const item of this.items) {
      this.world.removeBody(item.body);
      this.scene.remove(item.mesh);
    }
    this.items.length = 0;
  }

  spawn(chassisBody, tier, state, vehicleSpec = null, strapLevel = 0, startTemp = 92) {
    this.clear();
    state.temp = startTemp;
    state.intact = 100;
    this.strapLevel = strapLevel;

    const isPickup = !vehicleSpec || vehicleSpec.id === 'toyoyo';
    const off = vehicleSpec ? vehicleSpec.physics.cargoOffset : { y: 0.42, z: -1.18 };
    this.activeOffset = off;

    const baseY = isPickup ? 0.14 : off.y;
    const baseZ = isPickup ? -1.10 : off.z;
    const spreadX = isPickup ? 0.30 : 0.26;

    const q = chassisBody.quaternion;
    const p = chassisBody.position;

    const specs = tier === 1
      ? [
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [-spreadX, baseY,        baseZ] },
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [-spreadX, baseY + 0.08, baseZ] },
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [-spreadX, baseY + 0.16, baseZ] },
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [ spreadX, baseY,        baseZ] },
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [ spreadX, baseY + 0.08, baseZ] },
          { asset: 'pizzaBox', type: 'box', mass: 1.6, half: [0.25, 0.036, 0.25], local: [ spreadX, baseY + 0.16, baseZ] },
        ]
      : [
          { asset: 'pizzaBox',   type: 'box',   mass: 1.6, half: [0.25, 0.036, 0.25], local: [-spreadX, baseY,        baseZ + 0.14] },
          { asset: 'pizzaBox',   type: 'box',   mass: 1.6, half: [0.25, 0.036, 0.25], local: [-spreadX, baseY + 0.08, baseZ + 0.14] },
          { asset: 'pizzaBox',   type: 'box',   mass: 1.6, half: [0.25, 0.036, 0.25], local: [ spreadX, baseY,        baseZ + 0.14] },
          { asset: 'pizzaBox',   type: 'box',   mass: 1.6, half: [0.25, 0.036, 0.25], local: [ spreadX, baseY + 0.08, baseZ + 0.14] },
          { asset: 'castPot',    type: 'metal', mass: 4.2, half: [0.18, 0.14, 0.18],  local: [-spreadX, baseY + 0.08, baseZ - 0.34], scale: 1.38 },
          { asset: 'sushiBoard', type: 'box',   mass: 1.4, half: [0.21, 0.04, 0.15],  local: [ spreadX, baseY + 0.02, baseZ - 0.34], scale: 1.38 },
        ];

    const linDamp = Math.min(0.45, 0.08 + strapLevel * 0.09);
    const angDamp = Math.min(0.65, 0.25 + strapLevel * 0.11);

    for (const sp of specs) {
      const mesh = this.assets[sp.asset].scene.clone();
      if (sp.scale) mesh.scale.setScalar(sp.scale);
      enableShadows(mesh);
      this.scene.add(mesh);

      const body = new CANNON.Body({
        mass: sp.mass,
        material: this.matCargo,
        shape: new CANNON.Box(new CANNON.Vec3(...sp.half)),
        linearDamping: linDamp,
        angularDamping: angDamp,
      });
      const worldPos = p.vadd(q.vmult(new CANNON.Vec3(...sp.local)));
      body.position.copy(worldPos);
      body.quaternion.copy(q);
      body.velocity.copy(chassisBody.velocity);

      body.addEventListener('collide', (e) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 3.2) {
          this.sound.playImpact(v, sp.type);
          if (v > 5.2 && !state.finished) {
            state.intact = Math.max(0, state.intact - Math.round((v - 4.5) * 2.0));
          }
        }
      });

      this.world.addBody(body);
      this.items.push({ mesh, body, type: sp.type, dropped: false });
    }
  }

  update(chassisBody, chassisVisual, state, dt, onSpill) {
    chassisBody.quaternion.inverse(this._invQ);
    let inBed = 0;

    const cz = this.activeOffset.z;
    const cy = this.activeOffset.y;

    for (const c of this.items) {
      c.mesh.position.copy(c.body.interpolatedPosition);
      c.mesh.quaternion.copy(c.body.interpolatedQuaternion);

      c.body.position.vsub(chassisBody.position, this._localRel);
      this._invQ.vmult(this._localRel, this._localRel);
      const inside =
        Math.abs(this._localRel.x) < 0.95 &&
        Math.abs(this._localRel.z - cz) < 1.15 &&
        this._localRel.y > cy - 0.70 &&
        this._localRel.y < cy + 1.45;

      if (inside) {
        inBed++;
      } else if (!c.dropped) {
        c.dropped = true;
        state.dropsTotal++;
        state.intact = Math.max(0, state.intact - 18);
        if (onSpill) onSpill();
      }
    }

    const steamAlpha = Math.max(0, (state.temp - 42) / 55) * 0.34 * (inBed / Math.max(1, this.items.length));
    this._q1.copy(chassisVisual.quaternion);
    for (const sp of this.steamParticles) {
      sp.life += dt * 0.72;
      if (sp.life > 1) sp.life -= 1;
      this._v1.set(sp.ox, cy + 0.12 + sp.life * 0.95, cz + sp.oz).applyQuaternion(this._q1).add(chassisVisual.position);
      sp.mesh.position.copy(this._v1);
      sp.mesh.scale.setScalar(0.32 + sp.life * 0.58);
      sp.mesh.material.opacity = Math.sin(sp.life * Math.PI) * steamAlpha;
    }

    return inBed;
  }
}
