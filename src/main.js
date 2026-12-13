import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GameEngine } from './core/Engine.js';
import { loadAllAssets } from './core/AssetLoader.js';
import { ToyoyoVehicle } from './vehicle/ToyoyoVehicle.js';
import { CargoManager } from './cargo/CargoManager.js';
import { CityWorld, DELIVERIES } from './world/CityWorld.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { HudController } from './ui/HudController.js';

const state = {
  started: false,
  finished: false,
  deliveryIdx: 0,
  cargoTier: 1,
  temp: 92,
  intact: 100,
  earned: 0,
  dropsTotal: 0,
};

const keys = { w: false, s: false, a: false, d: false, space: false };

const engine = new GameEngine();
const sound = new SoundEngine();
const hud = new HudController();

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.defaultContactMaterial.friction = 0.55;

const matRoad = new CANNON.Material('road');
const matBed = new CANNON.Material('bed');
const matCargo = new CANNON.Material('cargo');
const matProp = new CANNON.Material('prop');

world.addContactMaterial(new CANNON.ContactMaterial(matBed, matCargo, { friction: 0.72, restitution: 0.04 }));
world.addContactMaterial(new CANNON.ContactMaterial(matCargo, matCargo, { friction: 0.68, restitution: 0.05 }));
world.addContactMaterial(new CANNON.ContactMaterial(matRoad, matProp, { friction: 0.45, restitution: 0.25 }));

let toyoyo, cargoMgr, cityWorld;
const clock = new THREE.Clock();

function bindInputs() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') keys.w = true;
    if (k === 's' || k === 'arrowdown') keys.s = true;
    if (k === 'a' || k === 'arrowleft') keys.a = true;
    if (k === 'd' || k === 'arrowright') keys.d = true;
    if (e.code === 'Space') { keys.space = true; e.preventDefault(); }
    if (k === 'c') handleCameraCycle();
    if (k === 't') handleTierToggle();
    if (k === 'r') handleReset();
    if (k === 'm') handleMuteToggle();
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') keys.w = false;
    if (k === 's' || k === 'arrowdown') keys.s = false;
    if (k === 'a' || k === 'arrowleft') keys.a = false;
    if (k === 'd' || k === 'arrowright') keys.d = false;
    if (e.code === 'Space') keys.space = false;
  });
  window.addEventListener('blur', () => { keys.w = keys.s = keys.a = keys.d = keys.space = false; });

  document.getElementById('btn-cam').onclick = handleCameraCycle;
  document.getElementById('btn-tier').onclick = handleTierToggle;
  document.getElementById('btn-reset').onclick = handleReset;
  document.getElementById('btn-mute').onclick = handleMuteToggle;

  const bindTouch = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); keys[key] = true; });
    el.addEventListener('touchend', (e) => { e.preventDefault(); keys[key] = false; });
  };
  bindTouch('t-left', 'a'); bindTouch('t-right', 'd'); bindTouch('t-gas', 'w'); bindTouch('t-brake', 'space');
}

function handleCameraCycle() {
  const name = engine.cycleCamera();
  document.getElementById('btn-cam').textContent = `Cam: ${name} (C)`;
}

function handleTierToggle() {
  state.cargoTier = state.cargoTier === 1 ? 2 : 1;
  document.getElementById('btn-tier').textContent = state.cargoTier === 1 ? 'Cargo: Pizza (T)' : 'Cargo: Catering (T)';
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state);
  hud.updateOrder(state);
  hud.showToast(state.cargoTier === 1 ? 'Loaded Tier 1: 6× Pepperoni Pizza Stack' : 'Loaded Tier 2: Pizza + Sushi Board + Cast-Iron Pot');
}

function handleReset() {
  toyoyo.reset();
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state);
  hud.showToast('Truck & Hotbox Cargo Reset!');
}

function handleMuteToggle() {
  const muted = sound.toggleMute();
  document.getElementById('btn-mute').textContent = muted ? 'Audio: OFF (M)' : 'Audio: ON (M)';
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.started && !state.finished) {
    toyoyo.applyControls(keys, dt, sound);
    world.step(1 / 60, dt, 3);

    toyoyo.syncVisuals();
    cityWorld.update();

    const inBed = cargoMgr.update(toyoyo.chassisBody, toyoyo.chassisVisual, state, dt, () => {
      hud.showToast('Cargo spilled out of the pickup bed! (-18% Intactness)');
    });

    state.temp = Math.max(30, state.temp - dt * 0.65);

    const dest = DELIVERIES[state.deliveryIdx];
    const dist = Math.hypot(toyoyo.chassisBody.position.x - dest.x, toyoyo.chassisBody.position.z - dest.z);
    const kmh = toyoyo.chassisBody.velocity.length() * 3.6;

    if (dist < 4.5 && kmh < 14 && inBed > 0) {
      const tip = Math.round((state.temp * 0.4 + state.intact * 0.6) * (inBed / cargoMgr.items.length));
      state.earned += tip;
      sound.playDeliveryChime();
      hud.showToast(`Delivered to ${dest.name}! +$${tip} tip`);
      state.deliveryIdx = (state.deliveryIdx + 1) % DELIVERIES.length;
      cityWorld.setDelivery(state.deliveryIdx);
      cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state);
      hud.updateOrder(state);
    }

    hud.updateTelemetry(toyoyo.chassisBody, state, inBed, cargoMgr.items.length, engine.renderer);
  }

  if (toyoyo) engine.updateCamera(toyoyo.chassisVisual, dt);
  engine.render();
}

async function boot() {
  const btn = document.getElementById('start-btn');
  const msg = document.getElementById('loading-msg');

  const { assets } = await loadAllAssets((done, total, file) => {
    const pct = Math.round((done / total) * 100);
    btn.textContent = `LOADING 3D ASSETS (${pct}%)...`;
    msg.textContent = `Loaded ${done}/${total}: ${file}`;
  });

  cityWorld = new CityWorld(world, engine.scene, assets, matRoad, matProp, sound);
  toyoyo = new ToyoyoVehicle(world, engine.scene, assets, matBed);
  cargoMgr = new CargoManager(world, engine.scene, assets, matCargo, sound);
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state);
  hud.updateOrder(state);
  bindInputs();

  btn.disabled = false;
  btn.textContent = 'START SHIFT (TOYOYO HIGHLIGHT)';
  msg.textContent = 'Ready • 11 modular GLB models loaded';

  btn.onclick = async () => {
    await sound.init();
    document.getElementById('overlay').classList.add('hidden');
    state.started = true;
    clock.start();
  };

  window.__HOTBOX_DEBUG__ = { state, chassisBody: toyoyo.chassisBody, renderer: engine.renderer };
  animate();
}

boot();
