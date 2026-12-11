import * as THREE from 'three';
import { createSculptedBoatman } from './BoatmanModel.js';
import { createHoiAnLantern } from './LanternModel.js';

function createWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#432f20';
  ctx.fillRect(0, 0, 256, 256);

  // Weathered dark plank grain lines
  for (let y = 0; y < 256; y += 2) {
    const shade = 48 + Math.sin(y * 0.14) * 14 + (Math.random() - 0.5) * 12;
    ctx.fillStyle = `rgb(${shade + 14}, ${shade - 4}, ${shade - 16})`;
    ctx.fillRect(0, y, 256, 2);
  }

  // Plank seams
  ctx.fillStyle = 'rgba(14, 9, 5, 0.72)';
  for (let p = 0; p < 256; p += 32) {
    ctx.fillRect(0, p, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWovenBambooTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b6a46';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#9f7d53' : '#735334';
      ctx.fillRect(x, y, 7, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Parametric lofted geometry for a traditional slender Vietnamese sampan (thuyền)
 * with curved upturned pointed prow (-Z) and slightly lower upturned stern (+Z).
 */
function buildSampanHullGeometry() {
  const length = 5.6;
  const halfLen = length * 0.5;
  const uSegs = 28; // along length
  const vSegs = 12; // across cross-section from port gunwale -> keel -> starboard gunwale

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs; // 0 = bow (-Z), 1 = stern (+Z)
    const s = u * 2 - 1; // -1 (bow) to +1 (stern)
    const z = s * halfLen;

    // Slender canoe beam taper: zero at pointed tips, widest near center-aft
    const widthProfile = Math.pow(Math.max(0, 1 - s * s), 0.72);
    const halfBeam = 0.62 * widthProfile;

    // Sweeping sheer line: high graceful bow (-Z), moderately raised stern (+Z)
    const bowLift = Math.pow(Math.max(0, -s), 2.3) * 0.62;
    const sternLift = Math.pow(Math.max(0, s), 2.4) * 0.38;
    const gunwaleY = 0.34 + bowLift + sternLift;

    // Curved rocker keel (dips slightly below water midship, curves up cleanly at bow/stern)
    const keelY = -0.17 + Math.pow(Math.abs(s), 2.1) * (s < 0 ? 0.96 : 0.75);

    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs; // 0 = left gunwale, 0.5 = keel, 1 = right gunwale
      const t = v * 2 - 1; // -1 .. +1
      const absT = Math.abs(t);

      // Flared sampan cross-section (flat-ish stable bottom, flared sides)
      const x = Math.sign(t) * Math.pow(absT, 0.72) * halfBeam;
      const y = THREE.MathUtils.lerp(keelY, gunwaleY, Math.pow(absT, 1.55));

      positions.push(x, y, z);
      uvs.push(u * 3.0, v * 2.0);
    }
  }

  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * (vSegs + 1) + j;
      const b = (i + 1) * (vSegs + 1) + j;
      const c = (i + 1) * (vSegs + 1) + (j + 1);
      const d = i * (vSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Analytical 2-bone inverse kinematics solver in local character space.
 * Returns elbow world/local position given shoulder, hand target, bone lengths, and bend hint.
 */
function solveTwoBoneIK(shoulder, target, len1, len2, bendHint, outElbow) {
  const toTarget = new THREE.Vector3().subVectors(target, shoulder);
  const maxReach = (len1 + len2) * 0.992;
  const minReach = Math.abs(len1 - len2) + 0.02;
  const dist = THREE.MathUtils.clamp(toTarget.length(), minReach, maxReach);
  const dir = toTarget.normalize();

  const cosAngle = THREE.MathUtils.clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1
  );
  const angle = Math.acos(cosAngle);

  // Orthogonal bend direction projected from hint
  const proj = dir.clone().multiplyScalar(bendHint.dot(dir));
  const bendDir = new THREE.Vector3().subVectors(bendHint, proj);
  if (bendDir.lengthSq() < 0.0001) {
    bendDir.set(0, -1, 0);
  } else {
    bendDir.normalize();
  }

  outElbow
    .copy(shoulder)
    .addScaledVector(dir, Math.cos(angle) * len1)
    .addScaledVector(bendDir, Math.sin(angle) * len1);

  return outElbow;
}

function orientLimbSegment(mesh, start, end) {
  const diff = new THREE.Vector3().subVectors(end, start);
  const len = diff.length();
  mesh.position.copy(start).addScaledVector(diff, 0.5);
  if (len > 0.0001) {
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  }
}

export class BoatAndBoatman {
  constructor(scene) {
    this.scene = scene;

    // World physics state
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.heading = 0.08; // slight organic angle toward the opening vista (-Z)
    this.angularVelocity = 0;
    this.distanceDrifted = 0;

    // Animation state
    this.strokePhase = 0;
    this.strokeActivity = 0; // 0 = idle, 1 = actively punting
    this.poleSide = 1; // +1 right (starboard), -1 left (port)
    this.smoothPoleSide = 1;
    this.strokeDirection = 1; // +1 forward, -1 reverse
    this.wasPoleInWater = false;
    this.strokeCount = 0;
    this.wakeTimer = 0;
    this.dripTimer = 0;
    this.stateLabel = 'Resting on still waters';

    // Toggles
    this.lanternOn = true;

    // Root transforms
    this.root = new THREE.Group();
    this.hullTiltGroup = new THREE.Group();
    this.root.add(this.hullTiltGroup);
    this.scene.add(this.root);

    this._buildMaterials();
    this._buildSampan();
    this._buildLantern();
    this._buildBoatmanAndPole();
    this._buildSplashParticles();
  }

  _buildMaterials() {
    const woodTex = createWoodTexture();
    const wovenTex = createWovenBambooTexture();

    this.woodDarkMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x6f533c,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    this.woodTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b291c,
      roughness: 0.9,
      metalness: 0.03
    });

    this.wovenMat = new THREE.MeshStandardMaterial({
      map: wovenTex,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide
    });

    // Rich crimson/vermilion robes matching the iconic boatman in the screenshot
    this.robePrimaryMat = new THREE.MeshStandardMaterial({
      color: 0xbe2b14,
      roughness: 0.82,
      metalness: 0.02,
      emissive: new THREE.Color(0x2d0702),
      emissiveIntensity: 0.25
    });

    this.robeDeepMat = new THREE.MeshStandardMaterial({
      color: 0x8a1c0c,
      roughness: 0.86,
      metalness: 0.02
    });

    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0x7b4c33,
      roughness: 0.72,
      metalness: 0.04
    });

    this.bambooMat = new THREE.MeshStandardMaterial({
      color: 0x9b844e,
      roughness: 0.68,
      metalness: 0.05
    });

    this.bambooNodeMat = new THREE.MeshStandardMaterial({
      color: 0x5c4c28,
      roughness: 0.8
    });
  }

  _buildSampan() {
    const hullGeo = buildSampanHullGeometry();
    const hullMesh = new THREE.Mesh(hullGeo, this.woodDarkMat);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    this.hullTiltGroup.add(hullMesh);

    // Curved gunwale trim rails along port & starboard edges
    for (const side of [-1, 1]) {
      const railPts = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const s = u * 2 - 1;
        const z = s * 2.8;
        const w = 0.62 * Math.pow(Math.max(0, 1 - s * s), 0.72);
        const bowLift = Math.pow(Math.max(0, -s), 2.3) * 0.62;
        const sternLift = Math.pow(Math.max(0, s), 2.4) * 0.38;
        railPts.push(new THREE.Vector3(side * w, 0.35 + bowLift + sternLift, z));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railGeo = new THREE.TubeGeometry(railCurve, 24, 0.032, 6, false);
      const rail = new THREE.Mesh(railGeo, this.woodTrimMat);
      rail.castShadow = true;
      this.hullTiltGroup.add(rail);
    }

    // Hull-contoured interior wooden floorboards (fits strictly inside curved keel & walls)
    const floorSegs = 12;
    const floorPos = [];
    const floorUvs = [];
    const floorIdx = [];
    for (let i = 0; i <= floorSegs; i++) {
      const u = i / floorSegs;
      const s = THREE.MathUtils.lerp(-0.56, 0.58, u);
      const z = s * 2.8;
      const widthProfile = Math.pow(Math.max(0, 1 - s * s), 0.72);
      const halfBeam = 0.62 * widthProfile;
      const bowLift = Math.pow(Math.max(0, -s), 2.3) * 0.62;
      const sternLift = Math.pow(Math.max(0, s), 2.4) * 0.38;
      const gunwaleY = 0.34 + bowLift + sternLift;
      const keelY = -0.17 + Math.pow(Math.abs(s), 2.1) * (s < 0 ? 0.96 : 0.75);

      const tEdge = 0.50;
      const edgeX = Math.pow(tEdge, 0.72) * halfBeam * 0.94;
      const floorY = THREE.MathUtils.lerp(keelY, gunwaleY, Math.pow(tEdge, 1.55)) + 0.015;

      floorPos.push(-edgeX, floorY, z, edgeX, floorY, z);
      floorUvs.push(0, u * 3, 1, u * 3);
      if (i < floorSegs) {
        const a = i * 2;
        floorIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const floorGeo = new THREE.BufferGeometry();
    floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(floorPos, 3));
    floorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(floorUvs, 2));
    floorGeo.setIndex(floorIdx);
    floorGeo.computeVertexNormals();
    const floor = new THREE.Mesh(floorGeo, this.woodTrimMat);
    floor.receiveShadow = true;
    this.hullTiltGroup.add(floor);

    // Interior transverse wooden thwarts (benches) sized strictly flush inside the flared hull
    const thwartPositions = [-1.12, 0.05, 1.32];
    for (const tz of thwartPositions) {
      const s = tz / 2.8;
      const span = 0.88 * Math.pow(Math.max(0, 1 - s * s), 0.72);
      const thwart = new THREE.Mesh(
        new THREE.BoxGeometry(span, 0.05, 0.22),
        this.woodDarkMat
      );
      thwart.position.set(0, 0.24, tz);
      thwart.castShadow = true;
      thwart.receiveShadow = true;
      this.hullTiltGroup.add(thwart);
    }

    // Storytelling props inside the sampan (directly inspired by screenshot details!)
    // 1) Round woven bamboo tray (mẹt) resting inside the aft-mid hull
    const trayGroup = new THREE.Group();
    const trayDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.29, 0.035, 20),
      this.wovenMat
    );
    const trayRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.315, 0.022, 8, 22),
      this.woodTrimMat
    );
    trayRim.rotation.x = Math.PI / 2;
    trayRim.position.y = 0.015;
    trayGroup.add(trayDisc, trayRim);
    trayGroup.position.set(-0.08, 0.27, 1.48);
    trayGroup.rotation.z = 0.14;
    trayGroup.rotation.x = -0.08;
    this.hullTiltGroup.add(trayGroup);

    // 2) Cargo cloth sacks/bundles tucked near mid-forward bilge
    const sackMat1 = new THREE.MeshStandardMaterial({ color: 0x6f685a, roughness: 0.95 });
    const sackMat2 = new THREE.MeshStandardMaterial({ color: 0x4c483f, roughness: 0.95 });
    const sack1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), sackMat1);
    sack1.scale.set(1.15, 0.72, 1.35);
    sack1.position.set(0.14, 0.12, -0.52);
    sack1.rotation.y = 0.4;
    const sack2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 1), sackMat2);
    sack2.scale.set(1.05, 0.68, 1.2);
    sack2.position.set(-0.14, 0.11, -0.78);
    sack2.rotation.y = -0.6;
    this.hullTiltGroup.add(sack1, sack2);
  }

  _buildLantern() {
    const lantern = createHoiAnLantern(this.hullTiltGroup, this.bambooMat);
    this.lanternPivot = lantern.lanternPivot;
    this.tasselPivot = lantern.tasselPivot;
    this.lanternBody = lantern.lanternBody;
    this.lanternBodyMat = lantern.lanternBodyMat;
    this.lanternHalo = lantern.lanternHalo;
    this.lanternLight = lantern.lanternLight;
  }

  _buildBoatmanAndPole() {
    // Character root standing near mid-aft of the sampan
    this.characterRoot = new THREE.Group();
    this.characterRoot.position.set(0, 0.02, 0.56);
    this.hullTiltGroup.add(this.characterRoot);

    this.upperArmLen = 0.34;
    this.forearmLen = 0.33;

    // Build detailed sculpted Vietnamese boatman with draped crimson robes & permanent Nón Lá hat
    const rig = createSculptedBoatman(this.characterRoot, this.upperArmLen, this.forearmLen);
    this.pelvisGroup = rig.pelvisGroup;
    this.torsoGroup = rig.torsoGroup;
    this.headGroup = rig.headGroup;
    this.lowerRobeMesh = rig.lowerRobeMesh;
    this.backDrapeGroup = rig.backDrapeGroup;
    this.sashTailGroup = rig.sashTailGroup;
    this.wornHat = rig.wornHat;
    this.leftShoulderAnchor = rig.leftShoulderAnchor;
    this.rightShoulderAnchor = rig.rightShoulderAnchor;
    this.leftArm = rig.leftArm;
    this.rightArm = rig.rightArm;

    // Long tapered bamboo punting pole (sào)
    this.poleLength = 5.4;
    this.poleGroup = new THREE.Group();
    this.characterRoot.add(this.poleGroup);

    const poleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.034, this.poleLength, 8),
      this.bambooMat
    );
    poleMesh.castShadow = true;
    this.poleGroup.add(poleMesh);

    // Bamboo nodal rings along the shaft for authentic detail
    for (let i = -5; i <= 5; i++) {
      const node = new THREE.Mesh(
        new THREE.TorusGeometry(0.029, 0.006, 5, 8),
        this.bambooNodeMat
      );
      node.rotation.x = Math.PI / 2;
      node.position.y = i * 0.46;
      this.poleGroup.add(node);
    }

    // Water-contact tip marker at the bottom end of the bamboo pole
    this.poleTipMarker = new THREE.Object3D();
    this.poleTipMarker.position.set(0, -this.poleLength * 0.5, 0);
    this.poleGroup.add(this.poleTipMarker);

    // Reusable scratch vectors for IK
    this._tmpS = new THREE.Vector3();
    this._tmpE = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpTipWorld = new THREE.Vector3();
    this._tmpLanternWorld = new THREE.Vector3();
  }

  _buildSplashParticles() {
    const count = 48;
    this.splashDrops = [];
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      this.splashDrops.push({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5
      });
      positions[i * 3 + 1] = -10;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcce3e0,
      size: 0.11,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.splashPoints = new THREE.Points(geo, mat);
    this.splashPoints.frustumCulled = false;
    this.scene.add(this.splashPoints);
  }

  _spawnSplash(worldPos, count = 10, energy = 1.0) {
    let spawned = 0;
    for (const drop of this.splashDrops) {
      if (drop.life <= 0) {
        const a = Math.random() * Math.PI * 2;
        const speed = (0.4 + Math.random() * 1.1) * energy;
        drop.pos.set(worldPos.x, Math.max(0.05, worldPos.y), worldPos.z);
        drop.vel.set(
          Math.cos(a) * speed,
          (1.2 + Math.random() * 1.4) * energy,
          Math.sin(a) * speed
        );
        drop.life = 0.35 + Math.random() * 0.32;
        drop.maxLife = drop.life;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  setLanternOn(on) {
    this.lanternOn = on;
    this.lanternLight.intensity = on ? 4.6 : 0;
    this.lanternBodyMat.emissiveIntensity = on ? 2.35 : 0.04;
    if (this.lanternHalo) this.lanternHalo.visible = on;
  }

  getLanternWorldPosition() {
    this.lanternBody.getWorldPosition(this._tmpLanternWorld);
    return this._tmpLanternWorld;
  }

  getForwardVector(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
  }

  reset() {
    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.heading = 0.08;
    this.angularVelocity = 0;
    this.distanceDrifted = 0;
    this.strokePhase = 0;
    this.strokeActivity = 0;
  }

  update(dt, time, input, colliders, waterSystem, audioSystem) {
    const forwardInput = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const turnInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const isMovingInput = forwardInput !== 0 || turnInput !== 0;

    // Choose natural pole side: steering left pushes on right side (+1), steering right pushes on left side (-1)
    if (turnInput !== 0) {
      this.poleSide = turnInput > 0 ? 1 : -1;
    }
    this.smoothPoleSide = THREE.MathUtils.lerp(this.smoothPoleSide, this.poleSide, Math.min(1, dt * 4.5));

    if (forwardInput !== 0) {
      this.strokeDirection = forwardInput > 0 ? 1 : -1;
    }

    // Smoothly ramp punting animation activity
    const targetActivity = isMovingInput ? 1.0 : 0.0;
    this.strokeActivity = THREE.MathUtils.lerp(this.strokeActivity, targetActivity, Math.min(1, dt * 5.0));

    // Advance punting stroke cycle (0..2PI)
    // 0 -> PI: power stroke (pole plants in water & pushes backward, propelling boat forward)
    // PI -> 2PI: lift & recovery stroke (pole lifts out of water & swings forward)
    const strokeRate = isMovingInput ? (forwardInput !== 0 ? 2.55 : 2.15) : 0.6;
    if (this.strokeActivity > 0.05) {
      this.strokePhase = (this.strokePhase + dt * strokeRate) % (Math.PI * 2);
    }

    const phase = this.strokePhase;
    const isPowerStroke = phase < Math.PI;
    const powerPulse = isPowerStroke ? Math.sin(phase) : 0; // peaks cleanly mid-push!

    // Hydrodynamic thrust & steering synced to the pole push
    const fwd = this.getForwardVector();
    if (forwardInput !== 0) {
      // Base responsiveness + distinct authentic surge during the pole's power stroke
      const surge = 1.65 + powerPulse * 3.85;
      const accel = forwardInput * surge;
      this.velocity.addScaledVector(fwd, accel * dt);
      this.stateLabel = forwardInput > 0 ? 'Punting through the mist' : 'Backing pole gently';
    } else if (turnInput !== 0) {
      // Subtle forward drift when sweeping pole to turn
      this.velocity.addScaledVector(fwd, (0.35 + powerPulse * 0.75) * dt);
      this.stateLabel = turnInput > 0 ? 'Sweeping left' : 'Sweeping right';
    } else {
      const speed = this.velocity.length();
      this.stateLabel = speed > 0.45 ? 'Gliding quietly' : 'Resting on still waters';
    }

    // Gentle brake on Space
    if (input.brake) {
      this.velocity.multiplyScalar(Math.max(0, 1 - dt * 3.2));
      this.stateLabel = 'Checking drift with pole';
    }

    // Steering torque
    const turnPower = 1.45 + powerPulse * 0.65;
    this.angularVelocity += turnInput * turnPower * dt;
    this.angularVelocity *= Math.exp(-dt * 3.4);
    this.heading += this.angularVelocity * dt;

    // Realistic water drag (less drag along keel, stronger lateral keel resistance)
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const vFwd = this.velocity.dot(fwd);
    const vLat = this.velocity.dot(right);
    const dampedFwd = vFwd * Math.exp(-dt * 0.92);
    const dampedLat = vLat * Math.exp(-dt * 3.8);
    this.velocity
      .copy(fwd)
      .multiplyScalar(dampedFwd)
      .addScaledVector(right, dampedLat);

    // Clamp max serene cruising speed
    const maxSpeed = 5.4;
    const curSpeed = this.velocity.length();
    if (curSpeed > maxSpeed) {
      this.velocity.multiplyScalar(maxSpeed / curSpeed);
    }

    // Move boat & accumulate drift distance
    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.addScaledVector(this.velocity, dt);

    // Soft elastic collision with procedural tree trunk bundles
    const boatRadius = 1.25;
    for (const col of colliders) {
      const dx = this.position.x - col.x;
      const dz = this.position.z - col.z;
      const minDist = col.radius + boatRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        this.position.x += nx * overlap;
        this.position.z += nz * overlap;

        // Damp inward velocity component so boat slides gracefully around tangled roots
        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          this.velocity.x -= nx * vn * 1.15;
          this.velocity.z -= nz * vn * 1.15;
        }
      }
    }

    const stepDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    this.distanceDrifted += stepDist;

    // Apply boat world transform & gentle floating bob / roll / pitch
    const bobY = Math.sin(time * 1.45) * 0.025 + Math.cos(time * 0.9) * 0.015;
    this.root.position.set(this.position.x, bobY, this.position.z);
    this.root.rotation.y = this.heading;

    const targetRoll =
      -this.angularVelocity * 0.16 +
      this.smoothPoleSide * powerPulse * this.strokeActivity * 0.055 +
      Math.sin(time * 1.15) * 0.014;
    const targetPitch =
      THREE.MathUtils.clamp(vFwd * 0.018, -0.05, 0.08) +
      powerPulse * this.strokeActivity * 0.032 * this.strokeDirection +
      Math.cos(time * 1.3) * 0.01;

    this.hullTiltGroup.rotation.z = THREE.MathUtils.lerp(
      this.hullTiltGroup.rotation.z,
      targetRoll,
      Math.min(1, dt * 6)
    );
    this.hullTiltGroup.rotation.x = THREE.MathUtils.lerp(
      this.hullTiltGroup.rotation.x,
      targetPitch,
      Math.min(1, dt * 6)
    );

    // Subtle hanging lantern & secondary silk tassel pendulum sway
    this.lanternPivot.rotation.z =
      -this.hullTiltGroup.rotation.z * 0.92 + Math.sin(time * 2.0) * 0.045 + this.angularVelocity * 0.14;
    this.lanternPivot.rotation.x =
      -this.hullTiltGroup.rotation.x * 0.85 + Math.cos(time * 1.6) * 0.035 + THREE.MathUtils.clamp(vFwd * 0.03, -0.1, 0.14);
    if (this.tasselPivot) {
      this.tasselPivot.rotation.z = Math.sin(time * 2.6 - 0.8) * 0.09 + this.angularVelocity * 0.22;
      this.tasselPivot.rotation.x = Math.cos(time * 2.1 - 0.5) * 0.06 + THREE.MathUtils.clamp(vFwd * 0.04, -0.08, 0.18);
    }
    if (this.lanternOn) {
      const flicker = Math.sin(time * 6.8) * 0.24 + Math.sin(time * 13.5) * 0.12 + Math.cos(time * 19.2) * 0.07;
      this.lanternLight.intensity = 4.55 + flicker;
      if (this.lanternHalo) {
        const s = 1.0 + flicker * 0.04;
        this.lanternHalo.scale.set(1.75 * s, 1.95 * s, 1);
      }
    }

    // Animate boatman posture, bamboo pole, and 2-bone arm IK
    this._animateBoatmanAndPole(time, dt, powerPulse, turnInput, waterSystem, audioSystem);

    // Emit gentle continuous wake ripples behind the bow/stern while gliding
    this.wakeTimer += dt * (0.4 + curSpeed * 1.15);
    if (curSpeed > 0.35 && this.wakeTimer > 0.42) {
      this.wakeTimer = 0;
      const bowX = this.position.x + fwd.x * 2.05;
      const bowZ = this.position.z + fwd.z * 2.05;
      waterSystem.addRipple(bowX, bowZ, time, Math.min(0.65, curSpeed * 0.14));
    }

    // Inform audio system of continuous water movement & pole drag speed
    if (audioSystem) {
      const polePushing = this.wasPoleInWater && this.strokeActivity > 0.25 ? powerPulse : 0;
      audioSystem.setMovementState(curSpeed, Math.abs(this.angularVelocity), polePushing);
    }

    // Update splash water droplet physics
    this._updateSplashParticles(dt);
  }

  _animateBoatmanAndPole(time, dt, powerPulse, turnInput, waterSystem, audioSystem) {
    const side = this.smoothPoleSide;
    const act = this.strokeActivity;
    const ph = this.strokePhase;
    const dir = this.strokeDirection;

    // 1. Compute pole bottom-tip & mid-grip coordinates in characterRoot local space
    // Keep the grip cleanly IN FRONT of the torso (z <= -0.14) and outward on the active side
    // so neither arm ever clips into the chest or ribs on either side!
    const idleGrip = new THREE.Vector3(side * 0.34, 1.06, -0.28);
    const idleTip = new THREE.Vector3(side * 0.96, 0.34, 1.15);

    // Active punting stroke trajectory:
    // Reach forward (ph ~ 0), plant deep into water (ph ~ 0.4..2.5), sweep aft, lift & recover (ph ~ PI..2PI)
    const sweepCos = Math.cos(ph); // +1 at reach, -1 at end of push
    const liftSin = Math.sin(ph);  // + during power stroke (deep in water), - during recovery (lifted in air)

    // Forward/backward sweep of the submerged pole tip
    const tipZ = -sweepCos * 1.48 * dir + 0.12;
    // Tip plunges below water (y = -1.35) during power stroke, lifts cleanly above water (y = +0.58) during recovery
    const tipY = liftSin > 0
      ? THREE.MathUtils.lerp(0.12, -1.35, Math.pow(liftSin, 0.55))
      : THREE.MathUtils.lerp(0.12, 0.58, Math.pow(-liftSin, 0.7));
    const tipX = side * (0.94 + (liftSin < 0 ? (-liftSin) * 0.30 : 0.10));

    const activeTip = new THREE.Vector3(tipX, tipY, tipZ);

    // Boatman's grip stays comfortably in front of his body (-0.42 .. -0.16) and outside his ribs
    const activeGrip = new THREE.Vector3(
      side * (0.37 + (liftSin > 0 ? liftSin * 0.04 : 0)),
      1.10 - (liftSin > 0 ? liftSin * 0.12 : 0) + (liftSin < 0 ? (-liftSin) * 0.07 : 0),
      -0.29 - sweepCos * 0.13 * dir
    );

    const poleTipLocal = idleTip.clone().lerp(activeTip, act);
    const poleGripLocal = idleGrip.clone().lerp(activeGrip, act);

    // Pole axis pointing from submerged tip up through boatman's hands
    const poleAxis = new THREE.Vector3().subVectors(poleGripLocal, poleTipLocal).normalize();

    // Position the bamboo pole so its bottom end is exactly at poleTipLocal
    const poleCenter = poleTipLocal.clone().addScaledVector(poleAxis, this.poleLength * 0.5);
    this.poleGroup.position.copy(poleCenter);
    this.poleGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), poleAxis);

    // 2. Expressive boatman body kinematics (pelvis crouch, torso lean & twist, head gaze)
    const breathe = Math.sin(time * 1.8) * 0.014;
    const kneeFlex = act * (liftSin > 0 ? liftSin * 0.08 : 0.02);
    this.pelvisGroup.position.y = 0.74 - kneeFlex + breathe;
    this.pelvisGroup.position.z = -sweepCos * 0.05 * act * dir;

    // Lean gently forward to plant pole, straighten smoothly through the push
    // Turn chest gently TOWARD the active pole side (-side * yaw) so shoulders open cleanly toward the pole
    const targetTorsoPitch = act * (sweepCos * 0.18 * dir + 0.10) + (1 - act) * 0.04;
    const targetTorsoYaw = -side * (0.24 + act * 0.16) - turnInput * 0.10;
    const targetTorsoRoll = -side * act * (liftSin > 0 ? liftSin * 0.08 : -0.03);

    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetTorsoPitch, Math.min(1, dt * 8));
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, targetTorsoYaw, Math.min(1, dt * 7));
    this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, targetTorsoRoll, Math.min(1, dt * 7));

    // Head looks steadily ahead along the misty channel with slight turn anticipation
    this.headGroup.rotation.y = -this.torsoGroup.rotation.y * 0.65 + turnInput * 0.22;
    this.headGroup.rotation.x = -this.torsoGroup.rotation.x * 0.55 + 0.03;

    // Dynamic cloth sway on rear robe drape & waist sash tails
    const speedMotion = Math.min(1.0, this.velocity.length() / 4.2);
    if (this.backDrapeGroup) {
      this.backDrapeGroup.rotation.x =
        0.08 + speedMotion * 0.22 + Math.sin(time * 2.2) * 0.045 + powerPulse * act * 0.07;
      this.backDrapeGroup.rotation.z =
        -this.angularVelocity * 0.18 + Math.cos(time * 1.65) * 0.035;
    }
    if (this.sashTailGroup) {
      this.sashTailGroup.rotation.x =
        0.05 + speedMotion * 0.26 + Math.sin(time * 2.8 + 0.6) * 0.06;
      this.sashTailGroup.rotation.z =
        -0.06 - this.angularVelocity * 0.25 + Math.cos(time * 2.1) * 0.045;
    }

    // Update matrices before solving 2-bone IK from shoulders to hands on the bamboo pole
    this.characterRoot.updateMatrixWorld(true);
    const invCharMatrix = new THREE.Matrix4().copy(this.characterRoot.matrixWorld).invert();

    // Hand targets clamped cleanly along the bamboo shaft in front of the boatman
    const handSpacing = 0.38;
    const upperHandTarget = poleGripLocal.clone().addScaledVector(poleAxis, handSpacing * 0.52);
    const lowerHandTarget = poleGripLocal.clone().addScaledVector(poleAxis, -handSpacing * 0.48);

    // Ensure neither hand drifts behind the front chest plane (z <= -0.18)
    upperHandTarget.z = Math.min(upperHandTarget.z, -0.20);
    lowerHandTarget.z = Math.min(lowerHandTarget.z, -0.18);

    // Outer arm takes lower grip, inner arm takes upper grip (natural punting grip!)
    const leftTarget = side > 0 ? upperHandTarget : lowerHandTarget;
    const rightTarget = side > 0 ? lowerHandTarget : upperHandTarget;

    // Helper: enforce anatomical torso cylinder clearance so elbows never pass inside the ribcage
    const enforceTorsoClearance = (pt, armSign) => {
      const torsoCenterX = 0;
      const torsoCenterZ = this.pelvisGroup.position.z;
      const dx = pt.x - torsoCenterX;
      const dz = pt.z - torsoCenterZ;
      const minR = 0.27;
      const distSq = dx * dx + dz * dz;
      if (distSq < minR * minR) {
        if (distSq < 0.0001) {
          pt.x = armSign * minR;
          pt.z = torsoCenterZ - 0.12;
        } else {
          const d = Math.sqrt(distSq);
          pt.x = torsoCenterX + (dx / d) * minR;
          pt.z = torsoCenterZ + (dz / d) * minR;
        }
      }
    };

    // Solve Left Arm IK with sculpted shoulder/elbow/wrist joints & pole-aligned gripping hand
    this.leftShoulderAnchor.getWorldPosition(this._tmpS).applyMatrix4(invCharMatrix);
    solveTwoBoneIK(
      this._tmpS,
      leftTarget,
      this.upperArmLen,
      this.forearmLen,
      new THREE.Vector3(-1.0, -0.45, -0.25),
      this._tmpE
    );
    enforceTorsoClearance(this._tmpE, -1);
    this.leftArm.shoulderCap.position.copy(this._tmpS);
    orientLimbSegment(this.leftArm.upper, this._tmpS, this._tmpE);
    this.leftArm.elbowCap.position.copy(this._tmpE);
    orientLimbSegment(this.leftArm.lower, this._tmpE, leftTarget);
    this.leftArm.wrist.position.copy(leftTarget);
    this.leftArm.hand.position.copy(leftTarget);
    this.leftArm.hand.quaternion.setFromUnitVectors(this._tmpUp, poleAxis);

    // Solve Right Arm IK with outward-forward elbow hint + torso clearance so right arm never clips body
    this.rightShoulderAnchor.getWorldPosition(this._tmpS).applyMatrix4(invCharMatrix);
    solveTwoBoneIK(
      this._tmpS,
      rightTarget,
      this.upperArmLen,
      this.forearmLen,
      new THREE.Vector3(1.0, -0.45, -0.25),
      this._tmpE
    );
    enforceTorsoClearance(this._tmpE, 1);
    this.rightArm.shoulderCap.position.copy(this._tmpS);
    orientLimbSegment(this.rightArm.upper, this._tmpS, this._tmpE);
    this.rightArm.elbowCap.position.copy(this._tmpE);
    orientLimbSegment(this.rightArm.lower, this._tmpE, rightTarget);
    this.rightArm.wrist.position.copy(rightTarget);
    this.rightArm.hand.position.copy(rightTarget);
    this.rightArm.hand.quaternion.setFromUnitVectors(this._tmpUp, poleAxis);

    // 3. Water entry/exit ripples, droplets, and soft splash audio when pole hits water!
    this.poleGroup.updateMatrixWorld(true);
    this.poleTipMarker.getWorldPosition(this._tmpTipWorld);
    const inWater = this._tmpTipWorld.y < 0.04;

    if (inWater && !this.wasPoleInWater && act > 0.25) {
      // Pole just plunged into the glassy water!
      waterSystem.addRipple(this._tmpTipWorld.x, this._tmpTipWorld.z, time, 0.95);
      this._spawnSplash(this._tmpTipWorld, 11, 0.95);
      if (audioSystem) audioSystem.playPoleDip(0.85);
      this.strokeCount++;
    } else if (!inWater && this.wasPoleInWater && act > 0.25) {
      // Pole just lifted out of the water — gentle ripple & water drips
      waterSystem.addRipple(this._tmpTipWorld.x, this._tmpTipWorld.z, time, 0.58);
      this._spawnSplash(this._tmpTipWorld, 6, 0.65);
      if (audioSystem) audioSystem.playPoleLift(0.5);
    } else if (inWater && act > 0.35) {
      // Subtle continuous swirl ripples while pole pushes under water
      this.dripTimer += dt;
      if (this.dripTimer > 0.28) {
        this.dripTimer = 0;
        waterSystem.addRipple(this._tmpTipWorld.x, this._tmpTipWorld.z, time, 0.42);
      }
    }

    this.wasPoleInWater = inWater;
  }

  _updateSplashParticles(dt) {
    const posAttr = this.splashPoints.geometry.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < this.splashDrops.length; i++) {
      const drop = this.splashDrops[i];
      if (drop.life > 0) {
        drop.life -= dt;
        drop.vel.y -= 6.8 * dt;
        drop.pos.addScaledVector(drop.vel, dt);
        if (drop.pos.y < 0.02 || drop.life <= 0) {
          drop.life = 0;
          arr[i * 3 + 1] = -10;
        } else {
          arr[i * 3 + 0] = drop.pos.x;
          arr[i * 3 + 1] = drop.pos.y;
          arr[i * 3 + 2] = drop.pos.z;
        }
      }
    }
    posAttr.needsUpdate = true;
  }
}
