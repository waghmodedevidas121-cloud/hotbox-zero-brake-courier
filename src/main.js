import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GameEngine } from './core/Engine.js';
import { loadAllAssets, loadVehicleAssets } from './core/AssetLoader.js';
import { SaveManager } from './core/SaveManager.js';
import { getVehicleSpec } from './vehicle/VehicleCatalog.js';
import { ToyoyoVehicle } from './vehicle/ToyoyoVehicle.js';
import { CargoManager } from './cargo/CargoManager.js';
import { CityWorld, DELIVERIES, PIZZA_HQ } from './world/CityWorld.js';
import { TrafficManager } from './world/TrafficManager.js';
import { AaaVfxEngine } from './vfx/AaaVfxEngine.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { HudController } from './ui/HudController.js';
import { GarageModal } from './ui/GarageModal.js';

const state = {
  started: false,
  paused: false,
  finished: false,
  isRaining: false,
  missionPhase: 'deliver',
  deliveriesSinceHq: 0,
  deliveryIdx: 0,
  cargoTier: 1,
  temp: 92,
  intact: 100,
  combo: 1,
  dropsTotal: 0,
  hqCooldown: 0,
};

const keys = { w: false, s: false, a: false, d: false, space: false, shift: false };

const engine = new GameEngine();
const sound = new SoundEngine();
const hud = new HudController();
const saveMgr = new SaveManager();
const vfx = new AaaVfxEngine(engine.scene);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.defaultContactMaterial.friction = 0.55;

const matRoad = new CANNON.Material('road');
const matBed = new CANNON.Material('bed');
const matCargo = new CANNON.Material('cargo');
const matProp = new CANNON.Material('prop');

const bedCargoContact = new CANNON.ContactMaterial(matBed, matCargo, { friction: 0.72, restitution: 0.04 });
world.addContactMaterial(bedCargoContact);
world.addContactMaterial(new CANNON.ContactMaterial(matCargo, matCargo, { friction: 0.68, restitution: 0.05 }));
world.addContactMaterial(new CANNON.ContactMaterial(matRoad, matProp, { friction: 0.45, restitution: 0.25 }));

let toyoyo, cargoMgr, cityWorld, trafficMgr, garageModal;
const clock = new THREE.Clock();

function syncStrapPhysics() {
  const lv = saveMgr.data.upgrades.straps || 0;
  bedCargoContact.friction = 0.72 + lv * 0.22;
}

function bindInputs() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'g' && state.started) {
      garageModal.toggle();
      return;
    }
    if (state.paused) return;

    if (k === 'w' || k === 'arrowup') keys.w = true;
    if (k === 's' || k === 'arrowdown') keys.s = true;
    if (k === 'a' || k === 'arrowleft') keys.a = true;
    if (k === 'd' || k === 'arrowright') keys.d = true;
    if (e.code === 'Space') { keys.space = true; e.preventDefault(); }
    if (e.key === 'Shift') keys.shift = true;
    if (k === 'n') handleTimeCycle();
    if (k === 'p') handleWeatherToggle();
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
    if (e.key === 'Shift') keys.shift = false;
  });
  window.addEventListener('blur', () => {
    keys.w = keys.s = keys.a = keys.d = keys.space = keys.shift = false;
  });

  document.getElementById('btn-garage').onclick = () => { if (state.started) garageModal.toggle(); };
  document.getElementById('btn-time').onclick = handleTimeCycle;
  const wBtn = document.getElementById('btn-weather');
  if (wBtn) wBtn.onclick = handleWeatherToggle;
  document.getElementById('btn-cam').onclick = handleCameraCycle;
  document.getElementById('btn-tier').onclick = handleTierToggle;
  document.getElementById('btn-reset').onclick = handleReset;
  document.getElementById('btn-mute').onclick = handleMuteToggle;

  const bindTouch = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('touchstart', (e) => { e.preventDefault(); keys[key] = true; });
    el.addEventListener('touchend', (e) => { e.preventDefault(); keys[key] = false; });
  };
  bindTouch('t-left', 'a'); bindTouch('t-right', 'd');
  bindTouch('t-gas', 'w'); bindTouch('t-brake', 'space'); bindTouch('t-turbo', 'shift');
}

function handleTimeCycle() {
  const preset = engine.cycleTimeOfDay();
  document.getElementById('btn-time').textContent = `Time: ${preset.name} (N)`;
  if (toyoyo) toyoyo.setNightMode(preset.isNight);
  if (cityWorld) cityWorld.setNightMode(preset.isNight);
  if (trafficMgr) trafficMgr.setNightMode(preset.isNight);
  hud.showToast(`Switched to ${preset.name} Shift (Poly Haven HDRI)`);
}

function handleWeatherToggle() {
  state.isRaining = !state.isRaining;
  vfx.setRainMode(state.isRaining);
  if (cityWorld) cityWorld.setRainMode(state.isRaining);
  const btn = document.getElementById('btn-weather');
  if (btn) {
    btn.textContent = state.isRaining ? 'Rain: ON (P)' : 'Rain: OFF (P)';
    btn.classList.toggle('active', state.isRaining);
  }
  hud.showToast(state.isRaining ? 'Neon Rain Active — Mirror-Wet Asphalt Reflections!' : 'Weather Cleared');
}

function handleCameraCycle() {
  const name = engine.cycleCamera();
  document.getElementById('btn-cam').textContent = `Cam: ${name} (C)`;
}

function handleTierToggle() {
  state.cargoTier = state.cargoTier === 1 ? 2 : 1;
  document.getElementById('btn-tier').textContent = state.cargoTier === 1 ? 'Cargo: Pizza (T)' : 'Cargo: Catering (T)';
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps);
  hud.updateOrder(state, saveMgr.data.cash);
  hud.showToast(state.cargoTier === 1 ? 'Loaded Tier 1: 6× Pepperoni Pizza Stack' : 'Loaded Tier 2: Pizza + Sushi Board + Cast-Iron Pot');
}

function handleReset() {
  toyoyo.reset();
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps);
  hud.showToast('Returned to PizzaCafe HQ & Reloaded Cargo!');
}

function handleMuteToggle() {
  const muted = sound.toggleMute();
  document.getElementById('btn-mute').textContent = muted ? 'Audio: OFF (M)' : 'Audio: ON (M)';
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.started && !state.paused && !state.finished) {
    toyoyo.applyControls(keys, dt, sound);
    world.step(1 / 60, dt, 3);

    toyoyo.syncVisuals();
    const kmh = toyoyo.chassisBody.velocity.length() * 3.6;

    cityWorld.update(toyoyo.chassisVisual.position);
    vfx.update(dt, toyoyo.chassisVisual.position, state.temp);
    trafficMgr.update(dt, toyoyo.chassisBody.position, kmh, (carPos) => {
      saveMgr.addCash(25);
      saveMgr.recordNearMiss();
      hud.updateOrder(state, saveMgr.data.cash);
      sound.playDeliveryChime();
      const pt = engine.projectToScreen(carPos);
      if (pt.visible) hud.spawnPopup('+$25 NEAR MISS!', pt.x, pt.y - 36, 'boost');
    });

    const inBed = cargoMgr.update(toyoyo.chassisBody, toyoyo.chassisVisual, state, dt, () => {
      state.combo = 1;
      hud.updateOrder(state, saveMgr.data.cash);
      hud.showToast('Cargo spilled out! Combo reset (-18% Intactness)');
      const pt = engine.projectToScreen(toyoyo.chassisVisual.position);
      if (pt.visible) hud.spawnPopup('CARGO SPILLED!', pt.x, pt.y - 30, 'warn');
    });

    const thermoLv = saveMgr.data.upgrades.thermo || 0;
    const heatDecay = 0.62 * Math.max(0.32, 1 - thermoLv * 0.22);
    state.temp = Math.max(30, state.temp - dt * heatDecay);

    if (state.hqCooldown > 0) state.hqCooldown -= dt;

    const hqDist = Math.hypot(toyoyo.chassisBody.position.x - PIZZA_HQ.x, toyoyo.chassisBody.position.z - PIZZA_HQ.z);
    if (hqDist < 4.5 && kmh < 22 && state.hqCooldown <= 0) {
      if (state.missionPhase === 'pickup') {
        state.hqCooldown = 4.0;
        state.missionPhase = 'deliver';
        state.deliveriesSinceHq = 0;
        saveMgr.addCash(45);
        cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps, 98);
        cityWorld.setMissionTarget('deliver', state.deliveryIdx);
        hud.updateOrder(state, saveMgr.data.cash);
        sound.playDeliveryChime();
        hud.showToast('Fresh-from-Oven Batch Loaded at PizzaCafe HQ! (+$45 Bonus • 98°C)');
        const pt = engine.projectToScreen(toyoyo.chassisVisual.position);
        if (pt.visible) hud.spawnPopup('OVEN FRESH 98°C +$45!', pt.x, pt.y - 40, 'hq');
      } else if (state.temp < 86 || inBed < cargoMgr.items.length) {
        state.hqCooldown = 4.5;
        cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps, 96);
        sound.playDeliveryChime();
        hud.showToast('PizzaCafe HQ Drive-Through: Cargo Reheated to 96°C!');
        const pt = engine.projectToScreen(toyoyo.chassisVisual.position);
        if (pt.visible) hud.spawnPopup('HQ REHEAT 96°C!', pt.x, pt.y - 36, 'hq');
      }
    }

    if (state.missionPhase === 'deliver') {
      const dest = DELIVERIES[state.deliveryIdx];
      const dist = Math.hypot(toyoyo.chassisBody.position.x - dest.x, toyoyo.chassisBody.position.z - dest.z);

      if (dist < 4.8 && kmh < 16 && inBed > 0) {
        const baseTip = (state.temp * 0.55 + state.intact * 0.72) * (inBed / cargoMgr.items.length);
        const tip = Math.round(baseTip * (1 + (state.combo - 1) * 0.25));
        saveMgr.addCash(tip);
        if (state.temp >= 70 && inBed === cargoMgr.items.length) state.combo++;
        else state.combo = 1;
        saveMgr.recordDelivery(state.combo);

        sound.playDeliveryChime();
        hud.showToast(`Delivered to ${dest.name}! +$${tip} (×${state.combo} Combo)`);
        const pt = engine.projectToScreen(toyoyo.chassisVisual.position);
        if (pt.visible) hud.spawnPopup(`+$${tip} HOT BONUS!`, pt.x, pt.y - 40);

        state.deliveryIdx = (state.deliveryIdx + 1) % DELIVERIES.length;
        state.deliveriesSinceHq++;

        if (state.deliveriesSinceHq >= 2) {
          state.missionPhase = 'pickup';
          cityWorld.setMissionTarget('pickup', state.deliveryIdx);
          hud.showToast('Return to PizzaCafe HQ (Green Pad) for Oven-Fresh Batch or press G for Garage!');
        } else {
          cityWorld.setMissionTarget('deliver', state.deliveryIdx);
          cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps, 92);
        }
        hud.updateOrder(state, saveMgr.data.cash);
      }
    }

    hud.updateTelemetry(
      toyoyo.chassisBody, state, inBed, cargoMgr.items.length,
      toyoyo.nitro, trafficMgr.cars, engine.renderer, toyoyo.turboActive
    );
  }

  if (toyoyo) {
    const kmh = toyoyo.chassisBody.velocity.length() * 3.6;
    const steerInput = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
    engine.updateCamera(toyoyo.chassisVisual, dt, toyoyo.turboActive, kmh, steerInput, toyoyo.isDrifting);
  }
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

  syncStrapPhysics();

  cityWorld = new CityWorld(world, engine.scene, assets, matRoad, matProp, sound);
  trafficMgr = new TrafficManager(world, engine.scene, assets.cityKit.scene, matProp, sound);

  let savedSpec = getVehicleSpec(saveMgr.data.equippedVehicle);
  let initialVehAssets;
  try {
    initialVehAssets = savedSpec.id === 'toyoyo'
      ? { chassis: assets.chassis, wheelL: assets.wheelL, wheelR: assets.wheelR }
      : await loadVehicleAssets(savedSpec);
  } catch (_) {
    savedSpec = getVehicleSpec('toyoyo');
    initialVehAssets = { chassis: assets.chassis, wheelL: assets.wheelL, wheelR: assets.wheelR };
  }

  toyoyo = new ToyoyoVehicle(world, engine.scene, initialVehAssets, matBed, savedSpec, saveMgr.data.upgrades);
  vfx.applySkinToVehicle(toyoyo.chassisVisual, saveMgr.data.equippedSkin || 'factory');
  hud.updateVehicleLabel(savedSpec.name);

  toyoyo.chassisBody.addEventListener('collide', (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v > 3.8) {
      engine.addShake(Math.min(0.42, v * 0.028));
      sound.playImpact(v, 'metal');
      toyoyo.emitSparks(toyoyo.chassisVisual.position, Math.min(16, Math.round(v * 1.4)));
    }
  });

  cargoMgr = new CargoManager(world, engine.scene, assets, matCargo, sound);
  cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, toyoyo.spec, saveMgr.data.upgrades.straps);
  hud.updateOrder(state, saveMgr.data.cash);

  garageModal = new GarageModal(saveMgr, {
    onToggle: (open) => {
      state.paused = open;
      if (open) {
        keys.w = keys.s = keys.a = keys.d = keys.space = keys.shift = false;
      }
    },
    onSelectVehicle: async (spec) => {
      const vehAssets = await loadVehicleAssets(spec);
      toyoyo.swapVehicle(spec, vehAssets, saveMgr.data.upgrades);
      vfx.applySkinToVehicle(toyoyo.chassisVisual, saveMgr.data.equippedSkin || 'factory');
      cargoMgr.spawn(toyoyo.chassisBody, state.cargoTier, state, spec, saveMgr.data.upgrades.straps);
      hud.updateVehicleLabel(spec.name);
      hud.updateOrder(state, saveMgr.data.cash);
      hud.showToast(`Equipped ${spec.name}!`);
    },
    onSelectSkin: (skin) => {
      vfx.applySkinToVehicle(toyoyo.chassisVisual, skin.id);
      hud.updateOrder(state, saveMgr.data.cash);
      sound.playDeliveryChime();
      hud.showToast(`Equipped Animated Skin: ${skin.name}!`);
    },
    onUpgradePurchased: (u, lv) => {
      syncStrapPhysics();
      toyoyo.applyUpgrades(saveMgr.data.upgrades);
      hud.updateOrder(state, saveMgr.data.cash);
      sound.playDeliveryChime();
      hud.showToast(`Upgraded ${u.name} to Lv.${lv}!`);
    },
  });

  bindInputs();

  btn.disabled = false;
  btn.textContent = `START SHIFT (${savedSpec.name.toUpperCase()})`;
  msg.textContent = 'Ready • v3.0 AAA PBR Architecture, 3D Trees, Flipbook Skins & Neon Rain online';

  btn.onclick = async () => {
    await sound.init();
    document.getElementById('overlay').classList.add('hidden');
    state.started = true;
    clock.start();
  };

  window.__HOTBOX_DEBUG__ = { state, saveMgr, toyoyo, chassisBody: toyoyo.chassisBody, renderer: engine.renderer, trafficMgr, garageModal, vfx };
  animate();
}

boot();
