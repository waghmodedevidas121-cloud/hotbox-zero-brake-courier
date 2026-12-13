import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { enableShadows, upgradeBuildingMaterials } from '../core/Engine.js';
import { applyPbrFacadeToBuilding, createLowPolyStreetTree } from './PbrArchitecture.js';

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

// Multi-layer PBR Wet-Patch Asphalt (Color + Glossy Puddle RoughnessMap + Micro-Grain BumpMap)
function createAsphaltTextures() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size; colCanvas.height = size;
  const cctx = colCanvas.getContext('2d');
  cctx.fillStyle = '#242b36';
  cctx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size; roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);

  cctx.fillStyle = 'rgba(12, 16, 24, 0.28)';
  cctx.fillRect(size * 0.16, 0, size * 0.16, size);
  cctx.fillRect(size * 0.68, 0, size * 0.16, size);
  rctx.fillStyle = 'rgba(130, 130, 130, 0.35)';
  rctx.fillRect(size * 0.16, 0, size * 0.16, size);
  rctx.fillRect(size * 0.68, 0, size * 0.16, size);

  for (let p = 0; p < 14; p++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const pr = 22 + Math.random() * 58;
    const rg = rctx.createRadialGradient(px, py, pr * 0.15, px, py, pr);
    rg.addColorStop(0, 'rgba(24, 24, 24, 0.92)');
    rg.addColorStop(0.65, 'rgba(65, 65, 65, 0.55)');
    rg.addColorStop(1, 'rgba(200, 200, 200, 0.0)');
    rctx.fillStyle = rg;
    rctx.beginPath(); rctx.arc(px, py, pr, 0, Math.PI * 2); rctx.fill();

    const cg = cctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    cg.addColorStop(0, 'rgba(14, 18, 26, 0.42)');
    cg.addColorStop(1, 'rgba(14, 18, 26, 0.0)');
    cctx.fillStyle = cg;
    cctx.beginPath(); cctx.arc(px, py, pr, 0, Math.PI * 2); cctx.fill();
  }

  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 26 + Math.floor(Math.random() * 34);
    cctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    cctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 24);
  map.anisotropy = 8;

  const roughMap = new THREE.CanvasTexture(roughCanvas);
  roughMap.colorSpace = THREE.NoColorSpace;
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  roughMap.repeat.set(2, 24);
  roughMap.anisotropy = 8;

  return { map, roughMap };
}

function createGroundTextures() {
  const size = 256;
  const gCanvas = document.createElement('canvas');
  gCanvas.width = size; gCanvas.height = size;
  const gctx = gCanvas.getContext('2d');
  gctx.fillStyle = '#476b4a';
  gctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const g = 88 + Math.floor(Math.random() * 36);
    gctx.fillStyle = `rgb(${Math.round(g * 0.64)},${g},${Math.round(g * 0.58)})`;
    gctx.fillRect(x, y, 2, 3);
  }
  const grassMap = new THREE.CanvasTexture(gCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(36, 36);

  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256; pCanvas.height = 256;
  const pctx = pCanvas.getContext('2d');
  pctx.fillStyle = '#9aa3b2';
  pctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(55, 65, 81, 0.35)';
  pctx.lineWidth = 2;
  for (let s = 0; s <= 256; s += 32) {
    pctx.beginPath(); pctx.moveTo(s, 0); pctx.lineTo(s, 256); pctx.stroke();
    pctx.beginPath(); pctx.moveTo(0, s); pctx.lineTo(256, s); pctx.stroke();
  }
  const plazaMap = new THREE.CanvasTexture(pCanvas);
  plazaMap.colorSpace = THREE.SRGBColorSpace;
  plazaMap.wrapS = plazaMap.wrapT = THREE.RepeatWrapping;
  plazaMap.repeat.set(6, 6);

  return { grassMap, plazaMap };
}

export class CityWorld {
  constructor(world, scene, assets, matRoad, matProp, sound) {
    this.world = world;
    this.scene = scene;
    this.dynamicProps = [];
    this.lampBulbs = [];
    this.nightWindowMats = [];
    this.pennants = [];
    this.windsockMesh = null;
    this.activeTarget = DELIVERIES[0];
    this.isNight = false;
    this.isRaining = false;

    this._buildGroundAndRoads(matRoad);
    this._buildCityBlocks(assets.cityKit.scene, matRoad);
    this._buildPizzaCafeHQ(assets.pizzaCafe, matRoad);
    this._buildSpeedBumpsAndRamps(matRoad);
    this._buildExtras(assets, matProp, sound);
    this._buildBeacons();
    this._buildGpsArrow();
  }

  _buildGroundAndRoads(matRoad) {
    const groundBody = new CANNON.Body({ mass: 0, material: matRoad });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);

    const { grassMap, plazaMap } = createGroundTextures();
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300),
      new THREE.MeshStandardMaterial({ map: grassMap, roughness: 0.94, metalness: 0.0 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.025;
    grass.receiveShadow = true;
    this.scene.add(grass);

    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaMap, roughness: 0.85, metalness: 0.04 });
    for (const [px, pz] of [[20, 20], [-20, 20], [20, -20], [-20, -20]]) {
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.06, 25.6), plazaMat);
      plaza.position.set(px, 0.005, pz);
      plaza.receiveShadow = true;
      this.scene.add(plaza);
    }

    const { map: asphaltMap, roughMap: asphaltRough } = createAsphaltTextures();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: asphaltMap,
      roughnessMap: asphaltRough,
      bumpMap: asphaltRough,
      bumpScale: 0.015,
      roughness: 0.72,
      metalness: 0.14,
      envMapIntensity: 1.25,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#94a0b2', roughness: 0.84 });

    const coords = [-40, 0, 40];
    const dashTransforms = [];
    const cwTransforms = [];
    const dummy = new THREE.Object3D();

    for (const c of coords) {
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(12, 164), this.roadMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(c, 0.012, 0);
      ns.receiveShadow = true;
      this.scene.add(ns);

      const ew = new THREE.Mesh(new THREE.PlaneGeometry(164, 12), this.roadMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.016, c);
      ew.receiveShadow = true;
      this.scene.add(ew);

      for (const side of [-6.6, 6.6]) {
        const cNS = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.09, 164), curbMat);
        cNS.position.set(c + side, 0.025, 0);
        cNS.receiveShadow = true;
        this.scene.add(cNS);
      }

      for (let d = -68; d <= 68; d += 6) {
        if (Math.abs(d) < 7 || Math.abs(Math.abs(d) - 40) < 7) continue;
        dashTransforms.push([c, 0.026, d, 0]);
        dashTransforms.push([d, 0.026, c, Math.PI / 2]);
      }
    }

    for (const ix of coords) {
      for (const iz of coords) {
        for (let s = -4.2; s <= 4.2; s += 1.4) {
          cwTransforms.push([ix + s, 0.028, iz - 7.4]);
        }
      }
    }

    const dashGeo = new THREE.PlaneGeometry(0.26, 2.8);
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

    const cwGeo = new THREE.PlaneGeometry(0.62, 2.2);
    cwGeo.rotateX(-Math.PI / 2);
    const cwInst = new THREE.InstancedMesh(
      cwGeo,
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' }),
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
      upgradeBuildingMaterials(hq);
      this.scene.add(hq);
    }

    const flagCols = ['#ef4444', '#f8fafc', '#22c55e'];
    const triGeo = new THREE.ConeGeometry(0.24, 0.45, 3);
    triGeo.rotateX(Math.PI);
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: flagCols[i % 3], roughness: 0.55, side: THREE.DoubleSide });
      const f = new THREE.Mesh(triGeo, mat);
      const t = i / 8;
      f.position.set(-8.6, 3.6 - Math.sin(t * Math.PI) * 0.42, -40.2 + t * 8.4);
      this.scene.add(f);
      this.pennants.push({ mesh: f, phase: i * 0.65 });
    }

    const hqBody = new CANNON.Body({
      mass: 0,
      material: matRoad,
      shape: new CANNON.Box(new CANNON.Vec3(3.2, 2.2, 4.3)),
    });
    hqBody.position.set(-12.2, 2.2, -36);
    this.world.addBody(hqBody);

    this.hqLight = new THREE.PointLight('#ff9f43', 12, 22, 1.5);
    this.hqLight.position.set(-7.8, 3.2, -36);
    this.scene.add(this.hqLight);
  }

  _buildCityBlocks(kit, matRoad) {
    const placeSolid = (name, x, z, rotY = 0, halfW = 3.2, halfH = 3.5, halfD = 3.2) => {
      const tpl = kit.getObjectByName(name);
      if (!tpl) return;
      const m = tpl.clone();
      m.position.set(x, 0.03, z);
      m.rotation.y = rotY;
      upgradeBuildingMaterials(m);
      applyPbrFacadeToBuilding(m, this.nightWindowMats);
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
      m.position.set(x, 0.03, z);
      m.rotation.y = rotY;
      upgradeBuildingMaterials(m);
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

    // Low-Poly 3D Branching Street Trees with Alpha-Cutout Leaf Cards & Radial Canopy Normals
    const treeSpots = [
      [11, 27], [28, 11], [-10, 29], [-29, 10],
      [10, -29], [29, -10], [-11, -28], [-29, -28],
      [50, 0], [-50, 0], [0, 52],
      [11, 11], [-11, 11], [11, -11], [29, 29], [-29, 29],
    ];
    treeSpots.forEach(([x, z], i) => {
      const tree = createLowPolyStreetTree(i + 1);
      tree.position.set(x, 0.02, z);
      tree.rotation.y = i * 1.15;
      this.scene.add(tree);
    });

    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.0, 0.85) });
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
    const bumpMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.55, metalness: 0.1 });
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

    const rampMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.42, metalness: 0.15 });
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

  _buildGpsArrow() {
    this.gpsArrow = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.72);
    shape.lineTo(0.48, -0.32);
    shape.lineTo(0, -0.10);
    shape.lineTo(-0.48, -0.32);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
    geo.rotateX(Math.PI / 2);
    geo.center();
    this.gpsMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.45, 0.15), transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(geo, this.gpsMat);
    this.gpsArrow.add(mesh);
    this.scene.add(this.gpsArrow);
  }

  _syncRoadRoughness() {
    if (this.isRaining) {
      this.roadMat.roughness = 0.22;
      this.roadMat.envMapIntensity = 2.1;
    } else {
      this.roadMat.roughness = this.isNight ? 0.44 : 0.72;
      this.roadMat.envMapIntensity = this.isNight ? 1.55 : 1.25;
    }
  }

  setNightMode(isNight) {
    this.isNight = isNight;
    for (const b of this.lampBulbs) b.visible = isNight;
    for (const m of this.nightWindowMats) {
      m.emissiveIntensity = isNight ? 1.15 : 0.14;
    }
    if (this.hqLight) this.hqLight.intensity = isNight ? 24 : 10;
    this._syncRoadRoughness();
  }

  setRainMode(isRaining) {
    this.isRaining = isRaining;
    this._syncRoadRoughness();
  }

  setMissionTarget(phase, deliveryIdx) {
    const d = DELIVERIES[deliveryIdx];
    this.activeTarget = phase === 'pickup' ? PIZZA_HQ : d;
    this.beaconGroup.position.set(d.x, 0, d.z);
    this.beaconGroup.visible = phase === 'deliver';
    this.hqBeam.material.opacity = phase === 'pickup' ? 0.24 : 0.09;
    if (this.gpsMat) {
      this.gpsMat.color.setRGB(phase === 'pickup' ? 0.25 : 2.4, phase === 'pickup' ? 2.3 : 1.45, phase === 'pickup' ? 1.0 : 0.15);
    }
  }

  setDelivery(idx) {
    this.setMissionTarget('deliver', idx);
  }

  update(playerPos = null) {
    const t = performance.now() * 0.001;
    for (const p of this.dynamicProps) {
      p.mesh.position.copy(p.body.interpolatedPosition);
      p.mesh.quaternion.copy(p.body.interpolatedQuaternion);
    }
    if (this.windsockMesh) {
      this.windsockMesh.rotation.y = Math.sin(t * 1.8) * 0.22;
    }
    for (const pen of this.pennants) {
      pen.mesh.rotation.z = Math.sin(t * 3.4 + pen.phase) * 0.24;
    }
    if (this.gpsArrow && playerPos && this.activeTarget) {
      this.gpsArrow.position.set(playerPos.x, playerPos.y + 2.85 + Math.sin(t * 4.2) * 0.12, playerPos.z);
      const dx = this.activeTarget.x - playerPos.x;
      const dz = this.activeTarget.z - playerPos.z;
      this.gpsArrow.rotation.y = Math.atan2(dx, dz);
    }
    this.beaconGroup.rotation.y += 0.018;
    this.hqPadGroup.rotation.y -= 0.016;
  }
}
