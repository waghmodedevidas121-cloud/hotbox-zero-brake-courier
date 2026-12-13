import { DELIVERIES } from '../world/CityWorld.js';

export class HudController {
  constructor() {
    this.radarCtx = document.getElementById('radar').getContext('2d');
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

  updateOrder(state) {
    const d = DELIVERIES[state.deliveryIdx];
    document.getElementById('order-title').textContent = state.cargoTier === 1 ? d.cargoLabel : 'Mixed Catering (Pizza + Sushi + Pot)';
    document.getElementById('order-dest').textContent = `→ ${d.name}`;
    document.getElementById('order-progress').textContent = `Delivery ${state.deliveryIdx + 1} of ${DELIVERIES.length} • Earned: $${state.earned}`;
  }

  updateTelemetry(chassisBody, state, inBed, totalCargo, renderer) {
    const kmh = Math.round(chassisBody.velocity.length() * 3.6);
    document.getElementById('speed-val').textContent = kmh;

    const tRound = Math.round(state.temp);
    document.getElementById('temp-val').textContent = `${tRound}°C`;
    const tPct = Math.max(5, Math.min(100, ((state.temp - 30) / 65) * 100));
    const fill = document.getElementById('thermo-fill');
    fill.style.height = `${tPct}%`;
    fill.style.background = tRound > 65 ? 'linear-gradient(to top, #f59e0b, #ef4444)' : 'linear-gradient(to top, #3b82f6, #f59e0b)';

    document.getElementById('bed-count').textContent = `${inBed}/${totalCargo} IN BED`;
    document.getElementById('intact-val').textContent = `${state.intact}% INTACT`;

    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = now;
      document.getElementById('fps-badge').textContent = `${this.fps} FPS • ${renderer.info.render.calls} Calls`;
    }

    this._drawRadar(chassisBody, DELIVERIES[state.deliveryIdx]);
  }

  _drawRadar(chassisBody, dest) {
    const ctx = this.radarCtx;
    const W = 136;
    ctx.clearRect(0, 0, W, W);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 4;
    for (const g of [28, 68, 108]) {
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke();
    }
    const toR = (v) => W / 2 + (v / 120) * (W - 20);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(toR(dest.x), toR(dest.z), 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(toR(chassisBody.position.x), toR(chassisBody.position.z), 5, 0, Math.PI * 2); ctx.fill();
  }
}
