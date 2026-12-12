import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CAMERA_ELEVATION = 0.24;
const FRAME_PADDING = 1.24;

export class CollectiblePreview {
  constructor() {
    this.renderer = null;
    this.host = null;
    this.scene = new THREE.Scene();
    this.scene.environmentIntensity = 0.65;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    this.camera.position.set(0, Math.sin(CAMERA_ELEVATION) * 5, Math.cos(CAMERA_ELEVATION) * 5);
    this.camera.lookAt(0, 0, 0);

    this.pivot = new THREE.Group();
    this.centeredModel = new THREE.Group();
    this.pivot.add(this.centeredModel);
    this.scene.add(this.pivot);

    const key = new THREE.DirectionalLight(0xffe5be, 2.4);
    key.position.set(-3, 4, 5);
    const rim = new THREE.DirectionalLight(0xaddefd, 1.8);
    rim.position.set(3, 2, -3);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xe3eef4, 0xa9663e, 1.1));
  }

  get available() {
    return this.renderer !== null;
  }

  initRenderer(host) {
    const canvas = host.ownerDocument.createElement('canvas');
    try {
      const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
      if (!context) return false;
      this.renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    } catch {
      return false;
    }

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.motion = host.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)');

    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none'
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.prepareEnvironment();
      this.dirty = true;
    });
    this.prepareEnvironment();
    return true;
  }

  prepareEnvironment() {
    // Softbox reflections make polished gold and glazed surfaces read as such.
    this.environment?.dispose();
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(room, 0.06);
    this.scene.environment = this.environment.texture;
    pmrem.dispose();
    room.dispose();
  }

  // The host supplies the layout and positioning. The model remains caller-owned.
  show(host, model) {
    if (host && host === this.host && model === this.centeredModel.children[0]) return true;
    this.hide();
    if (!host || !model) return false;
    if (!this.renderer && !this.initRenderer(host)) return false;

    this.pivot.rotation.set(0, 0, 0);
    this.pivot.scale.setScalar(1);
    this.centeredModel.position.set(0, 0, 0);
    this.centeredModel.add(model);
    this.pivot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model, true);
    const size = bounds.getSize(new THREE.Vector3());
    const longestSide = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longestSide) || longestSide <= 0) {
      this.centeredModel.clear();
      return false;
    }

    const scale = 2 / longestSide;
    this.pivot.scale.setScalar(scale);
    bounds.getCenter(this.centeredModel.position).negate();
    const horizontal = Math.hypot(size.x, size.z);
    this.halfWidth = horizontal * scale * 0.5;
    this.halfHeight = (size.y * Math.cos(CAMERA_ELEVATION)
      + horizontal * Math.sin(CAMERA_ELEVATION)) * scale * 0.5;

    this.host = host;
    this.elapsed = 0;
    this.width = 0;
    this.height = 0;
    this.dirty = true;
    host.append(this.renderer.domElement);
    this.update(0);
    return true;
  }

  hide() {
    this.host = null;
    this.renderer?.domElement.remove();
    this.centeredModel.clear();
  }

  update(dt) {
    if (!this.host) return;

    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) {
      this.dirty = true;
      return;
    }

    const pixelRatio = Math.min(this.host.ownerDocument.defaultView.devicePixelRatio, 2);
    const resized = width !== this.width || height !== this.height || pixelRatio !== this.pixelRatio;
    if (resized) {
      this.width = width;
      this.height = height;
      this.pixelRatio = pixelRatio;
      this.renderer.setDrawingBufferSize(width, height, pixelRatio);

      const aspect = width / height;
      const halfHeight = Math.max(this.halfHeight, this.halfWidth / aspect) * FRAME_PADDING;
      this.camera.left = -halfHeight * aspect;
      this.camera.right = halfHeight * aspect;
      this.camera.top = halfHeight;
      this.camera.bottom = -halfHeight;
      this.camera.updateProjectionMatrix();
    }

    const reducedMotion = this.motion.matches;
    if (reducedMotion && this.reducedMotion && !resized && !this.dirty) return;
    this.reducedMotion = reducedMotion;
    if (!reducedMotion) this.elapsed += dt;
    const turn = reducedMotion ? 0 : Math.sin(this.elapsed * 0.86);
    this.pivot.rotation.y = -0.22 + turn * 0.46;
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }
}
