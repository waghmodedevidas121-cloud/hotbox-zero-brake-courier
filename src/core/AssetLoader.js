import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ASSET_MAP = {
  chassis:    'toyoyo_chassis.glb',
  wheelL:     'toyoyo_wheel_l.glb',
  wheelR:     'toyoyo_wheel_r.glb',
  pizzaBox:   'pizza_box_closed.glb',
  cone:       'cone.glb',
  oildrum:    'oildrum.glb',
  tireRack:   'tire_rack.glb',
  windsock:   'windsock.glb',
  cityKit:    'city_kit.glb',
  castPot:    'potCastIron.glb',
  sushiBoard: 'sushiServingBoard.glb',
};

function base64ToArrayBuffer(b64) {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function fetchGlbBuffer(filename) {
  const binUrl = `./assets/models/${filename}`;
  try {
    const res = await fetch(binUrl);
    if (res.ok) {
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 12 && new DataView(buf).getUint32(0, true) === 0x46546C67) {
        return buf;
      }
    }
  } catch (_) {}

  const b64Res = await fetch(`./assets/models/${filename}.b64`);
  if (!b64Res.ok) throw new Error(`Failed to load model: ${filename}`);
  const b64Text = await b64Res.text();
  return base64ToArrayBuffer(b64Text);
}

export async function loadAllAssets(onProgress) {
  const loader = new GLTFLoader();
  const entries = Object.entries(ASSET_MAP);
  const assets = {};
  let done = 0;

  await Promise.all(entries.map(async ([key, filename]) => {
    const buffer = await fetchGlbBuffer(filename);
    const gltf = await new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject));
    assets[key] = gltf;
    done++;
    if (onProgress) onProgress(done, entries.length, filename);
  }));

  return { assets };
}
