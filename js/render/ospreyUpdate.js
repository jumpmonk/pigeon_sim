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

  const rawThermal = inAir ? sampleThermalUpdraft(heli.x, heli.z, heli.agl ?? 0) : 0;
  const targetThermal = Math.max(0, Math.min(1, rawThermal / 4.2));
  rig.thermalBlend = (rig.thermalBlend ?? 0) + (targetThermal - (rig.thermalBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.5));
  const therm = rig.thermalBlend;

  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const diveRatio = inAir ? Math.max(0, Math.min(1, (-noseWorld[1] - 0.866) / 0.10)) : 0;
  rig.stoopBlend = (rig.stoopBlend ?? 0) + (diveRatio - (rig.stoopBlend ?? 0)) * (1 - Math.exp(-safeDt * 12.0));
  const stoop = rig.stoopBlend;

  const colDrive = Math.max(0, (colNorm + 0.35) / 1.35);
  const baseHz = (!inAir ? 0.45 : heli.hold ? 0.38 : (1.35 + Math.pow(colDrive, 1.35) * 1.85) * Math.max(0.5, Math.min(1.05, rpmNorm))) * 0.80;
  const flapHz = baseHz * (1 - therm * 0.72);
  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * flapHz * Math.PI * 2) % (Math.PI * 200);
  rig.scanTime = ((rig.scanTime || 0) + safeDt) % 628.318;
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || colNorm < -0.25);
  const isScanning = !inAir || heli.hold || colNorm < -0.10 || therm > 0.35;
  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 6.5));
  const fold = rig.foldBlend;

  const flapAmp = isGliding ? 0.03 : (0.42 + colDrive * 0.54) * (1 - therm * 0.65);
  const wave = Math.sin(phase);
  const wristWave = Math.sin(phase - 0.58);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    const rollDihedral = -rollCmd * 0.32;
    const rollFeather = w.side * rollCmd * 0.26;
    const pitchSweep = w.side * pitchCmd * 0.30;
    const pitchAoa = pitchCmd * 0.32;
    const gullArch = (isGliding ? w.side * 0.16 : w.side * 0.06) + w.side * therm * 0.18;
    const gullDroop = (isGliding ? w.side * -0.26 : w.side * -0.08) + w.side * therm * -0.24;
    const thermalCamberAoa = therm * 0.18;
    const thermalWristCup = therm * 0.16;

    const baseFlyPx = w.side * (wave * flapAmp + 0.10) + rollDihedral + gullArch;
    const baseFlyPy = pitchSweep - w.side * therm * 0.06;
    const baseFlyPz = 0.05 + pitchAoa + rollFeather + thermalCamberAoa;
    const baseFlyOx = w.side * (wristWave * flapAmp * 0.72) - rollCmd * 0.16 + gullDroop;
    const baseFlyOy = 0;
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

    const foldPx = w.side * -0.32;
    const foldPy = -w.side * 1.38;
    const foldPz = -0.10;
    const foldOx = w.side * 0.10;
    const foldOy = w.side * 2.58;
    const foldOz = 0.04;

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

    w.primaryTips?.forEach((pBlade, idx) => {
      const flapFlex = inAir ? Math.max(0, -wristWave) * (0.11 + idx * 0.018) : 0;
      const thermalLiftFlex = inAir ? therm * (0.18 + idx * 0.032) : 0;
      pBlade.rotation.z = (flapFlex + thermalLiftFlex) * (1 - fold) * (1 - stoop);
    });
  });

  const tuck = inAir && (heli.airspeed || 0) > 4.5 && stoop < 0.5 ? 1.0 : 0.0;
  rig.legsGroup.rotation.z = tuck * -0.95;
  rig.legsGroup.position.set(tuck * -0.10, tuck * 0.08, 0);

  const scanActive = (isScanning && stoop < 0.4) ? 1.0 : 0.0;
  rig.scanBlend = (rig.scanBlend ?? 0) + (scanActive - (rig.scanBlend ?? 0)) * (1 - Math.exp(-safeDt * 4.0));
  const t = rig.scanTime;
  const lookYaw = (Math.sin(t * 0.95) * 0.34 + Math.sin(t * 2.1) * 0.095) * rig.scanBlend;
  const lookTilt = (Math.cos(t * 0.85) * 0.14) * rig.scanBlend;
  const verticalScan = inAir
    ? (-0.414 + Math.sin(t * 0.7) * 0.069)
    : (-0.04 + Math.sin(t * 0.62) * 0.16 + Math.sin(t * 1.45) * 0.05);
  const preyPitchDown = verticalScan * rig.scanBlend;

  const flightPosture = 1.0 - fold;
  rig.headGroup.position.set(
    0.35 + flightPosture * 0.055,
    0.072 - flightPosture * 0.044 - rig.scanBlend * (inAir ? 0.021 : 0.004) + (inAir ? -wave * 0.008 * (1 - fold) * (1 - stoop) : 0),
    0
  );
  rig.headGroup.rotation.set(lookTilt, lookYaw, 0.06 - flightPosture * 0.16 + preyPitchDown);

  const tailFlare = ((1.08 + Math.max(0, colNorm) * 0.48 + Math.max(0, pitchCmd) * 0.36 + therm * 0.24) * (1 - stoop) + 0.48 * stoop) * (1 - fold) + 0.45 * fold;
  rig.tailGroup.rotation.set(rollCmd * 0.25 * (1 - fold) * (1 - stoop), 0, 0.04 + pitchCmd * 0.38 * (1 - fold) * (1 - stoop));
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
}
