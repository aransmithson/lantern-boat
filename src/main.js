import * as THREE from 'three';
import { Atmosphere } from './scene/Atmosphere.js';
import { WaterSystem } from './scene/WaterSystem.js';
import { ProceduralWorld } from './world/ProceduralWorld.js';
import { SubmergedShrineSystem } from './world/SubmergedShrines.js';
import { BoatAndBoatman } from './entities/BoatAndBoatman.js';
import { Cormorant } from './entities/Cormorant.js';
import { FishingLantern } from './entities/FishingLantern.js';
import { FloatingLanternSystem } from './entities/FloatingLanterns.js';
import { CameraController } from './scene/CameraController.js';
import { AmbientAudio } from './audio/AmbientAudio.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingBarFill = document.getElementById('loading-bar-fill');
const loadingStatus = document.getElementById('loading-status');

function setLoadingProgress(percent, text) {
  if (loadingBarFill) loadingBarFill.style.width = `${percent}%`;
  if (loadingStatus && text) loadingStatus.textContent = text;
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
let highQuality = true;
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

// Core subsystems (initialized asynchronously in stages so the loading screen animates smoothly)
let atmosphere;
let water;
let worldSeed = 2026;
let world;
let shrines;
let floatingLanterns;
let boat;
let cormorant;
const fishingLantern = new FishingLantern();
let catchCount = 0;
let cameraController;
const audio = new AmbientAudio();

// Game mode: 'title' (boatman rows smoothly on autopilot) or 'playing'
let gameState = 'title';
let settingsOpen = false;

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

// Title & Settings DOM references
const titleScreen = document.getElementById('title-screen');
const btnStartJourney = document.getElementById('btn-start-journey');
const btnOpenSettings = document.getElementById('btn-open-settings');

const settingsModal = document.getElementById('settings-modal');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnCloseSettingsX = document.getElementById('btn-close-settings-x');
const btnReturnTitle = document.getElementById('btn-return-title');

const optSoundToggle = document.getElementById('opt-sound-toggle');
const optMusicToggle = document.getElementById('opt-music-toggle');
const optVolume = document.getElementById('opt-volume');
const optVolumeVal = document.getElementById('opt-volume-val');
const optCamera = document.getElementById('opt-camera');
const optLantern = document.getElementById('opt-lantern');
const optQuality = document.getElementById('opt-quality');

// In-Game HUD references
const uiOverlay = document.getElementById('ui-overlay');
const titleBanner = document.getElementById('title-banner');
const distanceLabel = document.getElementById('distance-label');
const shrinesLabel = document.getElementById('shrines-label');
const strokeStateLabel = document.getElementById('stroke-state');
const shrineToast = document.getElementById('shrine-toast');

const btnCamera = document.getElementById('btn-camera');
const btnLantern = document.getElementById('btn-lantern');
const btnFish = document.getElementById('btn-fish');
const fishingStatus = document.getElementById('fishing-status');
const catchReadout = document.getElementById('catch-readout');
const btnSound = document.getElementById('btn-sound');
const btnReseed = document.getElementById('btn-reseed');
const btnHudSettings = document.getElementById('btn-hud-settings');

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

function syncSettingsUI() {
  if (!cameraController || !boat) return;
  const soundOn = audio.enabled || !audio.userMuted;
  btnSound.textContent = `Sound: ${audio.enabled ? 'On' : 'Off'}`;
  btnSound.classList.toggle('active', audio.enabled);
  optSoundToggle.textContent = soundOn ? 'On' : 'Off';
  optSoundToggle.classList.toggle('active', soundOn);
  if (optMusicToggle) {
    optMusicToggle.textContent = audio.musicEnabled ? 'On' : 'Off';
    optMusicToggle.classList.toggle('active', audio.musicEnabled);
  }

  const camName = cameraController.getPresetName();
  btnCamera.textContent = `View: ${camName}`;
  optCamera.textContent = camName;

  btnLantern.textContent = `Lantern: ${boat.lanternOn ? 'On' : 'Off'}`;
  btnLantern.classList.toggle('active', boat.lanternOn);
  optLantern.textContent = boat.lanternOn ? 'On' : 'Off';
  optLantern.classList.toggle('active', boat.lanternOn);
  updateFishingHUD();

  optQuality.textContent = highQuality ? 'High' : 'Balanced';
  optQuality.classList.toggle('active', highQuality);

  btnReturnTitle.style.display = gameState === 'playing' ? 'inline-block' : 'none';
}

function toggleCamera() {
  cameraController.cyclePreset();
  syncSettingsUI();
}

function toggleLantern() {
  if (!boat) return;
  if (gameState === 'title') {
    boat.setLanternOn(!boat.lanternOn);
  } else if (fishingLantern.toggle(boat.position)) {
    boat.setLanternOn(fishingLantern.lit);
  }
  syncSettingsUI();
}

const huntLabels = {
  outbound: 'Flying out',
  diving: 'Diving',
  underwater: 'Hunting underwater',
  surfacing: 'Surfacing with a fish',
  returning: 'Returning with a fish'
};

function updateFishingHUD() {
  const distance = Math.ceil(fishingLantern.distanceToFreshWater(boat.position));
  const seconds = Math.ceil(fishingLantern.remaining);
  btnFish.disabled = gameState !== 'playing' || settingsOpen || !fishingLantern.lit || cormorant.busy;
  btnLantern.disabled = gameState === 'playing' && distance > 0;
  optLantern.disabled = btnLantern.disabled;
  let status = 'Light the bow lantern to fish';
  if (distance > 0) status = `Row ${distance} m to fresh water`;
  else if (seconds === 0) status = 'Fresh water — relight the lantern';
  else if (fishingLantern.lit) status = `Flame: ${seconds}s`;
  if (cormorant.busy) status = `${huntLabels[cormorant.phase]} · ${status}`;
  if (fishingStatus.textContent !== status) fishingStatus.textContent = status;
}

function sendCormorant() {
  if (gameState !== 'playing' || settingsOpen || !fishingLantern.lit || cormorant.busy) return;
  const forward = boat.getForwardVector();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const obstacles = [...world.colliders, ...shrines.colliders];
  for (const [ahead, side] of [[8, 2.4], [8, -2.4], [6, 0], [7, 3.8], [7, -3.8], [4, 3], [4, -3]]) {
    const target = boat.position.clone().addScaledVector(forward, ahead).addScaledVector(right, side);
    if (obstacles.some(({ x, z, radius }) => Math.hypot(x - target.x, z - target.z) < radius + 1.5)) continue;
    cormorant.launch(target);
    updateFishingHUD();
    return;
  }
  showToast('Row away from the trees to send the cormorant');
}

function recordCatch(species) {
  catchCount++;
  catchReadout.textContent = `${catchCount} caught · ${species}`;
  if (gameState === 'playing') showToast(`Cormorant caught a ${species.toLowerCase()}`);
}

function toggleSound() {
  audio.toggle();
  syncSettingsUI();
}

function toggleMusic() {
  audio.toggleMusic();
  syncSettingsUI();
}

function toggleQuality() {
  if (!water) return;
  highQuality = !highQuality;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 2) : 1.0);
  renderer.setSize(w, h);
  water.resize(w, h, highQuality ? 0.65 : 0.42);
  syncSettingsUI();
}

function autoUnlockAudio() {
  audio.unlockOnInteraction();
  syncSettingsUI();
}

function openSettings() {
  settingsOpen = true;
  syncSettingsUI();
  settingsModal.classList.add('open');
}

function closeSettings() {
  settingsOpen = false;
  settingsModal.classList.remove('open');
}

function startJourney() {
  if (!cormorant) return;
  autoUnlockAudio();
  closeSettings();
  gameState = 'playing';
  boat.setLanternOn(fishingLantern.lit);
  boat.distanceDrifted = 0;
  titleScreen.classList.remove('active');
  uiOverlay.classList.remove('title-hidden');
  syncSettingsUI();
}

function returnToTitle() {
  closeSettings();
  gameState = 'title';
  boat.setLanternOn(true);
  keyInput.forward = false;
  keyInput.backward = false;
  keyInput.left = false;
  keyInput.right = false;
  keyInput.brake = false;
  resetJoystick();
  uiOverlay.classList.add('title-hidden');
  titleScreen.classList.add('active');
  syncSettingsUI();
}

let elapsed = 0;

function reseedWorld() {
  worldSeed = Math.floor(Math.random() * 999999);
  boat.reset();
  cormorant.reset();
  fishingLantern.reset();
  boat.setLanternOn(false);
  catchCount = 0;
  catchReadout.textContent = '0 caught';
  world.reseed(worldSeed);
  shrines.reseed(worldSeed);
  floatingLanterns.clear();
  shrinesLabel.textContent = '0 shrines lit';
  cameraController.initialized = false;
  syncSettingsUI();
  showToast('Drifting into uncharted waters');
}

// Button listeners
btnStartJourney.addEventListener('click', startJourney);
btnOpenSettings.addEventListener('click', () => {
  autoUnlockAudio();
  openSettings();
});
btnHudSettings.addEventListener('click', openSettings);
btnCloseSettings.addEventListener('click', closeSettings);
btnCloseSettingsX.addEventListener('click', closeSettings);
btnReturnTitle.addEventListener('click', returnToTitle);

settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) closeSettings();
});

optSoundToggle.addEventListener('click', toggleSound);
if (optMusicToggle) optMusicToggle.addEventListener('click', toggleMusic);
optCamera.addEventListener('click', toggleCamera);
optLantern.addEventListener('click', toggleLantern);
optQuality.addEventListener('click', toggleQuality);
optVolume.addEventListener('input', (e) => {
  const pct = Number(e.target.value);
  optVolumeVal.textContent = `${pct}%`;
  audio.setVolume(pct / 100);
  if (pct > 0 && !audio.enabled && !audio.userMuted) {
    autoUnlockAudio();
  }
});

btnCamera.addEventListener('click', toggleCamera);
btnLantern.addEventListener('click', toggleLantern);
btnFish.addEventListener('click', sendCormorant);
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
  if (gameState !== 'playing') return;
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

// Smoothly start the nighttime ambient soundscape on first user interaction
window.addEventListener('pointerdown', (e) => {
  if (e.target === btnSound || e.target === optSoundToggle) return;
  autoUnlockAudio();
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  if (e.code === 'Escape') {
    if (settingsOpen) {
      closeSettings();
    } else {
      openSettings();
    }
    return;
  }

  if (gameState === 'title') {
    if ((e.code === 'Enter' || e.code === 'Space') && !settingsOpen) {
      startJourney();
    }
    return;
  }

  if (settingsOpen) return;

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
    case 'KeyC':
      toggleCamera();
      break;
    case 'KeyL':
      toggleLantern();
      break;
    case 'KeyF':
      sendCormorant();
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
  if (cameraController) cameraController.updateResponsiveFov();
  renderer.setSize(w, h);
  if (water) water.resize(w, h, highQuality ? 0.65 : 0.42);
});

/**
 * Gentle scenic autopilot used on the live Title Screen so the boatman rows
 * continuously through the misty blossom forest while weaving smoothly around trunks.
 */
function computeTitleAutopilotInput(time, allColliders) {
  const fwdX = -Math.sin(boat.heading);
  const fwdZ = -Math.cos(boat.heading);
  const rightX = Math.cos(boat.heading);
  const rightZ = -Math.sin(boat.heading);

  let steerBias = Math.sin(time * 0.22) * 0.25;

  for (const col of allColliders) {
    const dx = col.x - boat.position.x;
    const dz = col.z - boat.position.z;
    const ahead = dx * fwdX + dz * fwdZ;
    if (ahead < 0.5 || ahead > 16.5) continue;

    const lateral = dx * rightX + dz * rightZ;
    const clearance = col.radius + 3.8;
    if (Math.abs(lateral) < clearance) {
      const urgency = (1.0 - ahead / 16.5) * (1.0 - Math.abs(lateral) / clearance);
      // Steer left (+bias) if obstacle is on the right (lateral > 0), and right (-bias) if on the left
      steerBias += (lateral >= 0 ? 1.8 : -1.8) * (0.45 + urgency * 1.6);
    }
  }

  return {
    forward: true,
    backward: false,
    left: steerBias > 0.34,
    right: steerBias < -0.34,
    brake: false
  };
}

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // Combine tree trunk colliders & submerged shrine colliders
  const allColliders = world.colliders.concat(shrines.colliders);

  if (gameState === 'title') {
    const auto = computeTitleAutopilotInput(elapsed, allColliders);
    input.forward = auto.forward;
    input.backward = auto.backward;
    input.left = auto.left;
    input.right = auto.right;
    input.brake = auto.brake;
  } else if (settingsOpen) {
    input.forward = false;
    input.backward = false;
    input.left = false;
    input.right = false;
    input.brake = false;
  } else {
    input.forward = keyInput.forward || touchInput.forward;
    input.backward = keyInput.backward || touchInput.backward;
    input.left = keyInput.left || touchInput.left;
    input.right = keyInput.right || touchInput.right;
    input.brake = keyInput.brake;
  }

  // Update boat physics & IK punting animation
  boat.update(dt, elapsed, input, allColliders, water, audio);
  if (gameState === 'playing' && !settingsOpen && fishingLantern.update(dt)) {
    boat.setLanternOn(false);
    syncSettingsUI();
    showToast('The lantern has burned out');
  }
  cormorant.update(dt, elapsed, water, recordCatch, (strength) => audio.playFishJump(strength * 0.75));
  if (gameState === 'playing') updateFishingHUD();

  // Stream procedural flooded forest chunks around the boat
  world.update(boat.position, elapsed);

  // Stream & animate submerged river shrines (only awaken once player starts journey!)
  shrines.update(
    dt,
    elapsed,
    boat,
    water,
    audio,
    (litCount, shrine) => {
      shrinesLabel.textContent = `${litCount} ${litCount === 1 ? 'shrine' : 'shrines'} lit`;
      showToast(`River Shrine Awakened · ${litCount} lit`);
      if (shrine) {
        floatingLanterns.releaseFromPosition(shrine.x, 2.35, shrine.z, elapsed, water, audio);
      }
    },
    gameState === 'playing'
  );

  // Drift released rising sky lanterns
  floatingLanterns.update(dt, elapsed);

  // Update atmospheric lighting, drifting mist, fireflies, and falling blossom petals
  atmosphere.update(elapsed, dt, boat.position);

  // Update responsive cinematic camera (identical follow camera on title screen & in gameplay)
  const fishingFocus = gameState === 'playing' && cormorant.busy ? cormorant.root.position : null;
  cameraController.update(dt, boat, fishingFocus);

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

async function boot() {
  setLoadingProgress(18, 'Gathering moonlit mist & stars…');
  await nextFrame();
  atmosphere = new Atmosphere(scene);
  water = new WaterSystem(renderer, scene, camera);

  setLoadingProgress(48, 'Growing the flooded blossom forest…');
  await nextFrame();
  world = new ProceduralWorld(scene, worldSeed);
  shrines = new SubmergedShrineSystem(scene, worldSeed);

  setLoadingProgress(76, 'Crafting the sampan & silk lantern…');
  await nextFrame();
  floatingLanterns = new FloatingLanternSystem(scene);
  boat = new BoatAndBoatman(scene);
  cormorant = new Cormorant(scene, boat.hullTiltGroup);
  cameraController = new CameraController(camera, canvas);

  setLoadingProgress(94, 'Warming the night reflections…');
  await nextFrame();
  audio.setVolume(0.7);
  syncSettingsUI();
  water.addRipple(-0.8, 1.5, 0.0, 0.35);

  // Pre-warm camera, shaders, and first reflection frame behind the loading veil
  cameraController.update(0.016, boat);
  water.update(0, boat.position, boat.getLanternWorldPosition(), 1.0);
  renderer.compile(scene, camera);
  water.renderReflection();
  renderer.render(scene, camera);

  setLoadingProgress(100, 'Ready to drift');
  await nextFrame();

  clock.start();
  animate();

  // Smoothly dissolve loading screen into the live rowing Title Screen
  setTimeout(() => {
    if (loadingScreen) loadingScreen.classList.add('done');
  }, 260);
}

boot();
