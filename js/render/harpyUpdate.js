import { Q } from '../core/math.js';

export function updateHarpyRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const yawCmd = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));
  const speed = heli.airspeed || 0;
  const agl = Math.max(0, heli.agl ?? (inAir ? 5.0 : 0));

  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const rawDive = inAir ? Math.max(0, Math.min(1, (-noseWorld[1] - 0.72) / 0.23)) : 0;
  rig.stoopBlend = (rig.stoopBlend ?? 0) + (rawDive - (rig.stoopBlend ?? 0)) * (1 - Math.exp(-safeDt * 8.0));
  const stoop = rig.stoopBlend;

  // Heavy, muscular Harpy flap tempo: ~2.1 Hz steady, 3.6 Hz power/takeoff burst, short forest glides
  const colDrive = Math.max(0, (colNorm + 0.28) / 1.28);
  const burstBoost = Math.max(0, (colNorm - 0.30) / 0.70) * 1.15;
  const baseHz = !inAir ? 0.35 : heli.hold ? 0.30 : (1.85 + Math.pow(colDrive, 1.15) * 1.45 + burstBoost) * Math.max(0.55, Math.min(1.1, rpmNorm));

  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * baseHz * Math.PI * 2) % (Math.PI * 200);
  rig.scanTime = ((rig.scanTime || 0) + safeDt) % 628.318;
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || (speed > 5.2 && colNorm <= 0.14 && (heli.vy || 0) < 0.9));
  const targetGlide = isGliding ? 1.0 : 0.0;
  rig.glideBlend = (rig.glideBlend ?? targetGlide) + (targetGlide - (rig.glideBlend ?? targetGlide)) * (1 - Math.exp(-safeDt * 6.5));
  const glide = rig.glideBlend;

  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 6.5));
  const fold = rig.foldBlend;

  // Asymmetric breast-stroke cycle: ~60% deep sweeping power stroke, ~40% tucked recovery pull
  const rawMod = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const split = Math.PI * 1.20;
  const asymPhase = rawMod < split
    ? (rawMod / split) * Math.PI
    : Math.PI + ((rawMod - split) / (Math.PI * 2 - split)) * Math.PI;

  const strokeVel = Math.cos(asymPhase);
  const downStroke = Math.max(0, strokeVel);
  const upStroke = Math.max(0, -strokeVel);

  const powerAmp = (0.46 + colDrive * 0.52) * (1 - Math.min(0.28, speed / 32.0));
  const flapAmp = powerAmp * (1 - glide) + 0.015 * glide;
  const activeFlap = 1.0 - glide;

  // Landing / braking flare drive: slow speed + aft pitch or low AGL sweeps wings strongly forward like a parachute
  const slowBrake = inAir ? Math.max(0, Math.min(1, (10.5 - speed) / 8.0)) : 0;
  const pitchFlare = inAir ? Math.max(0, pitchCmd) * 0.85 : 0;
  const groundFlare = inAir ? Math.max(0, Math.min(1, (4.5 - agl) / 3.8)) * slowBrake : 0;
  const rawFlareSweep = Math.min(1.0, (slowBrake * 0.55 + pitchFlare + groundFlare * 0.65) * (1 - fold) * (1 - stoop));
  rig.flareSweepBlend = (rig.flareSweepBlend ?? rawFlareSweep) + (rawFlareSweep - (rig.flareSweepBlend ?? rawFlareSweep)) * (1 - Math.exp(-safeDt * 6.5));
  const flareSweep = rig.flareSweepBlend;

  const innerWave = Math.sin(asymPhase);
  const wristWave = Math.sin(asymPhase - 0.56);
  const wristVel = Math.cos(asymPhase - 0.56);
  const upRecover = Math.max(0, -wristVel);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    const rollDihedral = -rollCmd * 0.30;
    const rollFeather = w.side * rollCmd * 0.25;
    const pitchSweep = w.side * pitchCmd * 0.28;
    const pitchAoa = pitchCmd * 0.30;

    // Flat, broad forest-canopy soaring posture (less M-kink than Osprey)
    const flatDihedral = -w.side * (isGliding ? 0.06 : 0.08);

    // BREAST-STROKE SWEEP: reach far forward (+w.side = -1 -> +Y rot) at top of stroke, pull deep down & aft through power stroke
    const flareForwardInner = -w.side * (flareSweep * 0.56);
    const reachForward = -w.side * (Math.max(0, innerWave) * flapAmp * (0.64 + flareSweep * 0.35)) * activeFlap + flareForwardInner;
    const pullBack = w.side * (Math.max(0, -innerWave) * flapAmp * 0.48) * activeFlap;
    const breastSweep = reachForward + pullBack;

    // Deep carpal elbow/wrist scoop on pull & tuck on recovery
    const flareCupWrist = -w.side * (flareSweep * 0.42);
    const wristBreastScoop = -w.side * (downStroke * flapAmp * (0.42 + flareSweep * 0.30)) * activeFlap + flareCupWrist;
    const wristRecoveryTuck = w.side * (upRecover * flapAmp * 0.68) * activeFlap;

    // Strong pronation bite on downstroke, supination feathering on upstroke
    const bite = 0.42 + colDrive * 0.30;
    const innerTwist = (-downStroke * 0.36 + upStroke * 0.24) * bite * activeFlap;
    const outerTwist = (-Math.max(0, wristVel) * 0.52 + upRecover * 0.38) * bite * activeFlap;

    const baseFlyPx = w.side * (innerWave * flapAmp * 0.62) + rollDihedral + flatDihedral;
    const baseFlyPy = pitchSweep + breastSweep;
    const baseFlyPz = 0.05 + pitchAoa + flareSweep * 0.24 + rollFeather + innerTwist;

    const baseFlyOx = w.side * (wristWave * flapAmp * 0.78) - rollCmd * 0.12;
    const baseFlyOy = wristBreastScoop + wristRecoveryTuck;
    const baseFlyOz = pitchAoa * 0.7 + rollFeather * 0.75 + outerTwist;

    const stoopPx = w.side * -0.18;
    const stoopPy = -w.side * 1.24;
    const stoopPz = -0.08;
    const stoopOx = w.side * 0.08;
    const stoopOy = w.side * 2.42;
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

    w.pivot.position.set(0.14 - fold * 0.02, 0.092 - fold * 0.014, w.side * (0.088 - fold * 0.022));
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
      const tipArch = -w.side * (0.04 + Math.max(0, wristVel) * flapAmp * 0.36 - upRecover * flapAmp * 0.20) * (1 - fold) * (1 - stoop);
      w.tipBone.rotation.set(tipArch, 0, (pitchAoa * 0.3 + outerTwist * 0.4) * (1 - fold));
    }

    w.primaryTips?.forEach((pItem) => {
      const pBlade = pItem.mesh || pItem;
      const idx = pItem.idx ?? 0;
      pBlade.rotation.z = inAir ? (Math.max(0, wristVel) * (0.16 + idx * 0.025) - upRecover * 0.05) * activeFlap * (1 - fold) : 0;
      if (pItem.baseYaw !== undefined) {
        const foldTuckYaw = w.side * fold * (0.44 - idx * 0.035);
        const spread = (downStroke * 0.045 - upRecover * 0.03) * (0.5 + idx * 0.12) * activeFlap;
        pBlade.rotation.y = pItem.baseYaw - w.side * spread + foldTuckYaw;
      }
    });
  });

  // Heavy torso surge & heave from breast-stroke power pull
  const bodyHeave = inAir ? (-innerWave * flapAmp * 0.042) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  const bodySurge = inAir ? (downStroke * flapAmp * 0.035) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  const bodyPitchBob = inAir ? (strokeVel * flapAmp * 0.048) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  rig.group.position.set(bodySurge, bodyHeave, 0);
  rig.group.rotation.set(0, 0, bodyPitchBob);

  // Legs & massive talons
  const nearGround = inAir ? Math.max(0, Math.min(1, (3.8 - agl) / 3.2)) * Math.max(0, Math.min(1, (14.0 - speed) / 9.0)) : 1.0;
  const cruiseTuck = inAir && speed > 4.5 && stoop < 0.5 ? (1.0 - nearGround) : 0.0;
  rig.legTuckBlend = (rig.legTuckBlend ?? cruiseTuck) + (cruiseTuck - (rig.legTuckBlend ?? cruiseTuck)) * (1 - Math.exp(-safeDt * 6.0));
  const tuck = rig.legTuckBlend;
  const reachForward = inAir ? nearGround * 0.42 : 0;

  rig.legsGroup.rotation.z = tuck * -0.95 + reachForward;
  rig.legsGroup.position.set(tuck * -0.10 + reachForward * 0.09, tuck * 0.08, 0);
  const talonSpread = inAir ? nearGround * 0.48 : 0.06;
  rig.legsGroup.userData?.toes?.forEach((t) => { t.pivot.rotation.z = t.isRear ? -talonSpread : talonSpread; });

  // Head & double-fanned crest flare (flares up during maneuvers, perched scanning, or landing approach)
  const maneuverAlert = Math.min(1, Math.hypot(rollCmd, pitchCmd, yawCmd) * 1.1 + nearGround * 0.8 + (!inAir ? 0.55 : 0));
  rig.crestBlend = (rig.crestBlend ?? 0.3) + (maneuverAlert - (rig.crestBlend ?? 0.3)) * (1 - Math.exp(-safeDt * 5.0));
  if (rig.crestGroup) {
    rig.crestGroup.rotation.z = -0.25 + rig.crestBlend * 0.48;
  }

  const t = rig.scanTime;
  const scanAmt = (!inAir || isGliding) ? 1.0 : 0.25;
  rig.headGroup.rotation.set(
    Math.cos(t * 0.85) * 0.12 * scanAmt,
    Math.sin(t * 0.95) * 0.28 * scanAmt + yawCmd * 0.25,
    0.04 - (1 - fold) * 0.10 - (inAir ? 0.22 * scanAmt : 0)
  );

  // Broad forest-rudder tail articulation
  const tailFlare = ((1.05 + flareSweep * 0.72 + Math.max(0, pitchCmd) * 0.45 + Math.abs(rollCmd) * 0.30) * (1 - stoop)) * (1 - fold) + 0.46 * fold;
  rig.tailFeathers?.forEach((tf) => {
    const spreadAng = Math.max(0.10, 0.24 + flareSweep * 0.48 - fold * 0.14);
    tf.mesh.rotation.y = Math.PI + tf.norm * spreadAng;
  });
  rig.tailGroup.rotation.set((rollCmd * 0.32 + yawCmd * 0.24) * (1 - fold), yawCmd * 0.18 * (1 - fold), 0.03 + pitchCmd * 0.48 * (1 - fold));
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
}
