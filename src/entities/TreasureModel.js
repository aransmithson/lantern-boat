import * as THREE from 'three';

const UPRIGHT = Math.PI / 2;

function finish(color, roughness = 0.55, metalness = 0.1, glow = 0) {
  return new THREE.MeshStandardMaterial({
    color, roughness, metalness, emissive: color, emissiveIntensity: glow
  });
}

function piece(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function profile(group, points, material, segments = 28) {
  return piece(group, new THREE.LatheGeometry(
    points.map(([radius, height]) => new THREE.Vector2(radius, height)), segments
  ), material);
}

function ring(group, radius, thickness, material, x, y, z, horizontal = false) {
  const mesh = piece(group, new THREE.TorusGeometry(radius, thickness, 7, 26), material, x, y, z);
  mesh.rotation.x = horizontal ? UPRIGHT : 0;
  return mesh;
}

function oval(group, xRadius, yRadius, zRadius, material, x, y, z) {
  const mesh = piece(group, new THREE.SphereGeometry(1, 14, 9), material, x, y, z);
  mesh.scale.set(xRadius, yRadius, zRadius);
  return mesh;
}

function stroke(group, points, thickness, material, segments = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return piece(group, new THREE.TubeGeometry(curve, segments, thickness, 5), material);
}

function relief(group, shape, depth, bevel, material, x = 0, y = 0, z = 0) {
  return piece(group, new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 10
  }), material, x, y, z);
}

function mottledSurface(mesh, strength) {
  const positions = mesh.geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const pattern = Math.sin(x * 132 + y * 115) * Math.cos(z * 96 - y * 76);
    const shade = 1 - (1 + pattern) * strength / 2;
    colors.push(shade, shade, shade);
  }
  mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.material.vertexColors = true;
}

function ferryBell(group) {
  const brass = finish(0xc3944d, 0.39, 0.61, 0.11);
  const patina = finish(0x548675, 0.72, 0.36, 0.1);
  const darkBronze = finish(0x584330, 0.62, 0.65, 0.08);
  const body = profile(group, [
    [0.017, 0.081], [0.033, 0.074], [0.059, 0.052], [0.078, 0.014],
    [0.092, -0.044], [0.116, -0.087], [0.122, -0.099], [0.11, -0.104],
    [0.098, -0.094], [0.08, -0.049], [0.064, 0.006], [0.043, 0.052], [0.012, 0.072]
  ].reverse(), brass);
  mottledSurface(body, 0.32);
  ring(group, 0.105, 0.005, patina, 0, -0.07, 0, true);
  ring(group, 0.077, 0.003, darkBronze, 0, 0.01, 0, true);
  ring(group, 0.025, 0.006, darkBronze, 0, 0.103, 0);
  piece(group, new THREE.CylinderGeometry(0.004, 0.004, 0.118, 8), darkBronze, 0, -0.052);
  oval(group, 0.018, 0.018, 0.018, brass, 0, -0.112, 0);
}

function blueCraneCup(group) {
  const porcelain = finish(0xcfd7cc, 0.27, 0.04, 0.17);
  const cobalt = finish(0x3266a3, 0.38, 0.1, 0.13);
  const body = profile(group, [
    [0, -0.071], [0.06, -0.071], [0.065, -0.062], [0.061, -0.053],
    [0.09, -0.033], [0.119, 0.011], [0.129, 0.062], [0.124, 0.069],
    [0.115, 0.063], [0.105, 0.018], [0.079, -0.022], [0.041, -0.043], [0, -0.045]
  ], porcelain);
  mottledSurface(body, 0.13);
  ring(group, 0.125, 0.0045, cobalt, 0, 0.063, 0, true);
  ring(group, 0.061, 0.0035, cobalt, 0, -0.064, 0, true);
  stroke(group, [
    [-0.056, 0.01, 0.109], [-0.015, -0.004, 0.115], [0.014, -0.009, 0.11],
    [0.032, 0.004, 0.115], [0.029, 0.029, 0.121], [0.046, 0.042, 0.119],
    [0.066, 0.035, 0.108]
  ], 0.004, cobalt);
  stroke(group, [[-0.022, 0.004, 0.121], [-0.038, 0.022, 0.123], [-0.059, 0.031, 0.116]], 0.006, cobalt);
}

function jadeLotus(group) {
  const jade = finish(0x479b73, 0.31, 0.12, 0.15);
  const pale = finish(0xa0d7a1, 0.28, 0.12, 0.18);
  const comb = new THREE.Shape();
  comb.moveTo(-0.139, -0.015);
  comb.quadraticCurveTo(-0.147, 0.076, -0.078, 0.085);
  comb.quadraticCurveTo(-0.027, 0.093, 0, 0.126);
  comb.quadraticCurveTo(0.027, 0.093, 0.078, 0.085);
  comb.quadraticCurveTo(0.147, 0.076, 0.139, -0.015);
  comb.closePath();
  const body = relief(group, comb, 0.026, 0.006, jade, 0, 0, -0.013);
  mottledSurface(body, 0.21);
  for (let i = -3; i <= 3; i++) {
    const tooth = piece(group, new THREE.CylinderGeometry(0.008, 0.004, 0.087 - Math.abs(i) * 0.005, 7), jade, i * 0.036, -0.053);
    tooth.rotation.z = i * 0.035;
  }
  for (const side of [-1, 1]) {
    stroke(group, [[0, 0.021, 0.021], [side * 0.041, 0.063, 0.021], [side * 0.087, 0.068, 0.021],
      [side * 0.053, 0.036, 0.021], [0, 0.021, 0.021]], 0.0034, pale);
  }
  stroke(group, [[0, 0.022, 0.022], [-0.017, 0.064, 0.022], [0, 0.101, 0.022],
    [0.017, 0.064, 0.022], [0, 0.022, 0.022]], 0.0034, pale);
}

function reedFlute(group) {
  const bamboo = finish(0xc3934f, 0.72, 0.06, 0.15);
  const endGrain = finish(0xe3bc79, 0.68, 0.06, 0.13);
  const lacquer = finish(0x9c3b35, 0.55, 0.12, 0.12);
  const bore = finish(0x33261a, 0.76, 0);
  const body = profile(group, [[0.015, -0.169], [0.025, -0.169], [0.024, -0.157],
    [0.02, 0.158], [0.021, 0.169], [0.013, 0.169], [0.013, 0.15], [0, 0.148]], bamboo, 18);
  mottledSurface(body, 0.25);
  for (const height of [-0.144, -0.131, 0.13, 0.144]) {
    ring(group, height < 0 ? 0.024 : 0.0215, 0.003, lacquer, 0, height, 0, true);
  }
  for (const height of [-0.092, -0.066, -0.04, -0.014, 0.012, 0.083]) {
    oval(group, 0.0057, height === 0.083 ? 0.01 : 0.006, 0.003, bore, 0, height, 0.022);
  }
  ring(group, 0.018, 0.002, endGrain, 0, 0.168, 0, true);
  group.rotation.z = -0.56;
}

function riverMoon(group) {
  const bronze = finish(0xa96f45, 0.52, 0.76, 0.11);
  const silver = finish(0xc2d5d4, 0.19, 0.81, 0.25);
  const border = finish(0xe6ba75, 0.45, 0.66, 0.12);
  piece(group, new THREE.CylinderGeometry(0.102, 0.1, 0.022, 34), bronze, 0, 0.034).rotation.x = UPRIGHT;
  piece(group, new THREE.CylinderGeometry(0.086, 0.086, 0.005, 34), silver, 0, 0.034, 0.013).rotation.x = UPRIGHT;
  ring(group, 0.093, 0.005, border, 0, 0.034, 0.013);
  ring(group, 0.07, 0.0035, border, 0, 0.034, -0.012);
  piece(group, new THREE.CylinderGeometry(0.014, 0.01, 0.099, 10), bronze, 0, -0.104);
  ring(group, 0.013, 0.004, border, 0, -0.153, 0);
  oval(group, 0.051, 0.012, 0.002, finish(0xe7eee4, 0.4, 0.22, 0.25), -0.016, 0.059, 0.017).rotation.z = 0.48;
}

function rainVial(group) {
  const amber = finish(0xad5220, 0.21, 0.16, 0.24);
  const honey = finish(0xed9d3b, 0.28, 0.2, 0.26);
  const cork = finish(0x715039, 0.91, 0, 0.1);
  const body = profile(group, [[0, -0.111], [0.048, -0.111], [0.059, -0.098], [0.059, 0.026],
    [0.052, 0.045], [0.024, 0.08], [0.024, 0.106], [0.032, 0.106], [0.032, 0.12],
    [0.019, 0.12], [0.019, 0.099]], amber, 12);
  mottledSurface(body, 0.18);
  ring(group, 0.056, 0.004, honey, 0, -0.087, 0, true);
  piece(group, new THREE.CylinderGeometry(0.023, 0.018, 0.033, 12), cork, 0, 0.125);
  const drop = new THREE.Shape();
  drop.moveTo(0, 0.029);
  drop.bezierCurveTo(0.006, 0.008, 0.025, -0.012, 0, -0.026);
  drop.bezierCurveTo(-0.025, -0.012, -0.006, 0.008, 0, 0.029);
  relief(group, drop, 0.003, 0.0015, honey, 0, -0.026, 0.057);
}

function marketSeal(group) {
  const bronze = finish(0x9c754e, 0.61, 0.55, 0.13);
  const patina = finish(0x4f8e80, 0.68, 0.26, 0.13);
  const black = finish(0x3b3e35, 0.62, 0.18, 0.07);
  const foot = piece(group, new THREE.BoxGeometry(0.163, 0.047, 0.122, 4, 2, 4), bronze, 0, -0.064);
  mottledSurface(foot, 0.3);
  piece(group, new THREE.BoxGeometry(0.139, 0.017, 0.102), patina, 0, -0.037);
  oval(group, 0.058, 0.035, 0.025, patina, -0.013, 0.006, 0);
  const tail = new THREE.Shape();
  tail.moveTo(0.025, 0.004);
  tail.lineTo(0.081, 0.051);
  tail.lineTo(0.073, 0.018);
  tail.lineTo(0.085, -0.017);
  tail.closePath();
  relief(group, tail, 0.015, 0.003, patina, 0, 0, -0.0075);
  stroke(group, [[-0.026, 0.02, 0.022], [0.006, 0.01, 0.026], [0.035, 0.015, 0.018]], 0.003, bronze);
  oval(group, 0.004, 0.004, 0.003, black, -0.049, 0.012, 0.022);
}

function shellBrooch(group) {
  const nacre = finish(0xe6bfb9, 0.24, 0.36, 0.19);
  const foil = finish(0xa7c8bb, 0.33, 0.46, 0.19);
  const gold = finish(0xc19a60, 0.49, 0.66, 0.13);
  const shell = new THREE.Shape();
  shell.moveTo(-0.057, -0.048);
  shell.quadraticCurveTo(-0.122, -0.012, -0.101, 0.044);
  shell.quadraticCurveTo(-0.064, 0.115, 0.008, 0.089);
  shell.quadraticCurveTo(0.086, 0.077, 0.119, 0.013);
  shell.quadraticCurveTo(0.101, -0.077, 0.036, -0.076);
  shell.quadraticCurveTo(0.014, -0.041, -0.057, -0.048);
  relief(group, shell, 0.016, 0.007, gold, 0, 0, -0.023);
  const face = relief(group, shell, 0.026, 0.012, nacre, 0, 0, -0.007);
  face.scale.set(0.94, 0.91, 1);
  mottledSurface(face, 0.19);
  const spiral = [];
  for (let i = 0; i <= 22; i++) {
    const angle = 0.25 + i * 0.41;
    const radius = 0.01 + i * 0.00355;
    spiral.push([0.008 + Math.cos(angle) * radius, 0.008 + Math.sin(angle) * radius * 0.79, 0.032]);
  }
  stroke(group, spiral, 0.005, foil, 26);
  oval(group, 0.016, 0.016, 0.013, finish(0xf0e1c9, 0.2, 0.23, 0.2), 0.008, 0.008, 0.032);
}

function lanternKey(group) {
  const brass = finish(0xd5a249, 0.39, 0.65, 0.17);
  const red = finish(0xa74230, 0.42, 0.25, 0.19);
  const steel = finish(0x877864, 0.49, 0.8, 0.1);
  const head = piece(group, new THREE.TorusGeometry(0.043, 0.009, 8, 4), brass, 0, 0.107);
  head.rotation.z = Math.PI / 2;
  ring(group, 0.015, 0.005, red, 0, 0.107, 0.004);
  piece(group, new THREE.CylinderGeometry(0.01, 0.011, 0.213, 9), steel, 0, -0.045);
  ring(group, 0.013, 0.004, brass, 0, 0.023, 0, true);
  ring(group, 0.014, 0.004, brass, 0, -0.096, 0, true);
  const bit = new THREE.Shape();
  bit.moveTo(0, -0.153);
  bit.lineTo(0.057, -0.153);
  bit.lineTo(0.057, -0.132);
  bit.lineTo(0.041, -0.132);
  bit.lineTo(0.041, -0.115);
  bit.lineTo(0.027, -0.115);
  bit.lineTo(0.027, -0.132);
  bit.lineTo(0, -0.132);
  bit.closePath();
  relief(group, bit, 0.013, 0.0025, brass, 0, 0, -0.0065);
  group.rotation.z = 0.45;
}

function dawnPagoda(group) {
  const porcelain = finish(0xe1c6a5, 0.38, 0.1, 0.17);
  const dawn = [0x9e5347, 0xb77357, 0x779587].map(color => finish(color, 0.34, 0.19, 0.2));
  const gold = finish(0xd1a45d, 0.4, 0.62, 0.17);
  const door = finish(0x63423e, 0.66, 0.12, 0.13);
  piece(group, new THREE.CylinderGeometry(0.078, 0.089, 0.031, 8), porcelain, 0, -0.132);
  for (let floor = 0; floor < dawn.length; floor++) {
    const y = -0.077 + floor * 0.077;
    const width = 0.108 - floor * 0.02;
    piece(group, new THREE.BoxGeometry(width, 0.055, width), porcelain, 0, y);
    piece(group, new THREE.BoxGeometry(width * 0.32, 0.033, 0.002), door, 0, y - 0.007, width / 2);
    const roof = profile(group, [[0.002, 0.015], [width * 0.48, 0.015], [width * 0.98, 0.009],
      [width * 1.05, 0.019], [width * 0.81, 0.018], [width * 0.44, 0.039], [0.002, 0.053]], dawn[floor], 4);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = y + 0.009;
  }
  oval(group, 0.013, 0.018, 0.013, gold, 0, 0.155, 0);
}

const BUILDERS = new Map([
  ['ferry-bell', ferryBell],
  ['blue-crane-cup', blueCraneCup],
  ['jade-lotus', jadeLotus],
  ['reed-flute', reedFlute],
  ['river-moon', riverMoon],
  ['rain-vial', rainVial],
  ['market-seal', marketSeal],
  ['shell-brooch', shellBrooch],
  ['lantern-key', lanternKey],
  ['dawn-pagoda', dawnPagoda]
]);

/** Create fresh, centered geometry for either a beak attachment or a log preview. */
export function createTreasureModel(treasure) {
  const build = BUILDERS.get(treasure.id);
  if (!build) throw new RangeError(`Unknown treasure: ${treasure.id}`);

  const model = new THREE.Group();
  model.name = treasure.name;
  const sculpture = new THREE.Group();
  model.add(sculpture);
  build(sculpture);

  const center = new THREE.Box3().setFromObject(sculpture, true).getCenter(new THREE.Vector3());
  sculpture.position.sub(center);
  return model;
}
