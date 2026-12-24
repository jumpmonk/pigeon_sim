import { Q } from '../core/math.js';
import { sampleThermalUpdraft } from '../physics/thermals.js';
import { updateOwlHeadLock } from './owlHeadLock.js';

export function updateOwlRig(rig, heli, dt = 0.016, sticks = null, envCreatures = null) {
  if (!rig) return;
  const smoothPos = (v, eps = 0.28) => 0.5 * (v + Math.hypot(v, eps) - eps);
  const smoothNeg = (v, eps = 0.28) => 0.5 * (v - Math.hypot(v, eps) + eps);
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed && ((heli.agl ?? 1) > 0.06 || Math.abs(heli.vy || 0) > 0.35);
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const yawCmd = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));
  const speed = heli.airspeed || 0;
  const agl = Math.max(0, heli.agl ?? (inAir ? 4.0 : 0));

  const rawThermal = inAir ? sampleThermalUpdraft(heli.x, heli.z, agl) : 0;
  const targetThermal = Math.max(0, Math.min(1, rawThermal / 2.2));
  rig.thermalBlend = (rig.thermalBlend ?? 0) + (targetThermal - (rig.thermalBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.5));
  const therm = rig.thermalBlend;

  const isUpright = heli.upright !== false;
  const effCol = isUpright ? colNorm : -colNorm;
  const colDrive = Math.max(0, (effCol + 0.30) / 1.30);
  const horizSpeed = Math.hypot(heli.vx || 0, heli.vz || 0);
  const translateTempo = inAir ? (1.0 - 0.32 * Math.min(1, horizSpeed / 12.0)) : 1.0;
  const baseHz = !inAir
    ? 0.30
    : heli.hold
      ? 0.25
      : Math.min(3.8, (1.85 + Math.pow(colDrive, 1.1) * 1.45) * Math.max(0.55, Math.min(1.1, rpmNorm)) * translateTempo);

  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * baseHz * Math.PI * 2) % (Math.PI * 200);
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || effCol < -0.18 || (speed > 4.5 && effCol <= 0.12 && (heli.vy || 0) < 0.8));
  const targetGlide = isGliding ? 1.0 : 0.0;
  rig.glideBlend = (rig.glideBlend ?? targetGlide) + (targetGlide - (rig.glideBlend ?? targetGlide)) * (1 - Math.exp(-safeDt * 6.0));
  const glide = rig.glideBlend;

  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 6.5));
  const fold = rig.foldBlend;

  // Idiosyncratic Barn Owl stall-apex parachute flare & swept-wing dive tuck
  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const noseUpFactor = Math.max(0, noseWorld[1]);
  const slowApex = inAir ? Math.max(0, Math.min(1, (3.6 - speed) / 2.6)) : 0;
  const hardBrake = inAir && speed < 4.5 ? Math.max(0, pitchCmd - 0.25) * 0.65 : 0;
  const rawStall = inAir ? Math.min(1.0, slowApex * (0.25 + noseUpFactor * 0.95) + hardBrake) : 0;
  rig.stallBlend = (rig.stallBlend ?? rawStall) + (rawStall - (rig.stallBlend ?? rawStall)) * (1 - Math.exp(-safeDt * 5.5));
  const stall = rig.stallBlend * (1 - fold);

  const turnAsym = Math.max(-1, Math.min(1, rollCmd * 0.85 + yawCmd * 0.45));
  const asymPhase = phase - 0.14 * Math.sin(phase);
  const strokeVel = Math.cos(asymPhase) * (1 - 0.14 * Math.cos(phase));
  const downStroke = smoothPos(strokeVel);
  const upStroke = smoothPos(-strokeVel);

  const powerAmp = 0.72 + colDrive * 0.68;
  const flapAmp = (powerAmp * (1 - glide)) * (1 - fold);
  const activeFlap = (1.0 - glide) * (1 - fold);
  const innerWave = Math.sin(asymPhase);
  const wristVel = Math.cos(asymPhase - 0.36);
  const downWrist = smoothPos(wristVel);
  const upRecover = smoothPos(-wristVel);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    const sidePhase = asymPhase + w.side * turnAsym * 0.42;
    const sideWave = Math.sin(sidePhase);
    const sideWristWave = Math.sin(sidePhase - 0.36);
    const bankArch = w.side * turnAsym * 0.18 * (1 - fold);
    // Keep Barn Owl trailing edge crisp and unscalloped
    // Subtle asymmetric single-wing balance poise at slow stall apex (no backward dive folding)
    const stallFlutter = stall * Math.sin(phase * 1.35 + (w.side > 0 ? 1.9 : 0.0)) * 0.14;
    const gullArch = -w.side * (0.14 + stall * 0.18);
    const gullDroop = w.side * (0.16 + stall * 0.14);

    const innerUp = smoothPos(sideWave) * 0.76;
    const innerDown = smoothNeg(sideWave) * 0.66;
    const baseFlyPx = w.side * ((innerUp + innerDown) * flapAmp + stallFlutter) - rollCmd * 0.24 + gullArch + bankArch;
    const baseFlyPy = -w.side * 0.10 - w.side * pitchCmd * 0.16 + w.side * (innerWave * flapAmp * 0.08) * activeFlap + w.side * (stall * 0.22);
    const baseFlyPz = 0.05 + pitchCmd * 0.26 + stall * 0.18 + w.side * rollCmd * 0.24 + (-downStroke * 0.28 + upStroke * 0.18) * activeFlap;

    const outerStroke = (sideWristWave * 0.40 - 0.04 * Math.cos(2 * (sidePhase - 0.36))) * flapAmp;
    const baseFlyOx = w.side * (outerStroke - stallFlutter * 0.6) - rollCmd * 0.12 + gullDroop * (0.45 + 0.55 * glide) - bankArch * 0.65;
    const baseFlyOy = -w.side * (0.06 + glide * 0.04) + w.side * (stall * 0.14);
    const baseFlyOz = pitchCmd * 0.18 + stall * 0.14 + w.side * rollCmd * 0.18 + (-downWrist * 0.16 + upRecover * 0.12) * activeFlap;

    const foldPx = w.side * 0.32;
    const foldPy = -w.side * 1.40;
    const foldPz = -0.20;
    const foldOx = w.side * 0.14;
    const foldOy = -w.side * 1.44;
    const foldOz = -0.06;

    w.pivot.rotation.order = "YZX";
    w.pivot.rotation.set(
      baseFlyPx * (1 - fold) + foldPx * fold,
      baseFlyPy * (1 - fold) + foldPy * fold,
      baseFlyPz * (1 - fold) + foldPz * fold
    );
    w.outerPivot.rotation.order = "YZX";
    w.outerPivot.rotation.set(
      baseFlyOx * (1 - fold) + foldOx * fold,
      baseFlyOy * (1 - fold) + foldOy * fold,
      baseFlyOz * (1 - fold) + foldOz * fold
    );

    if (w.tipBone) {
      w.tipBone.rotation.set(-w.side * 0.04 * (1 - fold), -w.side * 0.03 * (1 - fold), 0);
    }

    w.primaryTips?.forEach((pItem) => {
      const pBlade = pItem.mesh || pItem;
      const idx = pItem.idx ?? 0;
      pBlade.rotation.z = 0;
      if (pItem.baseYaw !== undefined) {
        pBlade.rotation.y = pItem.baseYaw + w.side * fold * (0.42 - idx * 0.03);
      }
    });
  });

  const bodyHeave = inAir ? (-innerWave * flapAmp * 0.034) : 0;
  const bodyPitchBob = inAir ? (strokeVel * flapAmp * 0.024) : 0;
  rig.group.position.set(0, bodyHeave, 0);
  rig.group.rotation.set(0, 0, bodyPitchBob);

  const approachFactor = inAir
    ? Math.max(0, Math.min(1, (1.8 - agl) / 1.4)) * Math.max(0, Math.min(1, (7.5 - speed) / 5.5))
    : 0.0;
  const targetCruise = inAir ? (1.0 - approachFactor) : 0.0;

  rig.legCruiseBlend = (rig.legCruiseBlend ?? targetCruise) + (targetCruise - (rig.legCruiseBlend ?? targetCruise)) * (1 - Math.exp(-safeDt * 4.5));
  rig.legApproachBlend = (rig.legApproachBlend ?? approachFactor) + (approachFactor - (rig.legApproachBlend ?? approachFactor)) * (1 - Math.exp(-safeDt * 6.0));

  const c = rig.legCruiseBlend;
  const a = rig.legApproachBlend;
  const g = Math.max(0, 1 - c - a);

  rig.legsGroup.rotation.set(0, 0, 0);
  rig.legsGroup.scale.set(1, 1, 1);
  rig.legsGroup.position.set(c * -0.032 + a * 0.015, c * 0.044 + a * 0.025, 0);
  rig.legsGroup.userData?.legJoints?.forEach((j) => {
    j.hipPivot.rotation.z = c * 1.52 + a * 0.92 + g * 0.34;
    j.hipPivot.position.z = j.side * (0.064 - c * 0.028);
    j.kneePivot.rotation.z = c * -2.62 + a * -1.52 + g * -0.64;
    j.anklePivot.rotation.z = c * 0.38 + a * 0.95 + g * 0.34;
    j.footPivot.rotation.z = c * -1.36 + a * -0.28 + g * -0.04;
  });
  rig.legsGroup.userData?.toes?.forEach((t) => {
    const sign = t.isRear ? -1 : 1;
    t.pivot.rotation.z = sign * (c * -0.08 + a * 0.16);
  });

  updateOwlHeadLock(rig, heli, safeDt, inAir, envCreatures);

  // Dynamic, organic tail fan spread & elevator/rudder tilt (controlled amplitude, smoothly damped)
  const slowBrake = inAir ? Math.max(0, Math.min(1, (8.0 - speed) / 6.5)) : 0;
  const turnLoad = Math.min(1, Math.hypot(rollCmd, yawCmd) * 0.85);
  const rawSpread = Math.max(0, Math.min(1,
    (Math.max(0, colNorm) * 0.42 + Math.max(0, pitchCmd) * 0.55 + slowBrake * 0.45 + turnLoad * 0.35 + therm * 0.40) * (1 - fold)
  ));
  rig.tailSpreadBlend = (rig.tailSpreadBlend ?? rawSpread) + (rawSpread - (rig.tailSpreadBlend ?? rawSpread)) * (1 - Math.exp(-safeDt * 5.2));
  const sp = rig.tailSpreadBlend;

  const targetTailPitch = (0.04 + pitchCmd * 0.32 + slowBrake * 0.14 - Math.max(0, -colNorm) * 0.16) * (1 - fold);
  const targetTailRoll = (rollCmd * 0.28 + yawCmd * 0.14) * (1 - fold);
  const targetTailYaw = (yawCmd * 0.20) * (1 - fold);
  const tAlpha = 1 - Math.exp(-safeDt * 7.5);
  rig.tailPitch = (rig.tailPitch ?? targetTailPitch) + (targetTailPitch - (rig.tailPitch ?? targetTailPitch)) * tAlpha;
  rig.tailRoll = (rig.tailRoll ?? targetTailRoll) + (targetTailRoll - (rig.tailRoll ?? targetTailRoll)) * tAlpha;
  rig.tailYaw = (rig.tailYaw ?? targetTailYaw) + (targetTailYaw - (rig.tailYaw ?? targetTailYaw)) * tAlpha;

  rig.tailFeathers?.forEach((tf) => {
    const fanAngle = (0.18 + sp * 0.28) * (1 - fold) + 0.11 * fold;
    tf.mesh.rotation.y = Math.PI + tf.norm * fanAngle;
    tf.mesh.position.z = tf.norm * ((0.032 + sp * 0.022) * (1 - fold) + 0.018 * fold);
  });

  const tailScaleZ = (1.04 + sp * 0.46 + stall * 0.28) * (1 - fold) + 0.56 * fold;
  rig.tailGroup.rotation.set(rig.tailRoll, rig.tailYaw, rig.tailPitch);
  rig.tailGroup.scale.set(1.0, 1.0, tailScaleZ);
}
