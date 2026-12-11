/**
 * Soft traditional Vietnamese nocturnal looping soundtrack (Sông Hoa)
 * Synthesized purely via Web Audio API with zero external assets:
 *  - Đàn Tranh (16-string Vietnamese silk zither): flowing pentatonic arpeggios & glissandos
 *  - Sáo Trúc (Vietnamese bamboo flute): breathy lyrical river melody with gentle vibrato & pitch bends (nhấn)
 *  - Đàn Bầu (Vietnamese monochord bass): warm resonant grounding notes with soft glide
 *
 * Key: D Vietnamese Pentatonic (D, F, G, A, C) at a tranquil 50 BPM (1.2s/beat, 32-beat = 38.4s seamless loop)
 */

const NOTE = {
  D2: 73.42,
  F2: 87.31,
  G2: 98.00,
  A2: 110.00,
  C3: 130.81,
  D3: 146.83,
  F3: 174.61,
  G3: 196.00,
  A3: 220.00,
  C4: 261.63,
  D4: 293.66,
  F4: 349.23,
  G4: 392.00,
  A4: 440.00,
  C5: 523.25,
  D5: 587.33,
  F5: 698.46,
  G5: 783.99,
  A5: 880.00
};

const BEAT_SEC = 1.15; // tranquil river tempo (~52 BPM)
const LOOP_BEATS = 32; // 36.8s seamless cycle

// Flowing Đàn Tranh (zither) gentle plucked accompaniment [beat, freq, velocity, bendFrom?]
const ZITHER_SCORE = [
  // Phrase 1: Dm9 river drift (beats 0..8)
  [0.0, NOTE.D4, 0.72],
  [0.5, NOTE.A4, 0.52],
  [1.0, NOTE.D5, 0.62],
  [2.0, NOTE.C5, 0.56],
  [2.5, NOTE.A4, 0.48],
  [3.5, NOTE.G4, 0.55, NOTE.F4],
  [4.0, NOTE.F4, 0.68],
  [4.5, NOTE.A4, 0.5],
  [5.5, NOTE.C5, 0.58],
  [6.5, NOTE.A4, 0.52],
  [7.0, NOTE.G4, 0.5],

  // Phrase 2: Fmaj / C luminous reflection (beats 8..16)
  [8.0, NOTE.F4, 0.7],
  [8.5, NOTE.C5, 0.55],
  [9.0, NOTE.F5, 0.58],
  [10.0, NOTE.D5, 0.54],
  [11.0, NOTE.C5, 0.6],
  [12.0, NOTE.G4, 0.66],
  [12.5, NOTE.C5, 0.52],
  [13.5, NOTE.D5, 0.58, NOTE.C5],
  [14.5, NOTE.C5, 0.48],
  [15.0, NOTE.A4, 0.55],

  // Phrase 3: Gm7 / Am nocturnal longing (beats 16..24)
  [16.0, NOTE.G4, 0.72],
  [16.5, NOTE.D5, 0.55],
  [17.5, NOTE.F5, 0.52],
  [18.5, NOTE.D5, 0.54],
  [19.5, NOTE.C5, 0.5],
  [20.0, NOTE.A4, 0.68],
  [20.5, NOTE.C5, 0.52],
  [21.5, NOTE.D5, 0.6],
  [22.5, NOTE.A4, 0.5],
  [23.0, NOTE.G4, 0.52],

  // Phrase 4: Gentle descent home to Dm (beats 24..32)
  [24.0, NOTE.F4, 0.68],
  [24.5, NOTE.A4, 0.52],
  [25.5, NOTE.C5, 0.56],
  [26.5, NOTE.A4, 0.5],
  [27.5, NOTE.G4, 0.54, NOTE.A4],
  [28.0, NOTE.D4, 0.75],
  [28.5, NOTE.A4, 0.5],
  [29.5, NOTE.D5, 0.56],
  [30.5, NOTE.A4, 0.44]
];

// Delicate Đàn Tranh silk glissando sweeps at quiet phrase transitions [beat, ascendingNotes]
const GLISSANDO_EVENTS = [
  [7.4, [NOTE.D4, NOTE.F4, NOTE.G4, NOTE.A4, NOTE.C5]],
  [23.4, [NOTE.A4, NOTE.G4, NOTE.F4, NOTE.D4]],
  [31.2, [NOTE.D4, NOTE.A4, NOTE.D5, NOTE.F5]]
];

// Lyrical Sáo Trúc (Vietnamese bamboo flute) melody [beat, durationBeats, freq, velocity, bendFrom?]
const FLUTE_SCORE = [
  // Opening serene call
  [1.0, 2.6, NOTE.A4, 0.65, NOTE.G4],
  [3.8, 1.8, NOTE.C5, 0.6],
  [5.8, 2.0, NOTE.A4, 0.55],

  // Rising moonlit answer
  [9.0, 2.4, NOTE.D5, 0.68, NOTE.C5],
  [11.6, 1.6, NOTE.F5, 0.62],
  [13.4, 2.2, NOTE.D5, 0.58],

  // Gentle pause, then warm nostalgic sigh
  [17.2, 2.2, NOTE.C5, 0.62, NOTE.A4],
  [19.6, 1.8, NOTE.G4, 0.58],
  [21.6, 2.2, NOTE.A4, 0.64, NOTE.G4],

  // Resolution resting on D5 -> A4 -> D4
  [25.2, 2.0, NOTE.G4, 0.56, NOTE.F4],
  [27.4, 1.5, NOTE.F4, 0.54],
  [29.0, 2.8, NOTE.D4, 0.62, NOTE.F4]
];

// Warm Đàn Bầu / low monochord bass notes [beat, durationBeats, freq, bendFrom?]
const BASS_SCORE = [
  [0.0, 4.0, NOTE.D2],
  [4.0, 4.0, NOTE.F2],
  [8.0, 4.0, NOTE.F2],
  [12.0, 4.0, NOTE.C3, NOTE.A2],
  [16.0, 4.0, NOTE.G2],
  [20.0, 4.0, NOTE.A2],
  [24.0, 4.0, NOTE.F2, NOTE.G2],
  [28.0, 4.0, NOTE.D2]
];

export class VietnameseMusicLoop {
  constructor(ctx, destination, echoSend) {
    this.ctx = ctx;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0;

    // Warm tonal shaping so the music sits velvety and soft behind water & frog sounds
    this.warmFilter = ctx.createBiquadFilter();
    this.warmFilter.type = 'lowpass';
    this.warmFilter.frequency.value = 3200;

    this.musicGain.connect(this.warmFilter);
    this.warmFilter.connect(destination);
    if (echoSend) {
      this.echoBus = ctx.createGain();
      this.echoBus.gain.value = 0.52;
      this.warmFilter.connect(this.echoBus);
      this.echoBus.connect(echoSend);
    }

    this.breathBuffer = this._createBreathNoiseBuffer();
    this.enabled = true;
    this.running = false;
    this.loopBeat = 0;
    this.nextBeatTime = 0;
    this.timerId = null;
  }

  _createBreathNoiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.loopBeat = 0;
    this.nextBeatTime = this.ctx.currentTime + 0.35;

    if (this.enabled) {
      this.musicGain.gain.setTargetAtTime(0.62, this.ctx.currentTime, 1.4);
    }

    // Lookahead scheduler (every 120ms, schedules 0.45s ahead for rock-solid musical timing)
    this.timerId = setInterval(() => this._schedulerTick(), 120);
  }

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(on ? 0.62 : 0.0, this.ctx.currentTime, 0.6);
  }

  _schedulerTick() {
    if (!this.running || !this.enabled || this.ctx.state !== 'running') return;

    const horizon = this.ctx.currentTime + 0.45;
    const stepBeats = 0.25; // 16th-note resolution for smooth expressive phrasing
    const stepSec = stepBeats * BEAT_SEC;

    while (this.nextBeatTime < horizon) {
      this._scheduleBeat(this.loopBeat, this.nextBeatTime);
      this.loopBeat = (this.loopBeat + stepBeats) % LOOP_BEATS;
      this.nextBeatTime += stepSec;
    }
  }

  _scheduleBeat(beat, time) {
    const eps = 0.01;

    // 1. Đàn Tranh (Vietnamese silk zither)
    for (const [b, freq, vel, bendFrom] of ZITHER_SCORE) {
      if (Math.abs(b - beat) < eps) {
        this._playDanTranh(time, freq, vel, bendFrom);
      }
    }

    // 2. Delicate Đàn Tranh glissando sweeps
    for (const [b, notes] of GLISSANDO_EVENTS) {
      if (Math.abs(b - beat) < eps) {
        notes.forEach((f, idx) => {
          this._playDanTranh(time + idx * 0.065, f, 0.34, null, 2.2);
        });
      }
    }

    // 3. Sáo Trúc (Vietnamese bamboo flute)
    for (const [b, durBeats, freq, vel, bendFrom] of FLUTE_SCORE) {
      if (Math.abs(b - beat) < eps) {
        this._playSaoTruc(time, durBeats * BEAT_SEC, freq, vel, bendFrom);
      }
    }

    // 4. Đàn Bầu / warm low silk bass
    for (const [b, durBeats, freq, bendFrom] of BASS_SCORE) {
      if (Math.abs(b - beat) < eps) {
        this._playDanBauBass(time, durBeats * BEAT_SEC, freq, bendFrom);
      }
    }
  }

  _playDanTranh(time, freq, vel = 0.6, bendFrom = null, decay = 2.6) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const osc3 = this.ctx.createOscillator();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc3.type = 'sine';

    if (bendFrom) {
      osc1.frequency.setValueAtTime(bendFrom, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.14);
      osc2.frequency.setValueAtTime(bendFrom * 2, time);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.14);
      osc3.frequency.setValueAtTime(bendFrom * 3, time);
      osc3.frequency.exponentialRampToValueAtTime(freq * 3, time + 0.14);
    } else {
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2, time);
      osc3.frequency.setValueAtTime(freq * 3, time);
    }

    // Subtle plucked zither harmonic decay (overtones fade faster than fundamental)
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const g3 = this.ctx.createGain();
    const out = this.ctx.createGain();

    const amp = vel * 0.13;
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(amp, time + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0005, time + decay);

    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(amp * 0.38, time + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0004, time + decay * 0.55);

    g3.gain.setValueAtTime(0.0001, time);
    g3.gain.linearRampToValueAtTime(amp * 0.16, time + 0.006);
    g3.gain.exponentialRampToValueAtTime(0.0003, time + decay * 0.32);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, time);
    lp.frequency.exponentialRampToValueAtTime(950, time + decay);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(lp);
    g2.connect(lp);
    g3.connect(lp);
    lp.connect(out);
    out.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(time + decay + 0.05);
    osc2.stop(time + decay + 0.05);
    osc3.stop(time + decay + 0.05);
  }

  _playSaoTruc(time, duration, freq, vel = 0.6, bendFrom = null) {
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    osc.type = 'sine';
    harm.type = 'triangle';

    // Expressive Vietnamese grace-note pitch glide (nhấn)
    if (bendFrom) {
      osc.frequency.setValueAtTime(bendFrom, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.24);
      harm.frequency.setValueAtTime(bendFrom * 2, time);
      harm.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.24);
    } else {
      osc.frequency.setValueAtTime(freq, time);
      harm.frequency.setValueAtTime(freq * 2, time);
    }

    // Organic gentle bamboo-flute vibrato (swells smoothly after initial attack)
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.frequency.value = 4.6;
    vibGain.gain.setValueAtTime(0.0, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.011, time + 0.55);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.14;

    // Soft airy bamboo breath whisper
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.breathBuffer;
    breath.loop = true;
    const breathFilter = this.ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.value = freq * 2.6;
    breathFilter.Q.value = 3.5;
    const breathGain = this.ctx.createGain();
    breathGain.gain.value = 0.016 * vel;

    const env = this.ctx.createGain();
    const peak = vel * 0.095;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.34);
    env.gain.setValueAtTime(peak * 0.9, time + Math.max(0.45, duration - 0.55));
    env.gain.exponentialRampToValueAtTime(0.0005, time + duration + 0.25);

    osc.connect(env);
    harm.connect(hGain);
    hGain.connect(env);
    breath.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(env);
    env.connect(this.musicGain);

    osc.start(time);
    harm.start(time);
    vib.start(time);
    breath.start(time);

    const stopAt = time + duration + 0.32;
    osc.stop(stopAt);
    harm.stop(stopAt);
    vib.stop(stopAt);
    breath.stop(stopAt);
  }

  _playDanBauBass(time, duration, freq, bendFrom = null) {
    const osc = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    osc.type = 'sine';
    over.type = 'sine';

    if (bendFrom) {
      osc.frequency.setValueAtTime(bendFrom, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.35);
      over.frequency.setValueAtTime(bendFrom * 2, time);
      over.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.35);
    } else {
      osc.frequency.setValueAtTime(freq, time);
      over.frequency.setValueAtTime(freq * 2, time);
    }

    const overGain = this.ctx.createGain();
    overGain.gain.value = 0.24;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.11, time + 0.12);
    env.gain.exponentialRampToValueAtTime(0.0008, time + duration + 0.6);

    osc.connect(env);
    over.connect(overGain);
    overGain.connect(env);
    env.connect(this.musicGain);

    osc.start(time);
    over.start(time);
    osc.stop(time + duration + 0.65);
    over.stop(time + duration + 0.65);
  }
}
