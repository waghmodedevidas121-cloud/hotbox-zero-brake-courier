import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows } from '../core/Engine.js';

export class ToyoyoVehicle {
  constructor(world, scene, assets, matBed) {
    this.world = world;
    this.scene = scene;
    this.currentSteer = 0;
    this.wheelVisuals = [];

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

  applyControls(keys, dt, sound) {
    const maxSteer = 0.48;
    const targetSteer = (keys.a ? 1 : 0) * maxSteer + (keys.d ? -1 : 0) * maxSteer;
    this.currentSteer += (targetSteer - this.currentSteer) * Math.min(1, dt * 10);

    this.vehicle.setSteeringValue(this.currentSteer, 0);
    this.vehicle.setSteeringValue(this.currentSteer, 1);

    const speed = this.chassisBody.velocity.length();
    const maxForce = 4800;
    let engineForce = 0;
    if (keys.w && speed < 28) engineForce = -maxForce;
    if (keys.s && speed < 14) engineForce = maxForce * 0.72;

    this.vehicle.applyEngineForce(engineForce * 0.45, 0);
    this.vehicle.applyEngineForce(engineForce * 0.45, 1);
    this.vehicle.applyEngineForce(engineForce * 0.65, 2);
    this.vehicle.applyEngineForce(engineForce * 0.65, 3);

    const brake = keys.space ? 55 : (!keys.w && !keys.s && speed < 1.2 ? 12 : 0);
    this.vehicle.setBrake(brake * 0.4, 0);
    this.vehicle.setBrake(brake * 0.4, 1);
    this.vehicle.setBrake(brake, 2);
    this.vehicle.setBrake(brake, 3);

    sound.updateEngine(speed, keys.w);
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
  }
}
