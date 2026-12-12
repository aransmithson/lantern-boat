import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmbientAudio } from '../src/audio/AmbientAudio.js';

test('ambient mute leaves music and narration playing and preserves the master volume', (t) => {
  class TestContext {
    destination = {};

    createGain() {
      const gain = { value: 0, setTargetAtTime(value) { this.value = value; } };
      return { gain, connect() {} };
    }

    createMediaElementSource() {
      return { connect() {} };
    }
  }

  class TestMedia extends EventTarget {
    paused = true;
    play() {
      this.paused = false;
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
    }
  }

  globalThis.window = { AudioContext: TestContext };
  globalThis.Audio = TestMedia;
  t.after(() => {
    delete globalThis.window;
    delete globalThis.Audio;
  });

  const audio = new AmbientAudio();
  t.mock.method(audio, '_createSpaceEcho', () => {});
  t.mock.method(audio, '_startNightWindAndWaterBed', () => {});
  t.mock.method(audio, '_startReactiveMovementWaterBus', () => {});
  audio.unlockOnInteraction();
  audio.playJourneyIntro();
  audio.toggle();

  assert.equal(audio.musicEl.paused, false);
  assert.equal(audio.narrationEl.paused, false);
  assert.equal(audio.ambientGain.gain.value, 0);
  assert.equal(audio.musicGain.gain.value, 0.22);
  audio.stopNarration();
  assert.equal(audio.musicGain.gain.value, 0.78);
  audio.setVolume(0.5);
  assert.equal(audio.masterGain.gain.value, 0.425);

  audio.toggleMusic();
  assert.equal(audio.musicGain.gain.value, 0);
  audio.toggle();
  assert.equal(audio.ambientGain.gain.value, 1);
  assert.equal(audio.musicGain.gain.value, 0);
});
