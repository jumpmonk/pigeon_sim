import { Q, terrainHeight, terrainSlope } from '../core/math.js';
import { getLaunchPadState, getPilotStandPos } from '../core/launchPad.js';
import { ENV, HELI_700 } from './constants.js';
import { FblController, shapeStick } from './pidController.js';
import { computeSixDofAero } from './rotorAero.js';
import { computeGroundClearance, alignHeliToGround, resolveGroundTouchdown } from './groundContact.js';

export const NOMINAL_RPM = HELI_700.NOMINAL_RPM;
export const MAX_COLLECTIVE_DEG = HELI_700.MAX_COLLECTIVE_DEG;

export class HeliPhysics {
  constructor() {
    this.style = 0.85;
    this.targetRpm = 2300;
    this.maxCollectiveDeg = MAX_COLLECTIVE_DEG;
    this.collectivePop = 1.15;
    this.cyclicRateDeg = 585;
    this.yawRateDeg = 765;
    this.collectiveExpo = -8;
    this.cyclicExpo = 22;
    this.yawExpo = 25;
    this.autoParams = { dragScale: 1.0, flareGain: 1.05, windmillGain: 1.10, vrsPenalty: 1.0 };
    this.pilotPos = { x: 0, y: 1.85, z: 2.0 };
    this.fbl = new FblController();
    this.reset();
  }

  applyConfig(cfg) {
    if (cfg.rpm !== undefined) {
      this.targetRpm = Math.max(1400, Math.min(2450, Number(cfg.rpm) || NOMINAL_RPM));
      if (!this.hold && !this.crashed) this.rpm = this.targetRpm;
    }
    if (cfg.style !== undefined) this.style = Math.max(0, Math.min(100, Number(cfg.style))) / 100;
    if (cfg.maxCollectiveDeg !== undefined) this.maxCollectiveDeg = Math.max(8, Math.min(15, Number(cfg.maxCollectiveDeg)));
    if (cfg.collectivePop !== undefined) this.collectivePop = Math.max(0.5, Math.min(2.0, Number(cfg.collectivePop) / 100));
    if (cfg.cyclicRate !== undefined) this.cyclicRateDeg = Math.max(180, Math.min(900, Number(cfg.cyclicRate)));
    if (cfg.yawRate !== undefined) this.yawRateDeg = Math.max(180, Math.min(960, Number(cfg.yawRate)));
    if (cfg.collectiveExpo !== undefined) this.collectiveExpo = Math.max(-40, Math.min(60, Number(cfg.collectiveExpo)));
    if (cfg.cyclicExpo !== undefined) this.cyclicExpo = Math.max(0, Math.min(60, Number(cfg.cyclicExpo)));
    if (cfg.yawExpo !== undefined) this.yawExpo = Math.max(0, Math.min(60, Number(cfg.yawExpo)));

    if (cfg.autoDragScale !== undefined) this.autoParams.dragScale = Math.max(0.4, Math.min(2.0, Number(cfg.autoDragScale) / 100));
    if (cfg.flareGain !== undefined) this.autoParams.flareGain = Math.max(0.4, Math.min(2.0, Number(cfg.flareGain) / 100));
    if (cfg.windmillGain !== undefined) this.autoParams.windmillGain = Math.max(0.4, Math.min(2.0, Number(cfg.windmillGain) / 100));
    if (cfg.vrsPenalty !== undefined) this.autoParams.vrsPenalty = Math.max(0, Math.min(2.0, Number(cfg.vrsPenalty) / 100));
  }

  setTargetRpm(rpm) {
    this.targetRpm = Math.max(1400, Math.min(2450, Number(rpm) || NOMINAL_RPM));
    if (!this.hold && !this.crashed) this.rpm = this.targetRpm;
  }

  getHorizontalHeading() {
    if (this.crashed && !this.upright) return 0;
    const nose = Q.rotateVec(this.q, Array.of(1, 0, 0));
    if (Math.hypot(nose[0], nose[2]) < 0.08) return 0;
    return Math.atan2(nose[0], nose[2]);
  }

  levelAttitude(heading = 0) {
    // Local +X is nose; rotating by (heading - PI/2) aligns nose with (sin(heading), 0, cos(heading)) (tail-in at 0)
    this.q = Q.norm(Q.fromAxisAngle(0, 1, 0, heading - Math.PI * 0.5));
    this.wx = 0;
    this.wy = 0;
    this.wz = 0;
    this.mastWorld = Array.of(0, 1, 0);
    this.upright = true;
    this.fbl?.reset();
  }

  sampleGroundFloor(x, z) {
    const analytical = terrainHeight(x, z);
    return Number.isFinite(this.renderedGroundY) ? Math.max(analytical, this.renderedGroundY) : analytical;
  }

  reset() {
    const pad = getLaunchPadState();
    const stand = getPilotStandPos(10.0);
    this.x = pad.x;
    this.z = pad.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    const offDeg = 20 + Math.random() * 20;
    const offSign = Math.random() < 0.5 ? -1 : 1;
    const launchHeading = pad.heading + Math.PI + (offSign * offDeg * ENV.DEG_TO_RAD);
    this.levelAttitude(launchHeading);
    this.rpm = this.targetRpm;
    this.hold = false; this.bailout = false; this.spoolRate = 28.0;
    this.collectiveDeg = 0;
    this.inducedVel = 0;
    this.crashed = false;
    this.grounded = true;
    this.statusMsg = '';
    this.agl = 0;
    this.airspeed = 0;
    this.localWindMph = 0;
    this.pilotPos = { x: stand.x, y: terrainHeight(stand.x, stand.z) + 2.45, z: stand.z };
    alignHeliToGround(this, 1.0);
    this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
  }

  step(dt, sticks, windMph) {
    if (window.__heliLevelRequest) {
      window.__heliLevelRequest = false;
      this.levelAttitude(getLaunchPadState().heading);
    }

    if (window.__heliRadioTuningActive) {
      if (this.grounded || this.crashed) this.levelAttitude(getLaunchPadState().heading);
      this.crashed = false;
      this.grounded = false;
      this.vx = 0; this.vy = 0; this.vz = 0;

      const pad = getLaunchPadState();
      const fx = Math.sin(pad.heading);
      const fz = Math.cos(pad.heading);
      const hoverX = this.pilotPos.x + fx * 5.5;
      const hoverZ = this.pilotPos.z + fz * 5.5;
      const groundY = terrainHeight(hoverX, hoverZ);
      this.x = hoverX;
      this.z = hoverZ;
      this.agl = 1.6;
      this.y = groundY + computeGroundClearance(this) + this.agl;

      const shapedCol = shapeStick(sticks.col, this.collectiveExpo);
      this.collectiveDeg = shapedCol * this.maxCollectiveDeg;
      const targetRpm = this.hold ? 0 : this.targetRpm;
      this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 8.0);

      const maxCyclicRad = this.cyclicRateDeg * ENV.DEG_TO_RAD * 0.65;
      const maxYawRad = this.yawRateDeg * ENV.DEG_TO_RAD * 0.65;
      const rx = sticks.roll * maxCyclicRad;
      const ry = sticks.yaw * maxYawRad;
      const rz = -sticks.pitch * maxCyclicRad;

      if (Math.abs(rx) > 0.001) this.q = Q.norm(Q.mul(this.q, Q.fromAxisAngle(1, 0, 0, rx * dt)));
      if (Math.abs(rz) > 0.001) this.q = Q.norm(Q.mul(this.q, Q.fromAxisAngle(0, 0, 1, rz * dt)));
      if (Math.abs(ry) > 0.001) this.q = Q.norm(Q.mul(this.q, Q.fromAxisAngle(0, 1, 0, ry * dt)));

      this.mastWorld = Q.rotateVec(this.q, Array.of(0, 1, 0));
      this.upright = this.mastWorld[1] >= 0;
      return;
    }

    if (this.crashed) {
      alignHeliToGround(this, dt);
      this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    const shapedCol = shapeStick(sticks.col, this.collectiveExpo);
    const colServo = this.fbl.stepCollectiveServo(shapedCol, this.style, dt);
    this.collectiveDeg = colServo.collectiveNorm * this.maxCollectiveDeg;

    const clearance = computeGroundClearance(this);
    const groundBefore = this.sampleGroundFloor(this.x, this.z);
    this.agl = Math.max(0, this.y - clearance - groundBefore);

    const aero = computeSixDofAero(this, sticks, colServo.collectiveRate, windMph, terrainSlope(this.x, this.z), dt);
    this.localWindMph = aero.localWindMph;
    this.airspeed = aero.airspeed;

    const auth = this.grounded ? 0 : Math.min(1.2, Math.max(0.15, Math.pow(this.rpm / 1850, 2)));
    const maxCyclicRad = this.cyclicRateDeg * ENV.DEG_TO_RAD;
    const maxYawRad = this.yawRateDeg * ENV.DEG_TO_RAD;

    const tauRoll = this.fbl.roll.update(this.wx, sticks.roll, maxCyclicRad, this.cyclicExpo, this.style, auth, dt);
    const cyclicFlipping = Math.hypot(this.wx, this.wz) > 1.8;
    const tauYaw = this.fbl.yaw.update(this.wy, sticks.yaw, maxYawRad, this.yawExpo, this.style, auth, dt, cyclicFlipping);
    const tauPitch = this.fbl.pitch.update(this.wz, -sticks.pitch, maxCyclicRad, this.cyclicExpo, this.style, auth, dt);

    this.wx += ((tauRoll + aero.aeroDampTorque[0]) / HELI_700.IXX) * dt;
    this.wy += ((tauYaw + aero.aeroDampTorque[1]) / HELI_700.IYY) * dt;
    this.wz += ((tauPitch + aero.aeroDampTorque[2]) / HELI_700.IZZ) * dt;

    if (this.grounded) {
      this.wx = 0; this.wy = 0; this.wz = 0;
    }

    const wMag = Math.hypot(this.wx, this.wy, this.wz);
    if (wMag > 1e-6) {
      const invW = 1 / wMag;
      this.q = Q.norm(Q.mul(this.q, Q.fromAxisAngle(this.wx * invW, this.wy * invW, this.wz * invW, wMag * dt)));
    }

    this.mastWorld = Q.rotateVec(this.q, Array.of(0, 1, 0));
    this.upright = this.mastWorld[1] >= 0;

    if (!this.hold) {
      this.rpm = Math.max(0, Math.min(2850, this.rpm + (this.targetRpm - this.rpm) * (this.spoolRate || 28.0) * dt));
    } else {
      this.rpm = Math.max(0, Math.min(2850, this.rpm + aero.netAutoRpmRate * dt));
    }

    const verticalLift = aero.verticalLiftAccel;
    if (this.grounded && verticalLift <= ENV.G) {
      this.vx = 0; this.vy = 0; this.vz = 0;
      alignHeliToGround(this, dt);
      this.y = groundBefore + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    this.grounded = false;
    this.vx += (aero.forceWorld[0] / HELI_700.MASS) * dt;
    this.vy += (aero.forceWorld[1] / HELI_700.MASS - ENV.G) * dt;
    this.vz += (aero.forceWorld[2] / HELI_700.MASS) * dt;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    const pdx = this.x - this.pilotPos.x;
    const pdz = this.z - this.pilotPos.z;
    const pilotGroundY = terrainHeight(this.pilotPos.x, this.pilotPos.z);
    if (Math.hypot(pdx, pdz) < 1.15 && this.y >= pilotGroundY && this.y <= pilotGroundY + 2.15) {
      this.crashed = true;
      this.rpm = 0;
      this.vx = 0; this.vy = 0; this.vz = 0;
      return;
    }

    const groundY = this.sampleGroundFloor(this.x, this.z);
    const nextClearance = computeGroundClearance(this);
    this.agl = Math.max(0, this.y - nextClearance - groundY);
    if (this.y - nextClearance <= groundY) {
      resolveGroundTouchdown(this, dt, groundY, verticalLift);
    }
  }
}
