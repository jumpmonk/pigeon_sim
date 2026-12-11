export class FftAnalyzer {
  constructor(ctx) {
    this.ctx = ctx;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 8192;
    this.analyser.smoothingTimeConstant = 0.78;
    this.freqData = new Float32Array(this.analyser.frequencyBinCount);

    // Smoothed 12-note chroma energy (0 = C, 1 = Db, ..., 11 = B)
    this.chroma = new Float32Array(12);
    this.activePitchClasses = Array.of(0, 4, 7, 10); // Default C7 fallback
    this.rootPc = 0;
    this.rmsEnergy = 0;
  }

  connectSource(node) {
    node.connect(this.analyser);
  }

  update() {
    this.analyser.getFloatFrequencyData(this.freqData);
    const sampleRate = this.ctx.sampleRate;
    const binHz = sampleRate / this.analyser.fftSize;

    const frameChroma = new Float32Array(12);
    let totalLinear = 0;

    // Scan musical fundamentals & lower harmonics: C2 (~65 Hz) to C7 (~2093 Hz)
    const minBin = Math.max(1, Math.floor(65 / binHz));
    const maxBin = Math.min(this.freqData.length - 1, Math.ceil(2100 / binHz));

    for (let i = minBin; i <= maxBin; i++) {
      const db = this.freqData[i];
      if (db < -85) continue;

      // Convert dB to perceptual linear energy
      const mag = Math.pow(10, (db + 85) / 35);
      const hz = i * binHz;
      const midi = 69 + 12 * Math.log2(hz / 440);
      const pc = ((Math.round(midi) % 12) + 12) % 12;

      // Weight mid-bass & midrange (110 Hz - 880 Hz) slightly higher for chord clarity
      const weight = (hz >= 110 && hz <= 880) ? 1.35 : 0.85;
      frameChroma[pc] += mag * weight;
      totalLinear += mag;
    }

    // Normalize & temporally smooth chroma profile
    let maxVal = 0.0001;
    for (let p = 0; p < 12; p++) {
      this.chroma[p] = this.chroma[p] * 0.72 + frameChroma[p] * 0.28;
      if (this.chroma[p] > maxVal) maxVal = this.chroma[p];
    }

    const ranked = Array.from({ length: 12 }, (_, pc) => ({ pc, val: this.chroma[pc] / maxVal }))
      .sort((a, b) => b.val - a.val);

    // Keep top 5 strongest pitch classes for harmonic magnet
    this.activePitchClasses = ranked.slice(0, 5).map((item) => item.pc);
    this.rootPc = ranked[0].pc;
    this.rmsEnergy = Math.min(1, totalLinear / 450);

    return {
      chroma: this.chroma,
      activePitchClasses: this.activePitchClasses,
      rootPc: this.rootPc,
      energy: this.rmsEnergy
    };
  }
}
