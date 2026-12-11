// "Everything Happens to Me" (Solo Monk, Bb Major, 32-bar AABA form)
const A_SECTION = [
  { name: 'Cm7 / F7b9',    bass: Array.of(36, 39, 41, 45, 48, 51, 53), padHi: Array.of(63, 67, 70, 74), padLo: Array.of(48, 55, 58, 63), scale: Array.of(0, 2, 3, 5, 6, 7, 10, 12) },
  { name: 'Bbmaj7 / C7b9', bass: Array.of(34, 38, 41, 46, 48, 52, 55), padHi: Array.of(62, 65, 69, 72), padLo: Array.of(46, 53, 57, 62), scale: Array.of(0, 2, 4, 6, 7, 9, 11, 12) },
  { name: 'Cm7 / F7',      bass: Array.of(36, 39, 41, 45, 48, 51, 53), padHi: Array.of(63, 67, 69, 72), padLo: Array.of(48, 53, 57, 63), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12) },
  { name: 'Dm7b5 / G7b9',  bass: Array.of(38, 41, 43, 47, 50, 53, 55), padHi: Array.of(62, 65, 68, 71), padLo: Array.of(50, 53, 56, 59), scale: Array.of(0, 1, 3, 5, 6, 8, 10, 12) },
  { name: 'Cm7',           bass: Array.of(36, 39, 43, 46, 48, 51, 55), padHi: Array.of(63, 67, 70, 74), padLo: Array.of(48, 55, 58, 62), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12) },
  { name: 'G7 / C9',       bass: Array.of(43, 47, 48, 52, 55),         padHi: Array.of(64, 67, 70, 74), padLo: Array.of(48, 52, 58, 62), scale: Array.of(0, 2, 4, 6, 8, 10, 12) },
  { name: 'Cm7 / F7',      bass: Array.of(36, 41, 45, 48, 51, 53),     padHi: Array.of(63, 67, 69, 74), padLo: Array.of(48, 53, 57, 63), scale: Array.of(0, 2, 3, 5, 6, 7, 10, 12) },
  { name: 'Bbmaj7 / E7',   bass: Array.of(34, 40, 41, 46, 52, 53),     padHi: Array.of(62, 65, 68, 71), padLo: Array.of(46, 52, 56, 62), scale: Array.of(0, 2, 4, 6, 8, 10, 12) }
];

const B_BRIDGE = [
  { name: 'Fm7 / Bb7#5',   bass: Array.of(41, 44, 46, 50, 53),         padHi: Array.of(62, 66, 68, 72), padLo: Array.of(46, 50, 56, 62), scale: Array.of(0, 2, 4, 6, 8, 10, 12) },
  { name: 'Eb6/9',         bass: Array.of(39, 43, 46, 48, 51, 55),     padHi: Array.of(63, 67, 70, 72), padLo: Array.of(51, 55, 58, 60), scale: Array.of(0, 2, 4, 6, 7, 9, 11, 12) },
  { name: 'Fm7 / Bb7',     bass: Array.of(41, 44, 46, 50, 53),         padHi: Array.of(62, 65, 68, 72), padLo: Array.of(46, 50, 56, 62), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12) },
  { name: 'Eb6/9',         bass: Array.of(39, 43, 46, 48, 51, 55),     padHi: Array.of(63, 67, 70, 72), padLo: Array.of(51, 55, 58, 60), scale: Array.of(0, 2, 4, 6, 7, 9, 11, 12) },
  { name: 'Em7 / A7#5',    bass: Array.of(40, 43, 45, 49, 52, 55),     padHi: Array.of(61, 65, 67, 72), padLo: Array.of(45, 49, 55, 61), scale: Array.of(0, 1, 3, 4, 6, 8, 10, 12) },
  { name: 'D6/9',          bass: Array.of(38, 42, 45, 47, 50, 54),     padHi: Array.of(62, 66, 69, 71), padLo: Array.of(50, 54, 57, 59), scale: Array.of(0, 2, 4, 6, 7, 9, 11, 12) },
  { name: 'Gm7 / C7',      bass: Array.of(43, 46, 48, 52, 55),         padHi: Array.of(64, 67, 70, 74), padLo: Array.of(48, 52, 58, 62), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12) },
  { name: 'Cm7 / F7b9',    bass: Array.of(36, 39, 41, 45, 48, 51, 53), padHi: Array.of(63, 66, 69, 72), padLo: Array.of(48, 53, 57, 63), scale: Array.of(0, 1, 3, 4, 6, 7, 10, 12) }
];

export const FORM_BARS = [...A_SECTION, ...A_SECTION, ...B_BRIDGE, ...A_SECTION];
