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
    const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.22, 0.15) });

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
        group, body, hl,
        axis: ln.axis, dir: ln.dir, fixed: ln.fixed,
        pos: ln.start, baseSpeed: ln.speed, curSpeed: ln.speed,
      });
    }
  }

  setNightMode(isNight) {
    for (const c of this.cars) {
      c.hl.visible = isNight;
    }
  }

  update(dt, playerPos) {
    const LIMIT = 66;
    for (const c of this.cars) {
      const cx = c.axis === 'x' ? c.pos : c.fixed;
      const cz = c.axis === 'z' ? c.pos : c.fixed;

      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      const forwardDist = c.axis === 'x' ? dx * c.dir : dz * c.dir;
      const lateralDist = Math.abs(c.axis === 'x' ? dz : dx);

      let targetSpeed = c.baseSpeed;
      if (forwardDist > 1.5 && forwardDist < 13 && lateralDist < 3.6) {
        targetSpeed = 0;
        if (forwardDist < 9) this.sound.playHorn();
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
