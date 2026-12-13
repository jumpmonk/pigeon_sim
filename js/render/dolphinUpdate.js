export function updateDolphinRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const yawCmd = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));
  const speedNorm = Math.min(1, (heli.airspeed || 0) / 18.0);

  // Detect vertical tic-tocs (rapid cyclic pitch reversals & high pitch/collective energy)
  const dPitch = Math.abs(pitchCmd - (rig.prevPitch ?? pitchCmd)) / safeDt;
  rig.prevPitch = pitchCmd;
  const ticTocBurst = inAir ? Math.min(1.0, Math.max(0, (dPitch - 2.2) / 5.5) + Math.max(0, Math.abs(pitchCmd) - 0.55) * 0.7) : 0;
  rig.mouthOpen = (rig.mouthOpen ?? 0) + (ticTocBurst - (rig.mouthOpen ?? 0)) * (1 - Math.exp(-safeDt * (ticTocBurst > (rig.mouthOpen ?? 0) ? 14.0 : 4.5)));

  if (rig.jawPivot) {
    rig.jawPivot.rotation.z = -rig.mouthOpen * 0.46;
  }

  const isGliding = inAir && heli.hold;
  const drive = Math.max(0.15, Math.abs(colNorm) * 0.75 + speedNorm * 0.55);
  const swimHz = !inAir ? 0.18 : isGliding ? 0.12 : (0.55 + drive * 1.2) * Math.max(0.4, rpmNorm);

  rig.swimPhase = ((rig.swimPhase || 0) + safeDt * swimHz * Math.PI * 2) % (Math.PI * 200);
  const waveAmp = !inAir ? 0.015 : isGliding ? 0.012 : (0.075 + drive * 0.085);

  const pitchBias = inAir ? (pitchCmd * 0.09 - colNorm * 0.04) : 0.015;
  const yawBias = inAir ? yawCmd * 0.14 : Math.sin(rig.swimPhase * 0.5) * 0.02;

  const evalSpine = (x) => {
    const aft = Math.max(0, (0.25 - x) / 1.19);
    const env = Math.pow(aft, 1.55);
    const waveY = Math.sin(rig.swimPhase - aft * 3.1) * waveAmp * env * 1.45 - pitchBias * env * 0.65;
    const waveZ = yawBias * env * 0.75;
    return [waveY, waveZ];
  };

  const pos = rig.bodyGeo.attributes.position;
  const base = rig.basePos;
  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];
    const [dy, dz] = evalSpine(bx);
    pos.setXYZ(i, bx, by + dy, bz + dz);
  }
  pos.needsUpdate = true;
  rig.bodyGeo.computeVertexNormals();

  const [dorsY, dorsZ] = evalSpine(-0.04);
  rig.dorsal.position.set(-0.04, 0.168 + dorsY, dorsZ);

  const [tailY, tailZ] = evalSpine(-0.93);
  const flukeSlope = Math.cos(rig.swimPhase - 3.1) * waveAmp * 1.85;
  rig.flukePivot.position.set(-0.93, tailY, tailZ);
  rig.flukePivot.rotation.set(0, yawBias * 0.65, flukeSlope + (inAir ? pitchCmd * 0.18 : 0.03));

  rig.flippers.forEach((f) => {
    const dihedral = f.side * (-0.42 - speedNorm * 0.14 + Math.max(0, -colNorm) * 0.12);
    const sweep = -f.side * (0.14 + speedNorm * 0.20);
    const aoa = inAir ? (-pitchCmd * 0.36 + f.side * rollCmd * 0.42 + colNorm * 0.15) : 0.08;
    f.pivot.rotation.set(dihedral, sweep, aoa);
  });
}
