import * as THREE from 'three';

function solveSmallestEigenvector3x3(m00, m01, m02, m11, m12, m22) {
  const a = [[m00, m01, m02], [m01, m11, m12], [m02, m12, m22]];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let iter = 0; iter < 18; iter++) {
    let p = 0, q = 1, maxVal = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > maxVal) { p = 0; q = 2; maxVal = Math.abs(a[0][2]); }
    if (Math.abs(a[1][2]) > maxVal) { p = 1; q = 2; maxVal = Math.abs(a[1][2]); }
    if (maxVal < 1e-12) break;
    const diff = a[q][q] - a[p][p];
    const t = Math.abs(diff) < 1e-14 ? 1.0 : Math.sign(diff) / (Math.abs(diff) / (2 * a[p][q]) + Math.hypot(diff / (2 * a[p][q]), 1));
    const c = 1 / Math.hypot(1, t);
    const s = t * c;
    const app = a[p][p] - t * a[p][q];
    const aqq = a[q][q] + t * a[p][q];
    a[p][p] = app; a[q][q] = aqq; a[p][q] = 0; a[q][p] = 0;
    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = a[r][p], arq = a[r][q];
        a[r][p] = c * arp - s * arq; a[p][r] = a[r][p];
        a[r][q] = s * arp + c * arq; a[q][r] = a[r][q];
      }
      const vrp = v[r][p], vrq = v[r][q];
      v[r][p] = c * vrp - s * vrq; v[r][q] = s * vrp + c * vrq;
    }
  }
  let minIdx = 0;
  if (a[1][1] < a[minIdx][minIdx]) minIdx = 1;
  if (a[2][2] < a[minIdx][minIdx]) minIdx = 2;
  return new THREE.Vector3(v[0][minIdx], v[1][minIdx], v[2][minIdx]).normalize();
}

export function solveHorizonFromLocalRays(localDirs) {
  let m00 = 0, m01 = 0, m02 = 0, m11 = 0, m12 = 0, m22 = 0;
  for (const d of localDirs) {
    m00 += d.x * d.x; m01 += d.x * d.y; m02 += d.x * d.z;
    m11 += d.y * d.y; m12 += d.y * d.z; m22 += d.z * d.z;
  }
  const n = solveSmallestEigenvector3x3(m00, m01, m02, m11, m12, m22);
  if (n.y < 0) n.negate();
  let sqErr = 0;
  for (const d of localDirs) {
    const ang = Math.asin(Math.max(-1, Math.min(1, Math.abs(n.dot(d)))));
    sqErr += ang * ang;
  }
  const rmsDeg = (Math.sqrt(sqErr / Math.max(1, localDirs.length)) * 180) / Math.PI;
  const pitchRad = Math.asin(Math.max(-1, Math.min(1, -n.z)));
  const rollRad = Math.atan2(n.x, Math.max(1e-4, n.y));
  return {
    horizonPitchDeg: Number(((pitchRad * 180) / Math.PI).toFixed(2)),
    horizonRollDeg: Number(((rollRad * 180) / Math.PI).toFixed(2)),
    rmsDeg: Number(rmsDeg.toFixed(2))
  };
}
