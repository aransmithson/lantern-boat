import * as THREE from 'three';

const PRESETS = [
  {
    name: 'Painterly',
    yawOffset: -0.44,
    distance: 10.6,
    height: 3.15,
    lookAhead: 9.5,
    lookRight: 1.45,
    lookHeight: 3.55
  },
  {
    name: 'Stern',
    yawOffset: 0.0,
    distance: 9.2,
    height: 3.6,
    lookAhead: 10.0,
    lookRight: 0.0,
    lookHeight: 2.85
  },
  {
    name: 'Wide Vista',
    yawOffset: -0.32,
    distance: 15.8,
    height: 5.8,
    lookAhead: 12.0,
    lookRight: 1.2,
    lookHeight: 4.1
  }
];

const HUNT_VIEW_TRANSITION = 1.25;

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.presetIndex = 0;
    this.userYaw = 0;
    this.userPitch = 0;
    this.zoomScale = 1.0;

    // Active pointer tracking (supports mouse drag + single-finger orbit + two-finger pinch zoom)
    this.pointers = new Map();
    this.lastPinchDist = 0;

    this.currentPos = new THREE.Vector3(-4.5, 3.2, 9.5);
    this.currentLookAt = new THREE.Vector3(1.2, 3.5, -9.0);
    this.overheadLook = new THREE.Vector3();
    this.overheadPos = new THREE.Vector3();
    this.overheadProgress = 0;
    this.initialized = false;

    this.updateResponsiveFov();
    this._bindEvents();
  }

  getPresetName() {
    return PRESETS[this.presetIndex].name;
  }

  cyclePreset() {
    this.presetIndex = (this.presetIndex + 1) % PRESETS.length;
    this.userYaw = 0;
    this.userPitch = 0;
    this.zoomScale = 1.0;
    return this.getPresetName();
  }

  /**
   * Adapts vertical FOV cleanly for tall mobile portrait screens so the boat,
   * blossom trees, shrines, and moon frame naturally without horizontal cropping.
   */
  updateResponsiveFov() {
    const aspect = this.camera.aspect || 1;
    if (aspect < 1.0) {
      // Smoothly widen vertical FOV from 48° at square to ~64° on tall 9:19 phones
      const portraitAmount = THREE.MathUtils.clamp((1.0 - aspect) / 0.55, 0, 1);
      this.camera.fov = THREE.MathUtils.lerp(50, 64, portraitAmount);
    } else {
      this.camera.fov = 48;
    }
    this.camera.updateProjectionMatrix();
  }

  _bindEvents() {
    this.domElement.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.pointers.size === 1) {
        this.userYaw -= dx * 0.0052;
        this.userPitch = THREE.MathUtils.clamp(this.userPitch + dy * 0.0042, -0.32, 0.72);
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.zoomScale = THREE.MathUtils.clamp(this.zoomScale + delta * 0.0035, 0.58, 1.85);
        }
        this.lastPinchDist = dist;
      }
    });

    const releasePointer = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.lastPinchDist = 0;
      }
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomScale = THREE.MathUtils.clamp(this.zoomScale + e.deltaY * 0.0008, 0.58, 1.85);
      },
      { passive: false }
    );
  }

  update(dt, boat, fishingFocus, hunting = false) {
    const preset = PRESETS[this.presetIndex];
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 1.0;
    const portraitFactor = isPortrait ? THREE.MathUtils.clamp((1.0 - aspect) / 0.55, 0, 1) : 0;

    // On vertical mobile screens, pull back slightly & center the boat a bit more so framing feels cinematic
    const yawOffset = THREE.MathUtils.lerp(preset.yawOffset, preset.yawOffset * 0.55, portraitFactor);
    const totalYaw = boat.heading + yawOffset + this.userYaw;
    const dist = preset.distance * (1.0 + portraitFactor * 0.24) * this.zoomScale;
    const height = Math.max(
      0.85,
      (preset.height + portraitFactor * 0.75 + this.userPitch * 7.5) * Math.sqrt(this.zoomScale)
    );

    const desiredPos = new THREE.Vector3(
      boat.position.x + Math.sin(totalYaw) * dist,
      height,
      boat.position.z + Math.cos(totalYaw) * dist
    );

    const fwdX = -Math.sin(boat.heading);
    const fwdZ = -Math.cos(boat.heading);
    const rightX = Math.cos(boat.heading);
    const rightZ = -Math.sin(boat.heading);

    const orbitBlend = Math.min(1, (Math.abs(this.userYaw) + Math.abs(this.userPitch)) * 1.1);
    const ahead = THREE.MathUtils.lerp(preset.lookAhead, 1.5, orbitBlend);
    const sideShift = THREE.MathUtils.lerp(preset.lookRight * (1 - portraitFactor * 0.65), 0.0, orbitBlend);
    const lookY = THREE.MathUtils.lerp(preset.lookHeight + portraitFactor * 0.55, 1.65, orbitBlend);

    const desiredLook = new THREE.Vector3(
      boat.position.x + fwdX * ahead + rightX * sideShift,
      lookY,
      boat.position.z + fwdZ * ahead + rightZ * sideShift
    );
    if (fishingFocus) {
      const dx = fishingFocus.x - boat.position.x;
      const dz = fishingFocus.z - boat.position.z;
      const sinYaw = Math.sin(totalYaw);
      const cosYaw = Math.cos(totalYaw);
      const halfWidth = Math.abs(dx * cosYaw - dz * sinYaw) * 0.5 + 1.25;
      const halfDepth = Math.abs(dx * sinYaw + dz * cosYaw) * 0.5;
      const verticalSlope = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const horizontalSlope = verticalSlope * aspect;
      const halfHeight = Math.abs(fishingFocus.y - 1.2) * 0.5 + 1.5;
      const framedDistance = halfDepth + Math.max(
        dist - halfDepth,
        halfWidth / (horizontalSlope * 0.82),
        halfHeight / (verticalSlope * 0.82)
      );
      desiredLook.set(
        boat.position.x + dx * 0.5,
        (1.2 + Math.max(0.45, fishingFocus.y)) * 0.5,
        boat.position.z + dz * 0.5
      );
      desiredPos.set(
        desiredLook.x + sinYaw * framedDistance,
        height + Math.max(0, desiredLook.y - 1.2),
        desiredLook.z + cosYaw * framedDistance
      );
    }

    const overhead = Boolean(fishingFocus && hunting);
    this.overheadProgress = THREE.MathUtils.clamp(
      this.overheadProgress + (overhead ? dt : -dt) / HUNT_VIEW_TRANSITION,
      0,
      1
    );
    if (fishingFocus && this.overheadProgress > 0) {
      this.overheadLook.copy(fishingFocus);
      this.overheadLook.y = Math.max(0, fishingFocus.y);
      // Keep the camera above the canopy and just off vertical so screen-up stays stable.
      const clearance = Math.max(12, 17 * this.zoomScale);
      const cameraY = Math.max(36, this.overheadLook.y + clearance);
      const setback = (cameraY - this.overheadLook.y) * 0.16;
      this.overheadPos.set(
        this.overheadLook.x + Math.sin(totalYaw) * setback,
        cameraY,
        this.overheadLook.z + Math.cos(totalYaw) * setback
      );
    }
    const overheadBlend = THREE.MathUtils.smoothstep(this.overheadProgress, 0, 1);
    desiredPos.lerp(this.overheadPos, overheadBlend);
    desiredLook.lerp(this.overheadLook, overheadBlend);

    if (!this.initialized) {
      this.currentPos.copy(desiredPos);
      this.currentLookAt.copy(desiredLook);
      this.initialized = true;
    } else {
      const posSmooth = 1 - Math.exp(-dt * (fishingFocus ? 7 : 4.2));
      const lookSmooth = 1 - Math.exp(-dt * (fishingFocus ? 7 : 5.2));
      this.currentPos.lerp(desiredPos, posSmooth);
      this.currentLookAt.lerp(desiredLook, lookSmooth);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }
}
