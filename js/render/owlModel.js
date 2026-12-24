import * as THREE from 'three';
import { createOwlTextures } from './owlTextures.js';
import { buildUnifiedOwlBody, buildOwlWing } from './owlBodyGeometry.js';
import { buildSlottedFeather } from './harpyGeometry.js';

export function buildOwlRig() {
  const tex = createOwlTextures();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ map: tex.body, roughness: 0.84, emissive: '#f5efe6', emissiveMap: tex.body, emissiveIntensity: 0.18 });
  const tailMat = new THREE.MeshStandardMaterial({ map: tex.tail, roughness: 0.88, side: THREE.DoubleSide });
  const upperWingMat = new THREE.MeshStandardMaterial({ map: tex.upperWing, roughness: 0.88 });
  const underWingMat = new THREE.MeshStandardMaterial({ map: tex.underWing, roughness: 0.84, emissive: '#f5efe6', emissiveMap: tex.underWing, emissiveIntensity: 0.14 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#f7f4ed', roughness: 0.90 });
  const footMat = new THREE.MeshStandardMaterial({ color: '#cfa593', roughness: 0.62 });
  const talonMat = new THREE.MeshStandardMaterial({ color: '#1a1d24', roughness: 0.28 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#e6cfc1', roughness: 0.45 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#090b10', roughness: 0.08, clearcoat: 0.9 });

  // 1. Unified Continuous Skinned Torso-to-Head Mesh
  const unifiedBody = buildUnifiedOwlBody(bodyMat, beakMat, eyeMat);
  group.add(unifiedBody.mesh);

  // 2. Short, broad snowy-white/cream tail fan (matching Barn Owl silhouette)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.20, 0.015, 0);
  const tailFeathers = [];
  for (let i = 0; i < 12; i++) {
    const norm = (i / 11) * 2 - 1;
    const fMesh = buildSlottedFeather(0.235 - Math.abs(norm) * 0.010, 0.064, -0.006, tailMat);
    fMesh.rotation.y = Math.PI + norm * 0.30;
    fMesh.position.set(0.01, (1 - Math.abs(norm)) * 0.006, norm * 0.034);
    tailGroup.add(fMesh);
    tailFeathers.push({ mesh: fMesh, norm });
  }
  group.add(tailGroup);

  // 3. Smooth-edged, rounded-tip Barn Owl wings (zero spiky fingers or scalloped trailing edge)
  const buildWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.015, 0.044, side * 0.088);

    const skinned = buildOwlWing(side, upperWingMat, underWingMat);
    pivot.add(skinned.mesh);

    group.add(pivot);
    return {
      mesh: skinned.mesh,
      camberScale: 0.012,
      pivot,
      outerPivot: skinned.wristBone,
      tipBone: skinned.tipBone,
      primaryTips: [],
      side
    };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // 4. Anatomical 3-segment, 3-joint avian leg skeleton (Hip -> Femur -> Knee -> Tibiotarsus -> Ankle -> Tarsometatarsus -> Foot)
  const femurGeo = new THREE.CapsuleGeometry(0.026, 0.055, 6, 12);
  const tibioPts = [
    new THREE.Vector2(0.011, -0.095),
    new THREE.Vector2(0.019, -0.060),
    new THREE.Vector2(0.030, -0.022),
    new THREE.Vector2(0.034,  0.008),
    new THREE.Vector2(0.001,  0.018)
  ];
  const tibioGeo = new THREE.LatheGeometry(tibioPts, 16);

  const tarsoPts = [
    new THREE.Vector2(0.006, -0.088),
    new THREE.Vector2(0.0085, -0.044),
    new THREE.Vector2(0.0115, 0.000),
    new THREE.Vector2(0.001,  0.008)
  ];
  const tarsoGeo = new THREE.LatheGeometry(tarsoPts, 14);

  const legsGroup = new THREE.Group();
  const legJoints = [];
  const toes = [];

  Array.of(-1, 1).forEach((side) => {
    // Joint 1: Hip (Pelvis)
    const hipPivot = new THREE.Group();
    hipPivot.position.set(-0.055, -0.025, side * 0.062);

    const femurMesh = new THREE.Mesh(femurGeo, legMat);
    femurMesh.position.set(0, -0.032, 0);
    hipPivot.add(femurMesh);

    // Joint 2: Knee (angles Tibiotarsus backward from forward-angled Femur)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.064, 0);

    const tibioMesh = new THREE.Mesh(tibioGeo, legMat);
    tibioMesh.scale.set(1.15, 1.0, 0.92);
    kneePivot.add(tibioMesh);

    // Joint 3: Intertarsal Ankle ("avian heel" - angles Tarsometatarsus forward)
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.092, 0);

    const tarsoMesh = new THREE.Mesh(tarsoGeo, legMat);
    anklePivot.add(tarsoMesh);

    // Joint 4: Foot / Toes
    const footPivot = new THREE.Group();
    footPivot.position.set(0, -0.088, 0);
    const footPad = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), footMat);
    footPad.scale.set(1.25, 0.75, 1.35);
    footPivot.add(footPad);

    Array.of(-0.34, 0, 0.34).forEach((splay) => {
      const toePivot = new THREE.Group();
      toePivot.rotation.y = splay;
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.058, 5, 10), footMat);
      toe.rotation.z = Math.PI / 2;
      toe.position.set(0.030, 0, 0);
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.0052, 0.024, 8), talonMat);
      talon.rotation.z = -Math.PI * 0.74;
      talon.position.set(0.060, -0.004, 0);
      toePivot.add(toe, talon);
      footPivot.add(toePivot);
      toes.push({ pivot: toePivot, isRear: false });
    });

    const rearPivot = new THREE.Group();
    const rearToe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.036, 5, 8), footMat);
    rearToe.rotation.z = Math.PI / 2;
    rearToe.position.set(-0.020, 0, 0);
    const rearTalon = new THREE.Mesh(new THREE.ConeGeometry(0.0050, 0.022, 8), talonMat);
    rearTalon.rotation.z = Math.PI * 0.74;
    rearTalon.position.set(-0.040, -0.004, 0);
    rearPivot.add(rearToe, rearTalon);
    footPivot.add(rearPivot);
    toes.push({ pivot: rearPivot, isRear: true });

    anklePivot.add(footPivot);
    kneePivot.add(anklePivot);
    hipPivot.add(kneePivot);
    legsGroup.add(hipPivot);
    legJoints.push({ hipPivot, kneePivot, anklePivot, footPivot, side });
  });

  legsGroup.userData.legJoints = legJoints;
  legsGroup.userData.toes = toes;
  group.add(legsGroup);

  return {
    group,
    leftWing,
    rightWing,
    tailGroup,
    tailFeathers,
    legsGroup,
    neckBone: unifiedBody.neckBone,
    headBone: unifiedBody.headBone
  };
}
