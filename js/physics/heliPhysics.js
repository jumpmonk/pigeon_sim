import { Q, terrainHeight, terrainSlope, getWindVectorXZ } from '../core/math.js';
import { getLaunchPadState, getPilotStandPos } from '../core/launchPad.js';
import { ENV, HELI_700 } from './constants.js';
import { conditionInputs } from './inputConditioner.js';
import { FblAttitude } from './fblAttitude.js';
import { RotorForces } from './rotorForces.js';
import { computeGroundClearance, alignHeliToGround, resolveGroundTouchdown, checkRotorGroundStrikes } from './groundContact.js';
import { stepRadioBench } from './radioBench.js';
import { isDlgModel, stepDlgPhysics } from './dlgAero.js';

export const NOMINAL_RPM = HELI_700.NOMINAL_RPM;
export const MAX_COLLECTIVE_DEG = HELI_700.MAX_COLLECTIVE_DEG;
const NON_HELI_MODELS = new Set(['pigeon', 'pigeon_2', 'pigeon_pair', 'pigeon_flock', 'osprey', 'osprey_swifts', 'harpy', 'barn_owl', 'dragonfly', 'dolphin', 'dlg_10m', 'dlg_15m', 'dlg_15m_mri', 'dlg_15m_pink']);

export class HeliPhysics {
  constructor() {
    this.style = 0.85;
    this.targetRpm = 2300;
    this.maxCollectiveDeg = 14.0;
    this.collectivePop = 1.15;
    this.cyclicRateDeg = 490;
    this.yawRateDeg = 765;
    this.collectiveExpo = 0;
    this.cyclicExpo = 32;
    this.yawExpo = 50;
    this.autoParams = { dragScale: 0.87, flareGain: 1.15, windmillGain: 1.15, vrsPenalty: 1.0 };
    this.pilotPos = { x: 0, y: 1.85, z: 2.0 };
    this.payloadMass = 0;
    this.isHeliModel = true;
    this.heliModel = 'pro700';
    this.region = 'gorge';

    this.attitude = new FblAttitude();
    this.rotor = new RotorForces();
    this.reset();
  }

  applyConfig(cfg) {
    if (cfg.region !== undefined) this.region = cfg.region;
    if (cfg.heliModel !== undefined) {
      this.heliModel = cfg.heliModel;
      this.isHeliModel = !NON_HELI_MODELS.has(cfg.heliModel);
      if (!this.isHeliModel) this.tailStrike = false;
    this.tailStrikeGrace = 0;
    }
    if (cfg.rpm !== undefined) {
      const maxR = this.heliModel === "qs1" ? 5800 : (this.heliModel === "pro580" || this.heliModel === "pro580_nitro") ? 2850 : 2450;
      this.targetRpm = Math.max(1400, Math.min(maxR, Number(cfg.rpm) || NOMINAL_RPM));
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
    const maxR = this.heliModel === "qs1" ? 5800 : (this.heliModel === "pro580" || this.heliModel === "pro580_nitro") ? 2850 : 2450;
    this.targetRpm = Math.max(1400, Math.min(maxR, Number(rpm) || NOMINAL_RPM));
    if (!this.hold && !this.crashed) this.rpm = this.targetRpm;
  }

  getHorizontalHeading() {
    if (this.crashed && !this.upright) return 0;
    const nose = Q.rotateVec(this.q, Array.of(1, 0, 0));
    return Math.hypot(nose[0], nose[2]) < 0.08 ? 0 : Math.atan2(nose[0], nose[2]);
  }

  levelAttitude(heading = 0) {
    this.q = Q.norm(Q.fromAxisAngle(0, 1, 0, heading - Math.PI * 0.5));
    this.wx = 0;
    this.wy = 0;
    this.wz = 0;
    this.mastWorld = Array.of(0, 1, 0);
    this.upright = true;
    this.attitude?.reset();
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
    this.levelAttitude(pad.heading + Math.PI + (offSign * offDeg * ENV.DEG_TO_RAD));
    this.rpm = this.targetRpm;
    this.hold = false;
    this.bailout = false;
    this.spoolRate = 28.0;
    this.collectiveDeg = 0;
    this.inducedVel = 0;
    this.payloadMass = 0;
    this.nitroFuel = 1.0;
    this.crashed = false;
    this.tailStrike = false;
    this.grounded = true;
    this.statusMsg = '';
    this.agl = 0;
    this.airspeed = 0;
    this.localWindMph = 0;
    this.pilotPos = { x: stand.x, y: terrainHeight(stand.x, stand.z) + 2.45, z: stand.z };
    this.rotor?.reset();
    
    alignHeliToGround(this, 1.0);
    this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
  }

  step(dt, sticks, windMph) {
    if (window.__heliLevelRequest) {
      window.__heliLevelRequest = false;
      this.levelAttitude(getLaunchPadState().heading);
    }

    if (window.__heliRadioTuningActive) {
      return stepRadioBench(this, dt, sticks);
    }
    if (isDlgModel(this.heliModel)) {
      stepDlgPhysics(this, dt, sticks, windMph);
      return;
    }

    if (this.crashed) {
      this.payloadMass = 0;
      alignHeliToGround(this, dt);
      this.y = terrainHeight(this.x, this.z) + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    const clearance = computeGroundClearance(this);
    const groundBefore = this.sampleGroundFloor(this.x, this.z);
    this.agl = Math.max(0, this.y - clearance - groundBefore);

    const cmd = conditionInputs(sticks, this);
    const wVec = getWindVectorXZ((Number(windMph) || 0) * ENV.MPH_TO_MS);
    const qInv = Array.of(this.q[0], -this.q[1], -this.q[2], -this.q[3]);
    const vBody = Q.rotateVec(qInv, Array.of(this.vx - wVec.vx, this.vy, this.vz - wVec.vz));
    this.terrainSlopeZ = (terrainHeight(this.x, this.z + 1) - terrainHeight(this.x, this.z - 1)) * 0.5;
    this.attitude.step(this, cmd, this, dt, vBody);

    const aero = this.rotor.step(this, cmd, this, windMph, terrainSlope(this.x, this.z), dt);
    this.localWindMph = aero.localWindMph;
    this.airspeed = aero.airspeed;

    const isNitroModel = this.heliModel === "pro700_nitro" || this.heliModel === "pro580_nitro";
    if (isNitroModel && !this.hold && !this.crashed && this.rpm > 300) {
      const loadFactor = 0.75 + 0.55 * (Math.abs(this.collectiveDeg) / 14.0);
      this.nitroFuel = Math.max(0, (this.nitroFuel ?? 1.0) - (dt / 180.0) * loadFactor);
      if (this.nitroFuel <= 0) {
        this.hold = true;
        this.bailout = false;
        this.statusMsg = "Nitro Tank Empty — Autorotate! [Press R to Refuel]";
      }
    }
    if (!this.hold || !this.isHeliModel) {
      let govTarget = this.targetRpm;
      let govRate = this.spoolRate || 28.0;
      if (isNitroModel && !this.grounded && this.rpm > 1200) {
        // Modern 3D smack nitro governor: slight symmetric RPM bog (~6-10%) on heavy combined pitch + cyclic punches
        const pitchPower = Math.pow(Math.abs(this.collectiveDeg) / 14.0, 1.55);
        const cyclicPower = Math.min(0.65, Math.hypot(this.wx, this.wz) * 0.065);
        const bogDrop = Math.min(115, (pitchPower * 85 + cyclicPower * 45));
        govTarget = Math.max(1650, this.targetRpm - bogDrop);
        govRate = govTarget < this.rpm ? 11.0 : 7.5;
      }
      const rpmCeil = this.heliModel === "qs1" ? 5800 : 2850;
      this.rpm = Math.max(0, Math.min(rpmCeil, this.rpm + (govTarget - this.rpm) * govRate * dt));
    } else {
      const rpmCeil = this.heliModel === "qs1" ? 5800 : 2850;
      this.rpm = Math.max(0, Math.min(rpmCeil, this.rpm + aero.netAutoRpmRate * dt));
    }

    const nitroFuelMass = this.heliModel === 'pro700_nitro' ? Math.max(0, Math.min(1, this.nitroFuel ?? 1.0)) * 0.55 : this.heliModel === 'pro580_nitro' ? Math.max(0, Math.min(1, this.nitroFuel ?? 1.0)) * 0.38 : 0;
    const baseMass = this.heliModel === 'qs1' ? 0.115 : (this.heliModel === 'pro580' || this.heliModel === 'pro580_nitro') ? 3.15 : HELI_700.MASS;
    const totalMass = baseMass + Math.max(0, Number(this.payloadMass) || 0) + nitroFuelMass;
    const verticalLift = aero.forceWorld[1] / totalMass;
    if (this.grounded && verticalLift <= ENV.G * 1.04) {
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      if (Math.hypot(cmd.roll, cmd.pitch) <= 0.05 || this.rpm <= 400) alignHeliToGround(this, dt);
      this.y = groundBefore + computeGroundClearance(this);
      this.agl = 0;
      return;
    }

    this.grounded = false;
    this.vx += (aero.forceWorld[0] / totalMass) * dt;
    this.vy += (aero.forceWorld[1] / totalMass - ENV.G) * dt;
    this.vz += (aero.forceWorld[2] / totalMass) * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    if (this.tailStrikeGrace > 0) this.tailStrikeGrace = Math.max(0, this.tailStrikeGrace - dt);
    if (checkRotorGroundStrikes(this)) return;
    if (this.tailStrikeJustHit) return;

    const pdx = this.x - this.pilotPos.x;
    const pdz = this.z - this.pilotPos.z;
    const pilotGroundY = terrainHeight(this.pilotPos.x, this.pilotPos.z);
    if (Math.hypot(pdx, pdz) < 1.15 && this.y >= pilotGroundY && this.y <= pilotGroundY + 2.15) {
      this.crashed = true;
      this.payloadMass = 0;
      this.rpm = 0;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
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
