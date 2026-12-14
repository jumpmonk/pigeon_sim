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
        region: 'monument_valley',
        heliModel: 'osprey',
        scaleId: 'g3_11',
        audioMode: 'music',
        cameraMode: 'follow'
      }
    : {};
}
