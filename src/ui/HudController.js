import { DELIVERIES } from '../world/CityWorld.js';

export class HudController {
  constructor() {
    this.radarCtx = document.getElementById('radar').getContext('2d');
    this.popupLayer = document.getElementById('popup-layer');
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
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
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

  updateOrder(state) {
    const d = DELIVERIES[state.deliveryIdx];
    document.getElementById('order-title').textContent = state.cargoTier === 1 ? d.cargoLabel : 'Mixed Catering (Pizza + Sushi + Pot)';
    document.getElementById('order-dest').textContent = `→ ${d.name}`;
    document.getElementById('order-progress').textContent = `Delivery ${state.deliveryIdx + 1} of ${DELIVERIES.length} • Earned: $${state.earned}`;
    document.getElementById('combo-badge').textContent = `×${state.combo} COMBO`;
  }

  updateTelemetry(chassisBody, state, inBed, totalCargo, nitro, trafficCars, renderer) {
    const kmh = Math.round(chassisBody.velocity.length() * 3.6);
    document.getElementById('speed-val').textContent = kmh;
    document.getElementById('nitro-fill').style.width = `${Math.round(nitro)}%`;

    const tRound = Math.round(state.temp);
    document.getElementById('temp-val').textContent = `${tRound}°C`;
    const tPct = Math.max(5, Math.min(100, ((state.temp - 30) / 65) * 100));
    const fill = document.getElementById('thermo-fill');
    fill.style.height = `${tPct}%`;
    fill.style.background = tRound > 65 ? 'linear-gradient(to top, #f59e0b, #ef4444)' : 'linear-gradient(to top, #3b82f6, #f59e0b)';

    const bedEl = document.getElementById('bed-count');
    bedEl.textContent = `${inBed}/${totalCargo} IN BED`;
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

    this._drawRadar(chassisBody, DELIVERIES[state.deliveryIdx], trafficCars);
  }

  _drawRadar(chassisBody, dest, trafficCars) {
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

    ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
    for (const c of trafficCars) {
      ctx.beginPath();
      ctx.arc(toR(c.group.position.x), toR(c.group.position.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(toR(dest.x), toR(dest.z), 5.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(toR(chassisBody.position.x), toR(chassisBody.position.z), 5, 0, Math.PI * 2); ctx.fill();
  }
}
