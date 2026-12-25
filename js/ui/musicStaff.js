const SHARP_NAMES = Array.of('C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B');
const DIATONIC_STEP = Array.of(0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6);
const HAS_ACCIDENTAL = Array.of('', '#', '', 'b', '', '', '#', '', 'b', '', 'b', '');

function midiToStaffPos(midi) {
  const m = Math.max(28, Math.min(96, Math.round(midi)));
  const oct = Math.floor(m / 12) - 1;
  const pc = m % 12;
  // Diatonic steps relative to C4 (Middle C = 28)
  const step = oct * 7 + DIATONIC_STEP[pc];
  return { step, acc: HAS_ACCIDENTAL[pc], label: SHARP_NAMES[pc] + oct };
}

export class MusicStaffOverlay {
  constructor() {
    this.events = [];
    this.chordName = 'Cm7 / F7b9';
    this.barNum = 1;
    this.upright = true;
    this.visible = false;

    this.wrap = document.createElement('div');
    this.wrap.id = 'musicStaffOverlay';
    this.wrap.style.cssText = 'display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:min(760px,92vw);height:142px;z-index:22;border-radius:10px;background:rgba(12,17,28,0.84);border:1px solid rgba(107,154,196,0.38);backdrop-filter:blur(6px);pointer-events:none;box-shadow:0 10px 28px rgba(0,0,0,0.45);overflow:hidden;';

    this.canvas = document.createElement('canvas');
    this.canvas.width = 760;
    this.canvas.height = 142;
    this.canvas.style.cssText = 'width:100%;height:100%;display:block;';
    this.wrap.appendChild(this.canvas);
    document.body.appendChild(this.wrap);
    this.ctx = this.canvas.getContext('2d');
  }

  setVisible(next) {
    const show = Boolean(next);
    if (this.visible === show) return;
    this.visible = show;
    this.wrap.style.display = show ? 'block' : 'none';
  }

  setHarmony(chordName, barNum, upright) {
    this.chordName = chordName || '';
    this.barNum = barNum || 1;
    this.upright = Boolean(upright);
  }

  pushNote(midi, voice = 'melody', durSec = 0.4, vel = 0.7) {
    const now = performance.now();
    const info = midiToStaffPos(midi);
    this.events.push({
      tMs: now,
      durMs: Math.max(120, Math.min(2200, durSec * 1000)),
      midi,
      step: info.step,
      acc: info.acc,
      label: info.label,
      voice,
      vel
    });
    if (this.events.length > 140) this.events.shift();
  }

  render() {
    if (!this.visible || !this.ctx) return;
    const g = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const now = performance.now();

    g.clearRect(0, 0, w, h);

    // Header badge: active Monk bar, chord symbol, and Upright/Inverted polarity
    g.fillStyle = '#38bdf8';
    g.font = '700 12px system-ui, sans-serif';
    g.fillText(`RADIO-A-PHONE  •  Bar ${this.barNum}: ${this.chordName}`, 14, 18);

    g.fillStyle = this.upright ? '#34d399' : '#fbbf24';
    g.textAlign = 'right';
    g.fillText(this.upright ? 'UPRIGHT (Statement)' : 'INVERTED (+8va Response)', w - 14, 18);
    g.textAlign = 'left';

    // Grand Staff Geometry: C4 (step 28) sits on ledger line at y = 80
    // Treble lines: E4(30), G4(32), B4(34), D5(36), F5(38) -> y = 73, 66, 59, 52, 45
    // Bass lines:   A3(26), F3(24), D3(22), B2(20), G2(18) -> y = 87, 94, 101, 108, 115
    const c4Y = 80;
    const pxPerStep = 3.5;
    const stepToY = (step) => c4Y - (step - 28) * pxPerStep;

    g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    g.lineWidth = 1;
    const staffLines = Array.of(30, 32, 34, 36, 38, 26, 24, 22, 20, 18);
    for (let i = 0; i < staffLines.length; i++) {
      const y = stepToY(staffLines[i]);
      g.beginPath();
      g.moveTo(14, y);
      g.lineTo(w - 14, y);
      g.stroke();
    }

    const playheadX = w - 85;
    // Crisp vector Treble (G4) & Bass (F3) clefs scaled to the 5-line staves
    const g4Y = stepToY(32);
    const f3Y = stepToY(24);
    g.strokeStyle = 'rgba(226, 232, 240, 0.88)';
    g.fillStyle = 'rgba(226, 232, 240, 0.88)';
    g.lineWidth = 1.8;

    // Treble Clef (centered on G4 line, spanning D4..G5)
    g.beginPath();
    g.moveTo(27, g4Y + 14);
    g.lineTo(27, g4Y - 22);
    g.bezierCurveTo(34, g4Y - 22, 34, g4Y - 10, 25, g4Y - 5);
    g.bezierCurveTo(18, g4Y, 19, g4Y + 9, 28, g4Y + 8);
    g.bezierCurveTo(35, g4Y + 7, 35, g4Y - 2, 27, g4Y - 2);
    g.bezierCurveTo(23, g4Y - 2, 23, g4Y + 4, 27, g4Y + 4);
    g.stroke();
    g.beginPath();
    g.arc(24.5, g4Y + 14.5, 2.3, 0, Math.PI * 2);
    g.fill();

    // Bass Clef (hook anchored on F3 line, spanning G2..A3, with two F3 dots)
    g.beginPath();
    g.arc(24, f3Y, 2.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(24, f3Y);
    g.bezierCurveTo(24, f3Y - 9, 35, f3Y - 9, 35, f3Y + 1);
    g.bezierCurveTo(35, f3Y + 10, 26, f3Y + 16, 19, f3Y + 19);
    g.stroke();
    g.beginPath();
    g.arc(38.5, f3Y - 3.5, 1.6, 0, Math.PI * 2);
    g.arc(38.5, f3Y + 3.5, 1.6, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(playheadX, 26);
    g.lineTo(playheadX, h - 10);
    g.stroke();

    // Scroll notes left across 5.5-second window
    const pxPerMs = (playheadX - 44) / 5500;
    const colors = { melody: '#38bdf8', chord: '#fbbf24', bass: '#34d399' };

    for (let i = this.events.length - 1; i >= 0; i--) {
      const ev = this.events[i];
      const ageMs = now - ev.tMs;
      if (ageMs > 5800) {
        this.events.splice(0, i + 1);
        break;
      }
      const x = playheadX - ageMs * pxPerMs;
      const y = Math.max(28, Math.min(h - 12, stepToY(ev.step)));
      const col = colors[ev.voice] || '#38bdf8';

      // Sustain tail bar
      const tailW = Math.min(x - 36, ev.durMs * pxPerMs);
      if (tailW > 4) {
        g.fillStyle = col + '33';
        g.fillRect(x, y - 2.5, Math.min(playheadX - x, tailW), 5);
      }

      // Middle C ledger line if needed
      if (ev.step === 28) {
        g.strokeStyle = 'rgba(226, 232, 240, 0.6)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - 8, y);
        g.lineTo(x + 8, y);
        g.stroke();
      }

      // Notehead
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, 5.2, 3.8, -0.25, 0, Math.PI * 2);
      g.fill();

      if (ev.acc) {
        g.font = '700 10px system-ui, sans-serif';
        g.fillText(ev.acc, x - 12, y + 3);
      }
    }
  }
}
