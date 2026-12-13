const SAVE_KEY = 'hotbox_phase2_save_v1';

const DEFAULT_SAVE = {
  cash: 0,
  unlockedVehicles: ['toyoyo'],
  equippedVehicle: 'toyoyo',
  unlockedSkins: ['factory'],
  equippedSkin: 'factory',
  upgrades: {
    thermo: 0,
    turbo: 0,
    straps: 0,
    suspension: 0,
  },
  totalDeliveries: 0,
  bestCombo: 1,
  nearMisses: 0,
};

export class SaveManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades || {}) },
        unlockedVehicles: Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length
          ? parsed.unlockedVehicles
          : ['toyoyo'],
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length
          ? parsed.unlockedSkins
          : ['factory'],
      };
    } catch (_) {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (_) {}
  }

  addCash(amount) {
    this.data.cash = Math.max(0, Math.round(this.data.cash + amount));
    this.save();
  }

  spendCash(amount) {
    if (this.data.cash < amount) return false;
    this.data.cash -= amount;
    this.save();
    return true;
  }

  recordDelivery(combo) {
    this.data.totalDeliveries++;
    if (combo > this.data.bestCombo) this.data.bestCombo = combo;
    this.save();
  }

  recordNearMiss() {
    this.data.nearMisses = (this.data.nearMisses || 0) + 1;
    this.save();
  }

  resetProgress() {
    this.data = structuredClone(DEFAULT_SAVE);
    this.save();
  }
}
