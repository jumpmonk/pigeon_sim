export const ENV = {
  G: 9.80665,
  RHO: 1.225,
  MPH_TO_MS: 0.44704,
  DEG_TO_RAD: Math.PI / 180,
  RAD_TO_DEG: 180 / Math.PI
};

export const HELI_700 = {
  MASS: 5.20,
  ROTOR_RADIUS: 0.795,
  BLADE_CHORD: 0.062,
  BLADE_COUNT: 2,
  CL_ALPHA: 5.73,
  CD0: 0.011,
  STALL_DEG_POS: 15.8,
  STALL_DEG_NEG: 14.5,
  ROTOR_INERTIA: 0.155,// Real 715mm carbon blades (~210g each) + hub/tail drivetrain (kg*m^2)
  NOMINAL_RPM: 2050,
  MAX_COLLECTIVE_DEG: 15.0,
  MAX_CYCLIC_FLAP_DEG: 4.5,

  // Body frame: +X = nose (roll axis), +Y = main shaft (yaw axis), +Z = right side (pitch axis)
  IXX: 0.18,
  IYY: 0.52,
  IZZ: 0.58,

  MAX_ROLL_TORQUE: 54.0,
  MAX_PITCH_TORQUE: 72.0,
  MAX_YAW_TORQUE: 58.0,

  DRAG_AREA_X: 0.028,
  DRAG_AREA_Y: 0.105,
  DRAG_AREA_Z: 0.055
};

export const DISK_AREA = Math.PI * HELI_700.ROTOR_RADIUS * HELI_700.ROTOR_RADIUS;
export const SOLIDITY = (HELI_700.BLADE_COUNT * HELI_700.BLADE_CHORD) / (Math.PI * HELI_700.ROTOR_RADIUS);
