import * as THREE from 'three';

// Shared Sobel tangent-space Normal Map generator (OpenGL +Y convention for Three.js)
function generateNormalFromHeight(heightCanvas, strength = 2.4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

let _facadeMaps = null;

// UV-Guided PBR Architectural Facade Set: Brick/Concrete Relief + Glass Windows + Night Emissive
export function getUrbanFacadePbrMaps() {
  if (_facadeMaps) return _facadeMaps;
  const size = 512;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size; hCanvas.height = size;
  const hctx = hCanvas.getContext('2d');
  hctx.fillStyle = '#9c9c9c';
  hctx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size; rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size; eCanvas.height = size;
  const ectx = eCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Fine brick & concrete course mortar lines
  const rowH = 16;
  const brickW = 32;
  for (let row = 0; row < size / rowH; row++) {
    const y = row * rowH;
    hctx.fillStyle = '#585858';
    hctx.fillRect(0, y, size, 2);
    const offset = (row % 2) * (brickW / 2);
    for (let x = -offset; x < size; x += brickW) {
      const shade = 148 + Math.floor((Math.sin(x * 0.37 + row * 1.9) * 0.5 + 0.5) * 38);
      hctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      hctx.fillRect(x + 2, y + 2, brickW - 3, rowH - 3);
      hctx.fillStyle = '#585858';
      hctx.fillRect(x, y, 2, rowH);
    }
  }

  // Architectural recessed glass window bays (4x4 grid)
  const cols = 4, rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const wx = gx * cellW + 24;
      const wy = gy * cellH + 22;
      const ww = cellW - 48;
      const wh = cellH - 44;

      // Stone sill & recessed frame in height map
      hctx.fillStyle = '#dadada';
      hctx.fillRect(wx - 5, wy + wh, ww + 10, 7);
      hctx.fillStyle = '#2a2a2a';
      hctx.fillRect(wx, wy, ww, wh);
      hctx.fillStyle = '#666666';
      hctx.fillRect(wx + ww * 0.48, wy, 4, wh);
      hctx.fillRect(wx, wy + wh * 0.5, ww, 4);

      // Glossy glass roughness (low roughness = crisp sunset/HDRI sky reflections!)
      rctx.fillStyle = '#202020';
      rctx.fillRect(wx, wy, ww, wh);

      // Warm lit interior window glow (selective ~65% lit for authentic night skyline)
      const litSeed = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
      const isLit = (litSeed - Math.floor(litSeed)) > 0.34;
      if (isLit) {
        const warm = (gx + gy) % 3 === 0 ? '#ffd28a' : '#ffaa44';
        const grad = ectx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, '#ffe8b6');
        grad.addColorStop(1, warm);
        ectx.fillStyle = grad;
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
        ectx.fillStyle = '#181818';
        ectx.fillRect(wx + ww * 0.48, wy, 4, wh);
        ectx.fillRect(wx, wy + wh * 0.5, ww, 4);
      }
    }
  }

  const normalMap = generateNormalFromHeight(hCanvas, 2.2);
  normalMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(2, 2);

  _facadeMaps = { normalMap, roughnessMap, emissiveMap };
  return _facadeMaps;
}

// Applies Normal + Roughness + Night-Lit Window Emissive maps onto city building meshes
export function applyPbrFacadeToBuilding(root, nightEmissiveRegistry) {
  const { normalMap, roughnessMap, emissiveMap } = getUrbanFacadePbrMaps();

  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.castShadow = true;
    o.receiveShadow = true;

    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const upgraded = mats.map((m) => {
      const cloned = m.clone();
      const name = `${o.name || ''} ${m.name || ''}`.toLowerCase();
      const isRoof = name.includes('roof') || name.includes('top');
      if (!isRoof && cloned.isMeshStandardMaterial) {
        if (!cloned.normalMap) {
          cloned.normalMap = normalMap;
          cloned.normalScale = new THREE.Vector2(0.75, 0.75);
        }
        if (!cloned.roughnessMap) {
          cloned.roughnessMap = roughnessMap;
        }
        cloned.roughness = 0.86;
        cloned.metalness = 0.08;
        cloned.envMapIntensity = 1.15;
        cloned.emissive = new THREE.Color('#ffbe66');
        cloned.emissiveMap = emissiveMap;
        cloned.emissiveIntensity = 0.14;
        if (nightEmissiveRegistry) nightEmissiveRegistry.push(cloned);
      }
      return cloned;
    });
    o.material = Array.isArray(o.material) ? upgraded : upgraded[0];
  });
}

// Low-Poly Tree Generation Skill: Tileable Bark PBR + Alpha-Cutout Painted Leaf Cluster Atlas
let _treeMats = null;
function getTreeMaterials() {
  if (_treeMats) return _treeMats;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256; bCanvas.height = 256;
  const bctx = bCanvas.getContext('2d');
  bctx.fillStyle = '#4a3222';
  bctx.fillRect(0, 0, 256, 256);

  const bhCanvas = document.createElement('canvas');
  bhCanvas.width = 256; bhCanvas.height = 256;
  const bhctx = bhCanvas.getContext('2d');
  bhctx.fillStyle = '#707070';
  bhctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 110; i++) {
    const x = (i * 19) % 256;
    const y = (i * 37) % 256;
    const w = 6 + (i % 8);
    const h = 42 + (i % 50);
    bctx.fillStyle = i % 5 === 0 ? '#3b4a2b' : (i % 2 === 0 ? '#5c3f2b' : '#3a2518');
    bctx.fillRect(x, y, w, h);
    bhctx.fillStyle = i % 2 === 0 ? '#b8b8b8' : '#3a3a3a';
    bhctx.fillRect(x, y, w, h);
  }
  const barkMap = new THREE.CanvasTexture(bCanvas);
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.repeat.set(2, 3);
  const barkNormal = generateNormalFromHeight(bhCanvas, 2.0);
  barkNormal.repeat.set(2, 3);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkMap,
    normalMap: barkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.92,
    metalness: 0.0,
  });

  const lCanvas = document.createElement('canvas');
  lCanvas.width = 256; lCanvas.height = 256;
  const lctx = lCanvas.getContext('2d');
  lctx.clearRect(0, 0, 256, 256);

  lctx.strokeStyle = '#4e3522';
  lctx.lineWidth = 5;
  lctx.lineCap = 'round';
  for (let a = 0; a < 5; a++) {
    const ang = (a / 5) * Math.PI * 2 + 0.3;
    lctx.beginPath();
    lctx.moveTo(128, 128);
    lctx.lineTo(128 + Math.cos(ang) * 78, 128 + Math.sin(ang) * 78);
    lctx.stroke();
  }

  const leafPalette = ['#2d6a32', '#3d8b40', '#5ca642', '#7cb848', '#22542b'];
  for (let i = 0; i < 42; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 14 + Math.sqrt(i / 42) * 86;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    lctx.save();
    lctx.translate(lx, ly);
    lctx.rotate(ang + Math.sin(i) * 0.4);
    lctx.fillStyle = leafPalette[i % leafPalette.length];
    lctx.beginPath();
    lctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
    lctx.fill();
    lctx.strokeStyle = 'rgba(20, 48, 22, 0.55)';
    lctx.lineWidth = 1.5;
    lctx.stroke();
    lctx.restore();
  }

  const leafMap = new THREE.CanvasTexture(lCanvas);
  leafMap.colorSpace = THREE.SRGBColorSpace;
  leafMap.anisotropy = 4;

  const leafMat = new THREE.MeshStandardMaterial({
    map: leafMap,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });

  _treeMats = { barkMat, leafMat };
  return _treeMats;
}

// Builds a game-ready 3D branching tree with radial canopy vertex normals on alpha-cutout leaf cards
export function createLowPolyStreetTree(seed = 1) {
  const { barkMat, leafMat } = getTreeMaterials();
  const group = new THREE.Group();
  const rnd = (n) => {
    const s = Math.sin(seed * 91.7 + n * 17.3) * 43758.5453;
    return s - Math.floor(s);
  };

  const trunkH = 2.6 + rnd(1) * 0.9;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, trunkH, 7, 2);
  trunkGeo.translate(0, trunkH * 0.5, 0);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const canopyCenter = new THREE.Vector3(0, trunkH + 1.0, 0);
  const cardGeo = new THREE.PlaneGeometry(1.65, 1.65);

  for (let b = 0; b < 4; b++) {
    const yaw = (b / 4) * Math.PI * 2 + rnd(b + 5) * 0.55;
    const bLen = 1.25 + rnd(b + 11) * 0.55;
    const bGeo = new THREE.CylinderGeometry(0.07, 0.14, bLen, 5);
    bGeo.translate(0, bLen * 0.5, 0);
    const branch = new THREE.Mesh(bGeo, barkMat);
    branch.position.set(0, trunkH * (0.68 + rnd(b + 20) * 0.24), 0);
    branch.rotation.set(0.55 + rnd(b + 30) * 0.25, yaw, 0);
    branch.castShadow = true;
    group.add(branch);

    const tipX = Math.sin(yaw) * bLen * 0.72;
    const tipY = branch.position.y + bLen * 0.75;
    const tipZ = Math.cos(yaw) * bLen * 0.72;

    for (let c = 0; c < 3; c++) {
      const g = cardGeo.clone();
      const m = new THREE.Mesh(g, leafMat);
      m.position.set(
        tipX + (rnd(b * 9 + c) - 0.5) * 0.65,
        tipY + (rnd(b * 9 + c + 3) - 0.3) * 0.65,
        tipZ + (rnd(b * 9 + c + 6) - 0.5) * 0.65
      );
      m.rotation.set(
        (rnd(b * 7 + c + 1) - 0.5) * 1.1,
        yaw + c * 1.05,
        (rnd(b * 7 + c + 2) - 0.5) * 0.9
      );
      const sc = 0.85 + rnd(b * 5 + c + 4) * 0.45;
      m.scale.setScalar(sc);

      const nDir = m.position.clone().sub(canopyCenter).normalize();
      const normAttr = g.attributes.normal;
      for (let vi = 0; vi < normAttr.count; vi++) {
        normAttr.setXYZ(vi, nDir.x, Math.max(0.25, nDir.y), nDir.z);
      }
      normAttr.needsUpdate = true;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  }

  for (let c = 0; c < 3; c++) {
    const g = cardGeo.clone();
    const m = new THREE.Mesh(g, leafMat);
    m.position.set((rnd(c + 50) - 0.5) * 0.5, trunkH + 1.25 + rnd(c + 55) * 0.35, (rnd(c + 60) - 0.5) * 0.5);
    m.rotation.set((rnd(c + 65) - 0.5) * 0.8, c * 1.05, (rnd(c + 70) - 0.5) * 0.8);
    m.scale.setScalar(1.1);
    const normAttr = g.attributes.normal;
    for (let vi = 0; vi < normAttr.count; vi++) normAttr.setXYZ(vi, 0, 1, 0);
    normAttr.needsUpdate = true;
    m.castShadow = true;
    group.add(m);
  }

  return group;
}
