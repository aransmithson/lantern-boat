import * as THREE from 'three';
import { FISH_SPECIES } from './FishSpecies.js';

const sphere = new THREE.SphereGeometry(1, 14, 10);

function oval(parent, material, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(sphere, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function taperedCurve(parent, material, coordinates, radius, taper) {
  const curve = new THREE.CatmullRomCurve3(coordinates.map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(curve, 16, radius, 8, false);
  const vertices = geometry.attributes.position;
  for (let ring = 0; ring <= 16; ring++) {
    const t = ring / 16;
    const center = curve.getPointAt(t);
    for (let side = 0; side <= 8; side++) {
      const index = ring * 9 + side;
      const vertex = new THREE.Vector3().fromBufferAttribute(vertices, index);
      vertex.sub(center).multiplyScalar(THREE.MathUtils.lerp(1, taper, t)).add(center);
      vertices.setXYZ(index, vertex.x, vertex.y, vertex.z);
    }
  }
  geometry.computeVertexNormals();
  parent.add(new THREE.Mesh(geometry, material));
}

function createFish(type) {
  const fish = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: type.color, roughness: 0.38, emissive: type.color, emissiveIntensity: 0.15 });
  const fins = new THREE.MeshStandardMaterial({ color: type.fin, side: THREE.DoubleSide });
  const eye = new THREE.MeshBasicMaterial({ color: 0x151820 });
  const { length, depth, fork } = type;
  oval(fish, body, 0, 0, 0, length * 0.45, depth, depth * 0.47);
  const tail = new THREE.Shape();
  tail.moveTo(length * 0.32, 0);
  tail.lineTo(length * 0.66, depth * 0.89);
  tail.lineTo(length * 0.66 - fork, 0);
  tail.lineTo(length * 0.66, -depth * 0.89);
  fish.add(new THREE.Mesh(new THREE.ShapeGeometry(tail), fins));
  const dorsal = new THREE.Shape();
  dorsal.moveTo(-length * 0.17, depth * 0.75);
  dorsal.lineTo(-length * 0.08, depth * 1.4);
  dorsal.lineTo(length * 0.35, depth * 0.44);
  fish.add(new THREE.Mesh(new THREE.ShapeGeometry(dorsal), fins));
  if (type.longAnalFin) {
    const analFin = new THREE.Shape();
    analFin.moveTo(-length * 0.13, -depth * 0.74);
    analFin.quadraticCurveTo(length * 0.02, -depth * 1.7, length * 0.48, -depth * 0.32);
    analFin.lineTo(length * 0.16, -depth * 0.62);
    fish.add(new THREE.Mesh(new THREE.ShapeGeometry(analFin), fins));
  }
  for (const side of [-1, 1]) {
    oval(fish, eye, -length * 0.31, depth * 0.18, side * depth * 0.34, 0.012, 0.012, 0.006);
    if (type.barbels) {
      taperedCurve(fish, fins, [[-length * 0.38, 0, side * depth * 0.25], [-length * 0.51, -0.012, side * depth * 0.53], [-length * 0.57, -0.036, side * depth * 0.73]], 0.004, 0.28);
    }
    if (type.banded) {
      for (let i = -1; i <= 2; i++) {
        const stripe = oval(fish, fins, i * length * 0.12, 0, side * depth * (0.45 - Math.abs(i) * 0.035), 0.012, depth * 0.67, 0.006);
        stripe.rotation.z = -0.48;
      }
    }
  }
  fish.userData.species = type.name;
  fish.visible = false;
  return fish;
}

export function createCormorantModel() {
  const body = new THREE.Group();
  const plumage = new THREE.MeshStandardMaterial({ color: 0x252e38, roughness: 0.63, emissive: 0x334353, emissiveIntensity: 0.16 });
  const feathers = new THREE.MeshStandardMaterial({ color: 0x394450, roughness: 0.72 });
  const bill = new THREE.MeshStandardMaterial({ color: 0xbca07a, roughness: 0.58 });
  const throat = new THREE.MeshStandardMaterial({ color: 0xb69356, roughness: 0.86 });
  const eye = new THREE.MeshBasicMaterial({ color: 0x82c5ad });
  oval(body, plumage, 0, 0.29, 0.04, 0.17, 0.19, 0.33).rotation.x = 0.22;
  const neck = new THREE.Group();
  neck.position.set(0, 0.32, -0.19);
  body.add(neck);
  taperedCurve(neck, plumage, [[0, 0, 0], [0, 0.15, -0.045], [0, 0.31, -0.02], [0, 0.41, -0.09]], 0.102, 0.62);
  const head = new THREE.Group();
  head.position.set(0, 0.41, -0.095);
  neck.add(head);
  oval(head, plumage, 0, 0.018, 0, 0.073, 0.083, 0.11);
  oval(head, throat, 0, -0.026, -0.073, 0.052, 0.045, 0.064);
  taperedCurve(head, bill, [[0, 0.006, -0.075], [0, 0.006, -0.148], [0, -0.009, -0.222], [0, -0.031, -0.234]], 0.033, 0.07);
  const legs = [];
  const feet = new THREE.MeshStandardMaterial({ color: 0x5c5654, roughness: 0.8 });
  for (const side of [-1, 1]) {
    oval(head, eye, side * 0.067, 0.04, -0.049, 0.01, 0.012, 0.012);
    const leg = new THREE.Group();
    leg.position.set(side * 0.078, 0.15, 0.055);
    oval(leg, feet, 0, -0.067, 0, 0.022, 0.067, 0.022);
    oval(leg, feet, 0, -0.125, -0.045, 0.043, 0.019, 0.08);
    body.add(leg);
    legs.push(leg);
  }
  for (let i = -2; i <= 2; i++) {
    oval(body, plumage, i * 0.037, 0.23, 0.37, 0.032, 0.023, 0.22).rotation.y = i * 0.09;
  }

  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.115, 0.38, -0.075);
    body.add(wing);
    oval(wing, feathers, side * 0.23, 0, 0.002, 0.3, 0.066, 0.137);
    for (let i = 0; i < 6; i++) {
      const feather = oval(wing, i % 2 ? feathers : plumage, side * (0.24 + i * 0.088), -0.008, 0.115 - i * 0.013, 0.042, 0.028, 0.18 - i * 0.008);
      feather.rotation.y = side * (-0.25 - i * 0.15);
    }
    return wing;
  });

  const fish = FISH_SPECIES.map(createFish);
  for (const catchModel of fish) {
    catchModel.position.set(0, -0.09, -0.21);
    catchModel.rotation.z = -0.34;
    head.add(catchModel);
  }
  return { body, neck, head, wings, legs, fish };
}
