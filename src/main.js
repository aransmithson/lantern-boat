import * as THREE from 'three';
import { Atmosphere } from './scene/Atmosphere.js';
import { WaterSystem } from './scene/WaterSystem.js';
import { ProceduralWorld } from './world/ProceduralWorld.js';
import { SubmergedShrineSystem } from './world/SubmergedShrines.js';
import { BoatAndBoatman } from './entities/BoatAndBoatman.js';
import { FloatingLanternSystem } from './entities/FloatingLanterns.js';
import { LuminousFishSystem } from './entities/LuminousFish.js';
import { CameraController } from './scene/CameraController.js';
import { AmbientAudio } from './audio/AmbientAudio.js';

const canvas = document.getElementById('game-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.15,
  360
);

// Core subsystems
const atmosphere = new Atmosphere(scene);
const water = new WaterSystem(renderer, scene, camera);
let worldSeed = 2026;
const world = new ProceduralWorld(scene, worldSeed);
const shrines = new SubmergedShrineSystem(scene, worldSeed);
const floatingLanterns = new FloatingLanternSystem(scene);
const luminousFish = new LuminousFishSystem(scene, 20);
const boat = new BoatAndBoatman(scene);
const cameraController = new CameraController(camera, canvas);
const audio = new AmbientAudio();

// Combined keyboard + virtual touch joystick input state
const keyInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  brake: false
};

const touchInput = {
  forward: false,
  backward: false,
  left: false,
  right: false
};

const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  brake: false
};

// UI references
const uiOverlay = document.getElementById('ui-overlay');
const titleBanner = document.getElementById('title-banner');
const distanceLabel = document.getElementById('distance-label');
const shrinesLabel = document.getElementById('shrines-label');
const lotusLabel = document.getElementById('lotus-label');
const strokeStateLabel = document.getElementById('stroke-state');
const shrineToast = document.getElementById('shrine-toast');

const btnRelease = document.getElementById('btn-release');
const btnMobileRelease = document.getElementById('btn-mobile-release');
const btnCamera = document.getElementById('btn-camera');
const btnLantern = document.getElementById('btn-lantern');
const btnSound = document.getElementById('btn-sound');
const btnReseed = document.getElementById('btn-reseed');

const joystickRing = document.getElementById('joystick-ring');
const joystickKnob = document.getElementById('joystick-knob');

let toastTimer = null;
function showToast(text) {
  shrineToast.textContent = text;
  shrineToast.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    shrineToast.classList.remove('visible');
  }, 3600);
}

function updateSoundButton(on) {
  btnSound.textContent = `Sound: ${on ? 'On' : 'Off'}`;
  btnSound.classList.toggle('active', on);
}

function toggleCamera() {
  const name = cameraController.cyclePreset();
  btnCamera.textContent = `View: ${name}`;
}

function toggleLantern() {
  boat.setLanternOn(!boat.lanternOn);
  btnLantern.textContent = `Lantern: ${boat.lanternOn ? 'On' : 'Off'}`;
  btnLantern.classList.toggle('active', boat.lanternOn);
}

function toggleSound() {
  const on = audio.toggle();
  updateSoundButton(on);
}

function autoUnlockAudio() {
  const on = audio.unlockOnInteraction();
  if (on) updateSoundButton(true);
}

let elapsed = 0;

function releaseLotusLantern() {
  autoUnlockAudio();
  titleBanner.classList.add('faded');
  const count = floatingLanterns.releaseFromBoat(boat, elapsed, water, audio);
  lotusLabel.textContent = `${count} sky ${count === 1 ? 'lantern' : 'lanterns'}`;
}

function reseedWorld() {
  worldSeed = Math.floor(Math.random() * 999999);
  boat.reset();
  world.reseed(worldSeed);
  shrines.reseed(worldSeed);
  floatingLanterns.clear();
  lotusLabel.textContent = '0 sky lanterns';
  shrinesLabel.textContent = '0 shrines lit';
  cameraController.initialized = false;
  showToast('Drifting into uncharted waters');
}

btnRelease.addEventListener('click', releaseLotusLantern);
btnMobileRelease.addEventListener('click', (e) => {
  e.stopPropagation();
  releaseLotusLantern();
});
btnCamera.addEventListener('click', toggleCamera);
btnLantern.addEventListener('click', toggleLantern);
btnSound.addEventListener('click', toggleSound);
btnReseed.addEventListener('click', reseedWorld);

// Virtual thumb-joystick for mobile & vertical portrait touch play
let joyPointerId = null;
const JOY_MAX_RADIUS = 34;

function updateJoystickFromClient(clientX, clientY) {
  const rect = joystickRing.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);

  if (dist > JOY_MAX_RADIUS) {
    dx = (dx / dist) * JOY_MAX_RADIUS;
    dy = (dy / dist) * JOY_MAX_RADIUS;
  }

  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;

  const nx = dx / JOY_MAX_RADIUS;
  const ny = dy / JOY_MAX_RADIUS;
  const deadzone = 0.24;

  touchInput.forward = ny < -deadzone;
  touchInput.backward = ny > deadzone;
  touchInput.left = nx < -deadzone;
  touchInput.right = nx > deadzone;
}

function resetJoystick() {
  joyPointerId = null;
  joystickKnob.style.transform = 'translate(0px, 0px)';
  touchInput.forward = false;
  touchInput.backward = false;
  touchInput.left = false;
  touchInput.right = false;
}

joystickRing.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  autoUnlockAudio();
  titleBanner.classList.add('faded');
  joyPointerId = e.pointerId;
  joystickRing.setPointerCapture(e.pointerId);
  updateJoystickFromClient(e.clientX, e.clientY);
});

joystickRing.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.stopPropagation();
  updateJoystickFromClient(e.clientX, e.clientY);
});

joystickRing.addEventListener('pointerup', (e) => {
  if (e.pointerId !== joyPointerId) return;
  resetJoystick();
});
joystickRing.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== joyPointerId) return;
  resetJoystick();
});

// Smoothly start the nighttime ambient soundscape on the user's first click or keypress
window.addEventListener('pointerdown', (e) => {
  if (e.target === btnSound) return;
  autoUnlockAudio();
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code !== 'KeyM') {
    autoUnlockAudio();
  }
  switch (e.code) {
    case 'KeyW':
    case 'ArrowUp':
      keyInput.forward = true;
      titleBanner.classList.add('faded');
      break;
    case 'KeyS':
    case 'ArrowDown':
      keyInput.backward = true;
      titleBanner.classList.add('faded');
      break;
    case 'KeyA':
    case 'ArrowLeft':
      keyInput.left = true;
      titleBanner.classList.add('faded');
      break;
    case 'KeyD':
    case 'ArrowRight':
      keyInput.right = true;
      titleBanner.classList.add('faded');
      break;
    case 'Space':
      keyInput.brake = true;
      break;
    case 'KeyF':
      releaseLotusLantern();
      break;
    case 'KeyC':
      toggleCamera();
      break;
    case 'KeyL':
      toggleLantern();
      break;
    case 'KeyM':
      toggleSound();
      break;
    case 'KeyP':
      uiOverlay.classList.toggle('hidden-ui');
      break;
  }
});

window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW':
    case 'ArrowUp':
      keyInput.forward = false;
      break;
    case 'KeyS':
    case 'ArrowDown':
      keyInput.backward = false;
      break;
    case 'KeyA':
    case 'ArrowLeft':
      keyInput.left = false;
      break;
    case 'KeyD':
    case 'ArrowRight':
      keyInput.right = false;
      break;
    case 'Space':
      keyInput.brake = false;
      break;
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  cameraController.updateResponsiveFov();
  renderer.setSize(w, h);
  water.resize(w, h);
});

// Subtle initial welcome ripple on the calm mirror water
water.addRipple(-0.8, 1.5, 0.0, 0.35);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // Merge keyboard + mobile touch joystick inputs
  input.forward = keyInput.forward || touchInput.forward;
  input.backward = keyInput.backward || touchInput.backward;
  input.left = keyInput.left || touchInput.left;
  input.right = keyInput.right || touchInput.right;
  input.brake = keyInput.brake;

  // Combine tree trunk colliders & submerged shrine colliders
  const allColliders = world.colliders.concat(shrines.colliders);

  // Update boat physics & IK punting animation
  boat.update(dt, elapsed, input, allColliders, water, audio);

  // Stream procedural flooded forest chunks around the boat
  world.update(boat.position, elapsed);

  // Stream & animate submerged river shrines (light automatically when drifting close)
  shrines.update(dt, elapsed, boat, water, audio, (litCount) => {
    shrinesLabel.textContent = `${litCount} ${litCount === 1 ? 'shrine' : 'shrines'} lit`;
    showToast(`River Shrine Awakened · ${litCount} lit`);
  });

  // Drift released rising sky lanterns
  floatingLanterns.update(dt, elapsed);

  // Animate luminous swimming & jumping koi fish around the boat
  luminousFish.update(dt, elapsed, boat.position, water, audio);

  // Update atmospheric lighting, drifting mist, fireflies, and falling blossom petals
  atmosphere.update(elapsed, dt, boat.position);

  // Update responsive cinematic camera
  cameraController.update(dt, boat);

  // Update water shader uniforms & render real-time planar reflection
  const lanternPos = boat.getLanternWorldPosition();
  water.update(elapsed, boat.position, lanternPos, boat.lanternOn ? 1.0 : 0.0);
  water.renderReflection();

  // Ambient soundscape & reactive moving-water updates
  audio.update(dt);

  // Render final frame
  renderer.render(scene, camera);

  // Minimal HUD readout
  distanceLabel.textContent = `${Math.floor(boat.distanceDrifted)} m`;
  strokeStateLabel.textContent = boat.stateLabel;
}

animate();
