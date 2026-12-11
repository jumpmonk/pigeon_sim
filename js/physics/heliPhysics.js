import { Q, terrainHeight, terrainSlope } from '../core/math.js';
import { NOMINAL_RPM, MAX_COLLECTIVE_DEG, shapeStick, stepFblRate, computeRotorAero } from './aero.js';
import { computeGroundClearance, alignHeliToGround, resolveGroundTouchdown } from './groundContact.js';

export { NOMINAL_RPM, MAX_COLLECTIVE_DEG };

const DEG_TO_RAD = Math.PI / 180;

export class HeliPhysics {
  constructor() {
    this.style = 0.80;
    this.targetRpm = 2450;
    this.maxCollectiveDeg = MAX_COLLECTIVE_DEG;
    this.collectivePop = 1.4;
    this.cyclicRateDeg = 660;
    this.yawRateDeg = 630;
    this.collectiveExpo = -20;
    this.cyclicExpo = 15;
    this.yawExpo = 20;
    this.autoParams = { dragScale: 1.0, flareGain: 1.05, windmillGain: 1.10, vrsPenalty: 1.0 };
    this.reset();
  }

  applyConfig(cfg) {
    if (cfg.rpm !== undefined) {
      this.targetRpm = Math.max(1500, Math.min(2800, Number(cfg.rpm) || NOMINAL_RPM));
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
    this.targetRpm = Math.max(1500, Math.min(2800, Number(rpm) || NOMINAL_RPM));
    if (!this.hold && !this.crashed) this.rpm = this.targetRpm;
  }

  reset() {
    this.x = 0;
    this.z = 12.0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.q = Q.id();
    this.mastWorld = Array.of(0, 1, 0);
    this.wx = 0;
    this.wy = 0;
    this.wz = 0;
    this.rpm = this.targetRpm;
    this.hold = false;
    this.collectiveDeg = 0;
    this.prevColStick = 0;
    this.filteredColRate = 0;
    this.crashed = false;
    this.grounded = true;
    this.statusMsg = '';
    this.agl = 0;
    this.airspeed = 0;
    this.localWindMph = 0;
    this.upright = true;
    alignHeliToGround(this, 1.0);
    this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
  }

  step(dt, sticks, windMph) {
    if (this.crashed) {
      alignHeliToGround(this, dt);
      this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    const s = Math.max(0, Math.min(1, this.style));
    const shapedCol = shapeStick(sticks.col, this.collectiveExpo);
    this.collectiveDeg = shapedCol * this.maxCollectiveDeg;

    const rawColRate = Math.max(-8, Math.min(8, (shapedCol - this.prevColStick) / Math.max(0.008, dt)));
    this.filteredColRate += (rawColRate - this.filteredColRate) * Math.min(1, dt * 12);
    this.prevColStick = shapedCol;

    const auth = this.grounded ? 0 : Math.min(1.15, Math.max(0.15, this.rpm / 1650));
    const maxCyclicRad = this.cyclicRateDeg * DEG_TO_RAD * auth;
    const maxYawRad = this.yawRateDeg * DEG_TO_RAD * auth;

    this.wx = stepFblRate(this.wx, sticks.roll, maxCyclicRad, this.cyclicExpo, s, dt);
    this.wy = stepFblRate(this.wy, sticks.yaw, maxYawRad, this.yawExpo, s, dt);
    this.wz = stepFblRate(this.wz, -sticks.pitch, maxCyclicRad, this.cyclicExpo, s, dt);

    this.q = Q.norm(Q.mul(this.q, Q.fromAxisAngle(this.wx, this.wy, this.wz, dt)));
    this.mastWorld = Q.rotateVec(this.q, Array.of(0, 1, 0));
    this.upright = this.mastWorld[1] >= 0;

    const clearance = computeGroundClearance(this);
    const groundBefore = terrainHeight(this.x, this.z);
    this.agl = Math.max(0, this.y - clearance - groundBefore);

    const aero = computeRotorAero(this, sticks, this.filteredColRate, windMph, terrainSlope(this.x, this.z));
    this.localWindMph = aero.localWindMph;
    this.airspeed = aero.airspeed;

    if (!this.hold) {
      this.rpm = Math.max(0, Math.min(2850, this.rpm + (this.targetRpm - this.rpm) * 28.0 * dt));
    } else {
      this.rpm = Math.max(0, Math.min(2850, this.rpm + aero.netAutoRpmRate * dt));
    }

    const verticalLift = this.mastWorld[1] * aero.totalDiskAccel;
    if (this.grounded && verticalLift <= 9.81) {
      this.vx = 0; this.vy = 0; this.vz = 0;
      alignHeliToGround(this, dt);
      this.y = groundBefore + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    this.grounded = false;
    const airframeDrag = 0.011;
    const rotorHForce = (0.44 + aero.flareBrakingDrag) * aero.rpmSq;
    const roboticBrake = Math.abs(shapedCol) < 0.04 ? s * 0.12 : 0;
    const vertDamp = (0.13 + roboticBrake) * aero.rpmSq * Math.abs(this.mastWorld[1]);

    this.vx += (this.mastWorld[0] * aero.totalDiskAccel - aero.relVx * rotorHForce - aero.relVx * aero.airspeed * airframeDrag) * dt;
    this.vy += (verticalLift - 9.81 - aero.relVy * vertDamp - aero.relVy * aero.airspeed * airframeDrag) * dt;
    this.vz += (this.mastWorld[2] * aero.totalDiskAccel - aero.relVz * rotorHForce - aero.relVz * aero.airspeed * airframeDrag) * dt;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z = Math.max(2.0, Math.min(120, this.z + this.vz * dt));

    const groundY = terrainHeight(this.x, this.z);
    const nextClearance = computeGroundClearance(this);
    this.agl = Math.max(0, this.y - nextClearance - groundY);

    if (this.y - nextClearance <= groundY) {
      resolveGroundTouchdown(this, dt, groundY, verticalLift);
    }
  }
}
