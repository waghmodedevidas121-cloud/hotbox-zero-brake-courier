import { VEHICLE_CATALOG, UPGRADE_CATALOG } from '../vehicle/VehicleCatalog.js';
import { SKIN_CATALOG } from '../vfx/AaaVfxEngine.js';

export class GarageModal {
  constructor(saveMgr, callbacks) {
    this.saveMgr = saveMgr;
    this.cb = callbacks;
    this.isOpen = false;
    this.activeTab = 'vehicles';

    this.overlay = document.getElementById('garage-overlay');
    this.bodyEl = document.getElementById('garage-body');
    this.cashEl = document.getElementById('garage-cash');
    this.statsEl = document.getElementById('garage-career');

    document.getElementById('garage-close').onclick = () => this.close();
    document.getElementById('tab-vehicles').onclick = () => this.setTab('vehicles');
    document.getElementById('tab-upgrades').onclick = () => this.setTab('upgrades');
    const skinTab = document.getElementById('tab-skins');
    if (skinTab) skinTab.onclick = () => this.setTab('skins');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(tab = null) {
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.render();
    if (this.cb.onToggle) this.cb.onToggle(true);
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.cb.onToggle) this.cb.onToggle(false);
  }

  setTab(tab) {
    this.activeTab = tab;
    this.render();
  }

  render() {
    const d = this.saveMgr.data;
    this.cashEl.textContent = `$${d.cash}`;
    this.statsEl.textContent = `${d.totalDeliveries} Deliveries • Best ×${d.bestCombo} Combo • ${d.nearMisses || 0} Near Misses`;
    document.getElementById('tab-vehicles').classList.toggle('active', this.activeTab === 'vehicles');
    document.getElementById('tab-upgrades').classList.toggle('active', this.activeTab === 'upgrades');
    const skinTab = document.getElementById('tab-skins');
    if (skinTab) skinTab.classList.toggle('active', this.activeTab === 'skins');

    if (this.activeTab === 'vehicles') {
      this._renderVehicles(d);
    } else if (this.activeTab === 'upgrades') {
      this._renderUpgrades(d);
    } else {
      this._renderSkins(d);
    }
  }

  _renderVehicles(d) {
    this.bodyEl.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const v of VEHICLE_CATALOG) {
      const owned = d.unlockedVehicles.includes(v.id);
      const equipped = d.equippedVehicle === v.id;
      const canBuy = d.cash >= v.price;

      const card = document.createElement('div');
      card.className = `shop-card ${equipped ? 'equipped' : ''}`;
      card.innerHTML = `
        <div class="shop-card-head">
          <div>
            <div class="shop-title">${v.name}</div>
            <div class="shop-sub">${v.tagline}</div>
          </div>
          <span class="shop-tag ${equipped ? 'tag-eq' : owned ? 'tag-own' : ''}">
            ${equipped ? 'EQUIPPED' : owned ? 'OWNED' : `$${v.price}`}
          </span>
        </div>
        <div class="stat-bars">
          ${this._statRow('SPD', v.stats.speed)}
          ${this._statRow('HND', v.stats.handling)}
          ${this._statRow('STB', v.stats.stability)}
          ${this._statRow('NOS', v.stats.nitro)}
        </div>
      `;

      const btn = document.createElement('button');
      btn.className = 'shop-btn';
      if (equipped) {
        btn.textContent = 'DRIVING NOW';
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = 'EQUIP VEHICLE';
        btn.classList.add('btn-equip');
        btn.onclick = () => this._handleEquip(v, btn);
      } else {
        btn.textContent = canBuy ? `UNLOCK FOR $${v.price}` : `NEED $${v.price - d.cash} MORE`;
        btn.disabled = !canBuy;
        btn.onclick = () => this._handleBuyVehicle(v, btn);
      }

      card.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  _statRow(label, val) {
    return `<div class="stat-row"><span>${label}</span><div class="stat-track"><div class="stat-fill" style="width:${val}%"></div></div></div>`;
  }

  async _handleBuyVehicle(v, btn) {
    if (!this.saveMgr.spendCash(v.price)) return;
    this.saveMgr.data.unlockedVehicles.push(v.id);
    this.saveMgr.save();
    await this._handleEquip(v, btn);
  }

  async _handleEquip(v, btn) {
    btn.disabled = true;
    btn.textContent = 'LOADING 3D MODEL...';
    try {
      await this.cb.onSelectVehicle(v);
      this.saveMgr.data.equippedVehicle = v.id;
      this.saveMgr.save();
      this.render();
    } catch (err) {
      btn.textContent = 'LOAD FAILED — RETRY';
      btn.disabled = false;
      console.error(err);
    }
  }

  _renderUpgrades(d) {
    this.bodyEl.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const u of UPGRADE_CATALOG) {
      const lv = d.upgrades[u.id] || 0;
      const maxed = lv >= u.maxLevel;
      const cost = maxed ? 0 : u.costs[lv];
      const canBuy = !maxed && d.cash >= cost;

      let pips = '';
      for (let i = 0; i < u.maxLevel; i++) {
        pips += `<span class="pip ${i < lv ? 'on' : ''}"></span>`;
      }

      const card = document.createElement('div');
      card.className = `shop-card ${maxed ? 'equipped' : ''}`;
      card.innerHTML = `
        <div class="shop-card-head">
          <div>
            <div class="shop-title">${u.name}</div>
            <div class="shop-sub">${u.desc}</div>
          </div>
          <div class="pips">${pips}</div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.className = 'shop-btn';
      if (maxed) {
        btn.textContent = 'MAX LEVEL';
        btn.disabled = true;
      } else {
        btn.textContent = canBuy ? `UPGRADE LV.${lv + 1} ($${cost})` : `NEED $${cost - d.cash} MORE`;
        btn.disabled = !canBuy;
        btn.onclick = () => {
          if (!this.saveMgr.spendCash(cost)) return;
          this.saveMgr.data.upgrades[u.id] = lv + 1;
          this.saveMgr.save();
          if (this.cb.onUpgradePurchased) this.cb.onUpgradePurchased(u, lv + 1);
          this.render();
        };
      }

      card.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  _renderSkins(d) {
    this.bodyEl.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    const unlocked = d.unlockedSkins || ['factory'];
    const activeId = d.equippedSkin || 'factory';

    for (const s of SKIN_CATALOG) {
      const owned = unlocked.includes(s.id);
      const equipped = activeId === s.id;
      const canBuy = d.cash >= s.price;

      const card = document.createElement('div');
      card.className = `shop-card ${equipped ? 'equipped' : ''}`;
      card.innerHTML = `
        <div class="shop-card-head">
          <div>
            <div class="shop-title">${s.name}</div>
            <div class="shop-sub">${s.desc}</div>
          </div>
          <span class="shop-tag ${equipped ? 'tag-eq' : owned ? 'tag-own' : ''}">
            ${equipped ? 'ACTIVE' : owned ? 'OWNED' : `$${s.price}`}
          </span>
        </div>
      `;

      const btn = document.createElement('button');
      btn.className = 'shop-btn';
      if (equipped) {
        btn.textContent = 'EQUIPPED';
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = 'EQUIP ANIMATED SKIN';
        btn.classList.add('btn-equip');
        btn.onclick = () => {
          this.saveMgr.data.equippedSkin = s.id;
          this.saveMgr.save();
          if (this.cb.onSelectSkin) this.cb.onSelectSkin(s);
          this.render();
        };
      } else {
        btn.textContent = canBuy ? `UNLOCK SKIN ($${s.price})` : `NEED $${s.price - d.cash} MORE`;
        btn.disabled = !canBuy;
        btn.onclick = () => {
          if (!this.saveMgr.spendCash(s.price)) return;
          this.saveMgr.data.unlockedSkins.push(s.id);
          this.saveMgr.data.equippedSkin = s.id;
          this.saveMgr.save();
          if (this.cb.onSelectSkin) this.cb.onSelectSkin(s);
          this.render();
        };
      }

      card.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }
}
