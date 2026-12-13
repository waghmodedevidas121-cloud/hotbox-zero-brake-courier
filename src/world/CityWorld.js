import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows } from '../core/Engine.js';

export const DELIVERIES = [
  { name: 'Police Precinct (NE)', x: 40, z: 40, cargoLabel: '6× Pepperoni Hotbox Stack' },
  { name: 'Midtown Tower (NW)',   x: -40, z: 40, cargoLabel: '6× Truffle Margherita Stack' },
  { name: 'Harbor Depot (SW)',    x: -40, z: -40, cargoLabel: '6× Spicy Jalapeño Stack' },
];

export class CityWorld {
  constructor(world, scene, assets, matRoad, matProp, sound) {
    this.world = world;
    this.scene = scene;
    this.dynamicProps = [];
    this.windsockMesh = null;

    this._buildGround(matRoad);
    this._buildCity(assets);
    this._buildExtras(assets, matProp, sound);
    this._buildBeacon();
  }

  _buildGround(matRoad) {
    const groundBody = new CANNON.Body({ mass: 0, material: matRoad });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);

    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({ color: '#6b8c6b', roughness: 0.95 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    grass.receiveShadow = true;
    this.scene.add(grass);
  }

  _buildCity(assets) {
    const city = assets.cityKit.scene.clone();
    enableShadows(city);
    this.scene.add(city);
  }

  _buildExtras(assets, matProp, sound) {
    const rack = assets.tireRack.scene.clone();
    rack.position.set(8.2, 0, -34);
    rack.rotation.y = -Math.PI / 2;
    enableShadows(rack);
    this.scene.add(rack);

    this.windsockMesh = assets.windsock.scene.clone();
    this.windsockMesh.position.set(-8.5, 0, -34);
    enableShadows(this.windsockMesh);
    this.scene.add(this.windsockMesh);

    const coneCoords = [[1.5, -18], [3.0, -18], [-2.5, -6], [-1.0, -6], [36, 30], [-36, 30]];
    for (const [x, z] of coneCoords) {
      const m = assets.cone.scene.clone();
      enableShadows(m);
      this.scene.add(m);
      const b = new CANNON.Body({ mass: 1.5, material: matProp, shape: new CANNON.Box(new CANNON.Vec3(0.20, 0.24, 0.20)) });
      b.position.set(x, 0.25, z);
      b.addEventListener('collide', (e) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 3.5) sound.playImpact(v, 'box');
      });
      this.world.addBody(b);
      this.dynamicProps.push({ mesh: m, body: b });
    }

    const drumCoords = [[-4.8, -22], [-4.8, -20.9], [4.8, 12], [4.8, 13.1], [-4.8, 28]];
    for (const [x, z] of drumCoords) {
      const m = assets.oildrum.scene.clone();
      enableShadows(m);
      this.scene.add(m);
      const b = new CANNON.Body({ mass: 9, material: matProp, shape: new CANNON.Cylinder(0.31, 0.31, 0.93, 10) });
      b.position.set(x, 0.48, z);
      b.addEventListener('collide', (e) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 3.0) sound.playImpact(v, 'metal');
      });
      this.world.addBody(b);
      this.dynamicProps.push({ mesh: m, body: b });
    }
  }

  _buildBeacon() {
    this.beaconGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 32),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.2, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 13;
    this.beaconGroup.add(ring, beam);
    this.scene.add(this.beaconGroup);
    this.setDelivery(0);
  }

  setDelivery(idx) {
    const d = DELIVERIES[idx];
    this.beaconGroup.position.set(d.x, 0, d.z);
  }

  update() {
    for (const p of this.dynamicProps) {
      p.mesh.position.copy(p.body.interpolatedPosition);
      p.mesh.quaternion.copy(p.body.interpolatedQuaternion);
    }
    if (this.windsockMesh) {
      this.windsockMesh.rotation.y = Math.sin(performance.now() * 0.0018) * 0.22;
    }
    this.beaconGroup.rotation.y += 0.015;
  }
}
