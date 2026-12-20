export function isMobileTouch() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 950
  );
}

export function getMobileDefaultOverrides() {
  return isMobileTouch()
    ? {
        region: 'everest',
        lightingMode: 'day',
        heliModel: 'osprey',
        scaleId: 'chopin_nocturne',
        audioMode: 'music',
        cameraMode: 'follow',
        touchExpo: 78,
        touchTiltDeg: 28,
        touchSensitivity: 1.0
      }
    : {};
}
