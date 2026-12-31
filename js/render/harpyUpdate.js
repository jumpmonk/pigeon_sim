import { Q } from '../core/math.js';
import { sampleThermalUpdraft } from '../physics/thermals.js';
import { applyWingThermalCamber } from './ospreyGeometry.js';

export function updateHarpyRig(rig, heli, dt = 0.016, sticks = null) {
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
  const agl = Math.max(0, heli.agl ?? (inAir ? 5.0 : 0));
  const rawThermal = inAir ? sampleThermalUpdraft(heli.x, heli.z, agl) : 0;
  const targetThermal = Math.max(0, Math.min(1, rawThermal / 2.2));
  rig.thermalBlend = (rig.thermalBlend ?? 0) + (targetThermal - (rig.thermalBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.5));
  const therm = rig.thermalBlend;

  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const plungingDown = (heli.vy || 0) < -7.5;
  const rawDive = (inAir && plungingDown) ? Math.max(0, Math.min(1, (-noseWorld[1] - 0.80) / 0.16)) : 0;
  if (rawDive > 0.15) {
    rig.diveHoldTime = (rig.diveHoldTime ?? 0) + safeDt;
  } else {
    rig.diveHoldTime = Math.max(0, (rig.diveHoldTime ?? 0) - safeDt * 4.0);
  }
  const diveRatio = rig.diveHoldTime >= 0.85 ? rawDive : 0;
  rig.stoopBlend = (rig.stoopBlend ?? 0) + (diveRatio - (rig.stoopBlend ?? 0)) * (1 - Math.exp(-safeDt * 8.0));
  const stoop = rig.stoopBlend;

  // Heavy, muscular Harpy flap tempo: slower 6DOF cruise pace with deeper wingspan power
  const isUpright = heli.upright !== false;
  const effCol = isUpright ? colNorm : -colNorm;
  const vy = heli.vy || 0;
  const colDrive = Math.max(0, (effCol + 0.28) / 1.28);
  const payloadLoad = Math.min(1, (heli.payloadMass || 0) / 2.5);
  const burstBoost = Math.max(0, (effCol - 0.30) / 0.70) * 0.75 + payloadLoad * 0.40;
  const horizSpeed = Math.hypot(heli.vx || 0, heli.vz || 0);
  const translateTempoScale = inAir ? (1.0 - 0.40 * Math.min(1, horizSpeed / 14.0)) : 1.0;
  const baseHz = !inAir ? 0.35 : heli.hold ? 0.30 : Math.min(3.4, (1.30 + Math.pow(colDrive, 1.15) * 1.15 + burstBoost) * Math.max(0.55, Math.min(1.1, rpmNorm)) * translateTempoScale);

  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * baseHz * Math.PI * 2) % (Math.PI * 200);
  rig.scanTime = ((rig.scanTime || 0) + safeDt) % 628.318;
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || effCol < -0.16 || (therm > 0.35 && effCol < 0.15) || (speed > 5.2 && effCol <= 0.14 && (isUpright ? vy < 0.9 : vy > -0.9)));
  const targetGlide = isGliding ? 1.0 : 0.0;
  rig.glideBlend = (rig.glideBlend ?? targetGlide) + (targetGlide - (rig.glideBlend ?? targetGlide)) * (1 - Math.exp(-safeDt * 6.5));
  const glide = rig.glideBlend;

  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 6.5));
  const fold = rig.foldBlend;

  // Asymmetric breast-stroke cycle: ~60% deep sweeping power stroke, ~40% tucked recovery pull
  const asymPhase = phase - 0.16 * Math.sin(phase);
  const strokeVel = Math.cos(asymPhase) * (1 - 0.16 * Math.cos(phase));
  const downStroke = smoothPos(strokeVel);
  const upStroke = smoothPos(-strokeVel);

  const cruiseLock = inAir ? Math.max(0, Math.min(1, (speed - 3.5) / 11.0)) : 0.0;
  const powerAmp = (0.68 + colDrive * 0.78 + payloadLoad * 0.16) * (1.0 - cruiseLock * 0.16);
  const flapAmp = (powerAmp * (1 - glide) + 0.015 * glide) * (1 - fold);
  const activeFlap = (1.0 - glide) * (1 - fold);
  heli.wingBeat = { phase: asymPhase, amp: inAir && !isGliding ? Math.min(1.3, activeFlap * powerAmp) : 0 };

  // Pitched deceleration flare: sweeps wings forward only when pitching aft (pitchCmd > 0) to brake forward speed or flare near ground
  const fwdVelFactor = inAir ? Math.max(0, Math.min(1, (speed - 2.0) / 8.0)) : 0;
  const pitchDecel = inAir ? Math.max(0, pitchCmd - 0.08) * (0.45 + fwdVelFactor * 0.85) : 0;
  const groundFlare = inAir ? Math.max(0, Math.min(1, (3.2 - agl) / 2.8)) * Math.max(0, pitchCmd) * 0.65 : 0;
  const rawFlareSweep = Math.min(1.0, (pitchDecel + groundFlare) * (1 - fold) * (1 - stoop));
  rig.flareSweepBlend = (rig.flareSweepBlend ?? rawFlareSweep) + (rawFlareSweep - (rig.flareSweepBlend ?? rawFlareSweep)) * (1 - Math.exp(-safeDt * 6.5));
  const flareSweep = rig.flareSweepBlend;

  const wristLag = 0.38 * (1 - cruiseLock) + 0.15 * cruiseLock;
  const innerWave = Math.sin(asymPhase);
  const wristWave = Math.sin(asymPhase - wristLag);
  const wristVel = Math.cos(asymPhase - wristLag);
  const downWrist = smoothPos(wristVel);
  const upRecover = smoothPos(-wristVel);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    applyWingThermalCamber(w, therm * (1 - fold) * (1 - stoop));
    const rollDihedral = -rollCmd * 0.30;
    const rollFeather = w.side * rollCmd * 0.25;
    const pitchSweep = w.side * pitchCmd * 0.28;
    const pitchAoa = pitchCmd * 0.30;

    // Flat, broad forest-canopy soaring posture (less M-kink than Osprey)
    const flatDihedral = -w.side * ((isGliding ? 0.06 : 0.08) + therm * 0.10);

    // Subtle stroke-plane sweep; pronounced forward parachute sweep reserved for pitched decel (flareSweep)
    const flareForwardInner = -w.side * (flareSweep * 0.58);
    const reachForward = -w.side * (smoothPos(innerWave) * flapAmp * (0.22 + flareSweep * 0.28)) * activeFlap + flareForwardInner;
    const pullBack = w.side * (smoothPos(-innerWave) * flapAmp * 0.20) * activeFlap;
    const breastSweep = reachForward + pullBack;

    const flareCupWrist = -w.side * (flareSweep * 0.44);
    const wristBreastScoop = -w.side * (downStroke * flapAmp * (0.18 + flareSweep * 0.28)) * activeFlap + flareCupWrist;
    const wristRecoveryTuck = w.side * (upRecover * flapAmp * (0.34 * (1 - cruiseLock * 0.45))) * activeFlap;

    // Strong pronation bite on downstroke, supination feathering on upstroke
    const bite = (0.54 + colDrive * 0.40) * (0.85 + cruiseLock * 0.45);
    const innerTwist = (-downStroke * 0.34 + upStroke * 0.20) * bite * activeFlap;
    const outerTwist = (-downWrist * 0.14 + upRecover * 0.10) * bite * activeFlap;

    const innerUp = smoothPos(innerWave) * 0.72;
    const innerDown = smoothNeg(innerWave) * 0.62;
    const baseFlyPx = w.side * ((innerUp + innerDown) * flapAmp) + rollDihedral + flatDihedral;
    const baseFlyPy = pitchSweep + breastSweep;
    const baseFlyPz = 0.05 + pitchAoa + flareSweep * 0.24 + rollFeather + therm * 0.16 + innerTwist;

    const outerUp = smoothPos(wristWave) * 0.18;
    const outerDown = smoothNeg(wristWave) * (0.70 * (1 - cruiseLock * 0.22));
    const baseFlyOx = w.side * ((outerUp + outerDown) * flapAmp) - rollCmd * 0.12;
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
    w.pivot.rotation.order = 'YZX';
    w.pivot.rotation.set(
      flyPx * (1 - fold) + foldPx * fold,
      flyPy * (1 - fold) + foldPy * fold,
      flyPz * (1 - fold) + foldPz * fold
    );
    w.outerPivot.rotation.order = 'YZX';
    w.outerPivot.rotation.set(
      flyOx * (1 - fold) + foldOx * fold,
      flyOy * (1 - fold) + foldOy * fold,
      flyOz * (1 - fold) + foldOz * fold
    );

    if (w.tipBone) {
      // Keep outer manus bone rigid; only subtle upward primary-tip flex under peak downstroke load
      const tipLoadFlex = -w.side * (0.02 + downWrist * flapAmp * 0.06) * (1 - fold) * (1 - stoop);
      w.tipBone.rotation.set(tipLoadFlex, 0, (pitchAoa * 0.15 + outerTwist * 0.18) * (1 - fold));
    }

    w.primaryTips?.forEach((pItem) => {
      const pBlade = pItem.mesh || pItem;
      const idx = pItem.idx ?? 0;
      const thermalTipCurl = inAir ? therm * (0.16 + idx * 0.034) * (1 - fold) * (1 - stoop) : 0;
      pBlade.rotation.z = (inAir ? (downWrist * (0.22 + idx * 0.032) * flapAmp - upRecover * 0.08 * flapAmp) * activeFlap * (1 - fold) : 0) + thermalTipCurl;
      if (pItem.baseYaw !== undefined) {
        const foldTuckYaw = w.side * fold * (0.44 - idx * 0.035);
        const spread = (downStroke * 0.045 - upRecover * 0.03) * (0.5 + idx * 0.12) * activeFlap;
        pBlade.rotation.y = pItem.baseYaw - w.side * spread + foldTuckYaw;
      }
    });
  });

  // Heavy torso surge & heave from breast-stroke power pull
  const bodyHeave = inAir ? (-innerWave * flapAmp * 0.030) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  const bodySurge = inAir ? (downStroke * flapAmp * 0.022) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  const bodyPitchBob = inAir ? (strokeVel * flapAmp * 0.024) * (1 - fold) * (1 - stoop) * activeFlap : 0;
  rig.group.position.set(bodySurge, bodyHeave, 0);
  rig.group.rotation.set(0, 0, bodyPitchBob);

  // Legs & massive talons
  const nearGround = inAir ? Math.max(0, Math.min(1, (2.2 - agl) / 1.8)) * Math.max(0, Math.min(1, (10.0 - speed) / 6.5)) : 1.0;
  const cruiseTuck = inAir ? (1.0 - Math.max(nearGround, stoop)) : 0.0;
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
  const tailFlare = ((1.05 + flareSweep * 0.72 + therm * 0.38 + Math.max(0, pitchCmd) * 0.45 + Math.abs(rollCmd) * 0.30) * (1 - stoop)) * (1 - fold) + 0.46 * fold;
  rig.tailFeathers?.forEach((tf) => {
    const spreadAng = Math.max(0.10, 0.24 + flareSweep * 0.48 - fold * 0.14);
    tf.mesh.rotation.y = Math.PI + tf.norm * spreadAng;
  });
  rig.tailGroup.rotation.set((rollCmd * 0.32 + yawCmd * 0.24) * (1 - fold), yawCmd * 0.18 * (1 - fold), 0.03 + pitchCmd * 0.48 * (1 - fold));
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
}
