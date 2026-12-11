import * as THREE from 'three';
import { ATMOSPHERE_UNIFORMS, SKY_COLOR_GLSL, SUN_DIRECTION } from './AtmosphereFog.js';

const MAX_RIPPLES = 24;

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

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...ATMOSPHERE_UNIFORMS,
        uReflectMap: { value: this.renderTarget.texture },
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

        void main() {
          vec2 xz = vWorldPos.xz;
          vec3 toCam = uCameraPos - vWorldPos;
          float dist = length(toCam);
          vec3 viewDir = toCam / max(dist, 0.0001);

          // Very gentle glassy micro-waves so reflection remains calm and painterly like the reference
          float t = uTime;
          float w1 = sin(xz.x * 0.72 + t * 0.65) * cos(xz.y * 0.62 - t * 0.48);
          float w2 = sin(xz.x * 1.95 - xz.y * 1.35 + t * 1.1) * 0.35;
          float w3 = (noise(xz * 0.55 + vec2(t * 0.14, -t * 0.11)) - 0.5) * 0.75;

          vec2 rippleGrad = vec2(
            cos(xz.x * 0.72 + t * 0.65) * 0.011 + w2 * 0.006,
            -sin(xz.y * 0.62 - t * 0.48) * 0.011 + w3 * 0.008
          );

          // Dynamic expanding circular ripples from boat wake & punting pole
          float rippleFoam = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            float age = t - rp.z;
            if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
              vec2 dvec = xz - rp.xy;
              float r = length(dvec);
              float radius = age * 2.25;
              float band = r - radius;
              float env = exp(-band * band * 2.6) * exp(-age * 0.92) * rp.w;
              float wave = sin(band * 11.0);
              vec2 dir = dvec / max(r, 0.001);
              rippleGrad += dir * wave * env * 0.095;
              rippleFoam += max(0.0, wave) * env * 0.16;
            }
          }

          // Sample softened planar reflection with slightly wider ripple breakup (less mirror-like)
          vec4 projUv = vReflectUv;
          vec2 uv = projUv.xy / max(projUv.w, 0.0001);
          float distAtten = clamp(1.0 - dist * 0.006, 0.25, 1.0);
          vec2 distortedUv = uv + rippleGrad * (0.68 + 0.62 * distAtten);
          distortedUv = clamp(distortedUv, vec2(0.004), vec2(0.996));

          // Soft 3-tap blur so reflections look silky and diffuse rather than sharp chrome
          vec2 blurOff = vec2(0.0032, 0.0045);
          vec3 reflColor = (
            texture2D(uReflectMap, distortedUv).rgb * 0.50 +
            texture2D(uReflectMap, clamp(distortedUv + blurOff, vec2(0.003), vec2(0.997))).rgb * 0.25 +
            texture2D(uReflectMap, clamp(distortedUv - blurOff, vec2(0.003), vec2(0.997))).rgb * 0.25
          );
          reflColor *= vec3(0.54, 0.62, 0.70);

          // Deep midnight jade-indigo water body in linear space with subtle underwater moss variation
          float mossNoise = fbm(xz * 0.11 + vec2(3.1, 7.4));
          float fineMoss = fbm(xz * 0.38 - vec2(1.7, 4.2));
          vec3 deepWater = vec3(0.005, 0.013, 0.020);
          vec3 shallowMoss = vec3(0.014, 0.030, 0.026);
          vec3 murkyTint = vec3(0.024, 0.034, 0.028);

          vec3 waterBody = mix(deepWater, shallowMoss, smoothstep(0.32, 0.74, mossNoise));
          waterBody = mix(waterBody, murkyTint, smoothstep(0.55, 0.84, mossNoise * fineMoss * 1.45) * 0.58);

          // Subtler, calmer Fresnel reflectivity (soft velvet water instead of hard mirror)
          vec3 normal = normalize(vec3(-rippleGrad.x * 7.5, 1.0, -rippleGrad.y * 7.5));
          float ndotv = max(dot(normal, viewDir), 0.0);
          float fresnel = 0.09 + 0.36 * pow(1.0 - ndotv, 2.6);

          vec3 col = mix(waterBody, reflColor, fresnel);

          // Delicate silvery-blue moonpath shimmer
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float moonSpecTight = pow(max(dot(normal, halfVec), 0.0), 120.0) * 0.34;
          float moonSpecBroad = pow(max(dot(normal, halfVec), 0.0), 28.0) * 0.07;
          col += vec3(0.62, 0.78, 0.96) * (moonSpecTight + moonSpecBroad);

          // Soft warm candle-glow pool from the boat's Hội An silk lantern (toned down from mirror-bright)
          if (uLanternIntensity > 0.01) {
            vec3 toLantern = uLanternPos - vWorldPos;
            float lDist = length(toLantern);
            vec3 lDir = toLantern / max(lDist, 0.001);
            vec3 lHalf = normalize(lDir + viewDir);
            float lSpec = pow(max(dot(normal, lHalf), 0.0), 26.0);
            float lAtten = 1.0 / (1.0 + lDist * lDist * 0.19);
            col += vec3(1.0, 0.46, 0.14) * (lSpec * 0.48 + 0.085) * lAtten * uLanternIntensity;
          }

          // Subtle moonlit silver highlight on fresh pole/wake ripple crests
          col += vec3(0.24, 0.38, 0.50) * rippleFoam;

          // Sky-matched linear aerial fog so distant water merges 100% seamlessly into the horizon & trees
          vec3 rayDir = normalize(vWorldPos - uCameraPos);
          vec3 horizonFogCol = computeNightSkyColor(vec3(rayDir.x, max(0.0, rayDir.y), rayDir.z));
          float fogFactor = computeAerialFogFactor(vWorldPos, uCameraPos);
          col = mix(col, horizonFogCol, fogFactor);

          // Slightly transparent near-field water (revealing glowing fish & submerged roots beneath)
          // smoothly becoming fully opaque at shallow grazing angles and in distant fog
          float waterAlpha = clamp(mix(0.62, 0.94, pow(1.0 - ndotv, 1.5)) + fogFactor * 0.55 + rippleFoam * 0.25, 0.60, 1.0);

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
