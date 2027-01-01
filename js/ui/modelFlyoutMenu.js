const CANOPY_MODEL_IDS = new Set(['pro700', 'pro700_nitro', 'pro580', 'pro580_nitro']);
const CANOPY_OPTIONS = [
  { value: 'stock', label: 'Stock' },
  { value: 'nerve', label: 'Nerve' }
];

function getEffectiveCanopy(modelId, rawCanopy) {
  if (rawCanopy === 'nerve') return 'nerve';
  if (rawCanopy === 'stock' || rawCanopy === 'q580') return 'stock';
  return (modelId === 'pro580' || modelId === 'pro580_nitro') ? 'nerve' : 'stock';
}

export function initModelFlyoutMenu(modelSel, getCanopy, onSelectCanopy) {
  if (!modelSel) return { sync: () => {} };

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;display:inline-flex;align-items:center;';
  modelSel.parentNode.insertBefore(wrap, modelSel);
  wrap.appendChild(modelSel);
  modelSel.style.display = 'none';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.style.cssText = [
    'background:rgba(15,23,42,0.88)', 'color:#f8fafc', 'border:1px solid rgba(148,163,184,0.32)',
    'border-radius:6px', 'padding:4px 9px', 'font-size:12px', 'font-weight:600',
    'cursor:pointer', 'display:inline-flex', 'align-items:center', 'gap:6px', 'white-space:nowrap'
  ].join(';');
  wrap.appendChild(trigger);

  const menu = document.createElement('div');
  menu.style.cssText = [
    'position:absolute', 'top:calc(100% + 5px)', 'left:0', 'min-width:215px',
    'background:rgba(11,16,28,0.97)', 'border:1px solid rgba(148,163,184,0.35)',
    'border-radius:8px', 'padding:5px', 'box-shadow:0 14px 32px rgba(0,0,0,0.6)',
    'z-index:1200', 'display:none', 'flex-direction:column', 'gap:2px'
  ].join(';');
  wrap.appendChild(menu);

  const subMenu = document.createElement('div');
  subMenu.style.cssText = [
    'position:absolute', 'top:0', 'left:calc(100% + 4px)', 'min-width:136px',
    'background:rgba(11,16,28,0.98)', 'border:1px solid rgba(56,189,248,0.45)',
    'border-radius:8px', 'padding:5px', 'box-shadow:0 14px 32px rgba(0,0,0,0.65)',
    'z-index:1210', 'display:none', 'flex-direction:column', 'gap:2px'
  ].join(';');
  menu.appendChild(subMenu);

  let isOpen = false;
  const closeAll = () => {
    isOpen = false;
    menu.style.display = 'none';
    subMenu.style.display = 'none';
  };

  const showSubForRow = (rowEl, modelId) => {
    const curModel = modelSel.value;
    const effective = getEffectiveCanopy(modelId, getCanopy?.());

    subMenu.innerHTML = '';
    const title = document.createElement('div');
    title.textContent = 'Canopy';
    title.style.cssText = 'font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;padding:3px 8px 2px;';
    subMenu.appendChild(title);

    for (const c of CANOPY_OPTIONS) {
      const item = document.createElement('button');
      item.type = 'button';
      const active = curModel === modelId && effective === c.value;
      item.style.cssText = [
        'text-align:left', 'background:' + (active ? 'rgba(56,189,248,0.24)' : 'transparent'),
        'color:' + (active ? '#f8fafc' : '#cbd5e1'), 'border:none', 'border-radius:5px',
        'padding:5px 8px', 'font-size:12px', 'cursor:pointer', 'display:flex', 'justify-content:space-between'
      ].join(';');
      item.innerHTML = `<span>${c.label}</span><span>${active ? '✓' : ''}</span>`;
      item.onclick = (e) => {
        e.stopPropagation();
        onSelectCanopy?.(c.value);
        if (modelSel.value !== modelId) {
          modelSel.value = modelId;
          modelSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        renderMenus();
        closeAll();
      };
      subMenu.appendChild(item);
    }

    subMenu.style.top = `${rowEl.offsetTop}px`;
    subMenu.style.display = 'flex';
  };

  const renderMenus = () => {
    const curModel = modelSel.value;
    const selOpt = modelSel.options[modelSel.selectedIndex];
    const modelLabel = selOpt ? selOpt.textContent.trim() : curModel;
    const hasSub = CANOPY_MODEL_IDS.has(curModel);
    const effective = hasSub ? getEffectiveCanopy(curModel, getCanopy?.()) : null;
    const canopyTag = hasSub ? (effective === 'nerve' ? ' · Nerve' : ' · Stock') : '';
    trigger.innerHTML = `<span>${modelLabel}${canopyTag}</span><span style="opacity:0.7;font-size:10px;">▾</span>`;

    Array.from(menu.children).forEach((ch) => { if (ch !== subMenu) ch.remove(); });

    for (const grp of modelSel.querySelectorAll('optgroup')) {
      const hdr = document.createElement('div');
      hdr.textContent = grp.label;
      hdr.style.cssText = 'font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;padding:4px 8px 2px;';
      menu.appendChild(hdr);

      for (const opt of grp.querySelectorAll('option')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const active = opt.value === curModel;
        const hasCanopySub = CANOPY_MODEL_IDS.has(opt.value);
        btn.style.cssText = [
          'text-align:left', 'background:' + (active ? 'rgba(56,189,248,0.2)' : 'transparent'),
          'color:' + (active ? '#f8fafc' : '#e2e8f0'), 'border:none', 'border-radius:5px',
          'padding:4px 8px', 'font-size:12px', 'cursor:pointer', 'display:flex', 'justify-content:space-between', 'align-items:center'
        ].join(';');
        const rightIndicator = hasCanopySub ? (active ? '✓ ▸' : '▸') : (active ? '✓' : '');
        btn.innerHTML = `<span>${opt.textContent}</span><span style="opacity:0.85;">${rightIndicator}</span>`;

        if (hasCanopySub) {
          btn.addEventListener('mouseenter', () => showSubForRow(btn, opt.value));
          btn.onclick = (e) => {
            e.stopPropagation();
            if (modelSel.value !== opt.value) {
              modelSel.value = opt.value;
              modelSel.dispatchEvent(new Event('change', { bubbles: true }));
            }
            showSubForRow(btn, opt.value);
          };
        } else {
          btn.addEventListener('mouseenter', () => { subMenu.style.display = 'none'; });
          btn.onclick = (e) => {
            e.stopPropagation();
            if (modelSel.value !== opt.value) {
              modelSel.value = opt.value;
              modelSel.dispatchEvent(new Event('change', { bubbles: true }));
            }
            renderMenus();
            closeAll();
          };
        }
        menu.appendChild(btn);
      }
    }
  };

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isOpen) {
      closeAll();
    } else {
      renderMenus();
      isOpen = true;
      menu.style.display = 'flex';
    }
  });
  document.addEventListener('click', (e) => { if (isOpen && !wrap.contains(e.target)) closeAll(); });
  document.addEventListener('keydown', (e) => { if (isOpen && e.key === 'Escape') closeAll(); });

  renderMenus();
  return { sync: renderMenus };
}
