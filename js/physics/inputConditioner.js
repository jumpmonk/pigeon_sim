export function shapeStick(rawStick, expoPct = 0) {
  const expo = Math.max(-0.45, Math.min(0.85, (Number(expoPct) || 0) / 100));
  const mag = Math.min(1, Math.max(0, Math.abs(rawStick)));
  const shaped = mag * (1 - expo) + Math.pow(mag, 3) * expo;
  return Math.sign(rawStick) * shaped;
}

export function conditionInputs(rawSticks, cfg) {
  return {
    col: shapeStick(rawSticks.col, cfg.collectiveExpo),
    yaw: shapeStick(rawSticks.yaw, cfg.yawExpo),
    pitch: shapeStick(rawSticks.pitch, cfg.cyclicExpo),
    roll: shapeStick(rawSticks.roll, cfg.cyclicExpo)
  };
}
