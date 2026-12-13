export function updateDragonflyRig(rig, heli, dt = 0.016, sticks = null) {
  if (!rig) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const inAir = !heli.grounded && !heli.crashed;
  const colNorm = Math.max(-1, Math.min(1, (heli.collectiveDeg || 0) / 15));
  const absCol = Math.abs(colNorm);
  const rollCmd = Math.max(-1, Math.min(1, sticks?.roll ?? 0));
  const pitchCmd = Math.max(-1, Math.min(1, sticks?.pitch ?? 0));
  const yawCmd = Math.max(-1, Math.min(1, sticks?.yaw ?? 0));
  const rpmNorm = Math.max(0, Math.min(1.2, (heli.rpm || 0) / 2150));
  const speedNorm = Math.min(1, (heli.airspeed || 0) / 18.0);
  const agl = Math.max(0, heli.agl ?? (inAir ? 2.0 : 0));

  const isAutoGlide = inAir && heli.hold;
  const powerDrive = Math.max(0.18, absCol);
  const flapHz = (!inAir || isAutoGlide) ? 0.0 : (24.0 + powerDrive * 15.0) * Math.max(0.45, rpmNorm);

  rig.flapPhase = ((rig.flapPhase || 0) + safeDt * flapHz * Math.PI * 2) % (Math.PI * 200);
  rig.idleTime = ((rig.idleTime || 0) + safeDt) % 628.318;

  if (rig.wingMat) {
    rig.wingMat.opacity = flapHz > 1.0 ? Math.max(0.54, 0.84 - powerDrive * 0.24) : 0.92;
  }

  const hindPhaseOffset = Math.PI * (1.0 - speedNorm * 0.88);
  const flapAmp = (!inAir || isAutoGlide) ? 0.0 : (0.30 + powerDrive * 0.34);

  rig.wings.forEach((w) => {
    const phase = rig.flapPhase + (w.isHind ? hindPhaseOffset : 0);
    const stroke = Math.sin(phase);
    const feather = Math.cos(phase);
    const fig8Sweep = Math.sin(phase * 2.0) * 0.065;

    if (!inAir) {
      w.pivot.rotation.set(w.side * (w.isHind ? 0.08 : 0.20), w.side * (w.isHind ? -0.18 : 0.06), 0.06);
      return;
    }
    if (isAutoGlide) {
      w.pivot.rotation.set(
        w.side * (w.isHind ? 0.04 : 0.14) - rollCmd * 0.22,
        w.side * ((w.isHind ? -0.12 : 0.10) + pitchCmd * 0.16),
        pitchCmd * 0.24 + w.side * rollCmd * 0.14
      );
      return;
    }

    const strokeTilt = (colNorm >= 0 ? 0.14 : -0.14) + pitchCmd * 0.22;
    w.pivot.rotation.set(
      w.side * (stroke * flapAmp + (w.isHind ? 0.05 : 0.12)) - rollCmd * 0.24,
      w.side * ((w.isHind ? -0.10 : 0.10) + fig8Sweep + pitchCmd * 0.14),
      feather * (0.34 + powerDrive * 0.24) + strokeTilt + w.side * rollCmd * 0.16
    );
  });

  const targetBendY = !inAir
    ? -0.05
    : (heli.upright ? 1 : -1) * (-0.05 - colNorm * 0.16 + pitchCmd * 0.22);
  const targetBendZ = inAir ? yawCmd * 0.22 + rollCmd * 0.10 : Math.sin(rig.idleTime * 1.4) * 0.025;

  rig.abdomenSegments.forEach((seg, idx) => {
    const weight = 0.20 + idx * 0.055;
    seg.rotation.z = targetBendY * weight;
    seg.rotation.y = targetBendZ * weight;
  });

  // Smooth landing anticipation blend (0 = full flight tuck, 1 = ground perch stance)
  const targetGroundBlend = !inAir ? 1.0 : Math.max(0, Math.min(0.85, 1.0 - agl / 1.1));
  rig.legGroundBlend = (rig.legGroundBlend ?? targetGroundBlend) + (targetGroundBlend - (rig.legGroundBlend ?? targetGroundBlend)) * (1 - Math.exp(-safeDt * 6.5));
  const gb = rig.legGroundBlend;

  const t = rig.idleTime;
  rig.legPivots.forEach((lp) => {
    const phase = t * (2.6 + lp.idx * 0.55) + lp.idx * 1.7 + (lp.side > 0 ? 0.8 : 0);

    // Flight posture: raptorial basket in hover, streamlining aft with airspeed + subtle hover twitch & cyclic sway
    const twitchX = Math.sin(phase) * (0.045 + speedNorm * 0.03);
    const twitchZ = Math.cos(phase * 1.3) * (0.055 - speedNorm * 0.02);
    const streamBack = speedNorm * (0.28 + lp.idx * 0.14);

    const flyRx = lp.side * (-0.16 - lp.idx * 0.07) + twitchX - rollCmd * 0.14;
    const flyRy = lp.side * (0.12 - lp.idx * 0.10) + yawCmd * 0.08;
    const flyRz = (0.56 - lp.idx * 0.13) - streamBack + twitchZ + pitchCmd * 0.16;

    // Ground posture: splayed tripod stance with occasional front-leg head/mouthpart grooming pulse
    const groomPulse = lp.idx === 0 ? Math.pow(Math.max(0, Math.sin(t * 1.1 + lp.side)), 8) * 0.35 : 0;
    const idleShift = Math.sin(t * 0.9 + lp.idx * 2.1) * 0.025;

    const gndRx = lp.side * (0.16 - groomPulse * 0.4) + idleShift;
    const gndRy = lp.side * (0.24 - lp.idx * 0.22);
    const gndRz = (0.12 - lp.idx * 0.12) + groomPulse;

    lp.pivot.rotation.set(
      flyRx * (1 - gb) + gndRx * gb,
      flyRy * (1 - gb) + gndRy * gb,
      flyRz * (1 - gb) + gndRz * gb
    );
  });

  rig.headGroup.rotation.set(
    inAir ? -rollCmd * 0.18 : 0,
    inAir ? yawCmd * 0.16 : Math.sin(rig.idleTime * 1.2) * 0.18,
    inAir ? -pitchCmd * 0.15 : 0
  );
}
