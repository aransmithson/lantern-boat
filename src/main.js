import * as THREE from 'three';
import { Atmosphere } from './scene/Atmosphere.js';
import { WaterSystem } from './scene/WaterSystem.js';
import { ProceduralWorld } from './world/ProceduralWorld.js';
import { RiverRuins, RUIN_VISIT_RADIUS } from './world/RiverRuins.js';
import { SubmergedShrineSystem } from './world/SubmergedShrines.js';
import { BoatAndBoatman } from './entities/BoatAndBoatman.js';
import { Cormorant } from './entities/Cormorant.js';
import { FIRST_SHRINE_ID, ShrineFishing, pickDiveSpot } from './entities/ShrineFishing.js';
import { FloatingLanternSystem } from './entities/FloatingLanterns.js';
import { CameraController } from './scene/CameraController.js';
import { CollectiblePreview } from './scene/CollectiblePreview.js';
import { AmbientAudio } from './audio/AmbientAudio.js';
import { CollectionJournal } from './ui/CollectionJournal.js';
import { captureJourney, readJourneySave, restoreFishingSchools, writeJourneySave } from './entities/JourneySave.js';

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
let savedJourney = readJourneySave();
let worldSeed = savedJourney?.seed ?? 2026;
let world;
let shrines;
let ruins;
let floatingLanterns;
let boat;
let cormorant;
const shrineFishing = new ShrineFishing();
const audio = new AmbientAudio();
const journal = new CollectionJournal((path) => audio.playNarration(path));
const birdWorld = new THREE.Vector3();
let cameraController;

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
const titleMenu = titleScreen.querySelector('.title-actions');
const titleOptions = [...titleMenu.querySelectorAll('.menu-btn')];
const titleLantern = titleMenu.querySelector('.title-lantern-model');
let hoveredTitleOption = null;

function highlightTitleOption(option = titleOptions[0]) {
  titleOptions.forEach((button) => button.toggleAttribute('data-highlighted', button === option));
  titleMenu.style.setProperty('--active-row', titleOptions.indexOf(option));
}

titleMenu.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return;
  const option = event.target.closest('.menu-btn');
  if (option) {
    hoveredTitleOption = option;
    highlightTitleOption(option);
  }
});
titleMenu.addEventListener('pointerleave', () => {
  hoveredTitleOption = null;
  highlightTitleOption(titleOptions.find((button) => button.matches(':focus-visible')));
});
titleMenu.addEventListener('focusin', (event) => highlightTitleOption(event.target));
titleMenu.addEventListener('focusout', (event) => {
  if (!titleMenu.contains(event.relatedTarget)) highlightTitleOption(hoveredTitleOption ?? undefined);
});

function buildTitleLantern(pivot) {
  const model = new THREE.Group();
  for (const child of pivot.children) {
    if (child.isLight || child.isSprite) continue;
    const copy = child.clone();
    if (copy.material?.emissiveMap) {
      copy.material = copy.material.clone();
      copy.material.emissiveIntensity = 2.35;
    }
    model.add(copy);
  }
  new CollectiblePreview().show(titleLantern, model);
}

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
const optQuality = document.getElementById('opt-quality');

// In-Game HUD references
const uiOverlay = document.getElementById('ui-overlay');
const titleBanner = document.getElementById('title-banner');
const shrineToast = document.getElementById('shrine-toast');

const btnFish = document.getElementById('btn-fish');
const btnCatchBook = document.getElementById('btn-catch-book');
const btnTreasureBook = document.getElementById('btn-treasure-book');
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
  const soundOn = audio.ambientEnabled;
  optSoundToggle.textContent = soundOn ? 'On' : 'Off';
  optSoundToggle.classList.toggle('active', soundOn);
  if (optMusicToggle) {
    optMusicToggle.textContent = audio.musicEnabled ? 'On' : 'Off';
    optMusicToggle.classList.toggle('active', audio.musicEnabled);
  }

  optCamera.textContent = cameraController.getPresetName();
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
}

function updateFishingHUD(school = shrineFishing.nearby(boat.position, elapsed)) {
  btnFish.hidden = !school || cormorant.busy;
  btnFish.disabled = gameState !== 'playing' || settingsOpen || journal.open || btnFish.hidden;
}

function sendCormorant() {
  if (gameState !== 'playing' || settingsOpen || journal.open || cormorant.busy) return;
  const school = shrineFishing.nearby(boat.position, elapsed);
  if (!school) return;
  const spot = pickDiveSpot(school, boat.position, [...world.colliders, ...shrines.colliders, ...ruins.colliders]);
  if (!spot) {
    showToast('No clear water to dive into here');
    return;
  }
  if (cormorant.launch(new THREE.Vector3(spot.x, 0, spot.z), journal.rollTreasure(school.source), school.habitat)) {
    shrineFishing.recordLaunch(school, spot, elapsed);
    saveJourney();
  }
  updateFishingHUD(school);
}

function recordCatch(catchEntry, fish) {
  const released = journal.record(catchEntry);
  if (released) boat.fishRelease.begin(fish, boat.hullTiltGroup, elapsed);
  return !released;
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
  if (!cormorant || gameState !== 'title') return;
  if (savedJourney) {
    restoreBoat(savedJourney.boat);
    restoreFishingSchools(shrineFishing, savedJourney, elapsed);
    cameraController.initialized = false;
  }
  autoUnlockAudio();
  audio.playJourneyIntro();
  closeSettings();
  gameState = 'playing';
  titleScreen.classList.remove('active');
  titleScreen.inert = true;
  uiOverlay.classList.remove('title-hidden');
  uiOverlay.inert = uiOverlay.classList.contains('hidden-ui');
  syncSettingsUI();
  if (!savedJourney && shrineFishing.firstLaunchPending) showToast('Follow the floating lantern to the first shrine');
  saveJourney();
}

function returnToTitle() {
  saveJourney();
  closeSettings();
  audio.stopNarration();
  journal.clearReveals();
  gameState = 'title';
  cormorant.reset();
  boat.fishRelease.reset();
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
let nextSaveAt = 0;

function restoreBoat({ x, z, heading, lanternOn }) {
  boat.reset();
  boat.position.set(x, 0, z);
  boat.heading = heading;
  boat.root.position.copy(boat.position);
  boat.root.rotation.y = heading;
  boat.setLanternOn(lanternOn);
}

function saveJourney() {
  if (gameState !== 'playing' || !boat) return;
  savedJourney = captureJourney({ seed: worldSeed, boat, shrines, shrineFishing }, elapsed);
  writeJourneySave(undefined, savedJourney);
  btnStartJourney.textContent = 'Continue Journey';
  nextSaveAt = elapsed + 4;
}

function syncPageActivity() {
  audio.setPageActive(document.visibilityState === 'visible' && document.hasFocus());
}

syncPageActivity();
window.addEventListener('focus', syncPageActivity);
window.addEventListener('blur', () => audio.setPageActive(false));
window.addEventListener('pageshow', syncPageActivity);
window.addEventListener('pagehide', () => {
  audio.setPageActive(false);
  saveJourney();
});
document.addEventListener('visibilitychange', () => {
  syncPageActivity();
  if (document.visibilityState === 'hidden') saveJourney();
});

function reseedWorld() {
  worldSeed = Math.floor(Math.random() * 999999);
  boat.reset();
  cormorant.reset();
  audio.stopNarration();
  journal.clearReveals();
  shrineFishing.reset();
  world.reseed(worldSeed);
  shrines.reseed(worldSeed);
  ruins.reseed(worldSeed);
  floatingLanterns.clear();
  cameraController.initialized = false;
  saveJourney();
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
optQuality.addEventListener('click', toggleQuality);
optVolume.addEventListener('input', (e) => {
  const pct = Number(e.target.value);
  optVolumeVal.textContent = `${pct}%`;
  audio.setVolume(pct / 100);
  if (pct > 0 && !audio.ctx) {
    autoUnlockAudio();
  }
});

btnFish.addEventListener('click', sendCormorant);
btnCatchBook.addEventListener('click', () => {
  if (gameState !== 'playing' || settingsOpen) return;
  resetJoystick();
  journal.openFishBook();
});
btnTreasureBook.addEventListener('click', () => {
  if (gameState !== 'playing' || settingsOpen) return;
  resetJoystick();
  journal.openTreasureBook(shrineFishing.nearby(boat.position, elapsed)?.source);
});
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
  if (gameState !== 'playing' || settingsOpen || journal.open || joyPointerId !== null) return;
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
  if (e.target === optSoundToggle) return;
  autoUnlockAudio();
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (journal.open) return;

  if (e.code === 'Escape') {
    if (settingsOpen) {
      closeSettings();
    } else {
      openSettings();
    }
    return;
  }

  if (gameState === 'title') {
    if (settingsOpen) return;
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const current = titleOptions.indexOf(document.activeElement);
      const direction = e.code === 'ArrowDown' ? 1 : -1;
      const next = current === -1
        ? (direction === 1 ? 0 : titleOptions.length - 1)
        : (current + direction + titleOptions.length) % titleOptions.length;
      e.preventDefault();
      titleOptions[next].focus();
      return;
    }
    if ((e.code === 'Enter' || e.code === 'Space') && document.activeElement === document.body) {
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

  const allColliders = world.colliders.concat(shrines.colliders, ruins.colliders);

  if (gameState === 'title' && !savedJourney) {
    const auto = computeTitleAutopilotInput(elapsed, allColliders);
    input.forward = auto.forward;
    input.backward = auto.backward;
    input.left = auto.left;
    input.right = auto.right;
    input.brake = auto.brake;
  } else if (gameState === 'title' || settingsOpen || journal.open) {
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

  // Stream procedural flooded forest chunks around the boat
  world.update(boat.position, elapsed);

  // Stream & animate submerged river shrines (only awaken once player starts journey!)
  shrines.update(
    dt,
    elapsed,
    boat,
    water,
    audio,
    (_, shrine) => {
      if (shrine) {
        shrineFishing.attract(shrine, elapsed);
        if (shrine.id === FIRST_SHRINE_ID && shrineFishing.firstLaunchPending) {
          showToast('Fish are gathering. Send your cormorant when you’re ready.');
        } else {
          showToast(shrine.habitat === 'reeds' ? 'Reed shallows · Fish are gathering' : 'Open water · Fish are gathering');
        }
        floatingLanterns.releaseFromPosition(shrine.x, 2.35, shrine.z, elapsed, water, audio);
      }
    },
    gameState === 'playing'
  );
  ruins.update(boat.position, world.colliders, shrines.colliders, elapsed);
  let school = null;
  let guideShrine = null;
  if (gameState === 'playing') {
    const ruin = ruins.nearest(boat.position, RUIN_VISIT_RADIUS);
    if (ruin && shrineFishing.visitRuin(ruin, elapsed)) {
      showToast(`${ruin.model.name} · Better treasure odds here`);
    }
    school = shrineFishing.nearby(boat.position, elapsed);
    const firstShrine = shrines.shrines.get(FIRST_SHRINE_ID);
    if (shrineFishing.firstLaunchPending && !firstShrine.lit && !firstShrine.lighting) guideShrine = firstShrine;
    if (elapsed >= nextSaveAt) saveJourney();
  }
  cormorant.update(dt, elapsed, water, recordCatch, (strength) => audio.playFishJump(strength * 0.75), allColliders, school);
  if (gameState === 'playing') updateFishingHUD(school);
  shrineFishing.showRipples(school, boat.position, elapsed, water);
  floatingLanterns.updateShrineGuide(guideShrine, boat.position, elapsed);

  // Drift released rising sky lanterns
  floatingLanterns.update(dt, elapsed);

  // Update atmospheric lighting, drifting mist, fireflies, and falling blossom petals
  atmosphere.update(elapsed, dt, boat.position);

  // Follow the hunt from above, then settle back into the boat view on the return.
  const fishingFocus = gameState === 'playing' && cormorant.busy ? cormorant.root.getWorldPosition(birdWorld) : null;
  cameraController.update(dt, boat, fishingFocus, cormorant.hunting);

  // Update water shader uniforms & render real-time planar reflection
  const lanternPos = boat.getLanternWorldPosition();
  water.update(elapsed, boat.position, lanternPos, boat.lanternOn ? 1.0 : 0.0);
  water.renderReflection();

  // Ambient soundscape & reactive moving-water updates
  audio.update(dt);

  // Render final frame
  renderer.render(scene, camera);
  const gameplayVisible = audio.pageActive && gameState === 'playing' && !settingsOpen && !uiOverlay.inert;
  audio.setNarrationPaused(!gameplayVisible || journal.open);
  journal.update(dt, gameplayVisible);

}

async function boot() {
  setLoadingProgress(18, 'Gathering moonlit mist & stars…');
  await nextFrame();
  atmosphere = new Atmosphere(scene);
  water = new WaterSystem(renderer, scene, camera);

  setLoadingProgress(48, 'Growing the flooded blossom forest…');
  await nextFrame();
  world = new ProceduralWorld(scene, worldSeed);
  shrines = new SubmergedShrineSystem(scene, worldSeed, { geometry: world.lilyGeo, material: world.lilyMaterial });
  ruins = new RiverRuins(scene, worldSeed);

  setLoadingProgress(76, 'Crafting the sampan & silk lantern…');
  await nextFrame();
  floatingLanterns = new FloatingLanternSystem(scene);
  boat = new BoatAndBoatman(scene);
  buildTitleLantern(boat.lanternPivot);
  cormorant = new Cormorant(scene, boat.hullTiltGroup, boat.wovenMat);
  cameraController = new CameraController(camera, canvas);
  if (savedJourney) {
    restoreBoat(savedJourney.boat);
    shrines.restoreLit(savedJourney.litShrineIds);
    btnStartJourney.textContent = 'Continue Journey';
  }
  world.update(boat.position, 0);
  shrines.update(0, 0, boat, water, audio, null, false);
  ruins.update(boat.position, world.colliders, shrines.colliders, 0);

  setLoadingProgress(94, 'Warming the night reflections…');
  await nextFrame();
  audio.setVolume(0.7);
  syncSettingsUI();
  water.addRipple(-0.8, 1.5, 0.0, 0.35);

  // Pre-warm camera, shaders, and first reflection frame behind the loading veil
  cameraController.update(0.016, boat);
  water.update(0, boat.position, boat.getLanternWorldPosition(), boat.lanternOn ? 1.0 : 0.0);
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
