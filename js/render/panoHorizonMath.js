export function solveHorizonFromLocalRays(localDirs) {
  if (!Array.isArray(localDirs) || localDirs.length < 4) return null;

  // Check horizontal azimuth spread so clicks aren't all clustered in one narrow direction
  const angles = localDirs.map((d) => Math.atan2(d.z, d.x)).sort((a, b) => a - b);
  let maxGap = 0;
  for (let i = 0; i < angles.length; i++) {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    maxGap = Math.max(maxGap, next - angles[i]);
  }
  const spanDeg = ((Math.PI * 2 - maxGap) * 180) / Math.PI;
  if (spanDeg < 160) {
    return { error: `Clicks span only ${Math.round(spanDeg)}° — drag around 360° and click all 4 sides.` };
  }

  // Direct small-angle least-squares horizon tilt solve (explicitly anchored to +Y up; cannot flip vertically)
  // After R_x(pitch) * R_z(roll) * d, new y' ≈ d.y + d.x * roll + d.z * pitch = 0
  let sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
  for (const d of localDirs) {
    sxx += d.x * d.x;
    szz += d.z * d.z;
    sxz += d.x * d.z;
    sxy += d.x * d.y;
    szy += d.z * d.y;
  }
  const det = sxx * szz - sxz * sxz;
  if (Math.abs(det) < 1e-6) {
    return { error: 'Horizon points are collinear — spread clicks around 360°.' };
  }

  const rollRad = (-sxy * szz + szy * sxz) / det;
  const pitchRad = (-szy * sxx + sxy * sxz) / det;

  const maxRad = (8.0 * Math.PI) / 180;
  const clampedRoll = Math.max(-maxRad, Math.min(maxRad, rollRad));
  const clampedPitch = Math.max(-maxRad, Math.min(maxRad, pitchRad));

  let sqErr = 0;
  for (const d of localDirs) {
    const resid = d.y + d.x * clampedRoll + d.z * clampedPitch;
    sqErr += resid * resid;
  }
  const rmsDeg = (Math.sqrt(sqErr / localDirs.length) * 180) / Math.PI;

  return {
    horizonPitchDeg: Number(((clampedPitch * 180) / Math.PI).toFixed(2)),
    horizonRollDeg: Number(((clampedRoll * 180) / Math.PI).toFixed(2)),
    rmsDeg: Number(rmsDeg.toFixed(2))
  };
}
