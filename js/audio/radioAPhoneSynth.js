import { GrandPiano } from './grandPiano.js';
import { FORM_BARS } from './monkForm.js';

const BPM = 92;
const BEAT_SEC = 60 / BPM;
const BEAT_MS = BEAT_SEC * 1000;

export class RadioAPhoneSynth {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.panner = ctx.createStereoPanner();
    this.panner.connect(destination);
    this.piano = new GrandPiano(ctx, this.panner);
    this.staff = null;

    this.barIdx = 0;
    this.beatIdx = 0;
    this.lastBeatMs = 0;

    this.melodyMidi = 65;
    this.motifCell = Array.of(0, 3, 2, -2);
    this.motifStep = 0;
    this.bassIdx = 0;

    this.prevPitch = 0;
    this.prevRoll = 0;
    this.lastRightTriggerMs = 0;
    this.lastStirStepMs = 0;
    this.stirStep = 0;

    this.prevCol = 0;
    this.prevColSign = 0;
    this.lastAnticMs = 0;
  }

  setStaff(staffOverlay) {
    this.staff = staffOverlay;
  }

  reset() {
    this.barIdx = 0;
    this.beatIdx = 0;
    this.lastBeatMs = 0;
    this.melodyMidi = 65;
    this.motifStep = 0;
    this.bassIdx = 0;
    this.prevPitch = 0;
    this.prevRoll = 0;
    this.prevCol = 0;
    this.prevColSign = 0;
  }

  nearestScaleMidi(targetMidi, scaleIntervals, minMidi, maxMidi) {
    const clamped = Math.max(minMidi, Math.min(maxMidi, Math.round(targetMidi)));
    const oct = Math.floor(clamped / 12) * 12;
    let best = clamped;
    let bestDist = Infinity;
    for (let o = -12; o <= 12; o += 12) {
      for (let i = 0; i < scaleIntervals.length; i++) {
        const cand = oct + o + scaleIntervals[i];
        if (cand < minMidi || cand > maxMidi) continue;
        const d = Math.abs(cand - clamped);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }
    }
    return best;
  }

  playVoice(midi, time, dur, vel, voice) {
    this.piano.playNote(midi, time, dur, vel);
    this.staff?.pushNote(midi, voice, dur, vel);
  }

  quantizeToSwingPocket(nowMs, ctxTime) {
    if (!this.lastBeatMs) return ctxTime;
    const elapsedMs = nowMs - this.lastBeatMs;
    const swingTargetMs = BEAT_MS * 0.66;
    const distToSwungEighth = swingTargetMs - elapsedMs;
    if (distToSwungEighth > 0 && distToSwungEighth < 68) {
      return ctxTime + distToSwungEighth / 1000;
    }
    return ctxTime;
  }

  playStrideBeat(bar, beatInBar, col, yaw, upright, ctxTime) {
    const absCol = Math.abs(col);
    const yawMag = Math.abs(yaw);
    const weight = 0.48 + Math.min(0.42, absCol * 0.45);
    const isWalking = yawMag > 0.28;

    if (isWalking) {
      const dir = yaw >= 0 ? 1 : -1;
      this.bassIdx = (this.bassIdx + dir + bar.bass.length * 4) % bar.bass.length;
      const walkNote = bar.bass[this.bassIdx];
      this.playVoice(walkNote, ctxTime, BEAT_SEC * 0.88, weight * 1.05, 'bass');
      if (beatInBar === 1 || beatInBar === 3) {
        const shell = col >= 0 ? bar.padHi.slice(0, 2) : bar.padLo.slice(0, 2);
        shell.forEach((m) => this.playVoice(m, ctxTime + 0.01, BEAT_SEC * 0.42, weight * 0.68, 'chord'));
      }
      return;
    }

    if (beatInBar === 0 || beatInBar === 2) {
      const root = bar.bass[0] || 36;
      const fifth = bar.bass[2] || (root + 7);
      const strideLow = beatInBar === 0 ? root : fifth;
      this.playVoice(strideLow, ctxTime, BEAT_SEC * 0.72, weight * 1.12, 'bass');
      if (absCol > 0.35) {
        const tenth = this.nearestScaleMidi(strideLow + 16, bar.scale, 48, 64);
        this.playVoice(tenth, ctxTime + 0.008, BEAT_SEC * 0.55, weight * 0.72, 'bass');
      }
    } else {
      const shell = col >= 0 ? bar.padHi.slice(0, 3) : bar.padLo.slice(0, 3);
      const oct = upright ? 0 : 12;
      shell.forEach((m, idx) => {
        this.playVoice(m + oct, ctxTime + idx * 0.007, BEAT_SEC * 0.36, weight * 0.84, 'chord');
      });
    }
  }

  triggerMelodyStroke(bar, dir, extent, isMicroFeather, upright, playTime) {
    const regMin = upright ? 58 : 70;
    const regMax = upright ? 81 : 93;

    if (isMicroFeather) {
      const target = this.nearestScaleMidi(this.melodyMidi, bar.scale, regMin, regMax);
      const grace = Math.max(regMin, Math.min(regMax, target - dir));
      const vel = Math.min(0.95, 0.58 + extent * 0.55);
      this.playVoice(grace, playTime, 0.055, vel * 0.76, 'melody');
      this.playVoice(target, playTime + 0.046, BEAT_SEC * 0.75, vel, 'melody');
      return;
    }

    const cellStep = this.motifCell[this.motifStep % this.motifCell.length];
    this.motifStep++;
    const stepMag = extent >= 0.65 ? Math.max(4, Math.abs(cellStep) + 3) : Math.max(2, Math.abs(cellStep));
    const rawNext = this.melodyMidi + dir * stepMag;
    this.melodyMidi = this.nearestScaleMidi(rawNext, bar.scale, regMin, regMax);

    const dur = BEAT_SEC * (0.65 + extent * 1.15);
    const vel = Math.min(0.98, 0.62 + extent * 0.36);

    if (extent >= 0.76) {
      const lowerOct = Math.max(46, this.melodyMidi - 12);
      const flatSecond = this.melodyMidi - 1;
      this.playVoice(lowerOct, playTime, dur, vel * 0.88, 'melody');
      this.playVoice(flatSecond, playTime + 0.006, BEAT_SEC * 0.32, vel * 0.78, 'melody');
      this.playVoice(this.melodyMidi, playTime + 0.008, dur, vel, 'melody');
    } else if (extent >= 0.36) {
      const sixthBelow = this.nearestScaleMidi(this.melodyMidi - 9, bar.scale, regMin - 12, regMax);
      this.playVoice(sixthBelow, playTime, dur * 0.92, vel * 0.82, 'melody');
      this.playVoice(this.melodyMidi, playTime + 0.005, dur, vel, 'melody');
    } else {
      this.playVoice(this.melodyMidi, playTime, dur, vel, 'melody');
    }
  }

  update(heli, sticks) {
    const now = performance.now();
    const ctxTime = this.ctx.currentTime;
    const upright = heli.upright !== false;

    this.panner.pan.setTargetAtTime(Math.max(-0.62, Math.min(0.62, sticks.roll * 0.50)), ctxTime, 0.05);

    const col = sticks.col;
    const colMag = Math.abs(col);
    const colDelta = col - this.prevCol;
    const colSign = colMag > 0.14 ? Math.sign(col) : 0;

    if (colSign !== 0 && this.prevColSign !== 0 && colSign !== this.prevColSign) {
      this.barIdx = (this.barIdx + 1) % FORM_BARS.length;
    }
    if (colSign !== 0) this.prevColSign = colSign;

    const bar = FORM_BARS[this.barIdx];
    this.staff?.setHarmony(bar.name, this.barIdx + 1, upright);

    if (!heli.grounded && !heli.crashed) {
      if (this.lastBeatMs === 0 || now - this.lastBeatMs >= BEAT_MS) {
        this.lastBeatMs = now;
        this.playStrideBeat(bar, this.beatIdx, col, sticks.yaw, upright, ctxTime);
        this.beatIdx = (this.beatIdx + 1) % 4;
        if (this.beatIdx === 0 && colMag <= 0.14) {
          this.barIdx = (this.barIdx + 1) % FORM_BARS.length;
        }
      }

      if (Math.abs(colDelta) > 0.28 && colMag > 0.22 && now - this.lastAnticMs > BEAT_MS * 0.85) {
        this.lastAnticMs = now;
        const swingTime = this.quantizeToSwingPocket(now, ctxTime);
        const voicing = col >= 0 ? bar.padHi : bar.padLo;
        const oct = upright ? 0 : 12;
        voicing.forEach((m, idx) => {
          this.playVoice(m + oct, swingTime + idx * 0.008, BEAT_SEC * 0.55, 0.64 + colMag * 0.26, 'chord');
        });
      }
    } else {
      this.lastBeatMs = 0;
    }
    this.prevCol = col;

    const pitch = sticks.pitch;
    const roll = sticks.roll;
    const pMag = Math.abs(pitch);
    const rMag = Math.abs(roll);
    const cycMag = Math.hypot(pMag, rMag);
    const isDualStir = pMag > 0.24 && rMag > 0.24 && (Math.min(pMag, rMag) / Math.max(pMag, rMag)) > 0.52;

    if (isDualStir) {
      const swungEighthMs = BEAT_MS * 0.5;
      if (now - this.lastStirStepMs >= swungEighthMs) {
        this.lastStirStepMs = now;
        const pool = col >= 0 ? bar.padHi : bar.padLo;
        const octShift = upright ? 0 : 12;
        const note = pool[this.stirStep % pool.length] + octShift;
        const isOffbeat = this.stirStep % 2 === 1;
        this.stirStep++;
        const swingDelay = isOffbeat ? BEAT_SEC * 0.16 : 0;
        this.playVoice(note, ctxTime + swingDelay, BEAT_SEC * 0.45, 0.62 + cycMag * 0.25, 'melody');
      }
    } else {
      const prevMag = Math.hypot(this.prevPitch, this.prevRoll);
      const dCyc = Math.hypot(pitch - this.prevPitch, roll - this.prevRoll);

      const isOnset = prevMag <= 0.09 && cycMag > 0.09;
      const isReversal = cycMag > 0.16 && (Math.sign(pitch) !== Math.sign(this.prevPitch) || Math.sign(roll) !== Math.sign(this.prevRoll)) && dCyc > 0.18;

      if ((isOnset || isReversal) && now - this.lastRightTriggerMs > 95) {
        this.lastRightTriggerMs = now;
        const primaryPitch = pMag >= rMag;
        const dir = primaryPitch ? (pitch <= 0 ? 1 : -1) : (roll >= 0 ? 1 : -1);
        const extent = Math.min(1, Math.max(pMag, rMag));
        const isMicro = extent <= 0.25;
        const playTime = this.quantizeToSwingPocket(now, ctxTime);
        this.triggerMelodyStroke(bar, dir, extent, isMicro, upright, playTime);
      }
    }

    this.prevPitch = pitch;
    this.prevRoll = roll;
  }
}
