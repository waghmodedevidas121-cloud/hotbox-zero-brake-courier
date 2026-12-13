import { DELIVERIES, PIZZA_HQ } from '../world/CityWorld.js';

export class HudController {
  constructor() {
    this.radarCtx = document.getElementById('radar').getContext('2d');
    this.popupLayer = document.getElementById('popup-layer');
    this.speedLines = document.getElementById('speed-lines');
    this.speedArc = document.getElementById('speed-arc-fill');
    this.distBadge = document.getElementById('order-dist');
    this.toastTimer = null;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.fps = 60;
  }

  showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  spawnPopup(text, screenX, screenY, variant = '') {
    const el = document.createElement('div');
    el.className = `float-pop ${variant}`;
    el.textContent = text;
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;
    this.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  updateVehicleLabel(vehicleName) {
    const el = document.getElementById('speed-unit');
    if (el) el.textContent = vehicleName.toUpperCase();
  }

  updateOrder(state, cash) {
    const isPickup = state.missionPhase === 'pickup';
    const d = DELIVERIES[state.deliveryIdx];

    document.getElementById('phase-label').textContent = isPickup
      ? 'HQ OVEN PICKUP'
      : 'ACTIVE DISPATCH';

    document.getElementById('order-title').textContent = isPickup
      ? 'Fresh Oven Batch Ready (+$45 Bonus)'
      : (state.cargoTier === 1 ? d.cargoLabel : 'Mixed Catering (Pizza + Sushi + Pot)');

    const destEl = document.getElementById('order-dest');
    destEl.textContent = isPickup ? `→ ${PIZZA_HQ.name} (Green Pad)` : `→ ${d.name}`;
    destEl.style.color = isPickup ? '#4ade80' : '#fbbf24';

    document.getElementById('order-progress').textContent = `Cash: $${cash} • Delivery ${state.deliveryIdx + 1}/${DELIVERIES.length}`;
    document.getElementById('combo-badge').textContent = `×${state.combo} COMBO`;
  }

  updateTelemetry(chassisBody, state, inBed, totalCargo, nitro, trafficCars, renderer, turboActive = false) {
    const kmh = Math.round(chassisBody.velocity.length() * 3.6);
    document.getElementById('speed-val').textContent = kmh;
    document.getElementById('nitro-fill').style.width = `${Math.round(nitro)}%`;

    // Forza-style SVG speedometer radial arc sweep (circumference ~201)
    if (this.speedArc) {
      const pct = Math.min(1, kmh / 185);
      this.speedArc.style.strokeDashoffset = `${201 * (1 - pct)}`;
      this.speedArc.style.stroke = turboActive ? '#38bdf8' : kmh > 110 ? '#ef4444' : '#f59e0b';
    }

    // Subtle speed-lines vignette on Turbo / high speed
    if (this.speedLines) {
      this.speedLines.style.opacity = turboActive ? '0.65' : kmh > 95 ? `${Math.min(0.45, (kmh - 95) / 140)}` : '0';
    }

    const target = state.missionPhase === 'pickup' ? PIZZA_HQ : DELIVERIES[state.deliveryIdx];
    const distM = Math.round(Math.hypot(chassisBody.position.x - target.x, chassisBody.position.z - target.z));
    if (this.distBadge) this.distBadge.textContent = `${distM}m`;

    const tRound = Math.round(state.temp);
    document.getElementById('temp-val').textContent = `${tRound}°C`;
    const tPct = Math.max(5, Math.min(100, ((state.temp - 30) / 68) * 100));
    const fill = document.getElementById('thermo-fill');
    fill.style.height = `${tPct}%`;
    fill.style.background = tRound > 65 ? 'linear-gradient(to top, #f59e0b, #ef4444)' : 'linear-gradient(to top, #3b82f6, #f59e0b)';

    const bedEl = document.getElementById('bed-count');
    bedEl.textContent = `${inBed}/${totalCargo} LOADED`;
    bedEl.classList.toggle('warn', inBed < totalCargo);

    const intactEl = document.getElementById('intact-val');
    intactEl.textContent = `${state.intact}% INTACT`;
    intactEl.classList.toggle('warn', state.intact < 70);

    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = now;
      document.getElementById('fps-badge').textContent = `${this.fps} FPS • ${renderer.info.render.calls} Calls`;
    }

    this._drawRadar(chassisBody, target, state.missionPhase === 'pickup', trafficCars);
  }

  _drawRadar(chassisBody, dest, isPickup, trafficCars) {
    const ctx = this.radarCtx;
    const W = 144;
    ctx.clearRect(0, 0, W, W);

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 4;
    for (const g of [30, 72, 114]) {
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke();
    }
    const toR = (v) => W / 2 + (v / 130) * (W - 18);

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(toR(PIZZA_HQ.x) - 4, toR(PIZZA_HQ.z) - 4, 8, 8);

    ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
    for (const c of trafficCars) {
      ctx.beginPath();
      ctx.arc(toR(c.group.position.x), toR(c.group.position.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isPickup ? '#4ade80' : '#f59e0b';
    ctx.beginPath(); ctx.arc(toR(dest.x), toR(dest.z), 5.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(toR(chassisBody.position.x), toR(chassisBody.position.z), 5, 0, Math.PI * 2); ctx.fill();
  }
}
