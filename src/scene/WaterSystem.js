import * as THREE from 'three';
import { ATMOSPHERE_UNIFORMS, SKY_COLOR_GLSL, SUN_DIRECTION } from './AtmosphereFog.js';

const MAX_RIPPLES = 24;

/**
 * Generates a truly seamless, tileable procedural tangent-space Water Normal Map
 * using multi-directional periodic waves and periodic smooth value noise so water
 * ripples look organic, liquid, and completely free of tiling seams.
 */
function createSeamlessWaterNormalMap(size = 256) {
  const heights = new Float32Array(size * size);
  const TAU = Math.PI * 2;

  // Periodic multi-directional Gerstner-like wave components (integer frequencies guarantee 100% seamless wrap!)
  const waves = [
    { fx: 2, fy: 1, amp: 0.24, ph: 0.4 },
    { fx: -1, fy: 3, amp: 0.20, ph: 1.7 },
    { fx: 3, fy: -2, amp: 0.16, ph: 2.9 },
    { fx: -4, fy: -2, amp: 0.12, ph: 0.9 },
    { fx: 2, fy: 5, amp: 0.10, ph: 4.1 },
    { fx: -5, fy: 3, amp: 0.08, ph: 2.2 },
    { fx: 6, fy: -4, amp: 0.06, ph: 5.3 },
    { fx: -3, fy: -7, amp: 0.05, ph: 1.1 },
    { fx: 9, fy: 4, amp: 0.035, ph: 3.6 },
    { fx: -7, fy: 9, amp: 0.03, ph: 0.2 },
    { fx: 13, fy: -8, amp: 0.02, ph: 4.8 },
    { fx: -11, fy: -12, amp: 0.018, ph: 2.5 }
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (let i = 0; i < waves.length; i++) {
        const w = waves[i];
        const arg = (u * w.fx + v * w.fy) * TAU + w.ph;
        // Slightly sharpened trochoidal ripple profile (rounder troughs, crisper crests)
        const s = Math.sin(arg);
        h += (s + 0.18 * Math.sin(arg * 2.0)) * w.amp;
      }
      heights[y * size + x] = h;
    }
  }

  // Convert periodic heightfield into RGB tangent-space normal map via central differences
  const data = new Uint8Array(size * size * 4);
  const strength = 2.4;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export class WaterSystem {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.rippleData = new Array(MAX_RIPPLES).fill(null).map(() => new THREE.Vector4(0, 0, -100, 0));
    this.nextRippleIndex = 0;

    // Planar reflection resources
    const rtWidth = Math.min(1024, Math.floor(window.innerWidth * 0.65));
    const rtHeight = Math.min(1024, Math.floor(window.innerHeight * 0.65));
    this.renderTarget = new THREE.WebGLRenderTarget(Math.max(256, rtWidth), Math.max(256, rtHeight), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true
    });

    this.virtualCamera = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    this.reflectorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.normal = new THREE.Vector3(0, 1, 0);
    this.reflectorWorldPosition = new THREE.Vector3();
    this.cameraWorldPosition = new THREE.Vector3();
    this.rotationMatrix = new THREE.Matrix4();
    this.lookAtPosition = new THREE.Vector3(0, 0, -1);
    this.clipPlane = new THREE.Vector4();
    this.view = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.q = new THREE.Vector4();

    this._createWaterMesh();
  }

  _createWaterMesh() {
    // Dark murky underwater lakebed so translucent water shows shadowy depth & submerged roots/fish
    const bedGeo = new THREE.PlaneGeometry(420, 420, 1, 1);
    bedGeo.rotateX(-Math.PI / 2);
    const bedMat = new THREE.MeshBasicMaterial({
      color: 0x050e14,
      fog: false
    });
    this.lakebedMesh = new THREE.Mesh(bedGeo, bedMat);
    this.lakebedMesh.position.y = -2.1;
    this.lakebedMesh.renderOrder = -1;
    this.scene.add(this.lakebedMesh);

    const geo = new THREE.PlaneGeometry(420, 420, 1, 1);
    geo.rotateX(-Math.PI / 2);

    this.waterNormalMap = createSeamlessWaterNormalMap(256);
    this.waterNormalMap.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...ATMOSPHERE_UNIFORMS,
        uReflectMap: { value: this.renderTarget.texture },
        uNormalMap: { value: this.waterNormalMap },
        uTextureMatrix: { value: this.textureMatrix },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uLanternPos: { value: new THREE.Vector3(0, 1.5, 0) },
        uLanternIntensity: { value: 1.0 },
        uRipples: { value: this.rippleData }
      },
      vertexShader: /* glsl */ `
        uniform mat4 uTextureMatrix;
        varying vec4 vReflectUv;
        varying vec3 vWorldPos;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vReflectUv = uTextureMatrix * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${SKY_COLOR_GLSL}
        uniform sampler2D uReflectMap;
        uniform sampler2D uNormalMap;
        uniform float uTime;
        uniform vec3 uCameraPos;
        uniform vec3 uSunDir;
        uniform vec3 uLanternPos;
        uniform float uLanternIntensity;
        uniform vec4 uRipples[${MAX_RIPPLES}];

        varying vec4 vReflectUv;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = rot * p * 2.05;
            a *= 0.5;
          }
          return v;
        }

        vec2 sampleNormalSlope(vec2 uv) {
          vec3 n = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
          return n.xy / max(n.z, 0.25);
        }

        void main() {
          vec2 xz = vWorldPos.xz;
          vec3 toCam = uCameraPos - vWorldPos;
          float dist = length(toCam);
          vec3 viewDir = toCam / max(dist, 0.0001);
          float t = uTime;

          // 3 counter-drifting seamless normal-map octaves for authentic, organic liquid ripples
          mat2 rotB = mat2(0.848, 0.530, -0.530, 0.848);
          mat2 rotC = mat2(0.616, -0.788, 0.788, 0.616);

          vec2 slopeA = sampleNormalSlope(xz * 0.068 + vec2(t * 0.011, -t * 0.008));
          vec2 slopeB = sampleNormalSlope((rotB * xz) * 0.148 + vec2(-t * 0.015, t * 0.013));
          vec2 slopeC = sampleNormalSlope((rotC * xz) * 0.340 + vec2(t * 0.022, t * 0.018));

          // Fade ultra-fine capillary detail smoothly with distance so horizon stays silky
          float nearDetail = 1.0 - smoothstep(14.0, 52.0, dist);
          vec2 surfaceSlope = slopeA * 0.105 + slopeB * 0.072 + slopeC * (0.042 * nearDetail);

          // Dynamic expanding concentric capillary ripples from boat wake & punting pole
          float rippleCrest = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            float age = t - rp.z;
            if (age > 0.0 && age < 4.8 && rp.w > 0.001) {
              vec2 dvec = xz - rp.xy;
              float r = length(dvec);
              float radius = age * 2.15;
              float band = r - radius;
              // Soft multi-ring damped capillary wave train (2-3 delicate concentric rings)
              float env = exp(-band * band * 1.45) * exp(-age * 0.86) * rp.w;
              float wave = sin(band * 13.5);
              vec2 dir = dvec / max(r, 0.001);
              surfaceSlope += dir * wave * env * 0.34;
              rippleCrest += smoothstep(0.25, 1.0, wave) * env * 0.22;
            }
          }

          vec3 normal = normalize(vec3(-surfaceSlope.x, 1.0, -surfaceSlope.y));

          // Sample softened planar reflection broken up naturally by the multi-scale water ripples
          vec4 projUv = vReflectUv;
          vec2 uv = projUv.xy / max(projUv.w, 0.0001);
          float distAtten = clamp(1.0 - dist * 0.0055, 0.25, 1.0);
          vec2 distortedUv = uv + surfaceSlope * (0.20 + 0.18 * distAtten);
          distortedUv = clamp(distortedUv, vec2(0.004), vec2(0.996));

          vec2 blurOff = vec2(0.0030, 0.0042);
          vec3 reflColor = (
            texture2D(uReflectMap, distortedUv).rgb * 0.50 +
            texture2D(uReflectMap, clamp(distortedUv + blurOff, vec2(0.003), vec2(0.997))).rgb * 0.25 +
            texture2D(uReflectMap, clamp(distortedUv - blurOff, vec2(0.003), vec2(0.997))).rgb * 0.25
          );
          reflColor *= vec3(0.54, 0.62, 0.70);

          // Rich organic midnight water body: deep jade-indigo + submerged mossy patches + silky current caustics
          float mossMacro = fbm(xz * 0.095 + vec2(3.1, 7.4));
          float mossFine = fbm(xz * 0.34 - vec2(1.7, 4.2));
          float currentA = noise(xz * 0.26 + surfaceSlope * 1.8 + vec2(t * 0.04, -t * 0.03));
          float currentB = noise((rotB * xz) * 0.36 - surfaceSlope * 1.4 - vec2(t * 0.035, t * 0.045));
          float silkVeins = pow(1.0 - abs(currentA - currentB), 5.0) * (0.45 + 0.55 * nearDetail);

          vec3 deepWater = vec3(0.004, 0.012, 0.019);
          vec3 shallowMoss = vec3(0.013, 0.029, 0.025);
          vec3 murkyTint = vec3(0.023, 0.033, 0.027);
          vec3 causticTint = vec3(0.030, 0.056, 0.070);

          vec3 waterBody = mix(deepWater, shallowMoss, smoothstep(0.32, 0.74, mossMacro));
          waterBody = mix(waterBody, murkyTint, smoothstep(0.54, 0.84, mossMacro * mossFine * 1.48) * 0.58);
          waterBody += causticTint * silkVeins * 0.55;

          // Subtle sky-facing liquid sheen across wave slopes so ripples are always gently readable
          float slopeSheen = clamp(length(surfaceSlope) * 1.65, 0.0, 1.0);
          waterBody += vec3(0.014, 0.026, 0.036) * slopeSheen * (0.4 + 0.6 * nearDetail);

          // Calm velvet Fresnel reflectivity (balanced, not mirror-chrome)
          float ndotv = max(dot(normal, viewDir), 0.0);
          float fresnel = 0.09 + 0.37 * pow(1.0 - ndotv, 2.5);

          vec3 col = mix(waterBody, reflColor, fresnel);

          // Organic broken silvery-blue moonpath glints across the liquid ripples
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float ndoth = max(dot(normal, halfVec), 0.0);
          float moonSparkle = pow(ndoth, 180.0) * 0.62;
          float moonSheen = pow(ndoth, 34.0) * 0.09;
          col += vec3(0.68, 0.84, 1.0) * (moonSparkle + moonSheen);

          // Warm Hội An lantern candlelight breaking organically across individual water ripples
          if (uLanternIntensity > 0.01) {
            vec3 toLantern = uLanternPos - vWorldPos;
            float lDist = length(toLantern);
            vec3 lDir = toLantern / max(lDist, 0.001);
            vec3 lHalf = normalize(lDir + viewDir);
            float lNdoth = max(dot(normal, lHalf), 0.0);
            float lGlint = pow(lNdoth, 64.0) * 0.68;
            float lBroad = pow(lNdoth, 14.0) * 0.14;
            float lAtten = 1.0 / (1.0 + lDist * lDist * 0.17);
            col += vec3(1.0, 0.48, 0.15) * (lGlint + lBroad + 0.05) * lAtten * uLanternIntensity;
          }

          // Delicate silvery-blue highlights catching expanding pole & boat wake crests
          col += vec3(0.28, 0.44, 0.56) * rippleCrest;

          // Sky-matched linear aerial fog so distant water merges 100% seamlessly into the horizon & trees
          vec3 rayDir = normalize(vWorldPos - uCameraPos);
          vec3 horizonFogCol = computeNightSkyColor(vec3(rayDir.x, max(0.0, rayDir.y), rayDir.z));
          float fogFactor = computeAerialFogFactor(vWorldPos, uCameraPos);
          col = mix(col, horizonFogCol, fogFactor);

          // Slightly transparent near-field water smoothly becoming opaque at grazing angles & in fog
          float waterAlpha = clamp(
            mix(0.64, 0.94, pow(1.0 - ndotv, 1.5)) + fogFactor * 0.55 + rippleCrest * 0.25,
            0.62,
            1.0
          );

          gl_FragColor = vec4(col, waterAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0;
    this.mesh.renderOrder = 1;
    this.scene.add(this.mesh);
  }

  addRipple(x, z, time, strength = 0.7) {
    this.rippleData[this.nextRippleIndex].set(x, z, time, strength);
    this.nextRippleIndex = (this.nextRippleIndex + 1) % MAX_RIPPLES;
  }

  resize(width, height, qualityScale = 0.65) {
    this._qualityScale = qualityScale;
    const maxDim = qualityScale < 0.5 ? 512 : 1024;
    const rtW = Math.max(256, Math.min(maxDim, Math.floor(width * qualityScale)));
    const rtH = Math.max(256, Math.min(maxDim, Math.floor(height * qualityScale)));
    this.renderTarget.setSize(rtW, rtH);
  }

  update(time, focusPos, lanternPos, lanternIntensity) {
    this.mesh.position.x = focusPos.x;
    this.mesh.position.z = focusPos.z;
    if (this.lakebedMesh) {
      this.lakebedMesh.position.x = focusPos.x;
      this.lakebedMesh.position.z = focusPos.z;
    }
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uCameraPos.value.copy(this.camera.position);
    if (lanternPos) {
      this.material.uniforms.uLanternPos.value.copy(lanternPos);
    }
    this.material.uniforms.uLanternIntensity.value = lanternIntensity;
  }

  renderReflection() {
    this.mesh.updateMatrixWorld();
    this.camera.updateMatrixWorld();

    this.reflectorWorldPosition.setFromMatrixPosition(this.mesh.matrixWorld);
    this.cameraWorldPosition.setFromMatrixPosition(this.camera.matrixWorld);

    this.rotationMatrix.extractRotation(this.mesh.matrixWorld);
    this.normal.set(0, 1, 0);

    this.view.subVectors(this.reflectorWorldPosition, this.cameraWorldPosition);
    if (this.view.dot(this.normal) > 0) return;

    this.view.reflect(this.normal).negate();
    this.view.add(this.reflectorWorldPosition);

    this.rotationMatrix.extractRotation(this.camera.matrixWorld);
    this.lookAtPosition.set(0, 0, -1);
    this.lookAtPosition.applyMatrix4(this.rotationMatrix);
    this.lookAtPosition.add(this.cameraWorldPosition);

    this.target.subVectors(this.reflectorWorldPosition, this.lookAtPosition);
    this.target.reflect(this.normal).negate();
    this.target.add(this.reflectorWorldPosition);

    this.virtualCamera.position.copy(this.view);
    this.virtualCamera.up.set(0, 1, 0);
    this.virtualCamera.up.applyMatrix4(this.rotationMatrix);
    this.virtualCamera.up.reflect(this.normal);
    this.virtualCamera.lookAt(this.target);

    this.virtualCamera.far = this.camera.far;
    this.virtualCamera.near = this.camera.near;
    this.virtualCamera.fov = this.camera.fov;
    this.virtualCamera.aspect = this.camera.aspect;
    this.virtualCamera.updateMatrixWorld();
    this.virtualCamera.projectionMatrix.copy(this.camera.projectionMatrix);

    // Build texture projection matrix
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);

    // Oblique near-plane clipping at y = 0 so submerged geometry doesn't pollute the reflection
    this.reflectorPlane.setFromNormalAndCoplanarPoint(this.normal, this.reflectorWorldPosition);
    this.reflectorPlane.applyMatrix4(this.virtualCamera.matrixWorldInverse);

    this.clipPlane.set(
      this.reflectorPlane.normal.x,
      this.reflectorPlane.normal.y,
      this.reflectorPlane.normal.z,
      this.reflectorPlane.constant
    );

    const projectionMatrix = this.virtualCamera.projectionMatrix;
    this.q.x = (Math.sign(this.clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0];
    this.q.y = (Math.sign(this.clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5];
    this.q.z = -1.0;
    this.q.w = (1.0 + projectionMatrix.elements[10]) / projectionMatrix.elements[14];

    this.clipPlane.multiplyScalar(2.0 / this.clipPlane.dot(this.q));

    projectionMatrix.elements[2] = this.clipPlane.x;
    projectionMatrix.elements[6] = this.clipPlane.y;
    projectionMatrix.elements[10] = this.clipPlane.z + 1.0 - 0.003;
    projectionMatrix.elements[14] = this.clipPlane.w;

    const currentRenderTarget = this.renderer.getRenderTarget();
    const currentShadowAutoUpdate = this.renderer.shadowMap.autoUpdate;

    this.mesh.visible = false;
    if (this.lakebedMesh) this.lakebedMesh.visible = false;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.state.buffers.depth.setMask(true);
    this.renderer.clear();
    this.renderer.render(this.scene, this.virtualCamera);

    this.renderer.shadowMap.autoUpdate = currentShadowAutoUpdate;
    this.renderer.setRenderTarget(currentRenderTarget);
    this.mesh.visible = true;
    if (this.lakebedMesh) this.lakebedMesh.visible = true;
  }
}
