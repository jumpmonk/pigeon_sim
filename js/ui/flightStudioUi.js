import { buildSequencePanel } from './flightSequencePanel.js';
import { FlightLibrary } from '../input/flightLibrary.js';
import { FlightReplay } from '../input/flightReplay.js';
import { renderFlightTab, renderAutosTab, formatModelName } from './autoPanel.js';

export class FlightStudioUi {
  constructor({ recorder, heli, cfg, onResetFlight, onSelectModel, onSelectCanopy, onSelectSite, onRestoreEnvState, onStartReplay }) {
    this.recorder = recorder;
    this.heli = heli;
    this.cfg = cfg;
    this.onResetFlight = onResetFlight;
    this.onSelectModel = onSelectModel;
    this.onSelectCanopy = onSelectCanopy;
    this.onSelectSite = onSelectSite;
    this.onRestoreEnvState = onRestoreEnvState;
    this.onStartReplay = onStartReplay;

    this.library = new FlightLibrary();
    this.replay = new FlightReplay();
    this.pendingPayload = null;
    this.activeRecord = null;
    this.lastAnalysisTab = 'Flight';
    this.isScrubbing = false;
    this.queueIds = [];
    this.activePlaylist = [];
    this.playlistIndex = -1;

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
    if (this.transport && this.stopBtn && !document.getElementById('replayNextBtn')) {
      this.nextBtn = document.createElement('button');
      this.nextBtn.id = 'replayNextBtn';
      this.nextBtn.className = 'btn';
      this.nextBtn.textContent = 'Next ⏭';
      this.nextBtn.style.display = 'none';
      this.stopBtn.insertAdjacentElement('afterend', this.nextBtn);
    }
    this.analyzeBtn = document.getElementById('replayAnalyzeBtn');
    this.speedSel = document.getElementById('replaySpeedSel');
    this.scrub = document.getElementById('replayScrub');
    this.timeLabel = document.getElementById('replayTimeLabel');
  }

  bindEvents() {
    this.recorder.onStopPayload = (payload) => this.openSaveDialog(payload);

    this.recBtn?.addEventListener('click', () => {
      if (this.replay.active) { this.replay.stop(); this.syncUi(); this.onResetFlight?.(); }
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
      this.heli.statusMsg = 'Saved "' + saved.name + '"';
      if (this.libModal) this.libModal.style.display = 'flex';
      this.showAnalysis(saved, 'Flight');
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
    this.stopBtn?.addEventListener('click', () => { this.activePlaylist = []; this.playlistIndex = -1; this.replay.stop(); this.syncUi(); this.onResetFlight?.(); });
    this.nextBtn?.addEventListener('click', () => this.advancePlaylist());
    this.analyzeBtn?.addEventListener('click', async () => {
      const targetRec = this.activeRecord || (this.replay.active ? { name: this.replay.title || 'Replay', model: this.replay.meta?.model || this.cfg.heliModel, payload: { meta: this.replay.meta, frames: this.replay.frames } } : null);
      if (!targetRec) return;
      this.activeRecord = targetRec;
      this.replay.paused = true;
      this.syncUi();
      if (typeof this.library.loadPayload === 'function') await this.library.loadPayload(targetRec);
      if (this.libModal) this.libModal.style.display = 'flex';
      this.showAnalysis(targetRec, this.lastAnalysisTab || 'Flight');
    });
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
    const modelLabel = formatModelName(payload.meta?.model || this.cfg.heliModel || 'pro700');
    const stamp = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    if (this.saveSummary) this.saveSummary.textContent = dur.toFixed(1) + 's • ' + payload.frames.length + ' steps @ 240 Hz • ' + modelLabel;
    if (this.nameInput) {
      this.nameInput.value = modelLabel + ' Flight (' + stamp + ')';
      setTimeout(() => { this.nameInput.focus(); this.nameInput.select(); }, 30);
    }
    if (this.saveModal) this.saveModal.style.display = 'flex';
  }

  startPlaylist(records) {
    if (!Array.isArray(records) || records.length === 0) return;
    this.activePlaylist = records;
    this.playlistIndex = 0;
    if (this.libModal) this.libModal.style.display = 'none';
    this.startReplayRecord(this.activePlaylist[0], 'Flight', null, true);
  }

  advancePlaylist() {
    if (!this.activePlaylist.length) return false;
    const nextIdx = this.playlistIndex + 1;
    if (nextIdx >= this.activePlaylist.length) {
      this.activePlaylist = [];
      this.playlistIndex = -1;
      this.heli.statusMsg = 'Sequence complete ✓';
      this.syncUi();
      return false;
    }
    this.playlistIndex = nextIdx;
    this.startReplayRecord(this.activePlaylist[nextIdx], 'Flight', null, true);
    return true;
  }

  moveQueueSlot(fromIdx, toIdx) {
    if (fromIdx < 0 || fromIdx >= this.queueIds.length || toIdx < 0 || toIdx >= this.queueIds.length || fromIdx === toIdx) return;
    const [moved] = this.queueIds.splice(fromIdx, 1);
    this.queueIds.splice(toIdx, 0, moved);
    this.openLibrary();
  }

  insertIntoQueue(id, spotIndex) {
    const idx = Math.max(0, Math.min(this.queueIds.length, Number(spotIndex) || 0));
    this.queueIds.splice(idx, 0, id);
    this.openLibrary();
  }

  removeQueueSlot(slotIndex) {
    if (slotIndex >= 0 && slotIndex < this.queueIds.length) {
      this.queueIds.splice(slotIndex, 1);
      this.openLibrary();
    }
  }

  startReplayRecord(rec, sourceTab = 'Flight', range = null, keepPlaylist = false) {
    if (!keepPlaylist) {
      this.activePlaylist = [];
      this.playlistIndex = -1;
    }
    this.activeRecord = rec;
    this.lastAnalysisTab = sourceTab;
    if (this.recorder.active) this.recorder.stop(this.heli);
    const targetSite = rec.payload?.meta?.site || rec.site;
    const targetModel = rec.payload?.meta?.model || rec.model;
    const targetCanopy = rec.payload?.meta?.canopy;
    if (targetSite && targetSite !== this.cfg.region) this.onSelectSite?.(targetSite);
    if (targetCanopy && targetCanopy !== this.cfg.canopyStyle) this.onSelectCanopy?.(targetCanopy);
    if (targetModel && targetModel !== this.cfg.heliModel) this.onSelectModel?.(targetModel);
    if (rec.payload?.meta) this.onRestoreEnvState?.(rec.payload.meta);
    this.onStartReplay?.();
    const count = this.replay.loadPayload(rec.payload, range ? rec.name + " - " + range.label : rec.name, range);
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
    const validSet = new Set(items.map((x) => x.id));
    this.queueIds = this.queueIds.filter((id) => validSet.has(id));

    this.libList.appendChild(buildSequencePanel({
      items,
      queueIds: this.queueIds,
      onMoveSlot: (from, to) => this.moveQueueSlot(from, to),
      onRemoveSlot: (idx) => this.removeQueueSlot(idx),
      onPlaySequence: (recs) => this.startPlaylist(recs),
      onClearSequence: () => { this.queueIds = []; this.openLibrary(); }
    }));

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
      const siteTag = item.payload?.meta?.site || item.site || '';
      subEl.textContent = item.durationSec + 's • ' + formatModelName(item.model) + (siteTag ? ' • ' + siteTag : '') + ' • ' + dtStr;
      info.append(titleEl, subEl);

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';
      const addBtn = document.createElement('button');
      addBtn.className = 'btn';
      addBtn.textContent = '+ Add';
      addBtn.title = 'Append to end of playback sequence';
      addBtn.style.cssText = 'background:#0f766e;border-color:#2dd4bf;color:#fff;font-weight:700;';
      addBtn.onclick = () => this.insertIntoQueue(item.id, this.queueIds.length);

      const spotSel = document.createElement('select');
      spotSel.className = 'btn';
      spotSel.title = 'Insert at specific sequence position';
      spotSel.style.cssText = 'background:#0f172a;color:#cbd5e1;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:4px 5px;font-size:11px;cursor:pointer;';
      const ph = document.createElement('option');
      ph.value = '';
      ph.textContent = 'Insert…';
      spotSel.appendChild(ph);
      for (let s = 0; s <= this.queueIds.length; s++) {
        const opt = document.createElement('option');
        opt.value = String(s);
        opt.textContent = s === 0 ? 'At #1 (Top)' : `At #${s + 1}`;
        spotSel.appendChild(opt);
      }
      spotSel.onchange = () => { if (spotSel.value !== '') this.insertIntoQueue(item.id, Number(spotSel.value)); };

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

      actions.append(addBtn, spotSel, playBtn, analyzeBtn, expBtn, delBtn);
      row.append(info, actions);
      this.libList.appendChild(row);
    }
  }

  showAnalysis(item, activeTab = 'Flight') {
    if (!this.libList) return;
    this.activeRecord = item;
    this.lastAnalysisTab = activeTab;
    this.libList.innerHTML = '';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;';
    const title = document.createElement('div');
    title.style.fontWeight = '700';
    title.textContent = 'Analyze: ' + item.name;

    const filterRow = document.createElement('div');
    filterRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    for (const tab of ['Flight', 'Autos']) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = tab;
      if (activeTab === tab) b.style.cssText = 'background:#0284c7;border-color:#38bdf8;color:#fff;';
      b.onclick = () => this.showAnalysis(item, tab);
      filterRow.appendChild(b);
    }

    const backBtn = document.createElement('button');
    backBtn.className = 'btn';
    backBtn.textContent = '← Saved Flights';
    backBtn.onclick = () => this.openLibrary();
    topBar.append(title, filterRow, backBtn);

    this.libList.append(topBar);

    const onJump3D = (frac, paused, seg = null) => {
      if (this.libModal) this.libModal.style.display = 'none';
      this.startReplayRecord(item, activeTab, seg && seg.index ? { startIdx: seg.startIdx, endIdx: seg.endIdx, label: "Auto #" + seg.index } : null);
      this.replay.paused = paused;
      this.replay.seekFraction(frac, this.heli);
      this.syncUi();
    };

    if (activeTab === 'Autos') {
      renderAutosTab(this.libList, item, onJump3D);
    } else {
      renderFlightTab(this.libList, item, onJump3D);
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
    const inSeq = this.activePlaylist.length > 0 && this.playlistIndex >= 0;
    if (this.nextBtn) this.nextBtn.style.display = (this.replay.active && inSeq && this.playlistIndex + 1 < this.activePlaylist.length) ? 'inline-block' : 'none';
    if (this.titleLabel) {
      const seqTag = inSeq ? `[${this.playlistIndex + 1}/${this.activePlaylist.length}] ` : '';
      this.titleLabel.textContent = seqTag + (this.replay.title || 'Replay');
    }
    if (this.replay.active && this.replay.paused && inSeq && this.replay.cursor >= this.replay.rangeEnd && !this.isScrubbing) {
      this.advancePlaylist();
    }
    if (this.replay.active && this.scrub && this.timeLabel) {
      const prog = this.replay.getProgress();
      if (!this.isScrubbing) this.scrub.value = String(Math.round(prog.frac * 1000));
      this.timeLabel.textContent = prog.currentSec.toFixed(1) + 's / ' + prog.totalSec.toFixed(1) + 's';
    }
  }
}
