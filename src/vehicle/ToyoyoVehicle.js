import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows } from '../core/Engine.js';

export class ToyoyoVehicle {
  constructor(world, scene, assets, matBed) {
    this.world = world;
    this.scene = scene;
    this.currentSteer = 0;
    this.wheelVisuals = [];
    this.nitro = 100;
    this.turboActive = false;
    this.isDrifting = false;

    const COG_Y = 0.82;
    this.chassisBody = new CANNON.Body({
      mass: 1150,
      material: matBed,
      linearDamping: 0.04,
      angularDamping: 0.25,
    });
    this.chassisBody.allowSleep = false;

    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.86, 0.26, 2.08)), new CANNON.Vec3(0, -0.18, 0.04));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.82, 0.56, 0.92)), new CANNON.Vec3(0, 0.45, 0.65));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.76, 0.08, 0.88)), new CANNON.Vec3(0, 0.00, -1.24));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.08, 0.28, 0.90)), new CANNON.Vec3(0.76, 0.30, -1.24));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.08, 0.28, 0.90)), new CANNON.Vec3(-0.76, 0.30, -1.24));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.76, 0.24, 0.08)), new CANNON.Vec3(0, 0.26, -2.08));

    this.chassisBody.position.set(0, 0.86, -36);
    world.addBody(this.chassisBody);

    this.chassisVisual = new THREE.Group();
    const cModel = assets.chassis.scene.clone();
    enableShadows(cModel);
    cModel.position.set(0, -COG_Y, 0);
    this.chassisVisual.add(cModel);
    scene.add(this.chassisVisual);

    this._setupLightsAndTurbo();
    this._setupDriftFX();

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const wheelOpts = {
      radius: 0.3916,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 48,
      suspensionRestLength: 0.36,
      frictionSlip: 7.5,
      dampingRelaxation: 2.3,
      dampingCompression: 4.4,
      maxSuspensionForce: 100000,
      rollInfluence: 0.01,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.28,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    const wPos = [
      [ 0.84, -0.18,  1.55, 'L'],
      [-0.82, -0.18,  1.55, 'R'],
      [ 0.90, -0.18, -1.01, 'L'],
      [-0.90, -0.18, -1.01, 'R'],
    ];

    wPos.forEach(([x, y, z, side]) => {
      wheelOpts.chassisConnectionPointLocal.set(x, y, z);
      this.vehicle.addWheel(wheelOpts);
      const wMesh = (side === 'L' ? assets.wheelL : assets.wheelR).scene.clone();
      enableShadows(wMesh);
      scene.add(wMesh);
      this.wheelVisuals.push(wMesh);
    });

    this.vehicle.addToWorld(world);
  }

  _setupLightsAndTurbo() {
    const headLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 1.8) });
    this.headLenses = [];
    for (const sx of [0.62, -0.62]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), headLensMat);
      lens.position.set(sx, 0.12, 2.22);
      this.chassisVisual.add(lens);
      this.headLenses.push(lens);
    }

    this.headlightBeam = new THREE.SpotLight('#fff4d6', 0, 55, Math.PI / 4.2, 0.45, 1.2);
    this.headlightBeam.position.set(0, 0.45, 2.1);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -0.6, 18);
    this.chassisVisual.add(this.headlightBeam, this.headlightTarget);
    this.headlightBeam.target = this.headlightTarget;

    this.tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.15, 0.1) });
    for (const sx of [0.72, -0.72]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.06), this.tailMat);
      tail.position.set(sx, 0.08, -2.14);
      this.chassisVisual.add(tail);
    }

    const flameGeo = new THREE.ConeGeometry(0.14, 0.85, 8);
    flameGeo.rotateX(-Math.PI / 2);
    this.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 3.4), transparent: true, opacity: 0.9 });
    this.flames = [];
    for (const sx of [0.38, -0.38]) {
      const f = new THREE.Mesh(flameGeo, this.flameMat);
      f.position.set(sx, -0.34, -2.42);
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
    g.addColorStop(0, 'rgba(230,235,245,0.65)');
    g.addColorStop(0.5, 'rgba(200,210,220,0.22)');
    g.addColorStop(1, 'rgba(200,210,220,0.0)');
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
    const skidMat = new THREE.MeshBasicMaterial({ color: '#111827', transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidPool.push(m);
    }
    this.skidCursor = 0;
    this.skidCooldown = 0;
  }

  setNightMode(isNight) {
    this.headlightBeam.intensity = isNight ? 52 : 0;
    for (const lens of this.headLenses) {
      lens.visible = isNight;
    }
  }

  applyControls(keys, dt, sound) {
    const speed = this.chassisBody.velocity.length();
    const speedFactor = Math.max(0.42, 1.0 - speed * 0.022);
    const maxSteer = 0.50 * speedFactor;
    const targetSteer = (keys.a ? 1 : 0) * maxSteer + (keys.d ? -1 : 0) * maxSteer;
    this.currentSteer += (targetSteer - this.currentSteer) * Math.min(1, dt * 11);

    this.vehicle.setSteeringValue(this.currentSteer, 0);
    this.vehicle.setSteeringValue(this.currentSteer, 1);

    this.turboActive = !!(keys.shift && keys.w && this.nitro > 4);
    if (this.turboActive) {
      this.nitro = Math.max(0, this.nitro - dt * 36);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 15);
    }

    const maxSpeed = this.turboActive ? 38 : 28;
    const maxForce = this.turboActive ? 7800 : 4800;
    let engineForce = 0;
    if (keys.w && speed < maxSpeed) engineForce = -maxForce;
    if (keys.s && speed < 14) engineForce = maxForce * 0.72;

    this.vehicle.applyEngineForce(engineForce * 0.45, 0);
    this.vehicle.applyEngineForce(engineForce * 0.45, 1);
    this.vehicle.applyEngineForce(engineForce * 0.65, 2);
    this.vehicle.applyEngineForce(engineForce * 0.65, 3);

    const rearGrip = keys.space && speed > 5 ? 2.4 : 7.5;
    this.vehicle.wheelInfos[2].frictionSlip = rearGrip;
    this.vehicle.wheelInfos[3].frictionSlip = rearGrip;

    const braking = keys.space || (keys.s && speed > 1.5);
    const brake = keys.space ? 55 : (!keys.w && !keys.s && speed < 1.2 ? 12 : 0);
    this.vehicle.setBrake(brake * 0.35, 0);
    this.vehicle.setBrake(brake * 0.35, 1);
    this.vehicle.setBrake(brake, 2);
    this.vehicle.setBrake(brake, 3);

    this.tailMat.color.setRGB(braking ? 3.4 : 1.1, braking ? 0.25 : 0.1, braking ? 0.15 : 0.08);

    const flicker = 0.8 + Math.random() * 0.55;
    for (const f of this.flames) {
      f.visible = this.turboActive;
      if (this.turboActive) f.scale.set(1, 1, flicker);
    }

    this.isDrifting = !!(keys.space && speed > 5.5) || (Math.abs(this.currentSteer) > 0.22 && speed > 15);
    this._updateDriftFX(dt);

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

  syncVisuals() {
    this.chassisVisual.position.copy(this.chassisBody.interpolatedPosition);
    this.chassisVisual.quaternion.copy(this.chassisBody.interpolatedQuaternion);

    for (let i = 0; i < this.vehicle.wheelInfos.length; i++) {
      this.vehicle.updateWheelTransform(i);
      const t = this.vehicle.wheelInfos[i].worldTransform;
      this.wheelVisuals[i].position.copy(t.position);
      this.wheelVisuals[i].quaternion.copy(t.quaternion);
    }
  }

  reset() {
    this.chassisBody.position.set(0, 0.86, -36);
    this.chassisBody.quaternion.set(0, 0, 0, 1);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.nitro = 100;
  }
}
