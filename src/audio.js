// Tiny WebAudio synth: sound effects + a looping cheerful tune. No audio files needed.
class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('paintcat.muted') === '1';
    this.musicOn = false;
  }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.9; this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.32; this.musicBus.connect(this.master);
    // noise buffer
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('paintcat.muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  // --- building blocks -------------------------------------------------
  tone({ type = 'sine', f = 440, f2 = null, t = 0, dur = 0.15, vol = 0.3, attack = 0.005, bus = this.sfxBus, vibrato = 0, filter = null }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + t;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    if (vibrato) {
      const lfo = this.ctx.createOscillator(); const lg = this.ctx.createGain();
      lfo.frequency.value = 7; lg.gain.value = vibrato;
      lfo.connect(lg).connect(o.frequency); lfo.start(now); lfo.stop(now + dur + 0.05);
    }
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    let node = o.connect(g);
    if (filter) {
      const bq = this.ctx.createBiquadFilter();
      bq.type = filter.type || 'lowpass'; bq.frequency.setValueAtTime(filter.f, now);
      if (filter.f2) bq.frequency.exponentialRampToValueAtTime(filter.f2, now + dur);
      bq.Q.value = filter.q || 1;
      node = g.connect(bq);
      bq.connect(bus);
    } else g.connect(bus);
    o.start(now); o.stop(now + dur + 0.02);
  }

  noiseBurst({ t = 0, dur = 0.2, vol = 0.3, f = 2000, f2 = 400, type = 'bandpass', q = 1, bus = this.sfxBus }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + t;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const bq = this.ctx.createBiquadFilter(); bq.type = type; bq.Q.value = q;
    bq.frequency.setValueAtTime(f, now); bq.frequency.exponentialRampToValueAtTime(f2, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    s.connect(bq).connect(g).connect(bus);
    s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.02);
  }

  // --- sound effects ---------------------------------------------------
  play(name, arg = 0) {
    if (!this.ctx) return;
    const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568];
    switch (name) {
      case 'start':
        this.noiseBurst({ dur: 0.12, vol: 0.12, f: 900, f2: 3000 });
        this.tone({ type: 'triangle', f: 330, f2: 660, dur: 0.12, vol: 0.15 });
        break;
      case 'turn':
        this.tone({ type: 'triangle', f: 700, dur: 0.05, vol: 0.06 });
        break;
      case 'capture': {
        // arg: share of the field captured (0..1)
        const notes = Math.min(P.length, 3 + Math.round(arg * 30));
        this.noiseBurst({ dur: 0.35, vol: 0.25, f: 600, f2: 150, type: 'lowpass' });
        for (let i = 0; i < notes; i++)
          this.tone({ type: 'triangle', f: P[i], t: 0.04 + i * 0.055, dur: 0.25, vol: 0.18 });
        this.tone({ type: 'sine', f: P[notes - 1] * 2, t: 0.04 + notes * 0.055, dur: 0.5, vol: 0.08 });
        break;
      }
      case 'squash':
        this.tone({ type: 'square', f: 1200, f2: 2400, dur: 0.12, vol: 0.12, filter: { f: 3000 } });
        this.tone({ type: 'square', f: 1600, f2: 3000, t: 0.1, dur: 0.1, vol: 0.1, filter: { f: 3000 } });
        this.noiseBurst({ t: 0.15, dur: 0.25, vol: 0.35, f: 400, f2: 80, type: 'lowpass' });
        break;
      case 'die':
        // a sad "meow": sawtooth through a sweeping filter
        this.tone({ type: 'sawtooth', f: 620, f2: 300, dur: 0.6, vol: 0.22, vibrato: 12, attack: 0.04, filter: { type: 'bandpass', f: 2200, f2: 600, q: 4 } });
        this.noiseBurst({ dur: 0.4, vol: 0.3, f: 300, f2: 60, type: 'lowpass' });
        break;
      case 'oneup': {
        const seq = [659, 784, 1319, 1047, 1175, 1568];
        seq.forEach((f, i) => this.tone({ type: 'square', f, t: i * 0.07, dur: i === seq.length - 1 ? 0.35 : 0.09, vol: 0.09, filter: { f: 4500 } }));
        break;
      }
      case 'pickup':
        this.tone({ type: 'square', f: 988, dur: 0.08, vol: 0.1, filter: { f: 4000 } });
        this.tone({ type: 'square', f: 1319, t: 0.08, dur: 0.2, vol: 0.1, filter: { f: 4000 } });
        break;
      case 'shield':
        this.tone({ type: 'sine', f: 400, f2: 1200, dur: 0.3, vol: 0.2 });
        this.noiseBurst({ dur: 0.3, vol: 0.15, f: 4000, f2: 1000 });
        break;
      case 'freeze':
        for (let i = 0; i < 6; i++) this.tone({ type: 'sine', f: 2000 + i * 300, t: i * 0.04, dur: 0.2, vol: 0.06 });
        break;
      case 'tick':
        this.tone({ type: 'square', f: 880, dur: 0.07, vol: 0.08, filter: { f: 2500 } });
        break;
      case 'go':
        this.tone({ type: 'square', f: 1760, dur: 0.25, vol: 0.1, filter: { f: 4000 } });
        break;
      case 'levelclear': {
        const seq = [523, 659, 784, 1047, 784, 1047, 1319];
        seq.forEach((f, i) => this.tone({ type: 'triangle', f, t: i * 0.11, dur: i === seq.length - 1 ? 0.8 : 0.18, vol: 0.2 }));
        seq.forEach((f, i) => this.tone({ type: 'square', f: f / 2, t: i * 0.11, dur: 0.15, vol: 0.05, filter: { f: 1500 } }));
        break;
      }
      case 'gameover': {
        const seq = [392, 370, 349, 262];
        seq.forEach((f, i) => this.tone({ type: 'triangle', f, f2: i === 3 ? 200 : null, t: i * 0.3, dur: i === 3 ? 1 : 0.28, vol: 0.2, vibrato: i === 3 ? 6 : 0 }));
        break;
      }
      case 'bossWarn':
        // rising engine whine (vacuum) or a nasty little "hehehe" (rat)
        if (arg === 0) this.tone({ type: 'sawtooth', f: 160, f2: 700, dur: 1.0, vol: 0.16, vibrato: 25, filter: { f: 900, f2: 3000, q: 3 } });
        else for (let i = 0; i < 4; i++) this.tone({ type: 'square', f: 520 - i * 30, f2: 440 - i * 30, t: i * 0.16, dur: 0.12, vol: 0.09, filter: { f: 2200 } });
        break;
      case 'bossCharge':
        this.noiseBurst({ dur: 0.7, vol: 0.4, f: 1500, f2: 200, type: 'lowpass' });
        this.tone({ type: 'sawtooth', f: 140, f2: 55, dur: 0.6, vol: 0.2, filter: { f: 600 } });
        break;
      case 'jump':
        this.tone({ type: 'square', f: 220, f2: 880, dur: 0.3, vol: 0.12, filter: { f: 2000 } });
        break;
      case 'boom':
        this.tone({ type: 'sine', f: 140, f2: 38, dur: 0.6, vol: 0.6 });
        this.noiseBurst({ dur: 0.5, vol: 0.45, f: 900, f2: 60, type: 'lowpass' });
        break;
      case 'roar':
        this.tone({ type: 'sawtooth', f: 110, f2: 55, dur: 1.4, vol: 0.28, vibrato: 9, attack: 0.08, filter: { type: 'lowpass', f: 1400, f2: 300, q: 2 } });
        this.noiseBurst({ dur: 1.1, vol: 0.25, f: 800, f2: 120, type: 'bandpass', q: 0.8 });
        break;
      case 'pop':
        this.tone({ type: 'sine', f: 500, f2: 1300, dur: 0.1, vol: 0.18 });
        this.tone({ type: 'sine', f: 600, f2: 1500, t: 0.12, dur: 0.1, vol: 0.15 });
        break;
      case 'sting':
        for (let i = 0; i < 3; i++) this.tone({ type: 'square', f: 900 - i * 80, f2: 300, t: i * 0.05, dur: 0.12, vol: 0.09, filter: { f: 2600 } });
        break;
      case 'buzz':
        this.tone({ type: 'sawtooth', f: 180, f2: 220, dur: 0.8, vol: 0.12, vibrato: 30, filter: { type: 'bandpass', f: 900, q: 2 } });
        break;
      case 'growl':
        this.tone({ type: 'sawtooth', f: 70, f2: 90, dur: 1.1, vol: 0.2, vibrato: 12, attack: 0.1, filter: { type: 'lowpass', f: 500, q: 4 } });
        break;
      case 'bark':
        for (let i = 0; i < 2; i++) {
          this.tone({ type: 'square', f: 420, f2: 160, t: i * 0.16, dur: 0.12, vol: 0.2, filter: { type: 'lowpass', f: 1600, q: 3 } });
          this.noiseBurst({ t: i * 0.16, dur: 0.1, vol: 0.25, f: 1800, f2: 400, type: 'bandpass' });
        }
        break;
      case 'howl':
        this.tone({ type: 'triangle', f: 380, f2: 640, dur: 0.9, vol: 0.18, vibrato: 14, attack: 0.15, filter: { f: 2000 } });
        break;
      case 'squeak':
        for (let i = 0; i < 3; i++) this.tone({ type: 'square', f: 1500 + i * 200, f2: 2300 + i * 200, t: i * 0.1, dur: 0.08, vol: 0.08, filter: { f: 3500 } });
        break;
      case 'bossDefeat':
        for (let i = 0; i < 5; i++) this.noiseBurst({ t: i * 0.18, dur: 0.3, vol: 0.35, f: 1200, f2: 100, type: 'lowpass' });
        this.tone({ type: 'sawtooth', f: 300, f2: 40, dur: 1.2, vol: 0.2, vibrato: 15, filter: { f: 1500, f2: 200 } });
        break;
      case 'blip':
        this.tone({ type: 'triangle', f: 880, dur: 0.06, vol: 0.1 });
        break;
    }
  }

  // --- music -----------------------------------------------------------
  // A bouncy loop: I–vi–IV–V in C, bass + plucky melody + soft hats.
  startMusic(intensity = 0, boss = false) {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.intensity = intensity;
    this.boss = boss;
    this.bpm = boss ? 140 : 112 + Math.min(24, intensity * 4);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
  }

  schedule() {
    const spb = 60 / this.bpm / 2; // eighth notes
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime - this.ctx.currentTime, spb);
      this.nextTime += spb;
      this.step = (this.step + 1) % 64;
    }
  }

  playStep(s, t, spb) {
    const bus = this.musicBus;
    const chords = this.boss ? [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
      [164.81, 207.65, 246.94], // E
    ] : [
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
    ];
    const bar = Math.floor(s / 8) % 4;
    const ch = chords[bar];
    const beat = s % 8;
    // bass: root on 1 and 5th on the "and" of 3
    if (beat === 0 || beat === 3 || beat === 4 || beat === 6)
      this.tone({ type: 'triangle', f: (beat === 6 ? ch[2] : ch[0]) / 2, t, dur: spb * 1.6, vol: 0.5, bus });
    // hats
    if (beat % 2 === 1) this.noiseBurst({ t, dur: 0.05, vol: 0.08, f: 8000, f2: 6000, type: 'highpass', bus });
    if (beat === 2 || beat === 6) this.noiseBurst({ t, dur: 0.12, vol: 0.12, f: 1500, f2: 400, bus });
    // melody: pentatonic pattern derived from the step, so it is repeatable
    const pent = this.boss ? [440, 523.25, 587.33, 659.25, 783.99, 880] : [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    // boss: driving kick on every beat
    if (this.boss && beat % 2 === 0) this.tone({ type: 'sine', f: 120, f2: 45, t, dur: 0.18, vol: 0.5, bus });
    const pattern = [0, -1, 2, 3, -1, 2, 1, -1, 4, -1, 3, 2, -1, 1, 0, -1,
                     2, -1, 3, 4, -1, 5, 4, -1, 3, -1, 2, 1, -1, 2, -1, -1];
    const n = pattern[s % 32];
    const phrase2 = s >= 32;
    if (n >= 0) {
      const f = pent[(n + (phrase2 ? 1 : 0)) % pent.length] * (bar === 1 && !this.boss ? 0.84 : 1);
      this.tone({ type: 'square', f, t, dur: spb * 0.9, vol: 0.12, bus, filter: { f: 2400 } });
    }
    // chord stabs on off-beats
    if (beat === 1 || beat === 5) ch.forEach((f) => this.tone({ type: 'sine', f: f * 2, t, dur: spb * 0.6, vol: 0.05, bus }));
  }
}

export const audio = new Audio();

// iOS only lets audio start inside a touch: resume the context on every touch end.
if (typeof document !== 'undefined') {
  document.addEventListener('touchend', () => { if (audio.ctx && audio.ctx.state !== 'running') audio.ctx.resume(); }, { passive: true });
}
