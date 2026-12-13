import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { upgradeVehicleMaterials, createContactShadowMesh } from '../core/Engine.js';

export class TrafficManager {
  constructor(world, scene, cityKitScene, matProp, sound) {
    this.world = world;
    this.scene = scene;
    this.sound = sound;
    this.cars = [];

    const templates = ['DeliveryTruckTeal', 'BoxTruckBeige', 'BusOlive']
      .map((name) => cityKitScene.getObjectByName(name))
      .filter(Boolean);

    if (templates.length === 0) return;

    const lanes = [
      { axis: 'z', dir:  1, fixed:  3.2, start: -48, speed: 7.5, tpl: 0 },
      { axis: 'z', dir: -1, fixed: -3.2, start:  42, speed: 8.2, tpl: 1 },
      { axis: 'x', dir:  1, fixed: -3.2, start: -45, speed: 7.0, tpl: 2 },
      { axis: 'x', dir: -1, fixed:  3.2, start:  48, speed: 8.5, tpl: 0 },
      { axis: 'z', dir:  1, fixed: 43.2, start: -30, speed: 7.2, tpl: 1 },
      { axis: 'z', dir: -1, fixed: -43.2, start: 25, speed: 7.8, tpl: 2 },
      { axis: 'x', dir:  1, fixed: 36.8, start: -35, speed: 7.4, tpl: 0 },
      { axis: 'x', dir: -1, fixed: -36.8, start: 35, speed: 7.6, tpl: 1 },
    ];

    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 1.6) });

    for (const ln of lanes) {
      const group = new THREE.Group();
      const mesh = templates[ln.tpl % templates.length].clone();
      mesh.position.set(0, 0, 0);
      upgradeVehicleMaterials(mesh);
      group.add(mesh);

      const shadow = createContactShadowMesh(2.5, 4.9);
      shadow.position.set(0, 0.032, 0);
      group.add(shadow);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.08), headMat);
      hl.position.set(0, 0.72, 1.9);
      const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.16, 0.12) });
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.08), tailMat);
      tl.position.set(0, 0.72, -1.9);
      group.add(hl, tl);

      const yaw = ln.axis === 'z'
        ? (ln.dir > 0 ? 0 : Math.PI)
        : (ln.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      group.rotation.y = yaw;
      scene.add(group);

      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        material: matProp,
        shape: new CANNON.Box(new CANNON.Vec3(1.15, 1.0, 2.15)),
      });
      body.quaternion.setFromEuler(0, yaw, 0);
      world.addBody(body);

      this.cars.push({
        group, body, hl, tailMat,
        axis: ln.axis, dir: ln.dir, fixed: ln.fixed,
        pos: ln.start, baseSpeed: ln.speed, curSpeed: ln.speed,
        nearMissCd: 0,
      });
    }
  }

  setNightMode(isNight) {
    for (const c of this.cars) {
      c.hl.visible = isNight;
    }
  }

  update(dt, playerPos, playerKmh = 0, onNearMiss = null) {
    const LIMIT = 66;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.nearMissCd > 0) c.nearMissCd -= dt;

      const cx = c.axis === 'x' ? c.pos : c.fixed;
      const cz = c.axis === 'z' ? c.pos : c.fixed;

      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      const forwardDist = c.axis === 'x' ? dx * c.dir : dz * c.dir;
      const lateralDist = Math.abs(c.axis === 'x' ? dz : dx);

      // Recast/RVO-inspired local obstacle avoidance: yield to player & cross-traffic ahead
      let targetSpeed = c.baseSpeed;
      let braking = false;

      if (forwardDist > 1.5 && forwardDist < 13.5 && lateralDist < 3.6) {
        targetSpeed = 0;
        braking = true;
        if (forwardDist < 9) this.sound.playHorn();
      }

      // Check other AI vehicles ahead (intersection yielding)
      if (!braking) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const o = this.cars[j];
          const ox = o.axis === 'x' ? o.pos : o.fixed;
          const oz = o.axis === 'z' ? o.pos : o.fixed;
          const odx = ox - cx;
          const odz = oz - cz;
          const ofwd = c.axis === 'x' ? odx * c.dir : odz * c.dir;
          const olat = Math.abs(c.axis === 'x' ? odz : odx);
          if (ofwd > 2.0 && ofwd < 11.0 && olat < 3.4) {
            targetSpeed = 0;
            braking = true;
            break;
          }
        }
      }

      // Dynamic HDR brake lights when yielding
      if (braking) {
        c.tailMat.color.setRGB(3.6, 0.18, 0.12);
      } else {
        c.tailMat.color.setRGB(1.4, 0.16, 0.12);
      }

      // Near-Miss Drift Bonus detection (> 55 km/h within 4.8m without crashing)
      const euclid = Math.hypot(dx, dz);
      if (onNearMiss && c.nearMissCd <= 0 && playerKmh > 55 && euclid > 2.35 && euclid < 4.85) {
        c.nearMissCd = 4.5;
        onNearMiss(c.group.position, Math.round(playerKmh));
      }

      c.curSpeed += (targetSpeed - c.curSpeed) * Math.min(1, dt * 6);
      c.pos += c.dir * c.curSpeed * dt;
      if (c.pos > LIMIT) c.pos = -LIMIT;
      if (c.pos < -LIMIT) c.pos = LIMIT;

      const nx = c.axis === 'x' ? c.pos : c.fixed;
      const nz = c.axis === 'z' ? c.pos : c.fixed;
      c.group.position.set(nx, 0, nz);
      c.body.position.set(nx, 1.0, nz);
    }
  }
}
