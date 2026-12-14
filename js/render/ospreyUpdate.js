import { Q } from '../core/math.js';
import { sampleThermalUpdraft } from '../physics/thermals.js';

export function updateOspreyRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));
  const speed = heli.airspeed || 0;
  const agl = Math.max(0, heli.agl ?? (inAir ? 5.0 : 0));

  const rawThermal = inAir ? sampleThermalUpdraft(heli.x, heli.z, agl) : 0;
  const targetThermal = Math.max(0, Math.min(1, rawThermal / 4.2));
  rig.thermalBlend = (rig.thermalBlend ?? 0) + (targetThermal - (rig.thermalBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.5));
  const therm = rig.thermalBlend;

  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const rawDive = inAir ? Math.max(0, Math.min(1, (-noseWorld[1] - 0.72) / 0.23)) : 0;
  if (rawDive > 0.15) {
    rig.diveHoldTime = (rig.diveHoldTime ?? 0) + safeDt;
  } else {
    rig.diveHoldTime = Math.max(0, (rig.diveHoldTime ?? 0) - safeDt * 4.0);
  }
  const diveRatio = rig.diveHoldTime >= 1.0 ? rawDive : 0;
  rig.stoopBlend = (rig.stoopBlend ?? 0) + (diveRatio - (rig.stoopBlend ?? 0)) * (1 - Math.exp(-safeDt * 9.0));
  const stoop = rig.stoopBlend;

  const colDrive = Math.max(0, (colNorm + 0.35) / 1.35);
  const baseHz = (!inAir ? 0.45 : heli.hold ? 0.38 : (1.35 + Math.pow(colDrive, 1.35) * 1.85) * Math.max(0.5, Math.min(1.05, rpmNorm))) * 0.80;
  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * baseHz * Math.PI * 2) % (Math.PI * 200);
  rig.scanTime = ((rig.scanTime || 0) + safeDt) % 628.318;
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || colNorm < -0.25);
  const isScanning = !inAir || heli.hold || colNorm < 0.20 || therm > 0.25;
  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 6.5));
  const fold = rig.foldBlend;

  // Aeroelastic G-load & slow-flight primary slot splay
  const aeroLoad = inAir ? Math.max(-0.35, Math.min(1.35, colNorm * 0.75 + Math.max(0, pitchCmd) * 0.45 + therm * 0.35)) : 0;
  rig.loadBlend = (rig.loadBlend ?? 0) + (aeroLoad - (rig.loadBlend ?? 0)) * (1 - Math.exp(-safeDt * 8.0));
  const load = rig.loadBlend;

  const slowSplay = inAir ? Math.max(0, Math.min(1, (10.0 - speed) / 8.5)) * (1 - fold) * (1 - stoop) : 0;

  const flapAmp = isGliding ? 0.03 : (0.42 + colDrive * 0.54);
  const wave = Math.sin(phase);
  const wristWave = Math.sin(phase - 0.24);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    const rollDihedral = -rollCmd * 0.32;
    const rollFeather = w.side * rollCmd * 0.26;
    const pitchSweep = w.side * pitchCmd * 0.30;
    const pitchAoa = pitchCmd * 0.32;
    // Three.js +X rotation lifts -Z (side = -1) UP and pushes +Z (side = +1) DOWN, so -w.side = UP!
    const gullArch = -w.side * ((isGliding ? 0.22 : 0.18) + therm * 0.12);
    const gullDroop = w.side * ((isGliding ? 0.14 : 0.06) + therm * 0.10);
    const wristAftSweep = -w.side * (isGliding ? 0.18 : 0.12);
    const thermalCamberAoa = therm * 0.18;
    const thermalWristCup = therm * 0.16;

    const innerWave = Math.min(0.55, wave);
    const baseFlyPx = w.side * (innerWave * flapAmp * 0.58 - 0.15) + rollDihedral + gullArch;
    const baseFlyPy = pitchSweep + (isGliding ? w.side * 0.08 : w.side * 0.04) - w.side * therm * 0.04;
    const baseFlyPz = 0.05 + pitchAoa + rollFeather + thermalCamberAoa;
    const baseFlyOx = w.side * (wristWave * flapAmp * 0.72) - rollCmd * 0.12 + gullDroop;
    const baseFlyOy = wristAftSweep;
    const baseFlyOz = pitchAoa * 0.7 + rollFeather * 0.75 + thermalWristCup;

    const stoopPx = w.side * -0.18;
    const stoopPy = -w.side * 1.26;
    const stoopPz = -0.08;
    const stoopOx = w.side * 0.08;
    const stoopOy = w.side * 2.48;
    const stoopOz = 0.03;

    const flyPx = baseFlyPx * (1 - stoop) + stoopPx * stoop;
    const flyPy = baseFlyPy * (1 - stoop) + stoopPy * stoop;
    const flyPz = baseFlyPz * (1 - stoop) + stoopPz * stoop;
    const flyOx = baseFlyOx * (1 - stoop) + stoopOx * stoop;
    const flyOy = baseFlyOy * (1 - stoop) + stoopOy * stoop;
    const flyOz = baseFlyOz * (1 - stoop) + stoopOz * stoop;

    const foldPx = w.side * 0.34;
    const foldPy = -w.side * 1.42;
    const foldPz = -0.22;
    const foldOx = w.side * 0.14;
    const foldOy = -w.side * 1.46;
    const foldOz = -0.06;

    w.pivot.position.set(
      0.14 - fold * 0.02,
      0.095 - fold * 0.014,
      w.side * (0.105 - fold * 0.028)
    );
    w.pivot.rotation.set(
      flyPx * (1 - fold) + foldPx * fold,
      flyPy * (1 - fold) + foldPy * fold,
      flyPz * (1 - fold) + foldPz * fold
    );
    w.outerPivot.rotation.set(
      flyOx * (1 - fold) + foldOx * fold,
      flyOy * (1 - fold) + foldOy * fold,
      flyOz * (1 - fold) + foldOz * fold
    );

    if (w.tipBone) {
      const tipArch = -w.side * (0.04 - wristWave * flapAmp * 0.24 + Math.max(0, load) * 0.16) * (1 - fold) * (1 - stoop);
      const tipSweep = -w.side * (isGliding ? 0.10 : 0.06) * (1 - fold) * (1 - stoop);
      w.tipBone.rotation.set(tipArch, tipSweep, pitchAoa * 0.3 * (1 - fold));
    }

    w.primaryTips?.forEach((pItem) => {
      const pBlade = pItem.mesh || pItem;
      const idx = pItem.idx ?? 0;
      const flapFlex = inAir ? Math.max(0, -wristWave) * (0.11 + idx * 0.018) : 0;
      const loadFlex = inAir ? Math.max(0, load) * (0.16 + idx * 0.028) : 0;
      pBlade.rotation.z = (flapFlex + loadFlex) * (1 - fold) * (1 - stoop);
      if (pItem.baseYaw !== undefined) {
        const foldTuckYaw = w.side * fold * (0.44 - idx * 0.035);
        pBlade.rotation.y = pItem.baseYaw - w.side * slowSplay * (0.04 + idx * 0.022) + foldTuckYaw;
      }
    });
  });

  // Ground-proximity pre-landing leg & talon extension (0 = tucked in cruise, 1 = extended for landing/perch)
  const nearGround = inAir ? Math.max(0, Math.min(1, (3.6 - agl) / 3.0)) * Math.max(0, Math.min(1, (14.0 - speed) / 9.0)) : 1.0;
  const cruiseTuck = inAir && speed > 4.5 && stoop < 0.5 ? (1.0 - nearGround) : 0.0;
  rig.legTuckBlend = (rig.legTuckBlend ?? cruiseTuck) + (cruiseTuck - (rig.legTuckBlend ?? cruiseTuck)) * (1 - Math.exp(-safeDt * 6.0));
  const tuck = rig.legTuckBlend;
  const reachForward = inAir ? nearGround * 0.36 : 0;

  rig.legsGroup.rotation.z = tuck * -0.95 + reachForward;
  rig.legsGroup.position.set(tuck * -0.10 + reachForward * 0.08, tuck * 0.08, 0);

  // Open talons when preparing to touch down or strike prey
  const talonSpread = inAir ? nearGround * 0.42 : 0.05;
  rig.legsGroup.userData?.toes?.forEach((t) => {
    t.pivot.rotation.z = t.isRear ? -talonSpread : talonSpread;
  });

  // Vestibulo-ocular head stabilization against body angular rates
  const wx = heli.wx || 0;
  const wy = heli.wy || 0;
  const wz = heli.wz || 0;
  rig.stabRoll = ((rig.stabRoll ?? 0) - wx * safeDt * 0.65) * Math.exp(-safeDt * 5.5);
  rig.stabYaw = ((rig.stabYaw ?? 0) - wy * safeDt * 0.65) * Math.exp(-safeDt * 5.5);
  rig.stabPitch = ((rig.stabPitch ?? 0) - wz * safeDt * 0.65) * Math.exp(-safeDt * 5.5);

  const clampStab = (v, max) => Math.max(-max, Math.min(max, v));
  const scanActive = (isScanning && stoop < 0.4) ? 1.0 : 0.0;
  rig.scanBlend = (rig.scanBlend ?? 0) + (scanActive - (rig.scanBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.0));
  const t = rig.scanTime;
  const lookYaw = (Math.sin(t * 0.95) * 0.34 + Math.sin(t * 2.1) * 0.095) * rig.scanBlend + clampStab(rig.stabYaw, 0.45);
  const lookTilt = (Math.cos(t * 0.85) * 0.14) * rig.scanBlend + clampStab(rig.stabRoll, 0.42);
  const verticalScan = inAir
    ? (-0.56 + Math.sin(t * 0.7) * 0.08)
    : (-0.04 + Math.sin(t * 0.62) * 0.16 + Math.sin(t * 1.45) * 0.05);
  const preyPitchDown = verticalScan * rig.scanBlend + clampStab(rig.stabPitch, 0.38);

  const flightPosture = 1.0 - fold;
  if (rig.neckPivot) {
    // Keep neck tucked into shoulders in flight for a continuous raptor silhouette (no exposed cylinder step)
    rig.neckPivot.position.set(
      0.225 + flightPosture * 0.012,
      0.062 - flightPosture * 0.012 - rig.scanBlend * (inAir ? 0.010 : 0.004) + (inAir ? -wave * 0.005 * (1 - fold) * (1 - stoop) : 0),
      0
    );
    rig.headGroup.rotation.set(lookTilt, lookYaw, 0.02 - flightPosture * 0.10 + preyPitchDown * 0.85);
  }

  const bankFlare = Math.min(0.45, Math.abs(rollCmd) * 0.35 + Math.abs(heli.wx || 0) * 0.12);
  const rawFlare = Math.max(0, Math.min(1, (Math.max(0, colNorm) * 0.42 + Math.max(0, pitchCmd) * 0.52 + therm * 0.45 + slowSplay * 0.85 + bankFlare) * (1 - stoop) * (1 - fold)));
  rig.tailFlareBlend = (rig.tailFlareBlend ?? rawFlare) + (rawFlare - (rig.tailFlareBlend ?? rawFlare)) * (1 - Math.exp(-safeDt * 3.2));
  const flareAmount = rig.tailFlareBlend;
  const tailFlare = ((0.82 + flareAmount * 0.95) * (1 - stoop) + 0.44 * stoop) * (1 - fold) + 0.42 * fold;
  rig.tailGroup.rotation.set(rollCmd * 0.25 * (1 - fold) * (1 - stoop), 0, 0.04 + pitchCmd * 0.42 * (1 - fold) * (1 - stoop) + slowSplay * 0.24);
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
  rig.tailFeathers?.forEach((tf) => {
    const spreadAngle = Math.max(0.05, 0.16 + flareAmount * 0.42 - stoop * 0.08 - fold * 0.09);
    tf.mesh.rotation.y = Math.PI + tf.norm * spreadAngle;
    tf.mesh.position.z = tf.norm * (0.022 + flareAmount * 0.018);
  });
}
