import { saveConfig } from '../core/config.js';
import {
  ensureRadioProfiles,
  getActiveRadioProfile,
  hasUnsavedRadioChanges,
  updateActiveRadioProfile,
  applyRadioProfile,
  saveNewRadioProfile,
  renameRadioProfile,
  deleteRadioProfile
} from '../core/radioProfiles.js';

export function buildRadioProfileCard(panel) {
  const profiles = ensureRadioProfiles(panel.cfg);
  const active = getActiveRadioProfile(panel.cfg);
  const dirty = hasUnsavedRadioChanges(panel.cfg);

  const card = document.createElement('div');
  card.className = 'radio-card';

  const head = document.createElement('div');
  head.className = 'radio-card-head';
  const title = document.createElement('div');
  title.className = 'radio-card-title';
  title.textContent = 'Saved Radio Setups';

  const badge = document.createElement('span');
  badge.className = `status-pill ${dirty ? 'on' : 'ok'}`;
  badge.textContent = dirty ? 'Unsaved Changes' : 'Saved ✓';
  panel.profileDirtyPill = badge;
  head.append(title, badge);

  const selRow = document.createElement('div');
  selRow.style.cssText = 'display:flex;gap:5px;align-items:center;';

  const sel = document.createElement('select');
  sel.style.flex = '1';
  profiles.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    sel.appendChild(opt);
  });
  sel.value = active.id;

  const nameInp = document.createElement('input');
  nameInp.type = 'text';
  nameInp.placeholder = 'Setup name (e.g. Pocket USB)';
  nameInp.value = active.name;
  nameInp.style.cssText = 'flex:1;min-width:0;padding:4px 7px;border-radius:5px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.72rem;';

  sel.addEventListener('change', () => {
    const picked = applyRadioProfile(panel.cfg, sel.value);
    if (picked) {
      saveConfig(panel.cfg);
      panel.onChange(panel.cfg);
      panel.render();
    }
  });

  const renameBtn = document.createElement('button');
  renameBtn.type = 'button';
  renameBtn.className = 'btn-mini';
  renameBtn.textContent = 'Rename';
  renameBtn.addEventListener('click', () => {
    if (renameRadioProfile(panel.cfg, active.id, nameInp.value)) {
      saveConfig(panel.cfg);
      panel.render();
    }
  });

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'btn-mini';
  delBtn.textContent = 'Delete';
  delBtn.disabled = profiles.length <= 1;
  delBtn.addEventListener('click', () => {
    if (deleteRadioProfile(panel.cfg, active.id)) {
      saveConfig(panel.cfg);
      panel.onChange(panel.cfg);
      panel.render();
    }
  });

  selRow.append(sel, renameBtn, delBtn);

  const saveRow = document.createElement('div');
  saveRow.style.cssText = 'display:flex;gap:5px;align-items:center;';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = `btn-mini ${dirty ? 'active-warn' : 'active-ok'}`;
  saveBtn.textContent = 'Save';
  panel.profileSaveBtn = saveBtn;
  saveBtn.addEventListener('click', () => {
    const typed = nameInp.value.trim();
    if (typed) renameRadioProfile(panel.cfg, active.id, typed);
    updateActiveRadioProfile(panel.cfg);
    saveConfig(panel.cfg);
    panel.render();
  });

  const saveNewBtn = document.createElement('button');
  saveNewBtn.type = 'button';
  saveNewBtn.className = 'btn-mini active-ok';
  saveNewBtn.textContent = 'Save As New';
  saveNewBtn.addEventListener('click', () => {
    const typed = nameInp.value.trim();
    const newName = (!typed || typed.toLowerCase() === active.name.toLowerCase())
      ? `${active.name} (${profiles.length + 1})`
      : typed;
    saveNewRadioProfile(panel.cfg, newName);
    saveConfig(panel.cfg);
    panel.onChange(panel.cfg);
    panel.render();
  });

  saveRow.append(nameInp, saveBtn, saveNewBtn);

  const hint = document.createElement('div');
  hint.className = 'radio-card-sub';
  hint.textContent = 'Edits only apply to your live session until you click Save or Save As New';

  card.append(head, selRow, saveRow, hint);
  return card;
}
