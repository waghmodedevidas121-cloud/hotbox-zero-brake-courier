export class SoundEngine {
  constructor() {
    this.ready = false;
    this.muted = false;
    this.lastImpact = 0;
  }

  async init() {
    if (this.ready || typeof Tone === 'undefined') return;
    await Tone.start();
    this.master = new Tone.Gain(0.45).toDestination();

    this.engineFilter = new Tone.Filter(260, 'lowpass').connect(this.master);
    this.engineGain = new Tone.Gain(0.18).connect(this.engineFilter);
    this.engineOsc = new Tone.Oscillator(52, 'sawtooth').connect(this.engineGain).start();
    this.engineSub = new Tone.Oscillator(26, 'triangle').connect(this.engineGain).start();

    this.thudSynth = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 3 }).connect(this.master);
    this.metalSynth = new Tone.MetalSynth({ frequency: 280, envelope: { attack: 0.002, decay: 0.18, release: 0.1 }, harmonicity: 3.1, modulationIndex: 18, resonance: 1400 }).connect(this.master);
    this.chimeSynth = new Tone.PolySynth(Tone.Synth).connect(this.master);
    this.ready = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.45;
    return this.muted;
  }

  updateEngine(speed, gasPressed) {
    if (!this.ready || this.muted) return;
    const rpm = 48 + speed * 4.5 + (gasPressed ? 18 : 0);
    this.engineOsc.frequency.rampTo(rpm, 0.08);
    this.engineSub.frequency.rampTo(rpm * 0.5, 0.08);
    this.engineFilter.frequency.rampTo(220 + speed * 38, 0.1);
  }

  playImpact(velocity, type = 'box') {
    if (!this.ready || this.muted) return;
    const now = performance.now();
    if (now - this.lastImpact < 120) return;
    this.lastImpact = now;
    const vol = Math.min(1, velocity / 14);
    if (type === 'metal') {
      this.metalSynth.volume.value = -16 + vol * 10;
      this.metalSynth.triggerAttackRelease('16n');
    } else {
      this.thudSynth.volume.value = -14 + vol * 10;
      this.thudSynth.triggerAttackRelease(70 + vol * 40, '16n');
    }
  }

  playDeliveryChime() {
    if (!this.ready || this.muted) return;
    this.chimeSynth.triggerAttackRelease(['C5', 'E5', 'G5', 'C6'], '8n');
  }
}
