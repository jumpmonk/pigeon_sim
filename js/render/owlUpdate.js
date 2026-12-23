import { sampleThermalUpdraft } from '../physics/thermals.js';
import { applyWingThermalCamber } from './ospreyGeometry.js';
import { updateOwlHeadLock } from './owlHeadLock.js';

export function updateOwlRig(rig, heli, dt = 0.016, sticks = null, envCreatures = null) {
  if (!rig) return;
  const smoothPos = (v, eps = 0.28) => 0.5 * (v + Math.hypot(v, eps) - eps);
  const smoothNeg = (v, eps = 0.28) => 0.5 * (v - Math.hypot(v, eps) + eps);
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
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
    applyWingThermalCamber(w, Math.max(therm, 0.35 * (1 - glide)) * (1 - fold));
    const gullArch = -w.side * 0.14;
    const gullDroop = w.side * 0.16;

    const innerUp = smoothPos(sideWave) * 0.76;
    const innerDown = smoothNeg(sideWave) * 0.66;
    const baseFlyPx = w.side * ((innerUp + innerDown) * flapAmp) - rollCmd * 0.24 + gullArch + bankArch;
    const baseFlyPy = -w.side * 0.14 + w.side * pitchCmd * 0.22 - w.side * (innerWave * flapAmp * 0.12) * activeFlap;
    const baseFlyPz = 0.05 + pitchCmd * 0.28 + w.side * rollCmd * 0.24 + (-downStroke * 0.28 + upStroke * 0.18) * activeFlap;

    const outerStroke = (sideWristWave * 0.42 - 0.05 * Math.cos(2 * (sidePhase - 0.36))) * flapAmp;
    const baseFlyOx = w.side * outerStroke - rollCmd * 0.12 + gullDroop * (0.45 + 0.55 * glide) - bankArch * 0.65;
    const baseFlyOy = w.side * (upRecover * flapAmp * 0.26) * activeFlap - w.side * (0.08 + glide * 0.06);
    const baseFlyOz = pitchCmd * 0.20 + w.side * rollCmd * 0.18 + (-downWrist * 0.16 + upRecover * 0.12) * activeFlap;

    const foldPx = w.side * 0.32;
    const foldPy = -w.side * 1.40;
    const foldPz = -0.20;
    const foldOx = w.side * 0.14;
    const foldOy = -w.side * 1.44;
    const foldOz = -0.06;

    w.pivot.rotation.order = 'YZX';
    w.pivot.rotation.set(
      baseFlyPx * (1 - fold) + foldPx * fold,
      baseFlyPy * (1 - fold) + foldPy * fold,
      baseFlyPz * (1 - fold) + foldPz * fold
    );
    w.outerPivot.rotation.order = 'YZX';
    w.outerPivot.rotation.set(
      baseFlyOx * (1 - fold) + foldOx * fold,
      baseFlyOy * (1 - fold) + foldOy * fold,
      baseFlyOz * (1 - fold) + foldOz * fold
    );

    if (w.tipBone) {
      w.tipBone.rotation.set(-w.side * 0.05 * (1 - fold), -w.side * 0.04 * (1 - fold), 0);
    }

    w.primaryTips?.forEach((pItem) => {
      const pBlade = pItem.mesh || pItem;
      const idx = pItem.idx ?? 0;
      pBlade.rotation.z = inAir ? (downWrist * (0.20 + idx * 0.03) * flapAmp - upRecover * 0.08 * flapAmp) * activeFlap : 0;
      if (pItem.baseYaw !== undefined) {
        pBlade.rotation.y = pItem.baseYaw + w.side * fold * (0.42 - idx * 0.03);
      }
    });
  });

  const bodyHeave = inAir ? (-innerWave * flapAmp * 0.034) : 0;
  const bodyPitchBob = inAir ? (strokeVel * flapAmp * 0.024) : 0;
  rig.group.position.set(0, bodyHeave, 0);
  rig.group.rotation.set(0, 0, bodyPitchBob);

  const nearGround = inAir ? Math.max(0, Math.min(1, (1.2 - agl) / 1.0)) * Math.max(0, Math.min(1, (6.0 - speed) / 4.5)) : 1.0;
  const cruiseTuck = inAir ? (1.0 - nearGround) : 0.0;
  rig.legTuckBlend = (rig.legTuckBlend ?? cruiseTuck) + (cruiseTuck - (rig.legTuckBlend ?? cruiseTuck)) * (1 - Math.exp(-safeDt * 6.0));
  const tuck = rig.legTuckBlend;
  const reachForward = inAir ? nearGround * 0.48 : 0;
  rig.legsGroup.rotation.z = tuck * -1.52 + reachForward;
  rig.legsGroup.position.set(tuck * -0.02 + reachForward * 0.09, tuck * 0.032, 0);

  updateOwlHeadLock(rig, heli, safeDt, inAir, envCreatures);

  const tailFlare = (0.95 + Math.max(0, colNorm) * 0.45 + Math.max(0, pitchCmd) * 0.40 + therm * 0.35) * (1 - fold) + 0.48 * fold;
  rig.tailGroup.rotation.set(rollCmd * 0.24 * (1 - fold), yawCmd * 0.18 * (1 - fold), 0.03 + pitchCmd * 0.38 * (1 - fold));
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
}
