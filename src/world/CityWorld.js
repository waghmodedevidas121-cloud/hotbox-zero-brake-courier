import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows } from '../core/Engine.js';

export const PIZZA_HQ = {
  name: 'HOTBOX PizzaCafe HQ',
  x: -4.2,
  z: -36,
};

export const DELIVERIES = [
  { name: 'Police Precinct (NE)', x: 40,  z: 34,  cargoLabel: '6× Pepperoni Hotbox Stack' },
  { name: 'Grand Theater (NW)',   x: -40, z: 34,  cargoLabel: '6× Truffle Margherita Stack' },
  { name: 'Midtown Office (SE)',  x: 40,  z: -34, cargoLabel: '6× Spicy Jalapeño Stack' },
  { name: 'Old Chapel (SW)',      x: -40, z: -34, cargoLabel: '6× Quattro Formaggi Stack' },
];

function createAsphaltTextures() {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size; colCanvas.height = size;
  const cctx = colCanvas.getContext('2d');
  cctx.fillStyle = '#2d3440';
  cctx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size; roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#b8b8b8';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 34 + Math.floor(Math.random() * 28);
    cctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    cctx.fillRect(x, y, 2, 2);

    const rv = 140 + Math.floor(Math.random() * 85);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 32);

  const roughMap = new THREE.CanvasTexture(roughCanvas);
  roughMap.colorSpace = THREE.NoColorSpace;
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  roughMap.repeat.set(4, 32);

  return { map, roughMap };
}

export class CityWorld {
  constructor(world, scene, assets, matRoad, matProp, sound) {
    this.world = world;
    this.scene = scene;
    this.dynamicProps = [];
    this.lampBulbs = [];
    this.windsockMesh = null;

    this._buildGroundAndRoads(matRoad);
    this._buildCityBlocks(assets.cityKit.scene, matRoad);
    this._buildPizzaCafeHQ(assets.pizzaCafe, matRoad);
    this._buildSpeedBumpsAndRamps(matRoad);
    this._buildExtras(assets, matProp, sound);
    this._buildBeacons();
  }

  _buildGroundAndRoads(matRoad) {
    const groundBody = new CANNON.Body({ mass: 0, material: matRoad });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);

    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 280),
      new THREE.MeshStandardMaterial({ color: '#567855', roughness: 0.94, metalness: 0.0 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    grass.receiveShadow = true;
    this.scene.add(grass);

    const { map: asphaltMap, roughMap: asphaltRough } = createAsphaltTextures();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: asphaltMap,
      roughnessMap: asphaltRough,
      roughness: 0.82,
      metalness: 0.06,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#8d96a5', roughness: 0.88 });

    const coords = [-40, 0, 40];
    const dashTransforms = [];
    const cwTransforms = [];
    const dummy = new THREE.Object3D();

    for (const c of coords) {
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(12, 160), this.roadMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(c, 0.01, 0);
      ns.receiveShadow = true;
      this.scene.add(ns);

      const ew = new THREE.Mesh(new THREE.PlaneGeometry(160, 12), this.roadMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.014, c);
      ew.receiveShadow = true;
      this.scene.add(ew);

      for (const side of [-6.6, 6.6]) {
        const cNS = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 160), curbMat);
        cNS.position.set(c + side, 0.02, 0);
        cNS.receiveShadow = true;
        this.scene.add(cNS);
      }

      for (let d = -68; d <= 68; d += 6) {
        if (Math.abs(d) < 7 || Math.abs(Math.abs(d) - 40) < 7) continue;
        dashTransforms.push([c, 0.024, d, 0]);
        dashTransforms.push([d, 0.024, c, Math.PI / 2]);
      }
    }

    for (const ix of coords) {
      for (const iz of coords) {
        for (let s = -4.2; s <= 4.2; s += 1.4) {
          cwTransforms.push([ix + s, 0.026, iz - 7.4]);
        }
      }
    }

    const dashGeo = new THREE.PlaneGeometry(0.28, 2.8);
    dashGeo.rotateX(-Math.PI / 2);
    const dashInst = new THREE.InstancedMesh(
      dashGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15' }),
      dashTransforms.length
    );
    dashTransforms.forEach(([x, y, z, ry], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      dashInst.setMatrixAt(i, dummy.matrix);
    });
    dashInst.instanceMatrix.needsUpdate = true;
    this.scene.add(dashInst);

    const cwGeo = new THREE.PlaneGeometry(0.65, 2.2);
    cwGeo.rotateX(-Math.PI / 2);
    const cwInst = new THREE.InstancedMesh(
      cwGeo,
      new THREE.MeshBasicMaterial({ color: '#dce4ef' }),
      cwTransforms.length
    );
    cwTransforms.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cwInst.setMatrixAt(i, dummy.matrix);
    });
    cwInst.instanceMatrix.needsUpdate = true;
    this.scene.add(cwInst);
  }

  _buildPizzaCafeHQ(pizzaCafeGltf, matRoad) {
    if (pizzaCafeGltf) {
      const hq = pizzaCafeGltf.scene.clone();
      hq.position.set(-12.2, 0.02, -36);
      hq.rotation.y = Math.PI / 2;
      enableShadows(hq);
      this.scene.add(hq);
    }

    const hqBody = new CANNON.Body({
      mass: 0,
      material: matRoad,
      shape: new CANNON.Box(new CANNON.Vec3(3.2, 2.2, 4.3)),
    });
    hqBody.position.set(-12.2, 2.2, -36);
    this.world.addBody(hqBody);

    this.hqLight = new THREE.PointLight('#ff9f43', 0, 18, 1.5);
    this.hqLight.position.set(-7.8, 3.2, -36);
    this.scene.add(this.hqLight);
  }

  _buildCityBlocks(kit, matRoad) {
    const placeSolid = (name, x, z, rotY = 0, halfW = 3.2, halfH = 3.5, halfD = 3.2) => {
      const tpl = kit.getObjectByName(name);
      if (!tpl) return;
      const m = tpl.clone();
      m.position.set(x, 0, z);
      m.rotation.y = rotY;
      enableShadows(m);
      this.scene.add(m);

      const b = new CANNON.Body({
        mass: 0,
        material: matRoad,
        shape: new CANNON.Box(new CANNON.Vec3(halfW, halfH, halfD)),
      });
      b.position.set(x, halfH, z);
      b.quaternion.setFromEuler(0, rotY, 0);
      this.world.addBody(b);
    };

    const placeDecor = (name, x, z, rotY = 0) => {
      const tpl = kit.getObjectByName(name);
      if (!tpl) return;
      const m = tpl.clone();
      m.position.set(x, 0, z);
      m.rotation.y = rotY;
      enableShadows(m);
      this.scene.add(m);
    };

    placeSolid('Police', 21, 21, Math.PI, 5.1, 3.4, 3.5);
    placeSolid('GarageOlive', 13, 12, 0, 2.0, 1.5, 1.8);
    placeSolid('Theater', -20, 20, 0, 10.0, 4.2, 7.4);
    placeSolid('Office', 20, -20, Math.PI / 2, 8.0, 3.1, 6.0);
    placeSolid('Church', -22, -22, 0, 3.0, 4.8, 4.2);
    placeSolid('HouseSmall', -13, -13, Math.PI / 2, 3.2, 2.2, 2.2);
    placeSolid('GarageBeige', -27, -12, 0, 2.0, 1.5, 1.8);

    const outer = [
      ['Office', 58, 18, 0, 8.0, 3.1, 6.0],
      ['HouseSmall', 56, -18, Math.PI, 3.2, 2.2, 2.2],
      ['Theater', -58, -18, Math.PI / 2, 10.0, 4.2, 7.4],
      ['Police', -56, 20, 0, 5.1, 3.4, 3.5],
      ['Church', 18, 56, Math.PI, 3.0, 4.8, 4.2],
      ['HouseSmall', -18, 56, 0, 3.2, 2.2, 2.2],
      ['HouseSmall', 18, -56, 0, 3.2, 2.2, 2.2],
      ['GarageOlive', -18, -56, Math.PI, 2.0, 1.5, 1.8],
    ];
    for (const o of outer) placeSolid(...o);

    const treeSpots = [
      [11, 27], [28, 11], [-10, 29], [-29, 10],
      [10, -29], [29, -10], [-11, -28], [-29, -28],
      [50, 0], [-50, 0], [0, 52],
    ];
    treeSpots.forEach(([x, z], i) => placeDecor(['Tree1', 'Tree2', 'Tree3'][i % 3], x, z, i * 1.1));

    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.9, 0.85) });
    const bulbGeo = new THREE.SphereGeometry(0.26, 8, 6);
    for (const z of [-28, -12, 12, 28]) {
      for (const x of [-7.2, 7.2]) {
        placeDecor('LightStreet', x, z, x < 0 ? 0 : Math.PI);
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(x + (x < 0 ? 0.35 : -0.35), 2.55, z);
        bulb.visible = false;
        this.scene.add(bulb);
        this.lampBulbs.push(bulb);
      }
    }
  }

  _buildSpeedBumpsAndRamps(matRoad) {
    const bumpMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    const bumps = [
      { x: 0, z: -15, rotY: 0 },
      { x: 0, z: 15,  rotY: 0 },
      { x: 20, z: 0,  rotY: Math.PI / 2 },
      { x: -20, z: 0, rotY: Math.PI / 2 },
    ];
    for (const bp of bumps) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.16, 0.85), bumpMat);
      mesh.position.set(bp.x, 0.08, bp.z);
      mesh.rotation.y = bp.rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const body = new CANNON.Body({
        mass: 0,
        material: matRoad,
        shape: new CANNON.Box(new CANNON.Vec3(5.4, 0.08, 0.42)),
      });
      body.position.set(bp.x, 0.08, bp.z);
      body.quaternion.setFromEuler(0, bp.rotY, 0);
      this.world.addBody(body);
    }

    const rampMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 });
    const ramps = [
      { x: 0, z: 26, rotY: 0 },
      { x: 40, z: 0, rotY: 0 },
    ];
    for (const r of ramps) {
      const rampGeo = new THREE.BoxGeometry(4.4, 0.24, 5.2);
      const mesh = new THREE.Mesh(rampGeo, rampMat);
      mesh.position.set(r.x, 0.48, r.z);
      mesh.rotation.set(-0.22, r.rotY, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const body = new CANNON.Body({
        mass: 0,
        material: matRoad,
        shape: new CANNON.Box(new CANNON.Vec3(2.2, 0.12, 2.6)),
      });
      body.position.set(r.x, 0.48, r.z);
      body.quaternion.setFromEuler(-0.22, r.rotY, 0);
      this.world.addBody(body);
    }
  }

  _buildExtras(assets, matProp, sound) {
    const rack = assets.tireRack.scene.clone();
    rack.position.set(8.2, 0, -34);
    rack.rotation.y = -Math.PI / 2;
    enableShadows(rack);
    this.scene.add(rack);

    this.windsockMesh = assets.windsock.scene.clone();
    this.windsockMesh.position.set(-8.5, 0, -30.5);
    enableShadows(this.windsockMesh);
    this.scene.add(this.windsockMesh);

    const coneCoords = [[1.5, -22], [3.0, -22], [-2.5, -8], [-1.0, -8], [36, 26], [-36, 26]];
    for (const [x, z] of coneCoords) {
      const m = assets.cone.scene.clone();
      enableShadows(m);
      this.scene.add(m);
      const b = new CANNON.Body({
        mass: 1.5, material: matProp,
        shape: new CANNON.Box(new CANNON.Vec3(0.20, 0.24, 0.20)),
        sleepSpeedLimit: 0.08, sleepTimeLimit: 1.0,
      });
      b.position.set(x, 0.25, z);
      b.addEventListener('collide', (e) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 3.5) sound.playImpact(v, 'box');
      });
      this.world.addBody(b);
      this.dynamicProps.push({ mesh: m, body: b });
    }

    const drumCoords = [[-4.8, -24], [-4.8, -22.9], [4.8, 12], [4.8, 13.1], [-4.8, 28]];
    for (const [x, z] of drumCoords) {
      const m = assets.oildrum.scene.clone();
      enableShadows(m);
      this.scene.add(m);
      const b = new CANNON.Body({
        mass: 9, material: matProp,
        shape: new CANNON.Cylinder(0.31, 0.31, 0.93, 10),
        sleepSpeedLimit: 0.08, sleepTimeLimit: 1.0,
      });
      b.position.set(x, 0.48, z);
      b.addEventListener('collide', (e) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 3.0) sound.playImpact(v, 'metal');
      });
      this.world.addBody(b);
      this.dynamicProps.push({ mesh: m, body: b });
    }
  }

  _buildBeacons() {
    this.beaconGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.6, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.2), side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.4, 28, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.3), transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 14;
    this.beaconGroup.add(ring, beam);
    this.scene.add(this.beaconGroup);

    this.hqPadGroup = new THREE.Group();
    const hqRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.2, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.4, 1.05), side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    hqRing.rotation.x = -Math.PI / 2;
    hqRing.position.y = 0.07;
    this.hqBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 2.0, 22, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.1, 0.95), transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    );
    this.hqBeam.position.y = 11;
    this.hqPadGroup.add(hqRing, this.hqBeam);
    this.hqPadGroup.position.set(PIZZA_HQ.x, 0, PIZZA_HQ.z);
    this.scene.add(this.hqPadGroup);

    this.setMissionTarget('deliver', 0);
  }

  setNightMode(isNight) {
    for (const b of this.lampBulbs) b.visible = isNight;
    if (this.hqLight) this.hqLight.intensity = isNight ? 18 : 0;
    this.roadMat.roughness = isNight ? 0.56 : 0.82;
  }

  setMissionTarget(phase, deliveryIdx) {
    const d = DELIVERIES[deliveryIdx];
    this.beaconGroup.position.set(d.x, 0, d.z);
    this.beaconGroup.visible = phase === 'deliver';
    this.hqBeam.material.opacity = phase === 'pickup' ? 0.24 : 0.09;
  }

  setDelivery(idx) {
    this.setMissionTarget('deliver', idx);
  }

  update() {
    for (const p of this.dynamicProps) {
      p.mesh.position.copy(p.body.interpolatedPosition);
      p.mesh.quaternion.copy(p.body.interpolatedQuaternion);
    }
    if (this.windsockMesh) {
      this.windsockMesh.rotation.y = Math.sin(performance.now() * 0.0018) * 0.22;
    }
    this.beaconGroup.rotation.y += 0.018;
    this.hqPadGroup.rotation.y -= 0.016;
  }
}
