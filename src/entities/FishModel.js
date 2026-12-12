import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Stations along the fish: [position, back height, belly height, half-width].
// Heights and widths are measured in units of the species' stated depth.
const profiles = {
  barb: [[0, .12, -.09, .01], [.11, .53, -.41, .27], [.33, 1, -.83, .45], [.54, .8, -.72, .43], [.8, .43, -.36, .22], [1, .11, -.11, .05]],
  carp: [[0, -.06, -.22, .01], [.11, .48, -.62, .37], [.38, 1, -.94, .57], [.61, .84, -.75, .49], [.83, .47, -.42, .27], [1, .12, -.16, .08]],
  riverCarp: [[0, .05, -.2, .01], [.13, .52, -.48, .4], [.34, .86, -.76, .48], [.62, .72, -.69, .39], [.82, .42, -.39, .25], [1, .12, -.14, .065]],
  snakehead: [[0, .25, -.32, .05], [.1, .54, -.51, .57], [.29, .78, -.75, .75], [.52, .7, -.71, .6], [.82, .46, -.36, .32], [1, .16, -.14, .08]],
  perch: [[0, .02, -.15, .01], [.13, .66, -.55, .38], [.31, .96, -.87, .48], [.55, .78, -.72, .39], [.81, .39, -.35, .21], [1, .11, -.12, .055]],
  goby: [[0, .18, -.21, .05], [.13, .74, -.61, .68], [.3, .95, -.7, .79], [.52, .61, -.49, .56], [.79, .34, -.28, .27], [1, .12, -.14, .08]],
  gourami: [[0, .17, -.07, .01], [.12, .42, -.47, .28], [.32, .77, -.83, .4], [.54, .84, -.68, .34], [.82, .5, -.33, .14], [1, .13, -.12, .055]],
  featherback: [[0, -.03, -.19, .01], [.13, .57, -.5, .24], [.32, 1.04, -.65, .36], [.54, .76, -.55, .32], [.77, .33, -.4, .17], [1, -.08, -.22, .04]],
  walkingCatfish: [[0, .06, -.3, .04], [.1, .48, -.5, .67], [.26, .65, -.64, .84], [.49, .69, -.72, .62], [.79, .45, -.39, .35], [1, .13, -.13, .08]],
  sharkCatfish: [[0, -.02, -.23, .03], [.14, .49, -.56, .49], [.33, .88, -.84, .61], [.53, .76, -.7, .54], [.79, .54, -.43, .27], [1, .11, -.13, .07]],
  redtailCatfish: [[0, .06, -.24, .04], [.12, .49, -.6, .69], [.29, .81, -.83, .77], [.54, .77, -.73, .52], [.79, .47, -.33, .29], [1, .13, -.12, .07]],
  basa: [[0, -.03, -.25, .05], [.12, .45, -.63, .56], [.35, .79, -1.05, .65], [.56, .73, -.88, .56], [.79, .44, -.44, .28], [1, .13, -.1, .06]],
  eel: [[0, -.03, -.18, .01], [.1, .39, -.47, .37], [.23, .7, -.52, .5], [.46, .66, -.66, .49], [.75, .5, -.51, .33], [1, .12, -.13, .05]],
  needlefish: [[0, .05, -.04, .01], [.11, .14, -.15, .12], [.2, .26, -.22, .22], [.28, .7, -.48, .46], [.46, .83, -.74, .52], [.76, .55, -.54, .36], [1, .11, -.13, .09]]
};

// Dorsal and anal fins start and end against the body. Their exposed edge
// points use normalized [position, height] coordinates.
const dorsalFins = {
  barb: [[.28, .61, [[.34, 1.49], [.4, 1.4], [.49, 1.03]]]],
  carp: [[.29, .76, [[.35, 1.4], [.42, 1.38], [.57, 1.14], [.7, .91]]]],
  riverCarp: [[.34, .59, [[.39, 1.41], [.44, 1.33], [.5, .99]]]],
  snakehead: [[.25, .94, [[.29, .91], [.39, 1.18], [.57, 1.19], [.76, .94], [.9, .61]]]],
  perch: [[.18, .83, [[.24, 1.28], [.26, 1.15], [.3, 1.42], [.33, 1.31], [.38, 1.48], [.41, 1.37], [.47, 1.37], [.51, 1.24], [.63, 1.21], [.72, 1.02]]]],
  goby: [[.29, .54, [[.34, 1.21], [.39, 1.27], [.46, .98]]], [.55, .87, [[.61, 1.07], [.69, .98], [.8, .66]]]],
  gourami: [[.42, .91, [[.5, 1.06], [.64, 1.16], [.82, 1.0], [.88, .79]]]],
  featherback: [[.37, .54, [[.43, 1.38], [.46, 1.27]]]],
  walkingCatfish: [[.23, .95, [[.31, .99], [.51, 1], [.7, .82], [.89, .48]]]],
  sharkCatfish: [[.28, .54, [[.33, 1.69], [.38, 1.46], [.43, 1.07]]], [.69, .83, [[.75, .78], [.8, .65]]]],
  redtailCatfish: [[.3, .53, [[.35, 1.55], [.43, 1.21]]], [.61, .9, [[.69, .83], [.8, .73]]]],
  basa: [[.27, .55, [[.31, 1.49], [.37, 1.23], [.43, 1.01]]], [.69, .86, [[.75, .75], [.8, .66]]]],
  eel: [[.48, 1.01, [[.55, .88], [.72, .84], [.9, .58], [1.03, .28]]]],
  needlefish: [[.67, .9, [[.72, .98], [.77, .89], [.82, .7]]]]
};

const analFins = {
  snakehead: [.49, .93, [[.57, -1.01], [.73, -.85], [.88, -.57]]],
  gourami: [.23, .98, [[.26, -1.02], [.4, -1.16], [.57, -1.13], [.75, -.93], [.93, -.56]]],
  featherback: [.24, 1.05, [[.29, -1.12], [.45, -1.23], [.63, -1.01], [.83, -.75], [1.06, -.22]]],
  walkingCatfish: [.47, .96, [[.55, -.99], [.75, -.78], [.91, -.48]]],
  sharkCatfish: [.51, .92, [[.57, -1.0], [.71, -.79], [.86, -.39]]],
  redtailCatfish: [.58, .83, [[.63, -.94], [.75, -.67]]],
  basa: [.49, .91, [[.55, -1.18], [.68, -.94], [.86, -.45]]],
  eel: [.58, 1.01, [[.65, -.83], [.79, -.74], [.94, -.47], [1.03, -.24]]],
  needlefish: [.63, .88, [[.68, -1.0], [.74, -.9], [.81, -.65]]]
};

function stationAt(profile, t) {
  const next = profile.findIndex(([position]) => position > t);
  if (next < 1) return profile[profile.length - 1];
  const before = profile[next - 1];
  const after = profile[next];
  const f = (t - before[0]) / (after[0] - before[0]);
  return [
    t,
    lerp(before[1], after[1], f),
    lerp(before[2], after[2], f),
    lerp(before[3], after[3], f)
  ];
}

function shapeFor(type) {
  const profile = profiles[type.profile];
  const x = (t) => (t * .9 - .46) * type.length;
  function surface(t, angle, lift = 0) {
    const [, top, bottom, width] = stationAt(profile, t);
    const center = (top + bottom) / 2;
    return new THREE.Vector3(
      x(t),
      (center + Math.cos(angle) * ((top - bottom) / 2 + lift)) * type.depth,
      Math.sin(angle) * (width + lift) * type.depth
    );
  }

  return { x, surface };
}

function markings(pattern, t, v) {
  const wave = (frequency, angle) => Math.sin(t * frequency + v * angle);
  switch (pattern) {
    case 'scales': return .15 * smoothstep(wave(100, 25) * wave(100, -25), .0, .8);
    case 'slanted': return .72 * smoothstep(wave(42, 5), .18, .86);
    case 'marble': return .82 * smoothstep(wave(52, 5) * wave(24, -13), .06, .65);
    case 'blotches': return .50 * smoothstep(wave(57, 14) * wave(89, -8), .25, .85);
    case 'snakeskin': return Math.max(.32 * smoothstep(wave(55, 5), .12, .64), .76 * (1 - smoothstep(Math.abs(v + .05), .03, .13)));
    case 'stripe': {
      const distance = Math.min(Math.abs(v), Math.abs(v - .28));
      return .7 * (1 - smoothstep(distance, .02, .14));
    }
    case 'saddle': return .94 * (1 - smoothstep(Math.abs(t - .40 + v * .018), .035, .081)) * smoothstep(v, -.43, -.07);
    case 'bars': return .64 * smoothstep(wave(59, .7), .30, .83);
    case 'tracks': return .92 * smoothstep(Math.abs(wave(46, 7) * wave(46, -7)), .32, .72) * smoothstep(v, -.53, -.17);
    default: return 0;
  }
}

function createBody(type, shape) {
  const positions = [];
  const colors = [];
  const indices = [];
  const bodyColor = new THREE.Color(type.color);
  const backColor = bodyColor.clone().lerp(new THREE.Color(type.fin), .54);
  const bellyColor = bodyColor.clone().lerp(new THREE.Color(0xf7eed1), .60);
  const markColor = backColor.clone().multiplyScalar(.27);
  const color = new THREE.Color();
  const rings = 46;
  const sides = 24;

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    for (let side = 0; side < sides; side++) {
      const angle = side * Math.PI * 2 / sides;
      const v = Math.cos(angle);
      const point = shape.surface(t, angle);
      positions.push(point.x, point.y, point.z);
      color.copy(bodyColor).lerp(v > 0 ? backColor : bellyColor, Math.abs(v) ** 1.3);
      color.lerp(markColor, markings(type.pattern, t, v) * smoothstep(t, .18, .30));
      colors.push(color.r, color.g, color.b);
      if (ring === rings) continue;
      const a = ring * sides + side;
      const b = ring * sides + (side + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }

  // Close the snout and tail base without introducing a UV seam.
  for (let side = 1; side < sides - 1; side++) {
    indices.push(0, side + 1, side);
    indices.push(rings * sides, rings * sides + side, rings * sides + side + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .44, metalness: .06, emissive: type.color, emissiveIntensity: .1
  }));
}

function appendPath(positions, points) {
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const end = points[i];
    positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
  }
}

function createFins(fish, type, shape, detailLines) {
  const positions = [];
  const colors = [];
  const indices = [];
  const finColor = new THREE.Color(type.fin);
  const detail = new THREE.Vector3();
  const { depth, length, profile } = type;

  function addFin(start, edge, end, tint = finColor) {
    const center = new THREE.Vector3();
    const base = start.clone().lerp(end, .46);
    const rim = [start, ...edge, end];
    rim.forEach((vertex) => center.add(vertex));
    center.divideScalar(rim.length);
    const offset = positions.length / 3;
    positions.push(center.x, center.y, center.z);
    colors.push(tint.r, tint.g, tint.b);
    const dark = tint.clone().multiplyScalar(.73);
    const rimColor = tint.clone().lerp(new THREE.Color(0xe1c4a4), .19);
    rim.forEach((vertex, index) => {
      positions.push(vertex.x, vertex.y, vertex.z);
      const shading = vertex === start || vertex === end ? dark : rimColor;
      colors.push(shading.r, shading.g, shading.b);
      indices.push(offset, offset + index + 1, offset + (index + 1) % rim.length + 1);
    });

    // Each ray follows the fin instead of being pictured on only one side.
    const normal = center.clone().sub(start).cross(end.clone().sub(start)).normalize().multiplyScalar(.00085);
    edge.forEach((vertex, index) => {
      const rayStart = center.clone().lerp(base, .4);
      const rayEnd = vertex.clone().lerp(center, index % 2 ? .13 : .07);
      for (const side of [-1, 1]) {
        detail.copy(normal).multiplyScalar(side);
        appendPath(detailLines, [rayStart.clone().add(detail), rayEnd.clone().add(detail)]);
      }
    });
  }

  function medianFin([start, end, edge], angle) {
    addFin(
      shape.surface(start, angle, -.035),
      edge.map(([t, y]) => new THREE.Vector3(shape.x(t), y * depth, 0)),
      shape.surface(end, angle, -.05)
    );
  }

  dorsalFins[profile].forEach((fin) => medianFin(fin, 0));
  medianFin(analFins[profile] ?? [.57, .84, [[.62, -1.0], [.73, -.72]]], Math.PI);

  const tailWidth = profile === 'featherback' ? .11 : profile === 'eel' ? .22 : .84;
  const tailStart = shape.surface(.94, 0, -.05);
  const tailEnd = shape.surface(.94, Math.PI, -.05);
  const tailX = length * (profile === 'featherback' || profile === 'eel' ? .55 : .64);
  const tailNose = tailX - type.fork;
  const lobedTail = [
    new THREE.Vector3(tailX - type.fork * .35, depth * tailWidth, 0),
    new THREE.Vector3(tailNose + type.fork * .13, depth * tailWidth * .37, 0),
    new THREE.Vector3(tailNose, (tailStart.y + tailEnd.y) * .45, 0),
    new THREE.Vector3(tailNose + type.fork * .14, -depth * tailWidth * .34, 0),
    new THREE.Vector3(tailX - type.fork * .18, -depth * tailWidth * .92, 0)
  ];
  const tailCenter = (tailStart.y + tailEnd.y) / 2;
  const roundedTail = [
    new THREE.Vector3(lerp(tailStart.x, tailX, .6), tailCenter + depth * tailWidth * .86, 0),
    new THREE.Vector3(lerp(tailStart.x, tailX, .92), tailCenter + depth * tailWidth * .55, 0),
    new THREE.Vector3(tailX, tailCenter, 0),
    new THREE.Vector3(lerp(tailEnd.x, tailX, .89), tailCenter - depth * tailWidth * .52, 0),
    new THREE.Vector3(lerp(tailEnd.x, tailX, .54), tailCenter - depth * tailWidth * .78, 0)
  ];
  addFin(tailStart, type.fork >= .025 ? lobedTail : roundedTail, tailEnd, type.tailColor ? new THREE.Color(type.tailColor) : finColor);

  for (const side of [-1, 1]) {
    const along = profile === 'needlefish' ? .39 : .28;
    const root = shape.surface(along, side * 1.93, -.045);
    const tip = root.clone().add(new THREE.Vector3(length * .19, -depth * .3, side * depth * .49));
    addFin(root, [
      tip,
      tip.clone().add(new THREE.Vector3(-length * .035, -depth * .18, -side * depth * .06)),
      tip.clone().add(new THREE.Vector3(-length * .10, -depth * .18, -side * depth * .12))
    ], shape.surface(along + .09, side * 2.22, -.03));

    if (profile !== 'eel' && profile !== 'gourami' && profile !== 'featherback') {
      const pelvic = shape.surface(.47, side * 2.7, -.06);
      addFin(pelvic, [
        pelvic.clone().add(new THREE.Vector3(length * .13, -depth * .38, side * depth * .17)),
        pelvic.clone().add(new THREE.Vector3(length * .072, -depth * .38, side * depth * .13))
      ], shape.surface(.55, side * 2.7, -.06));
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  fish.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .6, emissive: type.fin, emissiveIntensity: .1
  })));
}

function createFace(fish, type, shape, detailLines) {
  const eyeSphere = new THREE.SphereGeometry(1, 12, 8);
  const eyeAt = type.profile === 'needlefish' ? .275 : type.profile === 'eel' ? .138 : .146;
  const eyeAngle = type.profile === 'goby' ? .89 : 1.19;
  const gillAt = type.profile === 'needlefish' ? .35 : .22;
  const features = new THREE.MeshStandardMaterial({ color: 0x191b19, roughness: .51 });
  const iris = new THREE.MeshStandardMaterial({ color: 0xc6a569, roughness: .48 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xe4eee0 });
  const size = clamp(type.depth * .10, .004, .012);
  function eyePart(point, radius, flatten, material) {
    const mesh = new THREE.Mesh(eyeSphere, material);
    mesh.position.copy(point);
    mesh.scale.set(radius, radius, radius * flatten);
    fish.add(mesh);
  }

  for (const side of [-1, 1]) {
    const eye = shape.surface(eyeAt, side * eyeAngle, .014);
    eyePart(eye, size * 1.19, .68, features);
    eye.z += side * size * .42;
    eyePart(eye, size * .91, .52, iris);
    eye.add(new THREE.Vector3(-size * .1, 0, side * size * .32));
    eyePart(eye, size * .59, .52, features);
    eye.add(new THREE.Vector3(-size * .17, size * .25, side * size * .22));
    eyePart(eye, size * .23, .52, glint);

    const gill = [];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12;
      gill.push(shape.surface(gillAt + .055 * Math.sin(f * Math.PI), side * lerp(.72, 2.75, f), .017));
    }
    appendPath(detailLines, gill);

    const mouth = [];
    const mouthEnd = type.profile === 'needlefish' ? .24 : type.profile === 'snakehead' || type.profile === 'goby' ? .18 : .10;
    for (let i = 0; i <= 9; i++) {
      const f = i / 9;
      mouth.push(shape.surface(lerp(.004, mouthEnd, f), side * lerp(1.54, 2.03, f), .016));
    }
    appendPath(detailLines, mouth);
  }
}

function addFeelers(fish, type, shape) {
  if (!type.whiskers && type.profile !== 'gourami') return;
  const material = new THREE.MeshStandardMaterial({ color: type.fin, roughness: .65 });
  for (const side of [-1, 1]) {
    const paths = [];
    if (type.whiskers) {
      const reach = { short: .075, medium: .20, long: .33 }[type.whiskers] * type.length;
      const root = shape.surface(.069, side * 1.95);
      paths.push([
        root,
        root.clone().add(new THREE.Vector3(-reach * .14, -reach * .09, side * reach * .35)),
        root.clone().add(new THREE.Vector3(reach * .45, -reach * .24, side * reach * .63)),
        root.clone().add(new THREE.Vector3(reach * .74, -reach * .4, side * reach * .7))
      ]);
      const chin = shape.surface(.086, side * 2.5);
      paths.push([
        chin,
        chin.clone().add(new THREE.Vector3(-reach * .38, -reach * .25, side * reach * .3)),
        chin.clone().add(new THREE.Vector3(-reach * .66, -reach * .46, side * reach * .47))
      ]);
    }
    if (type.profile === 'gourami') {
      const root = shape.surface(.275, side * 2.66);
      paths.push([
        root,
        root.clone().add(new THREE.Vector3(type.length * .06, -type.depth * .27, side * type.depth * .10)),
        root.clone().add(new THREE.Vector3(type.length * .22, -type.depth * .78, side * type.depth * .26)),
        root.clone().add(new THREE.Vector3(type.length * .41, -type.depth * .94, side * type.depth * .29))
      ]);
    }

    for (const points of paths) {
      const curve = new THREE.CatmullRomCurve3(points);
      const geometry = new THREE.TubeGeometry(curve, 10, type.profile === 'gourami' ? .0014 : .0019, 5);
      const positions = geometry.getAttribute('position');
      const offset = new THREE.Vector3();
      for (let ring = 0; ring <= 10; ring++) {
        const t = ring / 10;
        const center = curve.getPointAt(t);
        for (let sideIndex = 0; sideIndex <= 5; sideIndex++) {
          const index = ring * 6 + sideIndex;
          offset.fromBufferAttribute(positions, index).sub(center).multiplyScalar(lerp(1, .2, t)).add(center);
          positions.setXYZ(index, offset.x, offset.y, offset.z);
        }
      }
      geometry.computeVertexNormals();
      fish.add(new THREE.Mesh(geometry, material));
    }
  }
}

export function createFishModel(type) {
  const fish = new THREE.Group();
  const shape = shapeFor(type);
  const detailLines = [];
  const finLines = [];
  fish.userData.species = type.name;
  fish.add(createBody(type, shape));
  createFins(fish, type, shape, finLines);
  createFace(fish, type, shape, detailLines);
  addFeelers(fish, type, shape);

  for (const [positions, color] of [[finLines, new THREE.Color(type.fin).multiplyScalar(.54)], [detailLines, 0x393021]]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    fish.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color })));
  }
  return fish;
}
