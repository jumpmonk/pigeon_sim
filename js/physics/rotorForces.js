import { Q, getWindShearFactor, getWindVectorXZ } from '../core/math.js';
import { ENV, HELI_700 } from './constants.js';
import { setDlgThermalsActive, stepThermals, sampleThermalUpdraft } from './thermals.js';

export class RotorForces {
  constructor() {
    this.reset();
  }

  reset() {
    this.servoCol = 0;
    this.colRate = 0;
    this.inducedVel = 0;
    this.autoTorqueNm = 0;
  }

  step(heli, cmd, cfg, windMph, slope, dt) {
    const s = Math.max(0, Math.min(1, cfg.style));
    const popScale = cfg.collectivePop ?? 1.0;
    const auto = cfg.autoParams;

    // 1. Collective pitch servo (single smoothing stage)
    const prevCol = this.servoCol;
    const servoFreq = 95 + s * 95;
    this.servoCol += (cmd.col - this.servoCol) * Math.min(1, dt * servoFreq);
    const rawColRate = dt > 0 ? (this.servoCol - prevCol) / dt : 0;
    this.colRate += (rawColRate - this.colRate) * Math.min(1, dt * 42);
    heli.collectiveDeg = this.servoCol * cfg.maxCollectiveDeg;

    // 2. Relative airflow in world & body frames
    const shearFactor = getWindShearFactor(heli.agl);
    const localWindMph = windMph * shearFactor;
    const windVec = getWindVectorXZ(localWindMph * ENV.MPH_TO_MS);
    const windVx = windVec.vx;
    const windVz = windVec.vz;
    const contourHug = Math.exp(-heli.agl / 26);

    setDlgThermalsActive(String(heli.heliModel || '').startsWith('dlg_15m'));
    stepThermals(dt, localWindMph);
    const rawThermal = (windMph > 0.5 || !heli.isHeliModel) ? sampleThermalUpdraft(heli.x, heli.z, heli.agl) : 0;
    const ceilingCap = Math.max(0, Math.min(1, (340 - heli.agl) / 90));
    const thermalUpdraft = !heli.isHeliModel ? Math.tanh(rawThermal / 5.5) * 4.6 * ceilingCap : rawThermal;
    const slopeZ = typeof heli.terrainSlopeZ === 'number' ? heli.terrainSlopeZ : 0;
    const ridgeUpdraft = -(windVx * slope + windVz * slopeZ) * contourHug * 0.95;

    const relVx = heli.vx - windVx;
    const relVy = heli.vy - ridgeUpdraft - thermalUpdraft;
    const relVz = heli.vz - windVz;
    const airspeed = Math.hypot(relVx, relVy, relVz);

    const qInv = Array.of(heli.q[0], -heli.q[1], -heli.q[2], -heli.q[3]);
    const vBody = Q.rotateVec(qInv, Array.of(relVx, relVy, relVz));
    const vAxial = vBody[1];
    const vPlaneX = vBody[0];
    const vPlaneZ = vBody[2];
    const edgewiseSpeed = Math.hypot(vPlaneX, vPlaneZ);

    const qDyn = 0.5 * ENV.RHO * airspeed;

    // Creature gliding & thermal soaring aerodynamics (strictly !heli.isHeliModel)
    if (!heli.isHeliModel && !heli.grounded) {
      const noseWorld = Q.rotateVec(heli.q, Array.of(1, 0, 0));
      const fwdAirspeed = Math.max(0, relVx * noseWorld[0] + relVy * noseWorld[1] + relVz * noseWorld[2]);
      const effectiveSpeed = Math.max(fwdAirspeed, airspeed * 0.72);
      const speedNorm = Math.min(1.35, effectiveSpeed / 11.5);

      // Birds glide & soar naturally when Throttle Hold is active OR when collective is relaxed in forward flight
      const glideStickGate = cmd.col <= 0.12 && cmd.col >= -0.25
        ? Math.min(1.0, Math.max(0, (0.12 - cmd.col) / 0.14) * Math.min(1.0, (cmd.col + 0.25) / 0.12))
        : 0;
      const forwardGlideEngage = glideStickGate * Math.max(0, Math.min(1, (effectiveSpeed - 3.5) / 4.5));
      const thermalEngage = thermalUpdraft > 0.35 && cmd.col >= -0.35
        ? Math.min(1.0, (thermalUpdraft - 0.35) / 1.1)
        : 0;
      const soarBlend = heli.hold ? 1.0 : Math.max(forwardGlideEngage, thermalEngage);

      if (soarBlend > 0.01) {
        const trimLift = 1.0 + cmd.col * (heli.hold ? 0.28 : 0.45) + cmd.pitch * 0.22;
        // Realistic ~14:1 raptor glide ratio (~ -0.65 m/s sink in still air at cruise)
        const mastUp = Math.max(0.55, Math.abs(heli.mastWorld ? heli.mastWorld[1] : 1.0));
        const bankComp = 1.0 + (1.0 / mastUp - 1.0) * 0.92 * thermalEngage;
        const baseCoeff = (0.765 + 0.145 * speedNorm) + thermalEngage * 0.14;
        const baseGlideLiftN = HELI_700.MASS * ENV.G * baseCoeff * Math.max(0.45, trimLift) * bankComp;
        const totalSoarLiftN = baseGlideLiftN;

        const wingDamping = 14.0;
        const glideDragCoeff = 0.068 + Math.max(0, cmd.pitch) * 0.14;
        const glideForceBody = Array.of(
          -vPlaneX * (0.30 + glideDragCoeff * airspeed) - qDyn * HELI_700.DRAG_AREA_X * vBody[0],
          totalSoarLiftN - vAxial * wingDamping - qDyn * (HELI_700.DRAG_AREA_Y * 0.40) * vBody[1],
          -vPlaneZ * (1.1 + glideDragCoeff * airspeed) - qDyn * HELI_700.DRAG_AREA_Z * vBody[2]
        );
        const glideWorld = Q.rotateVec(heli.q, glideForceBody);
        glideWorld[1] += HELI_700.MASS * ENV.G * (1.0 - mastUp) * 1.15 * thermalEngage;
        if (heli.hold || soarBlend >= 0.96) {
          return {
            localWindMph,
            airspeed,
            forceWorld: glideWorld,
            netAutoRpmRate: 0,
            verticalLiftAccel: glideWorld[1] / HELI_700.MASS
          };
        }
        heli._thermalSoarBlend = soarBlend;
        heli._thermalGlideWorld = glideWorld;
      } else {
        heli._thermalSoarBlend = 0;
      }
    }

    // 3. Rotor tip speed & strictly symmetric induced inflow (zero sign/lag traps)
    const is580 = heli.heliModel === "pro580" || heli.heliModel === "pro580_nitro";
    const isQs1 = heli.heliModel === "qs1";
    const rotorRadius = isQs1 ? 0.145 : is580 ? 0.650 : HELI_700.ROTOR_RADIUS;
    const diskArea = Math.PI * rotorRadius * rotorRadius;
    const bladeChord = isQs1 ? 0.024 : is580 ? 0.052 : HELI_700.BLADE_CHORD;
    const solidity = (HELI_700.BLADE_COUNT * bladeChord) / (Math.PI * rotorRadius);
    const classMassScale = (isQs1 ? 0.115 : is580 ? 3.15 : HELI_700.MASS) / HELI_700.MASS;
    const omega = (heli.rpm * 2 * Math.PI) / 60;
    const vTip = Math.max(6, omega * rotorRadius);
    const vBlade75 = vTip * 0.75;
    const rpmRatio = heli.rpm / (isQs1 ? 5100 : 2200);
    const rpmSq = rpmRatio * rpmRatio;

    const pitchRad = heli.collectiveDeg * ENV.DEG_TO_RAD;
    // Induced downwash scales smoothly and symmetrically with signed blade pitch & RPM
    const hoverVi = 3.2 * rpmRatio * Math.sin(pitchRad) * 2.2 * Math.sqrt(classMassScale);
    const washout = 1 / (1 + edgewiseSpeed / 12.0);
    const targetVi = hoverVi * washout;
    this.inducedVel += (targetVi - this.inducedVel) * Math.min(1, dt * 65);
    heli.inducedVel = this.inducedVel;

    // 4. Single source of vertical collective damping (symmetric axial inflow damping)
    const axialDampGain = isQs1 ? 0.72 : 0.85;
    const diskInflow = -vAxial * axialDampGain - this.inducedVel;
    const inflowAngle = Math.atan2(diskInflow, vBlade75);
    const alpha = pitchRad + inflowAngle;
    const alphaDeg = alpha * ENV.RAD_TO_DEG;
    const absAlphaDeg = Math.abs(alphaDeg);

    const stallLimitDeg = 16.5;
    const stallExcessDeg = Math.max(0, absAlphaDeg - stallLimitDeg);
    const stallDrop = stallExcessDeg > 0 ? Math.min(0.60, stallExcessDeg * 0.042) : 0;
    const effAlphaRad = stallExcessDeg <= 0
      ? alpha
      : Math.sign(alpha) * (stallLimitDeg * (1.0 - stallDrop)) * ENV.DEG_TO_RAD;

    // 5. Smooth C1-Continuous Vortex Ring State & Symmetric Ground Effect (zero center-crossing jump)
    const thrustDirSmooth = Math.tanh(heli.collectiveDeg / 1.8);
    const pitchEngage = Math.min(1.0, Math.pow(Math.abs(heli.collectiveDeg) / 2.5, 2));
    const axialSinkAgainstThrust = Math.max(0, -vAxial * thrustDirSmooth);
    let vrsEfficiency = 1.0;
    let vrsPowerLoss = 0;
    if (axialSinkAgainstThrust > 2.2 && axialSinkAgainstThrust < 9.5 && edgewiseSpeed < 7.0 && pitchEngage > 0.01) {
      const sinkBell = Math.sin(((axialSinkAgainstThrust - 2.2) / 7.3) * Math.PI);
      const speedWashout = 1 - edgewiseSpeed / 7.0;
      const vrsSeverity = Math.max(0, sinkBell * speedWashout * auto.vrsPenalty * pitchEngage);
      vrsEfficiency = Math.max(0.58, 1 - vrsSeverity * 0.38);
      vrsPowerLoss = vrsSeverity * 18.0 * rpmSq;
    }

    const groundEffect = heli.agl < 2.8 ? 1 + (1 - heli.agl / 2.8) * 0.16 : 1.0;
    // Translational lift: clean airflow across disk in fast circles/passes boosts rotor efficiency
    const transLiftBoost = 1.0 + 0.06 * (1.0 - Math.exp(-edgewiseSpeed / 7.5));

    // 6. Strictly Symmetric Blade-Element Thrust (identical upright & inverted)
    const ct = (solidity * HELI_700.CL_ALPHA * effAlphaRad) / 6.0;
    const nitroPowerBoost = (heli.heliModel === 'pro700_nitro' || heli.heliModel === 'pro580_nitro') ? 1.265 : isQs1 ? 2.10 : 1.0;
    const thrustMult = (heli.hold ? 0.64 : 0.85) * nitroPowerBoost;
    const steadyThrustN =
      0.5 * ENV.RHO * diskArea * (vTip * vTip) * (ct * thrustMult) * groundEffect * transLiftBoost * vrsEfficiency;

    const microSnap = isQs1 ? 1.55 : 1.0;
    const ffGainN = (7.5 + s * 13.0) * popScale * nitroPowerBoost * classMassScale * microSnap;
    const ffCapN = (16.0 + s * 24.0) * popScale * nitroPowerBoost * classMassScale * microSnap;
    const ffThrustN = (heli.hold || heli.grounded)
      ? 0
      : rpmSq * Math.max(-ffCapN, Math.min(ffCapN, this.colRate * ffGainN));

    const totalThrustN = steadyThrustN + ffThrustN;

    // 7. Clean Horizontal Rotor Damping (H-Force) & Fuselage Drag
    const flapLead = 0;
    const diskTiltX = -cmd.pitch * flapLead;
    const diskTiltZ = cmd.roll * flapLead;

    const cyclicMag = Math.hypot(cmd.roll, cmd.pitch);
    const physicalHForce = 0.25 * ENV.RHO * diskArea * vTip * solidity * (HELI_700.CD0 * 1.75 + 0.032) * (isQs1 ? 0.34 : 1.0);
    const hoverSpeedFade = Math.exp(-airspeed / 9.5);
    const hoverCushion = (3.6 + Math.exp(-Math.pow(cyclicMag / 0.22, 2)) * 1.8) * (0.6 + s * 0.6) * rpmRatio * hoverSpeedFade * classMassScale;
    const hForceCoeff = physicalHForce + hoverCushion;

    const spinMag = Math.hypot(heli.wx, heli.wy, heli.wz);
    const aeroDragScale = (1.45 + Math.min(0.85, spinMag * 0.085)) * (isQs1 ? 0.06 : 1.0);
    const forceBody = Array.of(
      totalThrustN * Math.sin(diskTiltX) - vPlaneX * hForceCoeff - qDyn * HELI_700.DRAG_AREA_X * aeroDragScale * vBody[0],
      totalThrustN * Math.cos(diskTiltX) * Math.cos(diskTiltZ) - qDyn * HELI_700.DRAG_AREA_Y * aeroDragScale * vBody[1],
      totalThrustN * Math.sin(diskTiltZ) - vPlaneZ * hForceCoeff - qDyn * (HELI_700.DRAG_AREA_Z * 3.2) * aeroDragScale * vBody[2]
    );
    const forceWorld = Q.rotateVec(heli.q, forceBody);

    // Fuselage & vertical-fin knife-edge aerodynamic lift at speed (supports high-bank circles & passes)
    const horizSpeed = Math.hypot(relVx, relVz);
    if (horizSpeed > 3.0 && !heli.grounded) {
      const knifeEdgeFactor = Math.max(0, 1.0 - Math.abs(heli.mastWorld ? heli.mastWorld[1] : 1.0));
      const carveMult = isQs1 ? 1.65 : 1.0;
      const sideLiftN = Math.min(32.0 * classMassScale * carveMult, horizSpeed * 1.45 * classMassScale * carveMult * knifeEdgeFactor);
      forceWorld[1] += sideLiftN;
    }

    // 8. Autorotation RPM Balance
    const qRotor = 0.5 * ENV.RHO * diskArea * (vTip * vTip) * rotorRadius * solidity;
    const absPitchDeg = Math.abs(heli.collectiveDeg);
    const isUnloadedIntoFlow = (vAxial < -1.2 && heli.collectiveDeg < -1.2) || (vAxial > 1.2 && heli.collectiveDeg > 1.2);
    const autoSweetSpot = isUnloadedIntoFlow ? Math.max(0, 1.0 - Math.pow((absPitchDeg - 4.0) / 3.2, 2)) : 0;

    const rawInflowAngle = Math.atan2(-vAxial, vBlade75);
    const driveAlignment = Math.abs(Math.sin(rawInflowAngle)) * Math.min(0.24, Math.abs(effAlphaRad));
    const bemtDriveTorque = autoSweetSpot > 0 && stallExcessDeg <= 2.0
      ? qRotor * HELI_700.CL_ALPHA * driveAlignment * 0.160 * autoSweetSpot * auto.windmillGain
      : 0;

    const diskCatchSpeed = Math.abs(vAxial);
    const lowPitchGate = Math.max(0, 1.0 - Math.max(0, absPitchDeg - 3.0) / 4.5);
    const flareInflowRatio = diskCatchSpeed / vBlade75;
    const advanceRatio = edgewiseSpeed / vTip;
    const flareSurgeTorque = diskCatchSpeed > 2.2 && edgewiseSpeed > 3.5 && lowPitchGate > 0
      ? qRotor * flareInflowRatio * (advanceRatio * 0.2632) * lowPitchGate * auto.flareGain
      : 0;

    const profileTorque = qRotor * (HELI_700.CD0 * 0.265) * auto.dragScale;
    const inducedTorque = qRotor * (Math.sin(pitchRad) ** 2) * 0.78 * auto.dragScale;
    const stallTorque = (stallExcessDeg * stallExcessDeg * 1.65) * auto.dragScale * rpmSq;
    const tumbleRate = Math.hypot(heli.wx, heli.wz);
    const cyclicTorque = tumbleRate * (0.38 + Math.abs(cmd.col) * 0.85) * rpmSq;
    const frictionTorque = heli.rpm > 20 ? (isQs1 ? 0.0018 : 0.78) * auto.dragScale : 0;

    const rawRotorTorqueNm =
      (bemtDriveTorque + flareSurgeTorque) -
      (profileTorque + inducedTorque + stallTorque + cyclicTorque + frictionTorque + vrsPowerLoss);

    this.autoTorqueNm += (rawRotorTorqueNm - this.autoTorqueNm) * Math.min(1, dt * 14);
    const inertia = (isQs1 ? 0.00018 : is580 ? 0.088 : HELI_700.ROTOR_INERTIA) * 1.10;
    const netAutoRpmRate = ((this.autoTorqueNm / inertia) * 60) / (2 * Math.PI);

    if (!heli.isHeliModel && heli._thermalSoarBlend > 0.01 && heli._thermalGlideWorld) {
      const b = heli._thermalSoarBlend;
      forceWorld[0] = forceWorld[0] * (1 - b) + heli._thermalGlideWorld[0] * b;
      forceWorld[1] = forceWorld[1] * (1 - b) + heli._thermalGlideWorld[1] * b;
      forceWorld[2] = forceWorld[2] * (1 - b) + heli._thermalGlideWorld[2] * b;
      heli._thermalSoarBlend = 0;
    }

    return {
      localWindMph,
      airspeed,
      forceWorld,
      netAutoRpmRate,
      verticalLiftAccel: forceWorld[1] / HELI_700.MASS
    };
  }
}
