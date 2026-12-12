import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyAtmosphericFog,
  ATMOSPHERE_UNIFORMS,
  SKY_COLOR_GLSL
} from '../scene/AtmosphereFog.js';

export const RUIN_VARIANTS = ['Broken Gate', 'Drowned Terrace', 'Fractured Court'];

function chippedPrism(outline) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.9,
    bevelEnabled: true,
    bevelSize: 0.045,
    bevelThickness: 0.05,
    bevelSegments: 1
  });
  geometry.translate(0, 0, -0.45);
  geometry.deleteAttribute('uv');
  return geometry;
}

const block = chippedPrism([
  [-0.45, -0.28], [-0.35, -0.44], [0.35, -0.44], [0.46, -0.31],
  [0.46, 0.32], [0.30, 0.44], [-0.36, 0.43], [-0.46, 0.32]
]);
const fracture = chippedPrism([
  [-0.45, -0.33], [-0.35, -0.45], [0.44, -0.42], [0.45, -0.18],
  [0.19, -0.03], [0.06, 0.19], [-0.14, 0.18], [-0.31, 0.45], [-0.45, 0.39]
]);
const drum = new THREE.CylinderGeometry(0.46, 0.5, 1, 8).toNonIndexed();
drum.deleteAttribute('uv');
const rubble = new THREE.DodecahedronGeometry(0.64);
rubble.deleteAttribute('uv');

const stonePalette = [0x787d74, 0x747e78, 0x8a8a7c, 0x747d81, 0x7b8076]
  .map(hex => new THREE.Color(hex));
const stoneMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 });
applyAtmosphericFog(stoneMaterial, shader => {
  shader.fragmentShader = /* glsl */ `
    float stonePattern(vec3 p) {
      return sin(p.x + sin(p.z * 1.8)) * sin(p.y + sin(p.x * 1.3)) * sin(p.z + p.y * 0.7);
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
    #include <color_fragment>
    float grain = stonePattern(vAerialWorldPos * 31.0);
    float strata = stonePattern(vAerialWorldPos * vec3(4.8, 17.0, 4.8));
    float moss = smoothstep(0.13, 0.47, stonePattern(vAerialWorldPos * 3.3) + grain * 0.22);
    float wetHeight = vAerialWorldPos.y + strata * 0.11;
    float waterStain = 1.0 - smoothstep(0.04, 0.45, wetHeight);
    diffuseColor.rgb *= 0.91 + grain * 0.11 + strata * 0.14;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.47, 0.68, 0.30), moss * 0.78);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.45, 0.55, 0.59), waterStain * 0.72);
  `);
});
stoneMaterial.customProgramCacheKey = () => 'aerial-fog-ruin-masonry';

function paintGeometry(geometry, colorAtVertex) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    colorAtVertex(positions.getY(i)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const silk = paintGeometry(new THREE.LatheGeometry([
  [0.055, -0.205], [0.109, -0.175], [0.171, -0.1], [0.187, 0.0],
  [0.174, 0.105], [0.130, 0.173], [0.061, 0.205]
].map(([x, y]) => new THREE.Vector2(x, y)), 12), y => new THREE.Color(0xff8225)
  .lerp(new THREE.Color(0xffe1a0), Math.max(0, 1.0 - Math.abs(y) / 0.2)));
const silkMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true, color: 0xdb7625, emissive: 0xffbe64, emissiveIntensity: 2.8, roughness: 0.75
});
applyAtmosphericFog(silkMaterial, shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
    #include <emissivemap_fragment>
    totalEmissiveRadiance *= vColor;
  `);
});
silkMaterial.customProgramCacheKey = () => 'aerial-fog-ruin-lantern-silk';

function lanternFrame() {
  const parts = [];
  const lacquer = new THREE.Color(0x412619);
  const brass = new THREE.Color(0xa58043);
  for (const [top, bottom, height, y, color] of [
    [0.14, 0.15, 0.038, -0.246, lacquer],
    [0.086, 0.14, 0.032, -0.212, brass],
    [0.066, 0.08, 0.032, 0.211, brass],
    [0.032, 0.069, 0.038, 0.246, lacquer]
  ]) {
    const collar = new THREE.CylinderGeometry(top, bottom, height, 12).translate(0, y, 0);
    parts.push(paintGeometry(collar, () => color));
  }
  const ribs = silk.parameters.points;
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const points = ribs.map(pt => new THREE.Vector3(
      Math.sin(angle) * pt.x, pt.y, Math.cos(angle) * pt.x
    ));
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 7, 0.006, 4, false);
    parts.push(paintGeometry(rib, () => lacquer));
  }
  const frame = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return frame;
}

const frame = lanternFrame();
const frameMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
applyAtmosphericFog(frameMaterial);

const glow = new THREE.PlaneGeometry(1.75, 1.75);
const glowMaterial = new THREE.ShaderMaterial({
  uniforms: ATMOSPHERE_UNIFORMS,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    varying vec2 vGlowUv;
    varying vec3 vLanternPosition;
    void main() {
      vGlowUv = uv;
      vLanternPosition = modelMatrix[3].xyz;
      vec4 center = modelViewMatrix[3];
      center.xy += position.xy;
      gl_Position = projectionMatrix * center;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vGlowUv;
    varying vec3 vLanternPosition;
    ${SKY_COLOR_GLSL}
    void main() {
      vec2 offset = (vGlowUv - 0.5) * 2.0;
      float r = length(offset * vec2(1.1, 0.94));
      float halo = exp(-r * r * 8.0) * (1.0 - smoothstep(0.48, 0.94, r));
      float fog = computeAerialFogFactor(vLanternPosition, cameraPosition);
      vec3 color = mix(vec3(1.0, 0.47, 0.13), vec3(0.86, 0.19, 0.03), r);
      gl_FragColor = vec4(color, halo * (1.0 - fog) * 0.42);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});

function createLantern(position) {
  const lantern = new THREE.Group();
  lantern.name = 'Ruin Lantern';
  lantern.position.set(...position);
  lantern.add(new THREE.Mesh(silk, silkMaterial), new THREE.Mesh(frame, frameMaterial));
  lantern.add(new THREE.Mesh(glow, glowMaterial));
  return lantern;
}

function buildGate(stone) {
  // One half of the lintel still clings to its taller pier.
  for (const x of [-1.59, 1.51]) {
    stone(block, x, -0.15, 0, 1.75, 0.55, 1.72);
    stone(block, x, 0.23, 0, 1.47, 0.28, 1.43);
    stone(block, x, 0.62, 0, 1.10, 0.54, 1.03);
    stone(block, x, 1.17, -0.03, 1.01, 0.56, 0.98);
  }
  stone(block, -1.58, 1.66, -0.03, 1.04, 0.46, 0.98);
  stone(block, -1.57, 1.99, -0.03, 1.35, 0.26, 1.2);
  stone(block, -1.51, 2.24, -0.03, 1.37, 0.29, 1.15);
  stone(fracture, -0.66, 2.09, -0.03, 1.04, 0.59, 0.95, 0.07);
  stone(fracture, 1.51, 1.54, 0.04, 1.03, 0.42, 0.87, 0.12);
  stone(block, -0.03, -0.17, 0.28, 1.84, 0.54, 1.56);
  stone(block, 0.46, 0.07, 1.36, 1.5, 0.27, 0.76, -0.25);
  return [-1.57, 2.64, 0.04];
}

function buildTerrace(stone) {
  // Broad courses rise out of the river to a low, broken retaining wall.
  for (let course = 0; course < 3; course++) {
    const y = -0.14 + course * 0.27;
    const z = 0.92 - course * 0.76;
    for (let i = -1; i <= 1; i++) {
      const width = 1.72 - course * 0.15;
      stone(block, i * width + course * 0.12, y, z, width, 0.56, 1.50);
    }
  }
  stone(block, -1.75, 0.51, -1.23, 0.91, 0.40, 1.15, 0.06);
  stone(block, -0.94, 0.51, -1.42, 0.72, 0.40, 0.97);
  stone(block, 0, 0.64, -1.44, 1.15, 0.58, 1.00);
  stone(fracture, 1.1, 0.51, -1.30, 1.03, 0.58, 0.86, -0.12);
  stone(block, 0, 1.01, -1.44, 1.01, 0.28, 0.85);
  stone(block, 0, 1.18, -1.44, 1.26, 0.16, 1.00);
  stone(block, -2.34, 0.13, 0.64, 0.62, 0.3, 1.01, 0.35);
  return [0, 1.51, -1.36];
}

function buildCourt(stone) {
  // Octagonal drums mark three corners, with the fourth collapsed into the water.
  const columns = [[-1.55, -1.2, 3], [1.44, -1.2, 2], [-1.55, 1.08, 1], [1.44, 1.08, 0]];
  for (const [x, z, count] of columns) {
    stone(block, x, -0.15, z, 1.63, 0.55, 1.59);
    stone(block, x, 0.18, z, 1.12, 0.19, 1.14);
    for (let level = 0; level < count; level++) {
      stone(drum, x, 0.55 + level * 0.55, z, 0.87 - level * 0.07, 0.54, 0.87 - level * 0.07);
    }
  }
  stone(block, -1.55, 1.97, -1.2, 1.04, 0.24, 0.98);
  stone(fracture, 1.44, 1.47, -1.20, 0.72, 0.31, 0.68, 0.49);
  stone(fracture, -1.55, 0.91, 1.08, 0.82, 0.23, 0.74, 1.64);
  stone(drum, 0.41, 0.22, 0.39, 0.87, 1.31, 0.87, 0.38, 1.43);
  stone(drum, 1.12, 0.17, 1.44, 0.64, 0.62, 0.64, -0.70, 1.12);
  stone(block, -0.12, -0.17, -1.17, 1.64, 0.51, 0.76);
  return [-1.55, 2.35, -1.2];
}

const builders = [buildGate, buildTerrace, buildCourt];

export function createRuinModel(variantIndex, rng) {
  const ruin = new THREE.Group();
  ruin.name = RUIN_VARIANTS[variantIndex];
  const parts = [];
  function stone(shape, x, y, z, width, height, depth, yaw = 0, roll = 0) {
    const geometry = shape.clone();
    const color = stonePalette[Math.floor(rng() * stonePalette.length)];
    paintGeometry(geometry, () => color);
    geometry.scale(width, height, depth);
    geometry.rotateZ(roll);
    geometry.rotateY(yaw + (rng() - 0.5) * 0.05);
    geometry.translate(x, y, z);
    parts.push(geometry);
  }

  const lanternPosition = builders[variantIndex](stone);
  for (let i = 0; i < 9; i++) {
    const angle = (i + rng()) / 9 * Math.PI * 2;
    const radius = 2.36 + rng() * 0.63;
    const size = 0.32 + rng() * 0.60;
    stone(rubble, Math.cos(angle) * radius, 0.04, Math.sin(angle) * radius,
      size, 0.27 + rng() * 0.22, size * 0.74, angle, rng() * 0.35);
  }

  // The only per-ruin geometry; the stream manager can dispose it when unloading.
  const masonry = new THREE.Mesh(mergeGeometries(parts), stoneMaterial);
  masonry.name = 'Ruin Masonry';
  ruin.add(masonry, createLantern(lanternPosition));
  for (const part of parts) part.dispose();
  return ruin;
}
