import { Q } from '../core/math.js';

function project3D(pt, camYaw, camPitch, cx, cy, scale = 52) {
  const cyaw = Math.cos(camYaw), syaw = Math.sin(camYaw);
  const x1 = pt[0] * cyaw - pt[2] * syaw;
  const z1 = pt[0] * syaw + pt[2] * cyaw;

  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const y2 = pt[1] * cp - z1 * sp;
  const z2 = pt[1] * sp + z1 * cp;

  const persp = 4.2 / Math.max(1.5, 4.2 - z2);
  return [cx + x1 * scale * persp, cy - y2 * scale * persp, z2];
}

function drawArrow3D(g, p0, p1, color, label) {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const ang = Math.atan2(dy, dx);
  const head = Math.min(8, len * 0.35);

  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(p0[0], p0[1]);
  g.lineTo(p1[0], p1[1]);
  g.stroke();

  g.beginPath();
  g.moveTo(p1[0], p1[1]);
  g.lineTo(p1[0] - head * Math.cos(ang - 0.42), p1[1] - head * Math.sin(ang - 0.42));
  g.lineTo(p1[0] - head * Math.cos(ang + 0.42), p1[1] - head * Math.sin(ang + 0.42));
  g.closePath();
  g.fill();

  if (label) {
    g.font = '700 10px system-ui, sans-serif';
    g.fillText(label, p1[0] + (dx >= 0 ? 4 : -26), p1[1] + (dy >= 0 ? 10 : -4));
  }
}

export function renderAutoDiscFrame(canvas, frame) {
  const g = canvas.getContext('2d');
  if (!g || !frame) return;

  if (typeof canvas._camYaw !== 'number') {
    canvas._camYaw = 0.52;
    canvas._camPitch = 0.30;
    canvas._lastFrame = frame;
    canvas.style.cursor = 'grab';
    canvas.onpointerdown = (e) => {
      canvas._dragX = e.clientX;
      canvas._dragY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (typeof canvas._dragX !== 'number') return;
      canvas._camYaw += (e.clientX - canvas._dragX) * 0.015;
      canvas._camPitch = Math.max(-1.1, Math.min(1.1, canvas._camPitch + (e.clientY - canvas._dragY) * 0.015));
      canvas._dragX = e.clientX;
      canvas._dragY = e.clientY;
      renderAutoDiscFrame(canvas, canvas._lastFrame);
    };
    canvas.onpointerup = () => { canvas._dragX = undefined; };
  }
  canvas._lastFrame = frame;

  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.48;
  const yaw = canvas._camYaw;
  const pitch = canvas._camPitch;

  g.clearRect(0, 0, w, h);
  g.fillStyle = '#090f1d';
  g.fillRect(0, 0, w, h);

  // Subtle 3D ground reference grid plane
  g.strokeStyle = 'rgba(148, 163, 184, 0.13)';
  g.lineWidth = 1;
  for (let k = -1; k <= 1; k++) {
    const a = project3D([k * 0.85, -0.55, -0.85], yaw, pitch, cx, cy);
    const b = project3D([k * 0.85, -0.55, 0.85], yaw, pitch, cx, cy);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    const c = project3D([-0.85, -0.55, k * 0.85], yaw, pitch, cx, cy);
    const d = project3D([0.85, -0.55, k * 0.85], yaw, pitch, cx, cy);
    g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.stroke();
  }

  const q = frame.q || Array.of(0, 0, 0, 1);
  const mast = frame.m || Q.rotateVec(q, Array.of(0, 1, 0));
  const [vx = 0, vy = 0, vz = 0] = frame.v || [];
  const rpm = Number(frame.rpm) || 0;
  const colDeg = Number(frame.colDeg) || 0;
  const spd = Math.hypot(vx, vy, vz);

  let aoaDeg = 0;
  if (spd > 0.5) {
    const sinDisc = Math.max(-1, Math.min(1, (-vx * mast[0] - vy * mast[1] - vz * mast[2]) / spd));
    aoaDeg = Math.round((Math.asin(sinDisc) * 180) / Math.PI);
  }

  const hub2 = project3D([0, 0, 0], yaw, pitch, cx, cy);

  // 1. Gravity vector (downward -Y)
  const gravTip = project3D([0, -0.56, 0], yaw, pitch, cx, cy);
  drawArrow3D(g, hub2, gravTip, '#fb7185', 'g');

  // 2. Velocity / Momentum vector (sky cyan)
  if (spd > 0.4) {
    const vLen = Math.min(0.95, spd * 0.042);
    const velTip = project3D([(vx / spd) * vLen, (vy / spd) * vLen, (vz / spd) * vLen], yaw, pitch, cx, cy);
    drawArrow3D(g, hub2, velTip, '#38bdf8', `v ${Math.round(spd * 2.237)}mph`);
  }

  // 3. Rotor Thrust / Lift vector along mast
  const rpmRatio = Math.min(1.15, rpm / 2150);
  const thrustLen = Math.max(-0.90, Math.min(0.90, rpmRatio * rpmRatio * (colDeg / 12.0) * 0.78));
  if (Math.abs(thrustLen) > 0.06) {
    const liftTip = project3D([mast[0] * thrustLen, mast[1] * thrustLen, mast[2] * thrustLen], yaw, pitch, cx, cy);
    drawArrow3D(g, hub2, liftTip, '#34d399', 'Lift');
  }

  // 4. 3D Airframe Silhouette (Mast, Nose Canopy, Tail Boom & Fin, Skids)
  const bodyRoot = Q.rotateVec(q, [0, -0.22, 0]);
  const noseTip = Q.rotateVec(q, [0.34, -0.22, 0]);
  const tailTip = Q.rotateVec(q, [-0.58, -0.18, 0]);
  const finTop = Q.rotateVec(q, [-0.58, -0.02, 0]);
  const skidL1 = Q.rotateVec(q, [0.22, -0.36, -0.16]);
  const skidL2 = Q.rotateVec(q, [-0.22, -0.36, -0.16]);
  const skidR1 = Q.rotateVec(q, [0.22, -0.36, 0.16]);
  const skidR2 = Q.rotateVec(q, [-0.22, -0.36, 0.16]);

  const pBody = project3D(bodyRoot, yaw, pitch, cx, cy);
  const pNose = project3D(noseTip, yaw, pitch, cx, cy);
  const pTail = project3D(tailTip, yaw, pitch, cx, cy);
  const pFin = project3D(finTop, yaw, pitch, cx, cy);

  g.strokeStyle = '#94a3b8';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(hub2[0], hub2[1]);
  g.lineTo(pBody[0], pBody[1]);
  g.moveTo(pNose[0], pNose[1]);
  g.lineTo(pTail[0], pTail[1]);
  g.lineTo(pFin[0], pFin[1]);
  g.stroke();

  // Nose pod highlight
  g.fillStyle = '#e2e8f0';
  g.beginPath();
  g.arc(pNose[0], pNose[1], 3.2, 0, Math.PI * 2);
  g.fill();

  // Twin landing skids
  g.strokeStyle = '#64748b';
  g.lineWidth = 1.6;
  const sL1 = project3D(skidL1, yaw, pitch, cx, cy);
  const sL2 = project3D(skidL2, yaw, pitch, cx, cy);
  const sR1 = project3D(skidR1, yaw, pitch, cx, cy);
  const sR2 = project3D(skidR2, yaw, pitch, cx, cy);
  g.beginPath();
  g.moveTo(sL1[0], sL1[1]); g.lineTo(sL2[0], sL2[1]);
  g.moveTo(sR1[0], sR1[1]); g.lineTo(sR2[0], sR2[1]);
  g.stroke();

  // 5. 3D Rotor Disc Ellipse + Swept Fill & Forward Axis Line
  const discColor = rpm < 50 ? '#ef4444' : (rpm < 850 ? '#f87171' : (rpm < 1250 ? '#fbbf24' : '#34d399'));
  const discR = 0.78;
  const segs = 28;

  g.beginPath();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const localPt = [Math.cos(a) * discR, 0, Math.sin(a) * discR];
    const worldPt = Q.rotateVec(q, localPt);
    const scr = project3D(worldPt, yaw, pitch, cx, cy);
    if (i === 0) g.moveTo(scr[0], scr[1]); else g.lineTo(scr[0], scr[1]);
  }
  g.closePath();
  g.fillStyle = discColor + '22';
  g.fill();
  g.strokeStyle = discColor;
  g.lineWidth = 2.4;
  g.stroke();

  // Forward-to-aft & lateral disc crosshairs so roll/pitch tilt reads instantly
  const fwdEdge = project3D(Q.rotateVec(q, [discR, 0, 0]), yaw, pitch, cx, cy);
  const aftEdge = project3D(Q.rotateVec(q, [-discR, 0, 0]), yaw, pitch, cx, cy);
  const leftEdge = project3D(Q.rotateVec(q, [0, 0, -discR]), yaw, pitch, cx, cy);
  const rightEdge = project3D(Q.rotateVec(q, [0, 0, discR]), yaw, pitch, cx, cy);
  g.strokeStyle = discColor + '66';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(aftEdge[0], aftEdge[1]); g.lineTo(fwdEdge[0], fwdEdge[1]);
  g.moveTo(leftEdge[0], leftEdge[1]); g.lineTo(rightEdge[0], rightEdge[1]);
  g.stroke();

  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.arc(hub2[0], hub2[1], 2.8, 0, Math.PI * 2);
  g.fill();

  g.font = '700 10px system-ui, sans-serif';
  g.fillStyle = discColor;
  g.fillText(`${Math.round(rpm)} RPM • ${frame.up ? 'UP' : 'INV'}`, 8, 14);
  g.fillStyle = '#c084fc';
  g.fillText(`Pitch ${colDeg >= 0 ? '+' : ''}${colDeg.toFixed(1)}°`, 8, h - 18);
  g.fillStyle = '#94a3b8';
  g.fillText(`AoA ${aoaDeg >= 0 ? '+' : ''}${aoaDeg}° (drag to orbit)`, 8, h - 6);
}
