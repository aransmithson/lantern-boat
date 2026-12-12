import * as THREE from 'three';
import { Atmosphere } from './scene/Atmosphere.js';
import { WaterSystem } from './scene/WaterSystem.js';
import { ProceduralWorld } from './world/ProceduralWorld.js';
import { SubmergedShrineSystem } from './world/SubmergedShrines.js';
import { BoatAndBoatman } from './entities/BoatAndBoatman.js';
import { Cormorant } from './entities/Cormorant.js';
import { ShrineFishing } from './entities/ShrineFishing.js';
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
renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  48,
  canvas.clientWidth / Math.max(1, canvas.clientHeight),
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
const shrineFishing = new ShrineFishing();
const CATCH_BOOK_KEY = 'song-hoa-catches';
const catches = loadCatches();
const birdWorld = new THREE.Vector3();
let cameraController;
const audio = new AmbientAudio();

// Game mode: 'title' (boatman rows smoothly on autopilot) or 'playing'
let gameState = 'title';
let settingsOpen = false;
let settingsTrigger = null;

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
const btnSettingsReseed = document.getElementById('btn-settings-reseed');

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
const catchBook = document.getElementById('catch-book');
const catchList = document.getElementById('catch-list');
const emptyCatchBook = document.getElementById('empty-catch-book');
const btnCatchBook = document.getElementById('btn-catch-book');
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
  btnSettingsReseed.hidden = gameState !== 'playing';
}

function toggleCamera() {
  cameraController.cyclePreset();
  syncSettingsUI();
}

function toggleLantern() {
  if (!boat) return;
  boat.setLanternOn(!boat.lanternOn);
  syncSettingsUI();
}

const huntLabels = {
  outbound: 'Climbing above the trees',
  circling: 'Circling the shrine',
  diving: 'Diving',
  underwater: 'Hunting underwater',
  surfacing: 'Surfacing with a fish',
  swimming: 'Swimming back with a fish',
  hopping: 'Hopping aboard',
  dropping: 'Dropping the fish into the basket',
  reperching: 'Returning to the perch'
};

function updateFishingHUD() {
  const school = shrineFishing.nearby(boat.position, elapsed);
  btnFish.disabled = gameState !== 'playing' || settingsOpen || catchBook.open || !school || cormorant.busy;
  const status = cormorant.busy ? huntLabels[cormorant.phase]
    : school ? `Fish nearby · ${Math.ceil(school.until - elapsed)}s`
      : 'Glide close to an unlit shrine to attract fish';
  if (fishingStatus.textContent !== status) fishingStatus.textContent = status;
}

function sendCormorant() {
  if (gameState !== 'playing' || settingsOpen || catchBook.open || cormorant.busy) return;
  const school = shrineFishing.nearby(boat.position, elapsed);
  if (!school) return;
  const obstacles = [...world.colliders, ...shrines.colliders];
  const heading = Math.atan2(boat.position.z - school.z, boat.position.x - school.x);
  for (const distance of [7, 11, 15]) {
    for (const offset of [0, 0.65, -0.65, 1.3, -1.3, 2, -2, Math.PI]) {
      const angle = heading + offset;
      const x = school.x + Math.cos(angle) * distance;
      const z = school.z + Math.sin(angle) * distance;
      if (Math.hypot(x - boat.position.x, z - boat.position.z) < 4.5) continue;
      if (obstacles.some((obstacle) => Math.hypot(obstacle.x - x, obstacle.z - z) < (obstacle.canopyRadius ?? obstacle.radius) + 0.75)) continue;
      cormorant.launch(new THREE.Vector3(x, 0, z));
      updateFishingHUD();
      return;
    }
  }
  showToast('No clear water to dive into near this shrine');
}

function loadCatches() {
  try {
    const saved = JSON.parse(localStorage.getItem(CATCH_BOOK_KEY));
    return Array.isArray(saved) ? saved.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function syncCatchBook() {
  const last = catches.at(-1);
  catchReadout.textContent = last ? `${catches.length} caught · ${last}` : '0 caught';
  emptyCatchBook.hidden = catches.length > 0;
  catchList.replaceChildren(...catches.map((name) => {
    const entry = document.createElement('li');
    entry.textContent = name;
    return entry;
  }).reverse());
  catchList.start = catches.length;
}

function recordCatch(species) {
  catches.push(species);
  try {
    localStorage.setItem(CATCH_BOOK_KEY, JSON.stringify(catches));
  } catch {
    // The current journey still keeps its catch book when storage is unavailable.
  }
  syncCatchBook();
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
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 2) : 1.0);
  resizeGame();
  syncSettingsUI();
}

function autoUnlockAudio() {
  audio.unlockOnInteraction();
  syncSettingsUI();
}

function openSettings() {
  settingsTrigger = document.activeElement;
  settingsOpen = true;
  resetJoystick();
  settingsModal.inert = false;
  syncSettingsUI();
  settingsModal.classList.add('open');
  btnCloseSettingsX.focus({ preventScroll: true });
}

function closeSettings() {
  if (!settingsOpen) return;
  settingsOpen = false;
  settingsModal.classList.remove('open');
  settingsModal.inert = true;
  settingsTrigger?.focus({ preventScroll: true });
}

function startJourney() {
  if (!cormorant) return;
  autoUnlockAudio();
  closeSettings();
  gameState = 'playing';
  boat.distanceDrifted = 0;
  titleScreen.classList.remove('active');
  titleScreen.inert = true;
  uiOverlay.classList.remove('title-hidden');
  uiOverlay.inert = uiOverlay.classList.contains('hidden-ui');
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
  uiOverlay.inert = true;
  titleScreen.classList.add('active');
  titleScreen.inert = false;
  syncSettingsUI();
}

let elapsed = 0;

function reseedWorld() {
  worldSeed = Math.floor(Math.random() * 999999);
  boat.reset();
  cormorant.reset();
  shrineFishing.schools.clear();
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
btnCatchBook.addEventListener('click', () => {
  if (gameState === 'playing' && !settingsOpen) catchBook.showModal();
});
btnSound.addEventListener('click', toggleSound);
btnReseed.addEventListener('click', reseedWorld);
btnSettingsReseed.addEventListener('click', () => {
  closeSettings();
  reseedWorld();
});

// Virtual thumb-joystick for touch play in either orientation.
let joyPointerId = null;

function updateJoystickFromClient(clientX, clientY) {
  const rect = joystickRing.getBoundingClientRect();
  const radius = Math.max(1, (rect.width - joystickKnob.offsetWidth) / 2);
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);

  if (dist > radius) {
    dx = (dx / dist) * radius;
    dy = (dy / dist) * radius;
  }

  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;

  const nx = dx / radius;
  const ny = dy / radius;
  const deadzone = 0.24;

  touchInput.forward = ny < -deadzone;
  touchInput.backward = ny > deadzone;
  touchInput.left = nx < -deadzone;
  touchInput.right = nx > deadzone;
}

function resetJoystick() {
  const pointerId = joyPointerId;
  joyPointerId = null;
  if (pointerId !== null && joystickRing.hasPointerCapture(pointerId)) joystickRing.releasePointerCapture(pointerId);
  joystickKnob.style.transform = 'translate(0px, 0px)';
  touchInput.forward = false;
  touchInput.backward = false;
  touchInput.left = false;
  touchInput.right = false;
}

joystickRing.addEventListener('pointerdown', (e) => {
  if (gameState !== 'playing' || settingsOpen || catchBook.open || joyPointerId !== null) return;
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
function releaseJoystick(e) {
  if (e.pointerId !== joyPointerId) return;
  resetJoystick();
}
joystickRing.addEventListener('pointercancel', releaseJoystick);
joystickRing.addEventListener('lostpointercapture', releaseJoystick);
window.addEventListener('blur', resetJoystick);

// Smoothly start the nighttime ambient soundscape on first user interaction
window.addEventListener('pointerdown', (e) => {
  if (e.target === btnSound || e.target === optSoundToggle) return;
  autoUnlockAudio();
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (catchBook.open) return;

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
      uiOverlay.inert = uiOverlay.classList.toggle('hidden-ui');
      if (uiOverlay.inert) resetJoystick();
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

function resizeGame() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  cameraController?.updateResponsiveFov();
  renderer.setSize(w, h, false);
  if (water) water.resize(w, h, highQuality ? 0.65 : 0.42);
}

const viewportObserver = new ResizeObserver(() => {
  resetJoystick();
  resizeGame();
});
viewportObserver.observe(canvas);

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
  } else if (settingsOpen || catchBook.open) {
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
  cormorant.update(dt, elapsed, water, recordCatch, (strength) => audio.playFishJump(strength * 0.75), allColliders);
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
      showToast('River shrine awakened · Fish are gathering');
      if (shrine) {
        shrineFishing.attract(shrine, elapsed);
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
  const fishingFocus = gameState === 'playing' && cormorant.busy ? cormorant.root.getWorldPosition(birdWorld) : null;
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
  cormorant = new Cormorant(scene, boat.hullTiltGroup, boat.wovenMat);
  cameraController = new CameraController(camera, canvas);

  setLoadingProgress(94, 'Warming the night reflections…');
  await nextFrame();
  audio.setVolume(0.7);
  syncCatchBook();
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
