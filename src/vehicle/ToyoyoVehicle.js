import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { upgradeVehicleMaterials, createContactShadowMesh } from '../core/Engine.js';
import { getVehicleSpec } from './VehicleCatalog.js';

export class ToyoyoVehicle {
  constructor(world, scene, assets, matBed, initialSpec = getVehicleSpec('toyoyo'), upgrades = {}) {
    this.world = world;
    this.scene = scene;
    this.matBed = matBed;
    this.spec = initialSpec;
    this.upgrades = { thermo: 0, turbo: 0, straps: 0, suspension: 0, ...upgrades };
    this.currentSteer = 0;
    this.wheelVisuals = [];
    this.nitro = 100;
    this.turboActive = false;
    this.isDrifting = false;
    this.isNight = false;

    this.chassisBody = new CANNON.Body({
      mass: this.spec.physics.mass,
      material: matBed,
      linearDamping: 0.04,
      angularDamping: 0.25,
    });
    this.chassisBody.allowSleep = false;
    this.chassisBody.position.set(0, 0.92, -36);
    world.addBody(this.chassisBody);

    this.chassisVisual = new THREE.Group();
    scene.add(this.chassisVisual);

    this.contactShadow = createContactShadowMesh(2.5, 5.1);
    this.contactShadow.position.set(0, 0.032, -36);
    scene.add(this.contactShadow);

    this._setupDriftFX();
    this._setupSparkPool();
    this._buildVehicleForSpec(this.spec, {
      chassis: assets.chassis,
      wheelL: assets.wheelL,
      wheelR: assets.wheelR,
    });
  }

  _clearVisualsAndVehicle() {
    if (this.vehicle) {
      this.vehicle.removeFromWorld(this.world);
      this.vehicle = null;
    }
    while (this.chassisVisual.children.length > 0) {
      this.chassisVisual.remove(this.chassisVisual.children[0]);
    }
    for (const w of this.wheelVisuals) {
      this.scene.remove(w);
    }
    this.wheelVisuals.length = 0;
    this.chassisBody.shapes.length = 0;
    this.chassisBody.shapeOffsets.length = 0;
    this.chassisBody.shapeOrientations.length = 0;
  }

  _buildVehicleForSpec(spec, vehicleAssets) {
    this._clearVisualsAndVehicle();
    this.spec = spec;
    const p = spec.physics;
    const isPickup = spec.id === 'toyoyo';

    this.chassisBody.mass = p.mass;
    this.chassisBody.updateMassProperties();

    if (isPickup) {
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.86, 0.26, 2.08)), new CANNON.Vec3(0, -0.18, 0.04));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.82, 0.56, 0.92)), new CANNON.Vec3(0, 0.45, 0.65));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.76, 0.08, 0.88)), new CANNON.Vec3(0, 0.00, -1.24));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.08, 0.28, 0.90)), new CANNON.Vec3(0.76, 0.30, -1.24));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.08, 0.28, 0.90)), new CANNON.Vec3(-0.76, 0.30, -1.24));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.76, 0.24, 0.08)), new CANNON.Vec3(0, 0.26, -2.08));
    } else {
      const halfL = Math.max(1.5, Math.abs(p.frontZ) * 0.92);
      const halfW = Math.max(0.65, Math.abs(p.wheels[0][0]) + 0.14);
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(halfW, 0.34, halfL)), new CANNON.Vec3(0, 0.06, 0));

      const ry = p.cargoOffset.y - 0.14;
      const rz = p.cargoOffset.z;
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.62, 0.05, 0.62)), new CANNON.Vec3(0, ry, rz));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.05, 0.16, 0.64)), new CANNON.Vec3( 0.60, ry + 0.14, rz));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.05, 0.16, 0.64)), new CANNON.Vec3(-0.60, ry + 0.14, rz));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.62, 0.16, 0.05)), new CANNON.Vec3(0, ry + 0.14, rz + 0.60));
      this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.62, 0.16, 0.05)), new CANNON.Vec3(0, ry + 0.14, rz - 0.60));
    }
    this.chassisBody.updateBoundingRadius();

    const cModel = vehicleAssets.chassis.scene.clone();
    upgradeVehicleMaterials(cModel);
    cModel.position.set(0, -p.cogY, 0);
    this.chassisVisual.add(cModel);

    this.contactShadow.scale.set(
      Math.max(0.85, Math.abs(p.wheels[0][0]) * 1.45),
      1,
      Math.max(0.85, Math.abs(p.frontZ) * 0.52)
    );

    if (!isPickup) {
      const rackMat = new THREE.MeshPhysicalMaterial({
        color: '#1e293b', roughness: 0.35, metalness: 0.72, clearcoat: 0.5,
      });
      const ry = p.cargoOffset.y - 0.14;
      const rz = p.cargoOffset.z;
      const trayBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 1.24), rackMat);
      trayBase.position.set(0, ry, rz);
      trayBase.castShadow = true;
      trayBase.receiveShadow = true;
      this.chassisVisual.add(trayBase);

      const railGeoX = new THREE.BoxGeometry(1.24, 0.12, 0.05);
      const railGeoZ = new THREE.BoxGeometry(0.05, 0.12, 1.24);
      const r1 = new THREE.Mesh(railGeoX, rackMat); r1.position.set(0, ry + 0.09, rz + 0.60);
      const r2 = new THREE.Mesh(railGeoX, rackMat); r2.position.set(0, ry + 0.09, rz - 0.60);
      const r3 = new THREE.Mesh(railGeoZ, rackMat); r3.position.set( 0.60, ry + 0.09, rz);
      const r4 = new THREE.Mesh(railGeoZ, rackMat); r4.position.set(-0.60, ry + 0.09, rz);
      this.chassisVisual.add(r1, r2, r3, r4);
    }

    this._setupLightsAndTurbo(p);
    this.setNightMode(this.isNight);

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const suspMult = 1 + (this.upgrades.suspension || 0) * 0.12;
    const wheelOpts = {
      radius: p.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: p.suspensionStiffness * suspMult,
      suspensionRestLength: 0.34,
      frictionSlip: p.grip * suspMult,
      dampingRelaxation: 2.4,
      dampingCompression: 4.5,
      maxSuspensionForce: 110000,
      rollInfluence: 0.01,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.28,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    p.wheels.forEach(([x, y, z, side]) => {
      wheelOpts.chassisConnectionPointLocal.set(x, y, z);
      this.vehicle.addWheel(wheelOpts);
      const wMesh = (side === 'L' ? vehicleAssets.wheelL : vehicleAssets.wheelR).scene.clone();
      upgradeVehicleMaterials(wMesh);
      this.scene.add(wMesh);
      this.wheelVisuals.push(wMesh);
    });

    this.vehicle.addToWorld(this.world);
  }

  swapVehicle(spec, vehicleAssets, upgrades) {
    if (upgrades) this.upgrades = { ...this.upgrades, ...upgrades };
    const pos = this.chassisBody.position.clone();
    const quat = this.chassisBody.quaternion.clone();
    this._buildVehicleForSpec(spec, vehicleAssets);
    this.chassisBody.position.set(pos.x, Math.max(1.05, pos.y + 0.2), pos.z);
    this.chassisBody.quaternion.copy(quat);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.nitro = 100;
  }

  applyUpgrades(upgrades) {
    this.upgrades = { ...this.upgrades, ...upgrades };
    if (!this.vehicle) return;
    const suspMult = 1 + (this.upgrades.suspension || 0) * 0.12;
    for (const w of this.vehicle.wheelInfos) {
      w.suspensionStiffness = this.spec.physics.suspensionStiffness * suspMult;
      w.frictionSlip = this.spec.physics.grip * suspMult;
    }
  }

  _setupLightsAndTurbo(p) {
    const headLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.3, 1.9) });
    this.headLenses = [];
    for (const sx of [p.headX, -p.headX]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), headLensMat);
      lens.position.set(sx, p.headY, p.frontZ);
      this.chassisVisual.add(lens);
      this.headLenses.push(lens);
    }

    this.headlightBeam = new THREE.SpotLight('#fff4d6', 0, 62, Math.PI / 4.2, 0.45, 1.2);
    this.headlightBeam.position.set(0, 0.42, p.frontZ - 0.1);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -0.6, p.frontZ + 18);
    this.chassisVisual.add(this.headlightBeam, this.headlightTarget);
    this.headlightBeam.target = this.headlightTarget;

    this.tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.15, 0.1) });
    for (const sx of [p.tailX, -p.tailX]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.06), this.tailMat);
      tail.position.set(sx, p.tailY, p.rearZ);
      this.chassisVisual.add(tail);
    }

    const flameGeo = new THREE.ConeGeometry(0.14, 0.92, 8);
    flameGeo.rotateX(-Math.PI / 2);
    this.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.6, 3.8), transparent: true, opacity: 0.92 });
    this.flames = [];
    for (const sx of [0.34, -0.34]) {
      const f = new THREE.Mesh(flameGeo, this.flameMat);
      f.position.set(sx, -0.26, p.rearZ - 0.30);
      f.visible = false;
      this.chassisVisual.add(f);
      this.flames.push(f);
    }
  }

  _setupDriftFX() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(235,240,250,0.70)');
    g.addColorStop(0.5, 'rgba(200,210,225,0.24)');
    g.addColorStop(1, 'rgba(200,210,225,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);

    this.smokePool = [];
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      sp.visible = false;
      this.scene.add(sp);
      this.smokePool.push({ mesh: sp, life: 0, vel: new THREE.Vector3() });
    }
    this.smokeCursor = 0;

    this.skidPool = [];
    const skidGeo = new THREE.PlaneGeometry(0.34, 0.9);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.45, depthWrite: false });
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidPool.push(m);
    }
    this.skidCursor = 0;
    this.skidCooldown = 0;
  }

  _setupSparkPool() {
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.24);
    const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.9, 0.4) });
    this.sparkPool = [];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparkPool.push({ mesh: m, life: 0, vel: new THREE.Vector3() });
    }
    this.sparkCursor = 0;
  }

  emitSparks(pos, count = 10) {
    for (let i = 0; i < count; i++) {
      const s = this.sparkPool[this.sparkCursor++ % this.sparkPool.length];
      s.life = 0.42 + Math.random() * 0.22;
      s.mesh.visible = true;
      s.mesh.position.set(pos.x, Math.max(0.25, pos.y), pos.z);
      s.vel.set((Math.random() - 0.5) * 9, 2.5 + Math.random() * 5, (Math.random() - 0.5) * 9);
    }
  }

  setNightMode(isNight) {
    this.isNight = isNight;
    if (this.headlightBeam) this.headlightBeam.intensity = isNight ? 58 : 0;
    if (this.headLenses) {
      for (const lens of this.headLenses) lens.visible = isNight;
    }
  }

  applyControls(keys, dt, sound) {
    const p = this.spec.physics;
    const turboLv = this.upgrades.turbo || 0;
    const suspLv = this.upgrades.suspension || 0;

    const speed = this.chassisBody.velocity.length();
    const speedFactor = Math.max(0.42, 1.0 - speed * 0.020);
    const maxSteer = p.maxSteer * speedFactor;
    const targetSteer = (keys.a ? 1 : 0) * maxSteer + (keys.d ? -1 : 0) * maxSteer;
    this.currentSteer += (targetSteer - this.currentSteer) * Math.min(1, dt * 11);

    this.vehicle.setSteeringValue(this.currentSteer, 0);
    this.vehicle.setSteeringValue(this.currentSteer, 1);

    const drainRate = Math.max(20, 36 - turboLv * 4.5);
    const regenRate = 15 * (1 + turboLv * 0.18);
    this.turboActive = !!(keys.shift && keys.w && this.nitro > 4);
    if (this.turboActive) {
      this.nitro = Math.max(0, this.nitro - dt * drainRate);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * regenRate);
    }

    const boostMult = 1 + turboLv * 0.12;
    const maxSpeed = this.turboActive ? p.turboSpeed * (1 + turboLv * 0.06) : p.maxSpeed;
    const maxForce = this.turboActive ? p.turboForce * boostMult : p.engineForce;
    let engineForce = 0;
    if (keys.w && speed < maxSpeed) engineForce = -maxForce;
    if (keys.s && speed < 14) engineForce = maxForce * 0.72;

    this.vehicle.applyEngineForce(engineForce * 0.45, 0);
    this.vehicle.applyEngineForce(engineForce * 0.45, 1);
    this.vehicle.applyEngineForce(engineForce * 0.65, 2);
    this.vehicle.applyEngineForce(engineForce * 0.65, 3);

    const baseGrip = p.grip * (1 + suspLv * 0.12);
    const rearGrip = keys.space && speed > 5 ? 2.4 : baseGrip;
    this.vehicle.wheelInfos[2].frictionSlip = rearGrip;
    this.vehicle.wheelInfos[3].frictionSlip = rearGrip;

    const braking = keys.space || (keys.s && speed > 1.5);
    const brake = keys.space ? 55 : (!keys.w && !keys.s && speed < 1.2 ? 12 : 0);
    this.vehicle.setBrake(brake * 0.35, 0);
    this.vehicle.setBrake(brake * 0.35, 1);
    this.vehicle.setBrake(brake, 2);
    this.vehicle.setBrake(brake, 3);

    this.tailMat.color.setRGB(braking ? 3.8 : 1.15, braking ? 0.25 : 0.1, braking ? 0.15 : 0.08);

    const flicker = 0.8 + Math.random() * 0.55;
    for (const f of this.flames) {
      f.visible = this.turboActive;
      if (this.turboActive) f.scale.set(1, 1, flicker);
    }

    this.isDrifting = !!(keys.space && speed > 5.5) || (Math.abs(this.currentSteer) > 0.22 && speed > 15);
    this._updateDriftFX(dt);
    this._updateSparks(dt);

    sound.updateVehicleAudio(speed, keys.w, this.turboActive, this.isDrifting);
  }

  _updateDriftFX(dt) {
    this.skidCooldown -= dt;
    if (this.isDrifting && this.skidCooldown <= 0) {
      this.skidCooldown = 0.045;
      for (const idx of [2, 3]) {
        const w = this.vehicle.wheelInfos[idx];
        if (!w.isInContact) continue;
        const p = w.hitPointWorld;

        const sk = this.skidPool[this.skidCursor++ % this.skidPool.length];
        sk.visible = true;
        sk.position.set(p.x, 0.03, p.z);
        sk.rotation.y = this.chassisVisual.rotation.y;

        const sm = this.smokePool[this.smokeCursor++ % this.smokePool.length];
        sm.life = 1.0;
        sm.mesh.visible = true;
        sm.mesh.position.set(p.x, 0.18, p.z);
        sm.mesh.scale.setScalar(0.35);
        sm.vel.set((Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.4, (Math.random() - 0.5) * 0.8);
      }
    }

    for (const sm of this.smokePool) {
      if (sm.life > 0) {
        sm.life -= dt * 1.4;
        if (sm.life <= 0) {
          sm.mesh.visible = false;
        } else {
          sm.mesh.position.addScaledVector(sm.vel, dt);
          sm.mesh.scale.addScalar(dt * 1.3);
          sm.mesh.material.opacity = sm.life * 0.36;
        }
      }
    }
  }

  _updateSparks(dt) {
    for (const s of this.sparkPool) {
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
        } else {
          s.vel.y -= 16 * dt;
          s.mesh.position.addScaledVector(s.vel, dt);
          s.mesh.rotation.y += dt * 12;
          s.mesh.scale.setScalar(Math.max(0.2, s.life * 2.0));
        }
      }
    }
  }

  syncVisuals() {
    this.chassisVisual.position.copy(this.chassisBody.interpolatedPosition);
    this.chassisVisual.quaternion.copy(this.chassisBody.interpolatedQuaternion);

    this.contactShadow.position.set(this.chassisVisual.position.x, 0.032, this.chassisVisual.position.z);
    this.contactShadow.rotation.y = this.chassisVisual.rotation.y;

    for (let i = 0; i < this.vehicle.wheelInfos.length; i++) {
      this.vehicle.updateWheelTransform(i);
      const t = this.vehicle.wheelInfos[i].worldTransform;
      this.wheelVisuals[i].position.copy(t.position);
      this.wheelVisuals[i].quaternion.copy(t.quaternion);
    }
  }

  reset() {
    this.chassisBody.position.set(0, 0.92, -36);
    this.chassisBody.quaternion.set(0, 0, 0, 1);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.nitro = 100;
  }
}
