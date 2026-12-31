import { Q } from '../core/math.js';

export function updatePigeon2Rig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));

  const noseWorld = heli.q ? Q.rotateVec(heli.q, Array.of(1, 0, 0)) : Array.of(1, 0, 0);
  const diveRatio = inAir ? Math.max(0, Math.min(1, (-noseWorld[1] - 0.45) / 0.45)) : 0;
  rig.vGlideBlend = (rig.vGlideBlend ?? 0) + (diveRatio - (rig.vGlideBlend ?? 0)) * (1 - Math.exp(-safeDt * 8.0));
  const vDive = rig.vGlideBlend;

  const colDrive = Math.max(0, (colNorm + 0.35) / 1.35);
  const baseHz = (1.6 + Math.pow(colDrive, 1.25) * 5.8) * Math.max(0.35, rpmNorm);
  const flapHz = !inAir ? 0.55 : heli.hold ? 0.35 : baseHz * (1 - vDive * 0.78);
  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * flapHz * Math.PI * 2) % (Math.PI * 200);
  const phase = rig.flapPhase;

  const isGliding = inAir && (heli.hold || colNorm < -0.22 || vDive > 0.35);
  const targetFold = inAir ? 0 : 1;
  rig.foldBlend = (rig.foldBlend ?? targetFold) + (targetFold - (rig.foldBlend ?? targetFold)) * (1 - Math.exp(-safeDt * 7.0));
  const fold = rig.foldBlend;

  const powerClap = Math.max(0, (colNorm - 0.55) / 0.45) * (1 - vDive);
  const flapAmp = isGliding ? 0.04 * (1 - vDive * 0.6) : (0.36 + colDrive * 0.52);
  heli.wingBeat = { phase, amp: inAir && !isGliding ? Math.min(1.2, flapAmp * 1.15) : 0 };
  const rawWave = Math.sin(phase);
  const wave = rawWave > 0 ? rawWave * (1 + powerClap * 0.28) : rawWave;
  const wristWave = Math.sin(phase - 0.52);

  Array.of(rig.leftWing, rig.rightWing).forEach((w) => {
    const rollDihedral = -rollCmd * 0.30;
    const rollFeather = w.side * rollCmd * 0.24;
    const pitchSweep = w.side * pitchCmd * 0.26;
    const pitchAoa = pitchCmd * 0.28;

    const vDihedral = isGliding ? w.side * (0.30 + vDive * 0.14) : w.side * 0.11;
    const vSweep = isGliding ? -w.side * (0.18 + vDive * 0.22) : 0;
    const wristDihedral = isGliding ? w.side * (0.06 + vDive * 0.06) : w.side * -0.04;

    const flyPx = w.side * (wave * flapAmp) + vDihedral + rollDihedral;
    const flyPy = pitchSweep + vSweep;
    const flyPz = 0.04 + pitchAoa + rollFeather;
    const flyOx = w.side * (wristWave * flapAmp * 0.72) + wristDihedral - rollCmd * 0.14;
    const flyOz = pitchAoa * 0.65 + rollFeather * 0.72;

    const foldPx = w.side * -0.28;
    const foldPy = -w.side * 1.34;
    const foldPz = -0.08;
    const foldOx = w.side * 0.08;
    const foldOy = w.side * 2.50;
    const foldOz = 0.04;

    w.pivot.rotation.set(
      flyPx * (1 - fold) + foldPx * fold,
      flyPy * (1 - fold) + foldPy * fold,
      flyPz * (1 - fold) + foldPz * fold
    );
    w.outerPivot.rotation.set(
      flyOx * (1 - fold) + foldOx * fold,
      foldOy * fold,
      flyOz * (1 - fold) + foldOz * fold
    );
  });

  const legTuck = inAir && (heli.airspeed || 0) > 4.5 ? 1.0 : 0.0;
  rig.legsGroup.rotation.z = legTuck * -0.95;
  rig.legsGroup.position.set(legTuck * -0.10, legTuck * 0.08, 0);

  const flightPosture = 1.0 - fold;
  const peck = !inAir ? (heli.groundPeck || 0) : 0;
  const lookYaw = !inAir ? (heli.groundLookYaw || 0) : 0;
  rig.headGroup.position.set(
    0.28 + flightPosture * 0.045 + peck * 0.095,
    0.065 - flightPosture * 0.025 + (inAir ? -wave * 0.008 : -peck * 0.185),
    0
  );
  rig.headGroup.rotation.set(0, lookYaw * (1 - peck), 0.04 - flightPosture * 0.14 - peck * 1.48);
  rig.group.rotation.z = !inAir ? (-peck * 0.34) : 0;

  const tailFlare = (1.04 + Math.max(0, colNorm) * 0.42 + Math.max(0, pitchCmd) * 0.34 + vDive * 0.18) * (1 - fold) + 0.45 * fold;
  rig.tailGroup.rotation.set(rollCmd * 0.22 * (1 - fold), 0, 0.04 + pitchCmd * 0.34 * (1 - fold));
  rig.tailGroup.scale.set(1.0, 1.0, tailFlare);
}
