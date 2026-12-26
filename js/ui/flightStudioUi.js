import { FlightLibrary } from '../input/flightLibrary.js';
import { FlightReplay } from '../input/flightReplay.js';
import { analyzeFlightMotifs } from '../music/motifAnalyzer.js';

export class FlightStudioUi {
  constructor({ recorder, heli, cfg, onResetFlight, onSelectModel }) {
    this.recorder = recorder;
    this.heli = heli;
    this.cfg = cfg;
    this.onResetFlight = onResetFlight;
    this.onSelectModel = onSelectModel;

    this.library = new FlightLibrary();
    this.replay = new FlightReplay();
    this.pendingPayload = null;
    this.isScrubbing = false;

    this.bindElements();
    this.bindEvents();
  }

  bindElements() {
    this.recBtn = document.getElementById('recToggleBtn');
    if (this.recBtn) this.recBtn.style.cssText += 'width:94px;text-align:center;font-variant-numeric:tabular-nums;';
    this.libBtn = document.getElementById('flightLibBtn');
    this.saveModal = document.getElementById('flightSaveModal');
    this.saveSummary = document.getElementById('flightSaveSummary');
    this.nameInput = document.getElementById('flightNameInput');
    this.discardBtn = document.getElementById('flightDiscardBtn');
    this.exportBtn = document.getElementById('flightExportBtn');
    this.saveBtn = document.getElementById('flightSaveBtn');
    this.savePlayBtn = document.getElementById('flightSavePlayBtn');
    this.libModal = document.getElementById('flightLibraryModal');
    this.libList = document.getElementById('flightLibraryList');
    this.libCloseBtn = document.getElementById('flightLibCloseBtn');
    this.importBtn = document.getElementById('flightImportBtn');
    this.importInput = document.getElementById('flightImportInput');
    this.transport = document.getElementById('replayTransport');
    this.titleLabel = document.getElementById('replayTitleLabel');
    this.playPauseBtn = document.getElementById('replayPlayPauseBtn');
    this.stopBtn = document.getElementById('replayStopBtn');
    this.speedSel = document.getElementById('replaySpeedSel');
    this.scrub = document.getElementById('replayScrub');
    this.timeLabel = document.getElementById('replayTimeLabel');
  }

  bindEvents() {
    this.recorder.onStopPayload = (payload) => this.openSaveDialog(payload);

    this.recBtn?.addEventListener('click', () => {
      if (this.replay.active) { this.replay.stop(); this.syncUi(); }
      this.recorder.toggle(this.heli, this.cfg);
      this.syncUi();
    });

    this.libBtn?.addEventListener('click', () => this.openLibrary());
    this.libCloseBtn?.addEventListener('click', () => { if (this.libModal) this.libModal.style.display = 'none'; });

    this.discardBtn?.addEventListener('click', () => {
      this.pendingPayload = null;
      if (this.saveModal) this.saveModal.style.display = 'none';
      this.heli.statusMsg = 'Recording discarded';
    });

    this.exportBtn?.addEventListener('click', () => {
      if (this.pendingPayload) this.recorder.downloadPayload(this.pendingPayload, this.heli, this.nameInput?.value || '');
    });

    this.saveBtn?.addEventListener('click', async () => {
      if (!this.pendingPayload) return;
      const saved = await this.library.saveRecording(this.nameInput?.value, this.pendingPayload);
      this.pendingPayload = null;
      if (this.saveModal) this.saveModal.style.display = 'none';
      this.heli.statusMsg = 'Saved "' + saved.name + '" to Flights library';
    });

    this.savePlayBtn?.addEventListener('click', async () => {
      if (!this.pendingPayload) return;
      const saved = await this.library.saveRecording(this.nameInput?.value, this.pendingPayload);
      this.pendingPayload = null;
      if (this.saveModal) this.saveModal.style.display = 'none';
      this.startReplayRecord(saved);
    });

    this.importBtn?.addEventListener('click', () => this.importInput?.click());
    this.importInput?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        await this.library.saveRecording(f.name.replace(/\.json$/i, ''), parsed);
        await this.openLibrary();
      } catch (err) {
        this.heli.statusMsg = 'Import failed: ' + err.message;
      } finally {
        this.importInput.value = '';
      }
    });

    this.playPauseBtn?.addEventListener('click', () => { this.replay.togglePause(); this.syncUi(); });
    this.speedSel?.addEventListener('change', () => { this.replay.speed = Number(this.speedSel.value) || 1.0; });
    this.stopBtn?.addEventListener('click', () => { this.replay.stop(); this.syncUi(); this.onResetFlight?.(); });
    this.scrub?.addEventListener('pointerdown', () => { this.isScrubbing = true; });
    this.scrub?.addEventListener('input', () => {
      if (!this.replay.active) return;
      this.replay.paused = true;
      this.replay.seekFraction(Number(this.scrub.value) / 1000, this.heli);
      this.syncUi();
    });
    this.scrub?.addEventListener('change', () => { this.isScrubbing = false; });
  }

  openSaveDialog(payload) {
    this.syncUi();
    this.pendingPayload = payload;
    const dur = payload.frames[payload.frames.length - 1]?.t || 0;
    const modelLabel = (payload.meta?.model || this.cfg.heliModel || 'pro700').toUpperCase();
    const stamp = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    if (this.saveSummary) this.saveSummary.textContent = dur.toFixed(1) + 's • ' + payload.frames.length + ' steps @ 240 Hz • ' + modelLabel;
    if (this.nameInput) {
      this.nameInput.value = modelLabel + ' Flight (' + stamp + ')';
      setTimeout(() => { this.nameInput.focus(); this.nameInput.select(); }, 30);
    }
    if (this.saveModal) this.saveModal.style.display = 'flex';
  }

  startReplayRecord(rec) {
    if (this.recorder.active) this.recorder.stop(this.heli);
    if (rec.model && rec.model !== this.cfg.heliModel) this.onSelectModel?.(rec.model);
    const count = this.replay.loadPayload(rec.payload, rec.name);
    this.replay.speed = Number(this.speedSel?.value) || 1.0;
    this.heli.statusMsg = 'Replaying "' + rec.name + '" (' + count + ' steps)';
    this.syncUi();
  }

  async openLibrary() {
    if (!this.libModal || !this.libList) return;
    this.libModal.style.display = 'flex';
    this.libList.textContent = 'Loading saved flights...';
    const items = await this.library.listRecordings();
    if (items.length === 0) {
      this.libList.textContent = 'No saved flights yet. Click Rec [L] to record a flight!';
      return;
    }
    this.libList.innerHTML = '';
    for (const item of items) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:8px;background:#1e293b;border:1px solid rgba(148,163,184,0.22);';
      const info = document.createElement('div');
      const dtStr = new Date(item.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '700';
      titleEl.textContent = item.name;
      const subEl = document.createElement('div');
      subEl.style.cssText = 'font-size:11px;color:#94a3b8;';
      subEl.textContent = item.durationSec + 's • ' + item.model.toUpperCase() + ' • ' + dtStr;
      info.append(titleEl, subEl);

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';
      const playBtn = document.createElement('button');
      playBtn.className = 'btn';
      playBtn.textContent = 'Play';
      playBtn.style.cssText = 'background:#0284c7;border-color:#38bdf8;color:#fff;';
      playBtn.onclick = () => { this.libModal.style.display = 'none'; this.startReplayRecord(item); };

      const analyzeBtn = document.createElement('button');
      analyzeBtn.className = 'btn';
      analyzeBtn.textContent = 'Analyze';
      analyzeBtn.onclick = () => this.showAnalysis(item);

      const expBtn = document.createElement('button');
      expBtn.className = 'btn';
      expBtn.textContent = 'JSON';
      expBtn.onclick = () => this.recorder.downloadPayload(item.payload, this.heli, item.name);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn';
      delBtn.textContent = '✕';
      delBtn.title = 'Delete recording';
      delBtn.onclick = async () => { await this.library.deleteRecording(item.id); await this.openLibrary(); };

      actions.append(playBtn, analyzeBtn, expBtn, delBtn);
      row.append(info, actions);
      this.libList.appendChild(row);
    }
  }

  showAnalysis(item, axisFilter = 'All') {
    if (!this.libList) return;
    const res = analyzeFlightMotifs(item.payload);
    const s = res.summary;
    this.libList.innerHTML = '';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;';
    const title = document.createElement('div');
    title.style.fontWeight = '700';
    title.textContent = 'Stroke & Collective Audit: ' + item.name;

    const filterRow = document.createElement('div');
    filterRow.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;';
    for (const ax of ['All', 'Pitch', 'Roll', 'Yaw', 'Col']) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = ax;
      if (axisFilter === ax) b.style.cssText = 'background:#0284c7;border-color:#38bdf8;color:#fff;';
      b.onclick = () => this.showAnalysis(item, ax);
      filterRow.appendChild(b);
    }

    const backBtn = document.createElement('button');
    backBtn.className = 'btn';
    backBtn.textContent = '← Back';
    backBtn.onclick = () => this.openLibrary();
    topBar.append(title, filterRow, backBtn);

    const stats = document.createElement('div');
    stats.style.cssText = 'padding:10px 12px;border-radius:8px;background:#1e293b;border:1px solid rgba(56,189,248,0.3);font-size:12px;line-height:1.55;margin-bottom:8px;';
    stats.textContent =
      s.durationSec + 's • ' + s.totalStrokes + ' discrete strokes (avg ' + s.avgDurMs + ' ms) | ' +
      'Throw Scale: ' + s.microPct + '% Micro (5–25%), ' + s.mediumPct + '% Med (25–65%), ' + s.fullPct + '% Full (65–100%) | ' +
      'Follow-Through / Feathered: ' + s.smoothStrokePct + '%  (Click any stroke below to jump & inspect)';

    this.libList.append(topBar, stats);

    const visible = axisFilter === 'All' ? res.strokes : res.strokes.filter((x) => x.axis === axisFilter);
    for (const st of visible) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:7px;background:#0f172a;border:1px solid rgba(148,163,184,0.2);font-size:12px;cursor:pointer;';
      row.title = 'Click to jump replay to ' + st.t0.toFixed(2) + 's';
      row.onclick = () => {
        if (this.libModal) this.libModal.style.display = 'none';
        this.startReplayRecord(item);
        this.replay.paused = true;
        this.replay.seekFraction(st.frac, this.heli);
        this.syncUi();
      };

      const left = document.createElement('div');
      const ratePart = st.axis === 'Col' ? '' : ' • ' + st.peakRateDeg + '°/s';
      left.textContent =
        st.t0.toFixed(2) + 's (' + st.durMs + 'ms)  •  ' +
        st.axis + ' ' + st.dir + ' ' + st.extentPct + '%' + ratePart + '  [' + st.envelope + ']';

      const right = document.createElement('div');
      right.style.cssText = 'color:#94a3b8;font-size:11px;text-align:right;white-space:nowrap;';
      right.textContent = st.colCoupling;

      row.append(left, right);
      this.libList.appendChild(row);
    }
  }

  onReset() {
    if (this.replay.active) { this.replay.stop(); this.syncUi(); }
  }

  syncUi() {
    if (this.recBtn) {
      if (this.recorder.active) {
        this.recBtn.textContent = '● REC ' + this.recorder.elapsed.toFixed(1) + 's';
        this.recBtn.style.background = '#b91c1c';
        this.recBtn.style.borderColor = '#f87171';
        this.recBtn.style.color = '#fff';
      } else {
        this.recBtn.textContent = 'Rec [L]';
        this.recBtn.style.background = '';
        this.recBtn.style.borderColor = '';
        this.recBtn.style.color = '';
      }
    }
    if (this.transport) this.transport.style.display = this.replay.active ? 'flex' : 'none';
    if (this.playPauseBtn) this.playPauseBtn.textContent = this.replay.paused ? 'Play' : 'Pause';
    if (this.titleLabel) this.titleLabel.textContent = this.replay.title || 'Replay';
    if (this.replay.active && this.scrub && this.timeLabel) {
      const prog = this.replay.getProgress();
      if (!this.isScrubbing) this.scrub.value = String(Math.round(prog.frac * 1000));
      this.timeLabel.textContent = prog.currentSec.toFixed(1) + 's / ' + prog.totalSec.toFixed(1) + 's';
    }
  }
}
