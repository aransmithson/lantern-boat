export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.delayNode = null;
    this.musicEl = null;
    this.musicGain = null;
    this.narrationEl = null;
    this.narrationPaused = false;
    this.speaking = false;
    this.musicEnabled = true;
    this.ambientEnabled = true;
    this.pageActive = true;
    this.volume = 0.58;

    // Reactive water movement nodes
    this.wakeGain = null;
    this.wakeFilter = null;
    this.swirlGain = null;
    this.swirlFilter = null;

    // Timers for layered nocturnal soundscape
    this.chimeTimer = 2.8;
    this.cricketTimer = 0.8;
    this.frogTimer = 2.2;
    this.peeperTimer = 3.8;
    this.dropletTimer = 1.6;
    this.lapTimer = 0.5;
    this.currentSpeed = 0;
    this.currentTurn = 0;
    this.polePush = 0;
  }

  /**
   * Start the audio mixer from a user gesture without changing either track preference.
   */
  unlockOnInteraction() {
    if (!this.pageActive) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.9);
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = Number(this.ambientEnabled);
      this.ambientGain.connect(this.masterGain);

      this._createSpaceEcho();
      this._startNightWindAndWaterBed();
      this._startReactiveMovementWaterBus();
      this._initMusicTrack();
      this._updateMusicGain(1.1);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this._playMusicIfEnabled();
  }

  setPageActive(active) {
    if (this.pageActive === active) return;
    this.pageActive = active;
    if (!this.ctx) return;
    if (active) {
      this.ctx.resume().catch(() => {});
      this._playMusicIfEnabled();
    } else {
      this.musicEl?.pause();
      this.setNarrationPaused(true);
      this.ctx.suspend().catch(() => {});
    }
  }

  _playMusicIfEnabled() {
    if (this.musicEnabled && this.musicEl?.paused) {
      this.musicEl.play().catch(() => {});
    }
  }

  toggle() {
    this.ambientEnabled = !this.ambientEnabled;
    this.unlockOnInteraction();
    this.ambientGain?.gain.setTargetAtTime(Number(this.ambientEnabled), this.ctx.currentTime, 0.35);
    return this.ambientEnabled;
  }

  _initMusicTrack() {
    const audioEl = new Audio('./audio/song-hoa-loop.mp3');
    audioEl.loop = true;
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';

    const source = this.ctx.createMediaElementSource(audioEl);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.0;

    source.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);
    this.musicEl = audioEl;
  }

  playJourneyIntro() {
    this.playNarration('./audio/journey-intro.wav');
  }

  playNarration(path) {
    if (!this.ctx) return;
    if (!this.narrationEl) {
      const narration = new Audio();
      this.ctx.createMediaElementSource(narration).connect(this.masterGain);
      narration.addEventListener('playing', () => this._setSpeaking(true));
      for (const event of ['pause', 'waiting', 'ended', 'error']) {
        narration.addEventListener(event, () => this._setSpeaking(false));
      }
      this.narrationEl = narration;
    }
    this.narrationEl.src = path;
    this.narrationPaused = !this.pageActive;
    if (!this.narrationPaused) this.narrationEl.play().catch(() => {});
  }

  setNarrationPaused(paused) {
    if (!this.narrationEl) return;
    if (paused || !this.pageActive) {
      if (!this.narrationEl.paused && !this.narrationEl.ended) {
        this.narrationPaused = true;
        this.narrationEl.pause();
      }
    } else if (this.narrationPaused) {
      this.narrationPaused = false;
      this.narrationEl.play().catch(() => {});
    }
  }

  stopNarration() {
    this.narrationPaused = false;
    this.narrationEl?.pause();
    this._setSpeaking(false);
  }

  _setSpeaking(speaking) {
    this.speaking = speaking;
    this._updateMusicGain(speaking ? 0.12 : 0.35);
  }

  _updateMusicGain(fade) {
    if (!this.musicGain) return;
    const gain = this.musicEnabled ? (this.speaking ? 0.22 : 0.78) : 0;
    this.musicGain.gain.setTargetAtTime(gain, this.ctx.currentTime, fade);
  }

  setVolume(norm) {
    this.volume = Math.max(0, Math.min(1, norm)) * 0.85;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) this.unlockOnInteraction();
    this._updateMusicGain(0.4);
    return this.musicEnabled;
  }

  _createNoiseBuffer(seconds = 4, color = 'pink') {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (color === 'pink') {
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          b3 = 0.85 * b3 + white * 0.065;
          data[i] = (b0 + b1 + b2 + b3 + white * 0.015) * 0.32;
        } else {
          // Soft brownian water noise
          b0 = (b0 + 0.04 * white) / 1.04;
          data[i] = b0 * 2.4;
        }
      }
    }
    return buffer;
  }

  _createSpaceEcho() {
    // Misty cavernous delay bus for chimes & night droplets
    this.delayNode = this.ctx.createDelay(1.5);
    this.delayNode.delayTime.value = 0.48;

    const fb = this.ctx.createGain();
    fb.gain.value = 0.38;

    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1800;

    this.echoSend = this.ctx.createGain();
    this.echoSend.gain.value = 0.42;

    this.echoSend.connect(this.delayNode);
    this.delayNode.connect(damp);
    damp.connect(fb);
    fb.connect(this.delayNode);
    damp.connect(this.ambientGain);
  }

  _startNightWindAndWaterBed() {
    // 1. Soft nocturnal breeze sighing through high blossom canopies
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this._createNoiseBuffer(5, 'pink');
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 0.9;

    // Slow LFO swelling the night breeze
    const windLfo = this.ctx.createOscillator();
    const windLfoGain = this.ctx.createGain();
    windLfo.frequency.value = 0.085;
    windLfoGain.gain.value = 110;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.22;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambientGain);
    windSrc.start();

    // 2. Very quiet, deep still-water shoreline undertone
    const lakeSrc = this.ctx.createBufferSource();
    lakeSrc.buffer = this._createNoiseBuffer(4, 'brown');
    lakeSrc.loop = true;

    const lakeFilter = this.ctx.createBiquadFilter();
    lakeFilter.type = 'lowpass';
    lakeFilter.frequency.value = 190;

    const lakeGain = this.ctx.createGain();
    lakeGain.gain.value = 0.14;

    lakeSrc.connect(lakeFilter);
    lakeFilter.connect(lakeGain);
    lakeGain.connect(this.ambientGain);
    lakeSrc.start();

    // 3. Very subtle low water-resonance bed (kept gentle so the MP3 track's harmonics stay pure)
    const droneFreqs = [73.42, 110.0];
    for (const f of droneFreqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;

      const g = this.ctx.createGain();
      g.gain.value = 0.007;

      const lfo = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lfo.frequency.value = 0.06 + Math.random() * 0.04;
      lg.gain.value = 0.003;
      lfo.connect(lg);
      lg.connect(g.gain);
      lfo.start();

      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start();
    }
  }

  _startReactiveMovementWaterBus() {
    // Continuous boat-glide hull water-flow sound (silent at rest, lush bubbling glide when moving!)
    const wakeSrc = this.ctx.createBufferSource();
    wakeSrc.buffer = this._createNoiseBuffer(3.5, 'pink');
    wakeSrc.loop = true;

    this.wakeFilter = this.ctx.createBiquadFilter();
    this.wakeFilter.type = 'bandpass';
    this.wakeFilter.frequency.value = 380;
    this.wakeFilter.Q.value = 0.85;

    // Subtle secondary ripple shimmer on top of hull wake
    const shimmerFilter = this.ctx.createBiquadFilter();
    shimmerFilter.type = 'highpass';
    shimmerFilter.frequency.value = 160;

    this.wakeGain = this.ctx.createGain();
    this.wakeGain.gain.value = 0.0001;

    wakeSrc.connect(shimmerFilter);
    shimmerFilter.connect(this.wakeFilter);
    this.wakeFilter.connect(this.wakeGain);
    this.wakeGain.connect(this.ambientGain);
    wakeSrc.start();

    // Continuous submerged bamboo-pole push swirl sound
    const swirlSrc = this.ctx.createBufferSource();
    swirlSrc.buffer = this._createNoiseBuffer(2.5, 'brown');
    swirlSrc.loop = true;

    this.swirlFilter = this.ctx.createBiquadFilter();
    this.swirlFilter.type = 'bandpass';
    this.swirlFilter.frequency.value = 520;
    this.swirlFilter.Q.value = 1.6;

    this.swirlGain = this.ctx.createGain();
    this.swirlGain.gain.value = 0.0001;

    swirlSrc.connect(this.swirlFilter);
    this.swirlFilter.connect(this.swirlGain);
    this.swirlGain.connect(this.ambientGain);
    swirlSrc.start();
  }

  setMovementState(speed, turnRate, polePush) {
    this.currentSpeed = speed;
    this.currentTurn = turnRate;
    this.polePush = polePush;

    if (!this.pageActive || !this.ambientEnabled || !this.ctx || !this.wakeGain) return;
    const now = this.ctx.currentTime;

    // Combine linear glide speed and hull turning slosh
    const motion = Math.min(1.0, speed / 4.2 + turnRate * 0.25);
    const targetWakeGain = motion > 0.04 ? Math.pow(motion, 1.15) * 0.34 : 0.0001;
    const targetWakeFreq = 320 + motion * 680;

    this.wakeGain.gain.setTargetAtTime(targetWakeGain, now, 0.14);
    this.wakeFilter.frequency.setTargetAtTime(targetWakeFreq, now, 0.14);

    // Pole underwater push swirl
    const targetSwirl = polePush > 0.05 ? polePush * 0.22 : 0.0001;
    this.swirlGain.gain.setTargetAtTime(targetSwirl, now, 0.08);
    this.swirlFilter.frequency.setTargetAtTime(420 + polePush * 460, now, 0.08);
  }

  playPoleDip(intensity = 0.85) {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp, natural liquid water splash (multi-band splash spray + watery bubbles, no low thud)
    this._playWaterSplashNoise(now, 0.24, 1350, 0.22 * intensity);
    this._playWaterSplashNoise(now + 0.025, 0.34, 2400, 0.14 * intensity);
    this._playWaterSplashNoise(now + 0.04, 0.28, 680, 0.12 * intensity);

    // Quick delicate water-entry splash droplets
    this._playWaterDrop(now + 0.03, 0.065 * intensity);
    this._playWaterDrop(now + 0.09, 0.045 * intensity);
  }

  playPoleLift(intensity = 0.55) {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    this._playWaterSplashNoise(now, 0.34, 1750, 0.13 * intensity);

    // 2-3 trailing wet bamboo water drops pattering back onto the lake
    for (let i = 0; i < 3; i++) {
      const delay = 0.08 + i * (0.09 + Math.random() * 0.08);
      this._playWaterDrop(now + delay, 0.06 * intensity);
    }
  }

  playFishJump(intensity = 0.65) {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Bright delicate liquid fish-leap splash + shimmering water droplets
    this._playWaterSplashNoise(now, 0.22, 1650, 0.14 * intensity);
    this._playWaterSplashNoise(now + 0.03, 0.30, 2650, 0.10 * intensity);
    this._playWaterDrop(now + 0.04, 0.055 * intensity);
    this._playWaterDrop(now + 0.11, 0.04 * intensity);
  }

  _playHullWaterLap(motion) {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 0.22 + Math.random() * 0.24;
    const freq = 420 + motion * 520 + (Math.random() - 0.5) * 180;
    const vol = Math.min(0.18, 0.04 + motion * 0.13);

    this._playWaterSplashNoise(now, dur, freq, vol);

    // Occasional soft bow bubble / wavelet plip
    if (Math.random() < 0.55) {
      this._playWaterDrop(now + 0.04, 0.045 * motion);
    }
  }

  _playWaterSplashNoise(startTime, duration, freq, volume) {
    const len = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(Math.min(1, t * 5) * (Math.PI * 0.5)) * Math.exp(-t * 3.2);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 1.35;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.ambientGain);
    src.start(startTime);
  }

  _playWaterDrop(startTime, volume = 0.07) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const baseFreq = 680 + Math.random() * 640;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, startTime + 0.065);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.085);

    osc.connect(g);
    g.connect(this.ambientGain);
    if (this.echoSend) g.connect(this.echoSend);

    osc.start(startTime);
    osc.stop(startTime + 0.095);
  }

  playLanternRelease() {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Soft warm flame/paper air-whoosh as the sky lantern lifts into the night breeze
    this._playWaterSplashNoise(now, 0.38, 480, 0.085);

    // Ascending ethereal sky-lantern pentatonic chime (A4 -> D5 -> E5 -> A5)
    const chord = [440.0, 587.33, 659.25, 880.0];
    chord.forEach((freq, idx) => {
      const t = now + 0.06 + idx * 0.12;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.072, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 2.9);
      osc.connect(g);
      g.connect(this.ambientGain);
      if (this.echoSend) g.connect(this.echoSend);
      osc.start(t);
      osc.stop(t + 3.0);
    });
  }

  playShrineLit() {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Resonant Vietnamese temple bell & lush ascending pentatonic harmonic swell
    const notes = [293.66, 440.0, 587.33, 659.25, 880.0]; // D4, A4, D5, E5, A5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const og = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.0, t);
      og.gain.value = 0.08;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 4.2);

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.ambientGain);
      if (this.echoSend) g.connect(this.echoSend);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 4.4);
      overtone.stop(t + 4.4);
    });
  }

  _playSwampBullfrog() {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1 or 2 mellow, resonant distant bullfrog croaks ("rrrum-bumm")
    const croakCount = Math.random() < 0.65 ? 2 : 1;
    const basePitch = 96 + Math.random() * 44;

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = (Math.random() - 0.5) * 1.5;
      panner.connect(this.ambientGain);
      if (this.echoSend) panner.connect(this.echoSend);
    }
    const dest = panner || this.ambientGain;

    for (let i = 0; i < croakCount; i++) {
      const t = now + i * (0.44 + Math.random() * 0.14);
      const dur = 0.30 + Math.random() * 0.14;

      // Sawtooth shaped through a warm vocal-sac formant bandpass
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(basePitch * 1.12, t);
      osc.frequency.exponentialRampToValueAtTime(basePitch * 0.88, t + dur);

      // Gentle vocal-sac flutter (~26 Hz AM) for organic croak texture
      const flutter = this.ctx.createOscillator();
      const flutterGain = this.ctx.createGain();
      flutter.frequency.value = 24 + Math.random() * 8;
      flutterGain.gain.value = 0.022;

      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(320 + Math.random() * 140, t);
      formant.Q.value = 3.2;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 620;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.055, t + 0.055);
      env.gain.exponentialRampToValueAtTime(0.0006, t + dur);

      flutter.connect(flutterGain);
      flutterGain.connect(env.gain);

      osc.connect(formant);
      formant.connect(lowpass);
      lowpass.connect(env);
      env.connect(dest);

      osc.start(t);
      flutter.start(t);
      osc.stop(t + dur + 0.04);
      flutter.stop(t + dur + 0.04);
    }
  }

  _playPondTreefrog() {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const chirps = 2 + Math.floor(Math.random() * 2);
    const freq = 920 + Math.random() * 340;

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = (Math.random() - 0.5) * 1.6;
      panner.connect(this.ambientGain);
    }
    const dest = panner || this.ambientGain;

    for (let i = 0; i < chirps; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.92, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.14, t + 0.065);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.085);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.095);
    }
  }

  _playNightCricketChirp() {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const carrierFreq = 3900 + Math.random() * 850;
    const pulses = 3 + Math.floor(Math.random() * 3);

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = (Math.random() - 0.5) * 1.4;
      panner.connect(this.ambientGain);
    }
    const dest = panner || this.ambientGain;

    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.058;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(carrierFreq, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.048);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.052);
    }
  }

  _playPentatonicNote() {
    // Serene Vietnamese/East-Asian D minor pentatonic nocturnal chime / flute note
    const notes = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const now = this.ctx.currentTime;
    const isFluteSwell = Math.random() < 0.35;

    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const hGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, now);
    hGain.gain.value = isFluteSwell ? 0.05 : 0.09;

    const dur = isFluteSwell ? 4.4 : 3.6;
    if (isFluteSwell) {
      // Soft breathy nocturnal bamboo-flute swell
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.062, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
    } else {
      // Delicate plucked silk/water-bell harmonic
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
    }

    osc.connect(g);
    harm.connect(hGain);
    hGain.connect(g);
    g.connect(this.ambientGain);
    if (this.echoSend) g.connect(this.echoSend);

    osc.start(now);
    harm.start(now);
    osc.stop(now + dur + 0.1);
    harm.stop(now + dur + 0.1);
  }

  update(dt) {
    if (!this.pageActive || !this.ambientEnabled || !this.ctx) return;

    // 1. Periodic rhythmic hull water-laps whenever the boat is moving or turning
    const motion = Math.min(1.0, this.currentSpeed / 4.2 + this.currentTurn * 0.3);
    if (motion > 0.08) {
      this.lapTimer -= dt * (0.7 + motion * 1.85);
      if (this.lapTimer <= 0) {
        this.lapTimer = 0.28 + Math.random() * 0.34;
        this._playHullWaterLap(motion);
      }
    }

    // 2. Distant night crickets nestled in the flooded blossom trees
    this.cricketTimer -= dt;
    if (this.cricketTimer <= 0) {
      this.cricketTimer = 1.6 + Math.random() * 3.4;
      this._playNightCricketChirp();
    }

    // 2b. Gentle swamp bullfrog & pond treefrog night chorus
    this.frogTimer -= dt;
    if (this.frogTimer <= 0) {
      this.frogTimer = 3.2 + Math.random() * 5.2;
      this._playSwampBullfrog();
    }
    this.peeperTimer -= dt;
    if (this.peeperTimer <= 0) {
      this.peeperTimer = 4.4 + Math.random() * 6.4;
      this._playPondTreefrog();
    }

    // 3. Occasional echoing water droplet in the misty canopy
    this.dropletTimer -= dt;
    if (this.dropletTimer <= 0) {
      this.dropletTimer = 2.8 + Math.random() * 5.2;
      this._playWaterDrop(this.ctx.currentTime, 0.032 + Math.random() * 0.025);
    }

    // 4. Occasional sparse pentatonic water-bell accent (kept extra gentle when music loop is playing)
    this.chimeTimer -= dt;
    if (this.chimeTimer <= 0) {
      this.chimeTimer = this.musicEnabled ? 11.0 + Math.random() * 10.0 : 4.5 + Math.random() * 6.5;
      if (!this.musicEnabled) {
        this._playPentatonicNote();
      }
    }
  }
}
