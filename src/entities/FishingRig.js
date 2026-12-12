import * as THREE from 'three';

export const PERCH = new THREE.Vector3(0, 1.08, 2.22);
export const BASKET = new THREE.Vector3(-0.08, 0.28, 1.43);
export const HOP_LANDING = new THREE.Vector3(-0.08, 0.32, 1.99);
export const SWIM_DOCK = new THREE.Vector3(0.93, 0, 2.02);

export function buildFishingRig(hull, weave) {
  const timber = new THREE.MeshStandardMaterial({ color: 0x826049, roughness: 0.86 });
  const cane = new THREE.MeshStandardMaterial({ color: 0xb38a51, roughness: 0.84 });
  const basketWall = weave?.clone() ?? cane.clone();
  basketWall.side = THREE.DoubleSide;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.052, 0.85, 9), timber);
  pole.position.set(PERCH.x, 0.64, PERCH.z);
  const crosspiece = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.53, 10), cane);
  crosspiece.rotation.z = Math.PI / 2;
  crosspiece.position.copy(PERCH).y -= 0.035;
  hull.add(pole, crosspiece);
  for (let i = 0; i < 4; i++) {
    const lashing = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.061, 0.016, 10), cane);
    lashing.position.set(PERCH.x, 0.91 + i * 0.025, PERCH.z);
    hull.add(lashing);
  }

  const basket = new THREE.Group();
  basket.position.copy(BASKET);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.215, 0.29, 22, 1, true), basketWall);
  wall.position.y = 0.145;
  basket.add(wall, new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.215, 0.025, 22), basketWall));
  for (let i = 0; i <= 7; i++) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.215 + i * 0.0121, i === 7 ? 0.027 : 0.009, 6, 22), cane);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = i * 0.041;
    basket.add(rim);
  }
  const catchPile = new THREE.Group();
  basket.add(catchPile);
  hull.add(basket);
  return catchPile;
}
