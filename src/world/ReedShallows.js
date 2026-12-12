import * as THREE from 'three';
import { applyAtmosphericFog } from '../scene/AtmosphereFog.js';
import { mulberry32 } from '../utils/noise.js';

const TUFTS = [[-3.8, 1.2], [-3.1, -2.1], [2.9, -2.7], [3.9, 1.5]];
const PADS_PER_TUFT = 7;

export function createReedAssets() {
  const material = new THREE.MeshStandardMaterial({
    color: 0x7c864e, emissive: 0x313920, emissiveIntensity: 0.52, roughness: 0.92, side: THREE.DoubleSide,
  });
  applyAtmosphericFog(material);
  const positions = [];
  const random = mulberry32(371);
  for (const [x, z] of TUFTS) {
    for (let i = 0; i < 13; i++) {
      const angle = random() * Math.PI * 2;
      const px = x + Math.cos(angle) * random() * 0.65;
      const pz = z + Math.sin(angle) * random() * 0.65;
      const height = 0.46 + random() * 0.68;
      const bendX = Math.cos(angle) * height * 0.42;
      const bendZ = Math.sin(angle) * height * 0.42;
      const widthX = Math.sin(angle) * 0.048;
      const widthZ = -Math.cos(angle) * 0.048;
      positions.push(
        px - widthX, 0.02, pz - widthZ,
        px + widthX, 0.02, pz + widthZ,
        px + bendX, height, pz + bendZ
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return { geometry, material };
}

export function addReedShallows(group, reeds, lilies) {
  const mesh = new THREE.Mesh(reeds.geometry, reeds.material);
  mesh.name = 'Reed shallows';
  group.add(mesh);
  if (!lilies) return;

  const pads = new THREE.InstancedMesh(lilies.geometry, lilies.material, TUFTS.length * PADS_PER_TUFT);
  pads.name = 'Shallow-water lily pads';
  const pad = new THREE.Object3D();
  const random = mulberry32(881);
  let index = 0;
  for (const [x, z] of TUFTS) {
    for (let i = 0; i < PADS_PER_TUFT; i++) {
      const angle = random() * Math.PI * 2;
      const distance = 0.9 + 1.55 * random();
      pad.position.set(x + Math.cos(angle) * distance, 0.036 + 0.014 * random(), z + Math.sin(angle) * distance);
      pad.rotation.y = random() * Math.PI * 2;
      pad.scale.setScalar(0.36 + 0.41 * random());
      pad.updateMatrix();
      pads.setMatrixAt(index++, pad.matrix);
    }
  }
  group.add(pads);
  return pads;
}
