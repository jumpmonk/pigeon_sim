export class BufferTrackPlayer {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.dest = destination;
    this.buffers = new Map();
    this.loading = new Set();
    this.activeKey = '';
    this.source = null;
    this.isPlaying = false;
    this.pauseOffset = 0;
    this.playStartTime = 0;
    this.playbackRate = 1.0;
  }

  async ensureBuffer(key, url) {
    if (!this.ctx || !key || !url || this.buffers.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      this.buffers.set(key, buf);
    } catch (_) {
    } finally {
      this.loading.delete(key);
    }
  }

  async loadFile(key, file) {
    this.stop(false);
    this.buffers.delete(key);
    try {
      const buf = await this.ctx.decodeAudioData(await file.arrayBuffer());
      this.buffers.set(key, buf);
    } catch (_) {}
  }

  play(key) {
    const buf = this.buffers.get(key);
    if (!buf || (this.isPlaying && this.activeKey === key)) return;
    this.stop(this.activeKey === key);
    this.activeKey = key;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = this.playbackRate;
    src.connect(this.dest);

    const offset = buf.duration > 0 ? (this.pauseOffset % buf.duration) : 0;
    this.playStartTime = this.ctx.currentTime - offset;
    src.start(0, offset);

    this.source = src;
    this.isPlaying = true;
  }

  stop(preserveOffset = true) {
    if (this.source) {
      if (preserveOffset && this.isPlaying) {
        const buf = this.buffers.get(this.activeKey);
        const elapsed = Math.max(0, (this.ctx.currentTime - this.playStartTime) * this.playbackRate);
        this.pauseOffset = buf && buf.duration > 0 ? (elapsed % buf.duration) : 0;
      } else if (!preserveOffset) {
        this.pauseOffset = 0;
      }
      try {
        this.source.stop();
        this.source.disconnect();
      } catch (_) {}
      this.source = null;
    }
    this.isPlaying = false;
  }

  setPlaybackRate(rate) {
    const r = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    if (Math.abs(this.playbackRate - r) <= 0.003) return;
    if (this.isPlaying) {
      const buf = this.buffers.get(this.activeKey);
      const elapsed = Math.max(0, (this.ctx.currentTime - this.playStartTime) * this.playbackRate);
      this.pauseOffset = buf && buf.duration > 0 ? (elapsed % buf.duration) : 0;
      this.playStartTime = this.ctx.currentTime - this.pauseOffset / r;
    }
    this.playbackRate = r;
    if (this.source) {
      this.source.playbackRate.setTargetAtTime(r, this.ctx.currentTime, 0.02);
    }
  }
}
