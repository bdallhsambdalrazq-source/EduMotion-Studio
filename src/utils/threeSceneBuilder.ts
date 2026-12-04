import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Scene3DConfig, ThreePresetId } from '../types/studio';
import { evaluate3DAtTime } from './animationEngine';
import { computeProceduralActionPose } from './characterAnimation';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface Articulated3DRig {
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  mouthMesh: THREE.Mesh;
}

export interface Educational3DStage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rootGroup: THREE.Group;
  animatedParts: Array<{ obj: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z'; orbitRadius?: number; phase?: number }>;
  avatarRig?: Articulated3DRig;
  preset: ThreePresetId;
  primaryColor: string;
  secondaryColor: string;
  disposeModel: () => void;
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}

function populatePresetGroup(
  group: THREE.Group,
  preset: ThreePresetId,
  primaryHex: string,
  secondaryHex: string
): { animatedParts: Educational3DStage['animatedParts']; avatarRig?: Articulated3DRig } {
  const animatedParts: Educational3DStage['animatedParts'] = [];
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    roughness: 0.25,
    metalness: 0.35,
    clearcoat: 0.6,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(secondaryHex),
    roughness: 0.35,
    metalness: 0.55,
    clearcoat: 0.3,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E2E8F0'),
    roughness: 0.5,
    metalness: 0.2,
  });

  if (preset === 'water_molecule') {
    const oxygen = new THREE.Mesh(new THREE.SphereGeometry(0.72, 28, 28), primaryMat);
    group.add(oxygen);

    const angleRad = THREE.MathUtils.degToRad(52.25);
    const bondLen = 1.32;

    [-1, 1].forEach((side) => {
      const hx = Math.sin(angleRad) * bondLen * side;
      const hy = -Math.cos(angleRad) * bondLen;

      const hydrogen = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 22), secondaryMat);
      hydrogen.position.set(hx, hy, 0);
      group.add(hydrogen);

      const bond = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, bondLen, 16), accentMat);
      bond.position.set(hx * 0.5, hy * 0.5, 0);
      bond.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(hx, hy, 0).normalize()
      );
      group.add(bond);
    });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.025, 10, 64),
      secondaryMat
    );
    ring.rotation.x = Math.PI / 2.4;
    group.add(ring);
    animatedParts.push({ obj: ring, speed: 1.1, axis: 'z' });
  } else if (preset === 'atom') {
    const nucleonOffsets = [
      [0.16, 0.12, 0],
      [-0.16, -0.1, 0.12],
      [0, 0.15, -0.15],
      [-0.14, 0.14, 0.1],
      [0.14, -0.14, -0.12],
    ];
    nucleonOffsets.forEach(([x, y, z], idx) => {
      const nucleon = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 18, 18),
        idx % 2 === 0 ? primaryMat : secondaryMat
      );
      nucleon.position.set(x, y, z);
      group.add(nucleon);
    });

    const ringTilts = [
      [Math.PI / 3, 0, 0],
      [Math.PI / 3, Math.PI / 3, 0],
      [-Math.PI / 3, Math.PI / 4, 0],
    ];
    ringTilts.forEach(([rx, ry, rz], idx) => {
      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.set(rx, ry, rz);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.03, 10, 64),
        accentMat
      );
      orbitGroup.add(ring);

      const electron = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 16, 16),
        idx % 2 === 0 ? primaryMat : secondaryMat
      );
      electron.position.set(1.55, 0, 0);
      orbitGroup.add(electron);
      group.add(orbitGroup);
      animatedParts.push({ obj: orbitGroup, speed: 1.5 + idx * 0.4, axis: 'z' });
    });
  } else if (preset === 'solar_system') {
    const sunMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#F59E0B'),
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 28), sunMat);
    group.add(sun);

    const planets = [
      { r: 0.95, size: 0.11, color: '#94A3B8', speed: 1.9, phase: 0 },
      { r: 1.35, size: 0.16, color: primaryHex, speed: 1.3, phase: 1.4 },
      { r: 1.82, size: 0.14, color: '#EF4444', speed: 0.95, phase: 2.8 },
      { r: 2.3, size: 0.22, color: secondaryHex, speed: 0.65, phase: 4.1, ring: true },
    ];
    planets.forEach((p) => {
      const orbit = new THREE.Mesh(
        new THREE.TorusGeometry(p.r, 0.012, 8, 64),
        accentMat
      );
      orbit.rotation.x = Math.PI / 2;
      group.add(orbit);

      const pivot = new THREE.Group();
      const planetMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.color),
        roughness: 0.45,
        metalness: 0.2,
      });
      const planet = new THREE.Mesh(new THREE.SphereGeometry(p.size, 20, 20), planetMat);
      planet.position.set(p.r, 0, 0);
      pivot.add(planet);

      if (p.ring) {
        const saturnRing = new THREE.Mesh(
          new THREE.TorusGeometry(p.size * 1.65, 0.03, 8, 36),
          accentMat
        );
        saturnRing.position.copy(planet.position);
        saturnRing.rotation.x = Math.PI / 2.6;
        pivot.add(saturnRing);
      }

      pivot.rotation.y = p.phase;
      group.add(pivot);
      animatedParts.push({ obj: pivot, speed: p.speed, axis: 'y', phase: p.phase });
    });
  } else if (preset === 'dna_helix') {
    const pairCount = 12;
    for (let i = 0; i < pairCount; i += 1) {
      const t = (i / (pairCount - 1)) * Math.PI * 2.2;
      const y = (i - (pairCount - 1) / 2) * 0.26;
      const x1 = Math.cos(t) * 0.72;
      const z1 = Math.sin(t) * 0.72;
      const x2 = -x1;
      const z2 = -z1;

      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), primaryMat);
      b1.position.set(x1, y, z1);
      group.add(b1);

      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), secondaryMat);
      b2.position.set(x2, y, z2);
      group.add(b2);

      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.44, 10), accentMat);
      rung.position.set(0, y, 0);
      rung.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(x2 - x1, 0, z2 - z1).normalize()
      );
      group.add(rung);
    }
    animatedParts.push({ obj: group, speed: 0.4, axis: 'y' });
  } else if (preset === 'geometric_prism') {
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), primaryMat);
    group.add(core);

    const cageMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(secondaryHex),
      wireframe: true,
      roughness: 0.3,
    });
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 0), cageMat);
    group.add(cage);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.16, 32), accentMat);
    plinth.position.set(0, -1.38, 0);
    group.add(plinth);
    animatedParts.push({ obj: cage, speed: -0.6, axis: 'y' });
  } else if (preset === 'cartoon_tutor') {
    // Hierarchical 3D Articulated Cartoon Tutor (composite rig: torso -> head + arms + legs)
    const skinMat = new THREE.MeshStandardMaterial({ color: '#E8B892', roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.45 });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.2 });

    const torsoGroup = new THREE.Group();
    const torsoMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 0.55, 8, 18),
      primaryMat
    );
    torsoMesh.position.y = 0.2;
    torsoGroup.add(torsoMesh);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.08), secondaryMat);
    tie.position.set(0, 0.24, 0.44);
    torsoGroup.add(tie);

    // Head Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.85, 0);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 24), skinMat);
    headSphere.position.y = 0.36;
    headGroup.add(headSphere);

    const capRim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), darkMat);
    capRim.position.set(0, 0.78, 0);
    headGroup.add(capRim);

    [-0.15, 0.15].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), eyeWhiteMat);
      eye.position.set(ex, 0.4, 0.38);
      headGroup.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), darkMat);
      pupil.position.set(ex, 0.4, 0.44);
      headGroup.add(pupil);
    });

    const mouthMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), darkMat);
    mouthMesh.position.set(0, 0.22, 0.41);
    headGroup.add(mouthMesh);
    torsoGroup.add(headGroup);

    // Articulated Arms
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.56, 0.54, 0);
    const leftArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.46, 6, 12), primaryMat);
    leftArmMesh.position.y = -0.26;
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), skinMat);
    leftHand.position.y = -0.58;
    leftArmPivot.add(leftArmMesh, leftHand);
    torsoGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.56, 0.54, 0);
    const rightArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.46, 6, 12), primaryMat);
    rightArmMesh.position.y = -0.26;
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), skinMat);
    rightHand.position.y = -0.58;
    rightArmPivot.add(rightArmMesh, rightHand);
    torsoGroup.add(rightArmPivot);

    // Articulated Legs
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.22, -0.35, 0);
    const leftLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.45, 6, 12), darkMat);
    leftLegMesh.position.y = -0.28;
    leftLegPivot.add(leftLegMesh);
    torsoGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.22, -0.35, 0);
    const rightLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.45, 6, 12), darkMat);
    rightLegMesh.position.y = -0.28;
    rightLegPivot.add(rightLegMesh);
    torsoGroup.add(rightLegPivot);

    // Pedestal contact disc
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.1, 32), accentMat);
    baseDisc.position.set(0, -1.02, 0);
    group.add(baseDisc);
    group.add(torsoGroup);

    return {
      animatedParts,
      avatarRig: {
        torsoGroup,
        headGroup,
        leftArmPivot,
        rightArmPivot,
        leftLegPivot,
        rightLegPivot,
        mouthMesh,
      },
    };
  } else {
    const geo = new THREE.PlaneGeometry(3.2, 3.2, 24, 24);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = Math.sin(vx * 2.1) * Math.cos(vy * 2.1) * 0.45;
      pos.setZ(i, vz);
    }
    geo.computeVertexNormals();

    const surface = new THREE.Mesh(geo, primaryMat);
    surface.rotation.x = -Math.PI / 2.2;
    group.add(surface);

    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(secondaryHex),
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const wire = new THREE.Mesh(geo.clone(), wireMat);
    wire.rotation.x = -Math.PI / 2.2;
    wire.position.y = 0.015;
    group.add(wire);
  }

  return { animatedParts };
}

export function createEducational3DStage(
  renderer: THREE.WebGLRenderer,
  config: Scene3DConfig,
  aspect: number
): Educational3DStage {
  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 100);
  camera.position.set(0, 0.95, 6.2);
  camera.lookAt(0, 0.52, 0);

  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
  keyLight.position.set(4, 5, 4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
  rimLight.position.set(-4, -2, -3);
  scene.add(rimLight);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const built = populatePresetGroup(
    rootGroup,
    config.preset,
    config.primaryColor,
    config.secondaryColor
  );

  return {
    scene,
    camera,
    rootGroup,
    animatedParts: built.animatedParts,
    avatarRig: built.avatarRig,
    preset: config.preset,
    primaryColor: config.primaryColor,
    secondaryColor: config.secondaryColor,
    disposeModel: () => {
      disposeObject3D(rootGroup);
      envTex.dispose();
    },
  };
}

export function rebuildEducational3DModel(
  stage: Educational3DStage,
  config: Scene3DConfig
): void {
  if (
    stage.preset === config.preset &&
    stage.primaryColor === config.primaryColor &&
    stage.secondaryColor === config.secondaryColor
  ) {
    return;
  }

  disposeObject3D(stage.rootGroup);
  stage.rootGroup.clear();
  const built = populatePresetGroup(
    stage.rootGroup,
    config.preset,
    config.primaryColor,
    config.secondaryColor
  );
  stage.animatedParts = built.animatedParts;
  stage.avatarRig = built.avatarRig;
  stage.preset = config.preset;
  stage.primaryColor = config.primaryColor;
  stage.secondaryColor = config.secondaryColor;
}

export function apply3DStageAtTime(
  stage: Educational3DStage,
  config: Scene3DConfig,
  localTimeSec: number
): void {
  const evaluated = evaluate3DAtTime(config, localTimeSec);
  stage.rootGroup.position.set(evaluated.posX, evaluated.posY, 0);
  stage.rootGroup.rotation.set(
    THREE.MathUtils.degToRad(evaluated.rotationXDeg),
    THREE.MathUtils.degToRad(evaluated.rotationYDeg),
    0
  );
  const s = Math.max(0.25, Math.min(2.5, evaluated.scale));
  stage.rootGroup.scale.set(s, s, s);

  for (const part of stage.animatedParts) {
    const basePhase = part.phase ?? 0;
    const angle = basePhase + localTimeSec * part.speed;
    if (part.axis === 'x') part.obj.rotation.x = angle;
    else if (part.axis === 'y') part.obj.rotation.y = angle;
    else part.obj.rotation.z = angle;
  }

  if (stage.avatarRig) {
    const pose = computeProceduralActionPose('explain', localTimeSec, 1);
    stage.avatarRig.headGroup.rotation.z = THREE.MathUtils.degToRad(pose.headTiltDeg * 0.8);
    stage.avatarRig.leftArmPivot.rotation.z = THREE.MathUtils.degToRad(-pose.leftShoulderDeg * 0.7);
    stage.avatarRig.rightArmPivot.rotation.z = THREE.MathUtils.degToRad(-pose.rightShoulderDeg * 0.7);
    stage.avatarRig.leftLegPivot.rotation.x = THREE.MathUtils.degToRad(pose.leftHipDeg);
    stage.avatarRig.rightLegPivot.rotation.x = THREE.MathUtils.degToRad(pose.rightHipDeg);
    stage.avatarRig.mouthMesh.scale.y = 0.7 + Math.abs(Math.sin(localTimeSec * 9)) * 1.4;
  }
}
