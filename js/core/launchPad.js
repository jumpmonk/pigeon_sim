let state = { x: 0, z: 12.0, heading: 0 };

export function setLaunchPad(x, z, heading = 0) {
  state = {
    x: Number.isFinite(Number(x)) ? Number(x) : 0,
    z: Number.isFinite(Number(z)) ? Number(z) : 12.0,
    heading: Number.isFinite(Number(heading)) ? Number(heading) : 0
  };
}

export function getLaunchPadState() {
  return { ...state };
}

export function getPadForward() {
  return {
    fx: Math.sin(state.heading),
    fz: Math.cos(state.heading)
  };
}

export function getPilotStandPos(distance = 8.5) {
  const { fx, fz } = getPadForward();
  return {
    x: state.x - fx * distance,
    z: state.z - fz * distance
  };
}
