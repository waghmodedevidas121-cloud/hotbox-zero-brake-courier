export class SoundEngine {
  constructor() {
    this.ready = false;
    this.muted = false;
    this.lastImpact = 0;
    this.lastHorn = 0;
  }

  async init() {
    if (this.ready || typeof Tone === 'undefined') return;
    await Tone.start();
    this.master = new Tone.Gain(0.45).toDestination();

    this.engineFilter = new Tone.Filter(260, 'lowpass').connect(this.master);
    this.engineGain = new Tone.Gain(0.16).connect(this.engineFilter);
    this.engineOsc = new Tone.Oscillator(52, 'sawtooth').connect(this.engineGain).start();
    this.engineSub = new Tone.Oscillator(26, 'triangle').connect(this.engineGain).start();

    this.turboFilter = new Tone.Filter(900, 'bandpass').connect(this.master);
    this.turboGain = new Tone.Gain(0).connect(this.turboFilter);
    this.turboNoise = new Tone.Noise('pink').connect(this.turboGain).start();

    this.screechFilter = new Tone.Filter(1450, 'bandpass').connect(this.master);
    this.screechFilter.Q.value = 6;
    this.screechGain = new Tone.Gain(0).connect(this.screechFilter);
    this.screechNoise = new Tone.Noise('white').connect(this.screechGain).start();

    this.thudSynth = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 3 }).connect(this.master);
    this.metalSynth = new Tone.MetalSynth({
      frequency: 280, envelope: { attack: 0.002, decay: 0.18, release: 0.1 },
      harmonicity: 3.1, modulationIndex: 18, resonance: 1400,
    }).connect(this.master);
    this.chimeSynth = new Tone.PolySynth(Tone.Synth).connect(this.master);
    this.hornSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.01, decay: 0.08, sustain: 0.6, release: 0.08 },
    }).connect(new Tone.Filter(950, 'lowpass').connect(this.master));
    this.hornSynth.volume.value = -12;

    this.ready = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.45;
    return this.muted;
  }

  updateVehicleAudio(speed, gasPressed, turboActive, drifting) {
    if (!this.ready || this.muted) return;
    const rpm = 48 + speed * 4.6 + (gasPressed ? 18 : 0) + (turboActive ? 34 : 0);
    this.engineOsc.frequency.rampTo(rpm, 0.08);
    this.engineSub.frequency.rampTo(rpm * 0.5, 0.08);
    this.engineFilter.frequency.rampTo(220 + speed * 42 + (turboActive ? 320 : 0), 0.1);

    this.turboGain.gain.rampTo(turboActive ? 0.18 : 0, 0.08);
    this.screechGain.gain.rampTo(drifting ? 0.09 : 0, 0.06);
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
      this.thudSynth.triggerAttackRelease(68 + vol * 42, '16n');
    }
  }

  playHorn() {
    if (!this.ready || this.muted) return;
    const now = performance.now();
    if (now - this.lastHorn < 1800) return;
    this.lastHorn = now;
    this.hornSynth.triggerAttackRelease(['F4', 'A4'], '8n');
  }

  playDeliveryChime() {
    if (!this.ready || this.muted) return;
    this.chimeSynth.triggerAttackRelease(['C5', 'E5', 'G5', 'C6'], '8n');
  }
}
