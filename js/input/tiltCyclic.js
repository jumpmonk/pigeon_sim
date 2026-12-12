export class TiltCyclic {
  constructor() {
    this.enabled = false;
    this.permitted = false;
    this.roll = 0;
    this.pitch = 0;
    this.rawRollDeg = 0;
    this.rawPitchDeg = 0;
    this.zeroRollDeg = 0;
    this.zeroPitchDeg = 35;
    this.needsAutoZero = true;
    this.maxTiltDeg = 28;
    this.expo = 0.55;
    this.deadzone = 0.04;

    this.onOrientation = this.handleOrientation.bind(this);
    window.addEventListener('deviceorientation', this.onOrientation);
  }

  async enable() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return false;
      } catch (_) {
        return false;
      }
    }
    this.permitted = true;
    this.enabled = true;
    this.needsAutoZero = true;
    return true;
  }

  disable() {
    this.enabled = false;
    this.roll = 0;
    this.pitch = 0;
  }

  calibrateCenter() {
    this.zeroRollDeg = this.rawRollDeg;
    this.zeroPitchDeg = this.rawPitchDeg;
    this.needsAutoZero = false;
  }

  setMaxTiltDeg(deg) {
    this.maxTiltDeg = Math.max(14, Math.min(48, Number(deg) || 28));
  }

  setExpo(v) {
    this.expo = Math.max(0, Math.min(0.85, Number(v) ?? 0.55));
  }

  shape(norm) {
    const clamped = Math.max(-1, Math.min(1, norm));
    const mag = Math.abs(clamped);
    if (mag <= this.deadzone) return 0;
    const dzNorm = (mag - this.deadzone) / (1 - this.deadzone);
    const curved = dzNorm * (1 - this.expo) + Math.pow(dzNorm, 3) * this.expo;
    return Math.sign(clamped) * Math.min(1, curved);
  }

  getScreenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
    return typeof window.orientation === 'number' ? window.orientation : 90;
  }

  handleOrientation(e) {
    if (e.beta === null || e.gamma === null) return;
    const angle = this.getScreenAngle();
    let rDeg = 0;
    let pDeg = 0;

    if (angle === 90) {
      // Landscape-left (notch/Dynamic Island on left): beta = roll (+right), -gamma = pitch (+toward user)
      rDeg = e.beta;
      pDeg = -e.gamma;
    } else if (angle === -90 || angle === 270) {
      // Landscape-right (notch on right): -beta = roll (+right), gamma = pitch (+toward user)
      rDeg = -e.beta;
      pDeg = e.gamma;
    } else {
      // Portrait fallback
      rDeg = e.gamma;
      pDeg = e.beta;
    }

    this.rawRollDeg = rDeg;
    this.rawPitchDeg = pDeg;

    if (!this.enabled) return;
    if (this.needsAutoZero) this.calibrateCenter();

    const dRoll = rDeg - this.zeroRollDeg;
    const dPitch = pDeg - this.zeroPitchDeg;

    this.roll = this.shape(dRoll / this.maxTiltDeg);
    // Tilting top of phone away (-dPitch) = nose down (+pitch in sim); tilting toward user (+dPitch) = nose up (-pitch)
    this.pitch = this.shape(-dPitch / this.maxTiltDeg);
  }
}
