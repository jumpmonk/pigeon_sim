// Charles Mingus - "Better Git It In Your Soul" (6/4 Gospel Waltz, F Major, 24-bar A-B-C form)
const A_SECTION = [
  { name: 'F (A1)',   root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'Bb7',      root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'Bb7',      root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'Bb7',      root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'Gm7 / C7', root: 43, fifth: 48, tones: Array.of(55, 58, 62, 64), scale: Array.of(0, 2, 3, 5, 7, 9, 10, 12), riff: Array.of(43, 46, 48, 52, 55, 48) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) }
];

const B_SECTION = [
  { name: 'Bb7 (B)',  root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'Bb7',      root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'Bb7',      root: 46, fifth: 53, tones: Array.of(56, 62, 65, 67), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(46, 53, 55, 56, 55, 53) },
  { name: 'F',        root: 41, fifth: 48, tones: Array.of(53, 57, 60, 62), scale: Array.of(0, 2, 3, 4, 7, 9, 10, 12), riff: Array.of(41, 48, 50, 51, 50, 48) },
  { name: 'G7',       root: 43, fifth: 50, tones: Array.of(55, 59, 62, 65), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(43, 50, 52, 53, 52, 50) },
  { name: 'C7',       root: 48, fifth: 55, tones: Array.of(58, 64, 67, 70), scale: Array.of(0, 2, 4, 5, 7, 9, 10, 12), riff: Array.of(48, 52, 55, 58, 55, 52) }
];

export const COUNTER_LINE = Array.of(65, 70, 69, 67, 65, 62);
export const CLAP_STEPS_6_4 = Array.of(true, false, true, false, true, true);
export const MINGUS_BARS = [...A_SECTION, ...B_SECTION, ...A_SECTION];
