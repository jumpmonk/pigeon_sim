export function buildSequencePanel({ items, queueIds, onMoveSlot, onRemoveSlot, onPlaySequence, onClearSequence }) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const queuedRecords = queueIds.map((id) => byId.get(id)).filter(Boolean);

  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:9px;background:rgba(14,116,144,0.16);border:1px solid rgba(56,189,248,0.42);margin-bottom:6px;';

  const topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
  const totalSec = queuedRecords.reduce((s, r) => s + (Number(r.durationSec) || 0), 0);
  const title = document.createElement('div');
  title.style.cssText = 'font-size:12px;font-weight:700;color:#e0f2fe;';
  title.textContent = queuedRecords.length > 0
    ? `Playback Sequence (${queuedRecords.length} slot${queuedRecords.length > 1 ? 's' : ''} • ${totalSec.toFixed(1)}s • drag or ↑↓ to reorder)`
    : 'Playback Sequence (empty — add flights below to build a custom order)';

  const topBtns = document.createElement('div');
  topBtns.style.cssText = 'display:flex;gap:6px;';
  if (queuedRecords.length > 0) {
    const playSeqBtn = document.createElement('button');
    playSeqBtn.className = 'btn';
    playSeqBtn.textContent = '▶ Play Sequence';
    playSeqBtn.style.cssText = 'background:#0284c7;border-color:#38bdf8;color:#fff;font-weight:700;';
    playSeqBtn.onclick = () => onPlaySequence(queuedRecords);

    const clearBtn = document.createElement('button');
    clearBtn.className = 'btn';
    clearBtn.textContent = 'Clear';
    clearBtn.onclick = () => onClearSequence();
    topBtns.append(playSeqBtn, clearBtn);
  }
  topRow.append(title, topBtns);
  box.appendChild(topRow);

  if (queuedRecords.length > 0) {
    const slotList = document.createElement('div');
    slotList.style.cssText = 'display:flex;flex-direction:column;gap:4px;max-height:175px;overflow-y:auto;';
    let dragFrom = -1;

    queuedRecords.forEach((rec, slotIdx) => {
      const slot = document.createElement('div');
      slot.draggable = true;
      slot.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:6px;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);cursor:grab;';
      slot.addEventListener('dragstart', () => { dragFrom = slotIdx; slot.style.opacity = '0.5'; });
      slot.addEventListener('dragend', () => { slot.style.opacity = '1'; dragFrom = -1; });
      slot.addEventListener('dragover', (e) => { e.preventDefault(); slot.style.borderColor = '#38bdf8'; });
      slot.addEventListener('dragleave', () => { slot.style.borderColor = 'rgba(148,163,184,0.28)'; });
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.style.borderColor = 'rgba(148,163,184,0.28)';
        if (dragFrom >= 0 && dragFrom !== slotIdx) onMoveSlot(dragFrom, slotIdx);
      });

      const left = document.createElement('div');
      left.style.cssText = 'display:flex;align-items:center;gap:7px;min-width:0;';
      const badge = document.createElement('span');
      badge.style.cssText = 'font-size:11px;font-weight:800;color:#38bdf8;min-width:22px;';
      badge.textContent = `#${slotIdx + 1}`;
      const nameEl = document.createElement('span');
      nameEl.style.cssText = 'font-size:12px;font-weight:600;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      nameEl.textContent = `${rec.name} (${rec.durationSec}s)`;
      left.append(badge, nameEl);

      const ctrls = document.createElement('div');
      ctrls.style.cssText = 'display:flex;gap:4px;flex-shrink:0;';
      const upBtn = document.createElement('button');
      upBtn.className = 'btn';
      upBtn.textContent = '↑';
      upBtn.disabled = slotIdx === 0;
      upBtn.style.padding = '2px 6px';
      upBtn.onclick = () => onMoveSlot(slotIdx, slotIdx - 1);

      const dnBtn = document.createElement('button');
      dnBtn.className = 'btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = slotIdx === queuedRecords.length - 1;
      dnBtn.style.padding = '2px 6px';
      dnBtn.onclick = () => onMoveSlot(slotIdx, slotIdx + 1);

      const rmBtn = document.createElement('button');
      rmBtn.className = 'btn';
      rmBtn.textContent = '✕';
      rmBtn.title = 'Remove slot from sequence';
      rmBtn.style.padding = '2px 6px';
      rmBtn.onclick = () => onRemoveSlot(slotIdx);

      ctrls.append(upBtn, dnBtn, rmBtn);
      slot.append(left, ctrls);
      slotList.appendChild(slot);
    });
    box.appendChild(slotList);
  }

  return box;
}
