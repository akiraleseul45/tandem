(() => {
  'use strict';
  const api = window.tandem;
  const vision = window.TandemVision || null;
  const DEMO = !!api.isDemo;

  const KINDS = [['build', 'Build'], ['plan', 'Plan de jeu'], ['tutoriel', 'Tutoriel'], ['comparatif', 'Comparatif'], ['analyse', "Analyse d'écran"], ['ressources', 'Ressources'], ['pratique', 'Fiche pratique']];
  const KIND_LABEL = Object.fromEntries(KINDS);
  const MODELS = [['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-haiku-5-5', 'Haiku 5.5']];
    const HOTKEYS = [['overlay', 'Ouvrir / fermer l\'overlay'], ['talk', 'Parler (appuie, parle, réappuie)'], ['look', 'Regarde mon écran (tout de suite)'], ['stop', 'Couper (voix, écoute, réponse)'], ['coach', 'Activer / couper le coach']];
  const MAX_PINS = 6;

  let S = null;
  let open = false;
  let notice = null, noticeTimer = null, noticeAction = null;
  let tab = 'chat';
  let busy = null;          // { id, raw, status, from, text }
  let lastError = null;
  let draft = '', draftKind = null, visionOn = false;
  let pickerOpen = false, windowsList = null, modalFiche = null;
  let forgeOpen = false, forgeOpts = null, forgeLoading = false, forgeErr = '', forgeReq = 0;
  const forgeC = { classe: '', ascendance: '', arme: '', competence: '', objectif: 'Fin de jeu', budget: 'moyen', mode: 'softcore', defense: '', difficulte: '', notes: '' };
  let treeSel = { id: null, perso: 0, step: null }, treeView = null, treeBig = false, pobCopiedAt = 0;
  const treeData = {};
  let shownModal = null, lastModal = null; // la fenêtre de build affichée à ce rendu / au rendu d'avant
  let buildsOpen = false, buildDetail = null, buildTab = 'resume', buildFilter = 'Tous', newCat = 'Leveling', newWish = '', buildSearch = '', copiedAt = 0, sharedAt = 0;
  let ficheFilter = { game: 'current', type: null };
  let rec = null, speaking = false;
  let toastTimer = null, toastData = null;
  let perfData = null, perfTimer = null;
  let hotkeyWait = null, engineTest = null, apiKeyDraft = '';
  let voices = [];
  let renderedTab = null;
  let visionKey = null, visionTimer = null, previewTimer = null, previewUrl = null;

  // ---------- petits outils ----------
  const $ = (s, el = document) => el.querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const ICONS = {
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    cards: '<rect x="3" y="7" width="14" height="13" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v11"/>',
    gauge: '<path d="M12 14l4-4"/><path d="M3.5 18a9 9 0 1 1 17 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>',
    send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
    pin: '<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>',
    unpin: '<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7M4 4l16 16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    open: '<path d="M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7"/>',
    brain: '<path d="M12 5a3 3 0 0 0-5.8 1A3 3 0 0 0 4 11a3 3 0 0 0 2 5 3 3 0 0 0 6 1V5zM12 5a3 3 0 0 1 5.8 1A3 3 0 0 1 20 11a3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    broom: '<path d="M14 4l6 6M9 9l6 6-5 5H5v-5l4-6z"/>',
  };
  const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.innerHTML = ICONS[n] || ''; return s; };
  const logo = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 32 32'); s.innerHTML = '<circle cx="12.3" cy="16" r="8" fill="none" stroke="#5B9DFF" stroke-width="2.8"/><circle cx="19.7" cy="16" r="8" fill="none" stroke="#C9DCFF" stroke-width="2.8"/><path d="M13.69 8.12A8 8 0 0 1 17.96 10.34" fill="none" stroke="#5B9DFF" stroke-width="2.8"/>'; return s; };
  const iconBtn = (name, title, onclick, cls = '') => h('button', { class: `icon-btn ${cls}`, title, 'aria-label': title, onclick }, icon(name));
  const name = () => (S && S.settings.assistantName) || 'Tandem';

  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function mdInline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="#" data-href="$2">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (m, pre, u) => `${pre}<a href="#" data-href="${u}">${u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a>`);
  }
  function md(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n');
    let out = '', list = null, para = [];
    const flushPara = () => { if (para.length) { out += `<p>${para.map(mdInline).join('<br>')}</p>`; para = []; } };
    const flushList = () => { if (list) { out += `<${list.t}>${list.items.map((x) => `<li>${mdInline(x)}</li>`).join('')}</${list.t}>`; list = null; } };
    for (const raw of lines) {
      const line = raw.trimEnd();
      const ul = /^\s*[-*•]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line), hd = /^\s*#{1,6}\s+(.*)$/.exec(line);
      if (ul || ol) {
        flushPara();
        const t = ul ? 'ul' : 'ol';
        if (!list || list.t !== t) { flushList(); list = { t, items: [] }; }
        list.items.push((ul || ol)[1]);
      } else if (hd) { flushList(); flushPara(); out += `<p><strong>${mdInline(hd[1])}</strong></p>`; }
      else if (!line.trim()) { flushList(); flushPara(); }
      else { flushList(); para.push(line); }
    }
    flushList(); flushPara();
    return out;
  }
  const stripMd = (s) => String(s || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>]/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\s+/g, ' ').trim();
  // Pendant le streaming : on cache les blocs fiche/mémoire et un début de ``` en fin de texte.
  function visible(raw) {
    const i = raw.search(/```\s*(fiche|memoire|mémoire)/i);
    let t = i >= 0 ? raw.slice(0, i) : raw;
    t = t.replace(/`{1,3}[a-zé]*$/i, '');
    return { text: t, fenced: i >= 0, fiche: /```\s*fiche/i.test(raw) };
  }
  const timeAgo = (ts) => {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return 'à l\'instant';
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
    return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-href]');
    if (a) { e.preventDefault(); api.openExternal(a.dataset.href); }
  });

  // ---------- fiches ----------
  function ficheHead(f, extra) {
    return h('div', { class: 'f-head' },
      h('div', { class: 'f-meta' }, h('span', { class: 'badge' }, KIND_LABEL[f.type] || 'Fiche'), f.game ? h('span', {}, `· ${f.game}`) : null),
      h('h3', { class: 'f-title' }, f.titre),
      f.resume ? h('p', { class: 'f-resume' }, f.resume) : null,
      extra || null);
  }
  function ficheBody(f) {
    const body = h('div', { class: 'f-body' });
    for (const s of f.sections || []) {
      const sec = h('div', { class: 'f-sec' }, s.titre ? h('h4', {}, s.titre) : null);
      if (s.etapes) {
        sec.append(h('ol', { class: 'f-steps' }, s.etapes.map((e, i) => h('li', {}, h('span', { class: 'f-num' }, String(i + 1)),
          h('div', {}, e.titre ? h('b', { html: mdInline(e.titre) }) : null, e.texte ? h('p', { html: mdInline(e.texte) }) : null)))));
      } else if (s.liste) {
        sec.append(h('ul', { class: 'f-list' }, s.liste.map((x) => h('li', { html: mdInline(x) }))));
      } else if (s.tableau) {
        sec.append(h('table', { class: 'f-table' },
          h('thead', {}, h('tr', {}, (s.tableau.colonnes || []).map((c) => h('th', {}, c)))),
          h('tbody', {}, (s.tableau.lignes || []).map((r) => h('tr', {}, r.map((c) => h('td', { html: mdInline(c) })))))));
      } else if (s.texte) {
        sec.append(h('p', { html: mdInline(s.texte) }));
      }
      body.append(sec);
    }
    if (f.sources && f.sources.length) {
      body.append(h('div', { class: 'f-sec' }, h('h4', {}, `Sources · ${f.sources.length}`), sourcesEl(f.sources)));
    }
    return body;
  }
  function sourcesEl(list) {
    return h('div', { class: 'sources' }, list.map((s) => h('button', { class: 'src', title: s.url, onclick: () => api.openExternal(s.url) },
      icon('ext'), h('span', {}, s.titre || s.url.replace(/^https?:\/\/(www\.)?/, '')))));
  }
  function ficheCard(f, { withDelete = false } = {}) {
    return h('div', { class: 'fiche card', 'data-type': f.type },
      ficheHead(f),
      ficheBody(f),
      h('div', { class: 'f-actions' },
        h('button', { class: 'btn', onclick: () => { modalFiche = f.id; renderPanel(); } }, icon('open'), 'Ouvrir'),
        h('button', { class: 'btn ghost', onclick: () => togglePin(f) }, icon(f.pinned ? 'unpin' : 'pin'), f.pinned ? 'Désépingler' : 'Épingler'),
        withDelete ? h('button', { class: 'btn ghost danger', style: { marginLeft: 'auto' }, onclick: () => deleteFiche(f) }, icon('trash'), 'Supprimer') : null));
  }
  async function togglePin(f) {
    const r = await api.updateFiche(f.id, { pinned: !f.pinned });
    if (r.error) flashError(r.error);
    S = r.state; renderAll();
  }
  async function deleteFiche(f) {
    S = await api.deleteFiche(f.id);
    if (modalFiche === f.id) modalFiche = null;
    renderAll();
  }

  // ---------- rendu général ----------
  function renderAll() {
    document.body.classList.toggle('open', open);
    renderBubble();
    renderPins();
    renderHud();
    renderPanel();
    renderToast();
    syncVision();
    syncPreview();
    syncCoach();
  }

  function renderBubble() {
    const b = $('#bubble');
    b.hidden = !S.settings.showBubble && !open && !rec && !busy && !speaking;
    const watching = !!vision && vision.info().state === 'live';
    const coaching = watching && coachOn();
    b.className = `corner-${(S.settings.ui && S.settings.ui.bubbleCorner) || 'br'}${rec ? ' listening' : busy ? ' thinking' : speaking ? ' speaking' : ''}${watching ? ' watching' : ''}${coaching ? ' coaching' : ''}`;
    if (!b.firstChild) b.append(logo());
    b.title = `${name()} · ${S.settings.hotkeys.overlay || ''}${coaching ? ' · coach actif' : watching ? ' · voit ton écran en direct' : ''}`;
  }

  // ---------- panneau ----------
  function renderPanel() {
    const p = $('#panel');
    lastModal = shownModal; shownModal = null;
    if (!open) { p.hidden = true; return; }
    const keep = saveFocus();
    const wasBottom = (() => { const b = $('.pbody', p); return !b || b.scrollHeight - b.scrollTop - b.clientHeight < 40; })();
    const oldScroll = $('.pbody', p) ? $('.pbody', p).scrollTop : 0;
    p.hidden = false;
    placePanel(p);
    const layers = [];
    if (pickerOpen) layers.push(viewPicker());
    if (modalFiche) { const f = S.fiches.find((x) => x.id === modalFiche); if (f) layers.push(viewModal(f)); else modalFiche = null; }
    if (S.game.key === 'general') { buildsOpen = false; buildDetail = null; forgeOpen = false; }
    if (forgeOpen && !isPoe()) forgeOpen = false;
    if (forgeOpen) layers.push(viewForge());
    if (buildsOpen) layers.push(viewBuilds());
    if (buildDetail) { const d = viewBuildDetail(); if (d) layers.push(d); }
    p.replaceChildren(header(), tabs(), body(), ...(tab === 'chat' ? [composer()] : []), ...layers);
    const pb = $('.pbody', p);
    const sameTab = renderedTab === tab;
    renderedTab = tab;
    if (tab === 'chat' && (wasBottom || !sameTab)) pb.scrollTop = pb.scrollHeight; else pb.scrollTop = sameTab ? oldScroll : 0;
    restoreFocus(keep);
  }
  function placePanel(p) {
    const ui = S.settings.ui && S.settings.ui.panel;
    const W = window.innerWidth, H = window.innerHeight;
    const w = Math.min(ui && ui.w ? ui.w : 440, W - 20), hh = Math.min(ui && ui.h ? ui.h : Math.min(660, H - 120), H - 20);
    const x = ui && Number.isFinite(ui.x) ? ui.x : W - w - 84, y = ui && Number.isFinite(ui.y) ? ui.y : Math.max(20, H - hh - 84);
    p.style.width = `${w}px`; p.style.height = `${hh}px`;
    p.style.left = `${Math.max(0, Math.min(x, W - 120))}px`; p.style.top = `${Math.max(0, Math.min(y, H - 60))}px`;
  }
  function saveFocus() {
    const a = document.activeElement;
    if (!a || !a.id) return null;
    return { id: a.id, s: a.selectionStart, e: a.selectionEnd };
  }
  function restoreFocus(k) {
    if (!k) return;
    const el = document.getElementById(k.id);
    if (!el) return;
    el.focus();
    if (k.s != null && el.setSelectionRange) try { el.setSelectionRange(k.s, k.e); } catch { /* champ sans sélection */ }
  }

  function header() {
    const g = S.game;
    const hd = h('header', { class: 'ph' },
      h('div', { class: 'brand' }, logo(), name()),
      h('button', { class: 'game-chip', title: 'Choisir la fenêtre du jeu', onclick: openPicker },
        h('i', { class: `dot${g.sourceId ? ' on' : ''}` }), h('span', {}, g.key === 'general' ? 'Choisir mon jeu' : g.name),
        S.mod ? h('em', { class: 'mod-tag', title: `Module ${S.mod.name} : ${S.mod.status.patch || 'sources à jour'}${S.mod.status.live ? ` · ${S.mod.status.live}` : ''}` }, S.mod.short) : null, icon('down')),
      g.key !== 'general' ? h('button', { class: `bl-btn${buildsOpen || buildDetail ? ' on' : ''}`, title: 'Mes builds : leveling, fin de jeu, alternatives…', 'aria-expanded': buildsOpen ? 'true' : 'false', onclick: () => (buildDetail ? (buildDetail = null, toggleBuilds(true)) : toggleBuilds()) },
        icon('layers'), h('span', {}, 'Builds'), gameBuilds().length ? h('span', { class: 'count' }, String(gameBuilds().length)) : null, icon('down')) : null,
      iconBtn('pulse', coachOn() ? 'Coach en direct : activé (cliquer pour couper)' : 'Activer le coach en direct : il te prévient tout seul', () => toggleCoach(), coachOn() ? 'on' : ''),
      iconBtn('close', `Fermer (${S.settings.hotkeys.overlay || 'Échap'})`, () => setOpen(false)));
    hd.addEventListener('pointerdown', startDrag);
    return hd;
  }
  function tabs() {
    const pins = S.fiches.length;
    const t = (id, ic, label, extra) => h('button', { class: `tab${tab === id ? ' on' : ''}`, onclick: () => { tab = id; modalFiche = null; pickerOpen = false; buildsOpen = false; buildDetail = null; renderPanel(); syncPerf(); } }, icon(ic), label, extra || null);
    return h('nav', { class: 'tabs' },
      t('chat', 'chat', 'Conversation'),
      t('fiches', 'cards', 'Fiches', pins ? h('span', { class: 'count' }, String(pins)) : null),
      t('perf', 'gauge', 'Perfs'),
      t('settings', 'gear', 'Réglages'));
  }
  function body() {
    const b = h('div', { class: 'pbody' });
    if (needHuman) b.append(humanBanner());
    if (tab === 'chat') b.append(viewChat());
    else if (tab === 'fiches') b.append(viewFiches());
    else if (tab === 'perf') b.append(viewPerf());
    else b.append(viewSettings());
    return b;
  }

  // déplacement du panneau
  function startDrag(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    const p = $('#panel'), r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => { p.style.left = `${Math.max(0, Math.min(ev.clientX - dx, innerWidth - 120))}px`; p.style.top = `${Math.max(0, Math.min(ev.clientY - dy, innerHeight - 50))}px`; };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); savePanelBox(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  let saveBoxTimer = null;
  function savePanelBox() {
    clearTimeout(saveBoxTimer);
    saveBoxTimer = setTimeout(async () => {
      const p = $('#panel'); if (p.hidden) return;
      const r = p.getBoundingClientRect();
      const panel = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
      S.settings.ui = { ...S.settings.ui, panel };
      await api.saveSettings({ ui: { panel } });
    }, 250);
  }
  new ResizeObserver(() => { if (open && !$('#panel').hidden) savePanelBox(); }).observe($('#panel'));

  // ---------- bibliothèque de builds ----------
  // Le bouton « Builds ▾ » en haut à droite déroule les builds du jeu, rangés par catégorie ; « ＋ » ouvre
  // le détail : résumé, gemmes, comment il marche, progression, alternatives.
  const BUILD_CATS = ['Leveling', 'Fin de jeu', 'Boss', 'Nettoyage rapide', 'Budget', 'Défensif', 'Hardcore / SSF', 'Autre'];
  const BUILD_TABS = [['resume', 'Résumé'], ['gemmes', 'Gemmes'], ['mecaniques', 'Comment il marche'], ['progression', 'Progression'], ['arbre', 'Arbre'], ['alternatives', 'Alternatives']];
  function gameBuilds() { return (S.game && S.game.builds) || []; }
  function toggleBuilds(v = !buildsOpen) {
    buildsOpen = v; if (v) { pickerOpen = false; modalFiche = null; }
    renderPanel();
  }
  function openBuild(id, t = 'resume') { buildDetail = id; buildTab = t; buildsOpen = false; renderPanel(); }
  function askAbout(text) {
    buildsOpen = false; buildDetail = null; tab = 'chat';
    ask({ text, look: null, from: 'text' });
  }
  async function shareBuild(b) {
    const r = await api.exportBuild(b.id);
    if (r.error) return flashError(r.error);
    try { await navigator.clipboard.writeText(r.code); sharedAt = Date.now(); renderPanel(); setTimeout(() => renderPanel(), 2100); } catch { flashError('Copie impossible.'); }
  }
  async function importBuild() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { return flashError('Presse-papier illisible.'); }
    const r = await api.importBuild(text);
    if (r.error) return flashError(r.error);
    S = r.state; buildDetail = r.id; buildTab = 'resume'; renderAll();
  }
  async function buildAction(fn, ...args) {
    const r = await fn(...args);
    if (r && r.error) flashError(r.error);
    if (r && r.state) S = r.state;
    renderAll();
  }
  function persoLevel() { const p = S.mod && S.mod.status && S.mod.status.perso; return p && p.niveau ? p.niveau : 0; }
  function stepFor(s, lvl) {
    if (!s || !lvl || !s.etapes) return null;
    return s.etapes.find((e) => e.de && e.a && lvl >= e.de && lvl <= e.a) || null;
  }
  function gemLink(s, name, cls = 'gem') {
    const url = s && s.liens && s.liens[name];
    return url ? h('button', { class: `${cls} link`, title: `Voir ${name} sur poe2db`, onclick: (e) => { e.stopPropagation(); api.openExternal(url); } }, name) : h('span', { class: cls }, name);
  }
  function synthState(b) {
    if (b.status === 'ok') return null;
    if (b.status === 'error') return h('span', { class: 'bl-state bad' }, b.forge ? `atelier : ${b.error || 'échec'}` : 'synthèse ratée', h('button', { class: 'linkbtn', onclick: (e) => { e.stopPropagation(); buildAction(api.resynthBuild, b.id); } }, 'réessayer'));
    return h('span', { class: 'bl-state' }, h('span', { class: 'spinner' }), b.stage || (b.status === 'running' ? 'synthèse en cours…' : 'synthèse prévue'));
  }

  function viewBuilds() {
    const list = gameBuilds();
    const cats = BUILD_CATS.filter((c) => list.some((b) => b.category === c));
    if (buildFilter !== 'Tous' && !cats.includes(buildFilter)) buildFilter = 'Tous';
    const q = buildSearch.trim().toLowerCase();
    const shown = (buildFilter === 'Tous' ? list : list.filter((b) => b.category === buildFilter))
      .filter((b) => !q || `${b.title} ${b.synth ? [b.synth.classe, b.synth.ascendance, b.synth.aptitude, b.synth.style].join(' ') : ''}`.toLowerCase().includes(q));
    const groups = BUILD_CATS.map((c) => [c, shown.filter((b) => b.category === c)]).filter(([, l]) => l.length);
    const wish = h('input', { id: 'buildWish', class: 'field', placeholder: 'Précise si tu veux : classe, aptitude, budget…', value: newWish, oninput: (e) => { newWish = e.target.value; } });
    const send = () => {
      const w = newWish.trim(); newWish = '';
      askAbout(`Propose-moi un build ${newCat.toLowerCase()} pour ${S.game.name}${w ? ` : ${w}` : ''}.${isPoe() ? ' Appuie-toi sur ce que jouent vraiment les joueurs en ce moment (poe2_meta), puis sur un guide.' : ''} Explique comment il marche et fais-en une fiche de build complète, avec les noms exacts dans l'ordre de progression.`);
    };
    wish.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    return h('div', { class: 'drop', role: 'dialog', 'aria-label': 'Mes builds' },
      h('div', { class: 'drop-head' },
        h('h3', {}, 'Mes builds', h('small', {}, S.game.name)),
        iconBtn('close', 'Fermer', () => toggleBuilds(false))),
      list.length > 5 ? h('div', { class: 'drop-search' }, h('input', { id: 'buildSearch', class: 'field', placeholder: 'Chercher : classe, aptitude…', value: buildSearch, oninput: (e) => { buildSearch = e.target.value; renderPanel(); } })) : null,
      cats.length > 1 ? h('div', { class: 'chips' }, ['Tous', ...cats].map((c) => h('button', { class: `chip${buildFilter === c ? ' on' : ''}`, onclick: () => { buildFilter = c; renderPanel(); } }, c,
        h('span', {}, String(c === 'Tous' ? list.length : list.filter((b) => b.category === c).length))))) : null,
      isPoe() ? h('div', { class: 'meta-row' },
        h('button', { class: 'btn', title: 'D\'après poe.ninja : ce que jouent les meilleurs joueurs de la ligue', onclick: () => askAbout('Quels sont les meilleurs builds en ce moment ? Regarde d\'abord ce que jouent vraiment les joueurs (poe2_meta, sans filtre puis sur les 2 ou 3 combinaisons les plus fortes), puis classe-moi 5 builds : pour chacun la part de joueurs, les PV effectifs et DPS médians du top, la difficulté et le budget, et pour qui il est fait. Termine par celui que tu me conseilles et pourquoi.') }, icon('sparkle'), 'Les meilleurs du moment'),
        list.length > 1 ? h('button', { class: 'btn ghost', title: 'Compare tes builds avec les vrais chiffres des joueurs', onclick: () => askAbout(`Classe les builds de ma bibliothèque du meilleur au moins bon pour moi, avec les vrais chiffres des joueurs (poe2_meta) : ${list.slice(0, 8).map((b) => `« ${b.title} »${b.synth ? ` (${[b.synth.ascendance, b.synth.aptitude].filter(Boolean).join(', ')})` : ''}`).join(' ; ')}. Pour chacun : part de joueurs, force (dégâts, survie), difficulté, budget. Dis lequel suivre${persoLevel() ? ` sachant que je suis niveau ${persoLevel()}` : ''}.`) }, icon('layers'), 'Classer mes builds') : null) : null,
      h('div', { class: 'drop-scroll' },
        !list.length ? h('div', { class: 'bl-empty' }, icon('layers'), h('b', {}, 'Aucun build pour l\'instant'), h('p', {}, 'Demande-en un ci-dessous ou dans la conversation : chaque build proposé est rangé ici, avec sa synthèse, ses alternatives et ses mécaniques.')) : null,
        groups.map(([c, l]) => h('section', { class: 'bl-group' }, h('h4', {}, c), l.map(buildCard)))),
      h('div', { class: 'drop-new' },
        isPoe() ? h('button', { class: 'btn primary forge-open', title: 'Choisis ta classe, ton arme, ta compétence… Tandem lit les vrais joueurs qui jouent ça et écrit un build complet avec ses variantes', onclick: () => openForge() }, icon('sparkle'), 'Créer mon build sur mesure') : null,
        h('h4', {}, isPoe() ? 'Ou demander simplement' : 'Nouveau build'),
        h('div', { class: 'chips small' }, BUILD_CATS.slice(0, 7).map((c) => h('button', { class: `chip${newCat === c ? ' on' : ''}`, onclick: () => { newCat = c; renderPanel(); } }, c))),
        h('div', { class: 'add-row' }, wish, h('button', { class: 'btn primary', onclick: send }, icon('sparkle'), 'Demander')),
        h('button', { class: 'btn ghost import-btn', title: 'Colle le code « TANDEM-BUILD:… » qu\'un ami t\'a envoyé', onclick: importBuild }, icon('cards'), 'Coller un build partagé')));
  }
  function buildCard(b) {
    const s = b.synth;
    const meta = s ? [s.classe && [s.classe, s.ascendance].filter(Boolean).join(' · '), s.style].filter(Boolean).join(' — ') : '';
    return h('article', { class: `bl-card${b.followed ? ' followed' : ''}` },
      h('div', { class: 'bl-top' },
        h('button', { class: 'bl-title', onclick: () => openBuild(b.id) }, h('b', {}, b.title), meta ? h('small', {}, meta) : null),
        b.followed ? h('span', { class: 'tag ok' }, icon('check'), 'Suivi') : null,
        h('button', { class: 'plus-btn', title: 'Détails du build : gemmes, mécaniques, progression', onclick: () => openBuild(b.id) }, icon('plus'))),
      s && s.resume ? h('p', { class: 'bl-sum' }, s.resume) : null,
      b.meta && b.meta.joueurs ? h('div', { class: 'meta-badge', title: `poe.ninja, ligue ${b.meta.ligue}` }, icon('check'), metaLine(b.meta)) : null,
      synthState(b),
      s && s.alternatives.length ? h('div', { class: 'bl-alts' }, h('small', {}, 'Alternatives'), s.alternatives.slice(0, 3).map((a) => h('button', { class: 'chip ghost', title: a.idee, onclick: () => askVariant(b, a) }, a.titre))) : null,
      h('div', { class: 'bl-actions' },
        b.followed ? null : h('button', { class: 'btn', onclick: () => buildAction(api.followBuildEntry, b.id) }, icon('pin'), 'Suivre'),
        h('button', { class: 'btn ghost', onclick: () => openBuild(b.id, 'mecaniques') }, icon('book'), 'Comment il marche'),
        h('button', { class: 'btn ghost danger icon-only', title: 'Retirer de la bibliothèque', onclick: () => buildAction(api.deleteBuildEntry, b.id) }, icon('trash'))));
  }
  const isPoe = () => !!(S && S.mod && S.mod.id === 'poe2');
  const fmtN = (n) => (n == null ? '?' : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.', ',')} k` : String(Math.round(n)));
  function metaLine(m) {
    return `Joué par ${m.joueurs.toLocaleString('fr-FR')} joueurs${m.partLigue != null ? ` (${String(m.partLigue).replace('.', ',')} % de la ligue)` : ''}${m.asc && m.partAsc != null ? `, ${String(m.partAsc).replace('.', ',')} % en ${m.asc}` : ''}`;
  }
  function bdMeta(b) {
    const m = b.meta;
    if (!isPoe()) return null;
    return h('section', { class: 'bd-sec' }, h('h4', {}, 'Ce que jouent les joueurs'),
      m && m.joueurs ? h('div', {},
        h('p', { class: 'note', style: { margin: '0 0 6px' } }, `${metaLine(m)} · ligue ${m.ligue}.`),
        m.top ? h('div', { class: 'facts' },
          h('span', {}, h('small', {}, `Top 100 · ${m.top.cls}`), h('span', { class: 'v' }, `${m.top.n} personnages, niv. ${m.top.lvl || '?'}`)),
          h('span', {}, h('small', {}, 'PV effectifs médians'), h('span', { class: 'v' }, fmtN(m.top.ehp))),
          h('span', {}, h('small', {}, 'DPS médian'), h('span', { class: 'v' }, fmtN(m.top.dps))),
          h('span', {}, h('small', {}, 'Relevé'), h('span', { class: 'v' }, timeAgo(m.at)))) : null)
        : h('p', { class: 'note', style: { margin: '0 0 6px' } }, 'Pas encore de chiffres pour ce build.'),
      h('div', { class: 'check-row' },
        h('button', { class: 'btn', onclick: () => buildAction(api.buildMeta, b.id) }, icon('refresh'), m ? 'Actualiser' : 'Chercher les chiffres'),
        m && m.url ? h('button', { class: 'btn ghost', onclick: () => api.openExternal(m.url) }, icon('ext'), 'Voir sur poe.ninja') : null,
        h('button', { class: 'btn ghost', onclick: () => askAbout(`Compare mon build « ${b.title} » avec ce que jouent les meilleurs joueurs (poe2_meta${b.synth && b.synth.aptitude ? ` sur ${b.synth.aptitude}` : ''}) : gemmes, soutiens, esprit, passifs et armes qu'ils prennent et que mon build n'a pas, et ce que je devrais changer.`) }, icon('sparkle'), 'Comparer au top')));
  }
  function askVariant(b, a) {
    askAbout(`Mon build actuel : « ${b.title} ». Propose-moi la variante « ${a.titre} »${a.idee ? ` (${a.idee})` : ''} : ce qui change (gemmes, passifs, équipement) et fais-en une fiche de build complète.`);
  }

  // ---------- atelier de build (PoE 2) ----------
  // Le joueur choisit ; à chaque choix, Tandem montre ce que jouent les vrais joueurs (part de chaque arme,
  // compétences les plus prises). « Créer » lance le build complet en arrière-plan, rangé dans la bibliothèque.
  function openForge() {
    forgeOpen = true; buildsOpen = false; buildDetail = null; forgeErr = '';
    renderPanel(); loadForge(true);
  }
  // La classe du personnage en cours (journal du jeu : classe ou ascendance en anglais), pour pré-remplir.
  function persoPick(classes) {
    const p = S.mod && S.mod.status && S.mod.status.perso;
    const c = p && String(p.classe || '');
    if (!c) return null;
    for (const k of classes || []) { if (k.en === c) return { classe: k.en }; const a = k.asc.find((x) => x.name === c); if (a) return { classe: k.en, ascendance: a.name }; }
    return null;
  }
  async function loadForge(first = false) {
    const n = ++forgeReq;
    forgeLoading = true; renderPanel();
    const r = await api.forgeOptions({ classe: forgeC.classe, ascendance: forgeC.ascendance, arme: forgeC.arme, mode: forgeC.mode });
    if (n !== forgeReq) return; // un autre choix a été fait entre-temps
    forgeLoading = false;
    if (r.error) forgeErr = r.error; else { forgeOpts = r.options; forgeErr = ''; }
    const me = first && !forgeC.classe && !r.error && persoPick(r.options.classes);
    if (me) { Object.assign(forgeC, me); return loadForge(); }
    renderPanel();
  }
  function setForge(k, v, reload = true) {
    forgeC[k] = v;
    if (k === 'classe') { forgeC.ascendance = ''; forgeC.arme = ''; forgeC.competence = ''; }
    if (k === 'ascendance' || k === 'mode') { forgeC.arme = ''; forgeC.competence = ''; }
    if (k === 'arme') forgeC.competence = '';
    if (reload && ['classe', 'ascendance', 'arme', 'mode'].includes(k)) loadForge(); else renderPanel();
  }
  async function createForge() {
    const r = await api.forgeBuild({ ...forgeC });
    if (r.error) return flashError(r.error);
    S = r.state; forgeOpen = false; buildDetail = r.id; buildTab = 'resume'; renderAll();
  }
  async function forgeVariant(b, a) {
    const c = { ...(b.forge || {}), variante: `${a.titre} : ${a.idee || ''}${a.pour ? ` (pour : ${a.pour})` : ''}`.slice(0, 480), base: b.id };
    if (a.arme && forgeOpts && forgeOpts.autresArmes) { const w = forgeOpts.autresArmes.find((x) => [x.name, x.fr].some((n) => n.toLowerCase() === a.arme.toLowerCase())); if (w) c.arme = w.name; }
    if (a.aptitude) c.competence = a.aptitude;
    if (a.categorie && BUILD_CATS.includes(a.categorie)) c.objectif = a.categorie;
    const r = await api.forgeBuild(c);
    if (r.error) return flashError(r.error);
    S = r.state; buildDetail = r.id; buildTab = 'resume'; renderAll();
  }
  const pctTxt = (p) => (p ? ` · ${String(p).replace('.', ',')} %` : '');
  function forgeField(label, el, hint) { return h('label', { class: 'fg-field' }, h('small', {}, label), el, hint ? h('em', {}, hint) : null); }
  function forgeChips(k, list) {
    return h('div', { class: 'chips small' }, list.map(([v, l]) => h('button', { class: `chip${forgeC[k] === v ? ' on' : ''}`, onclick: () => setForge(k, forgeC[k] === v && v ? '' : v) }, l)));
  }
  function viewForge() {
    const o = forgeOpts || {};
    const cls = (o.classes || []).find((c) => c.en === forgeC.classe);
    const select = (k, opts, placeholder) => h('select', { class: 'field', onchange: (e) => setForge(k, e.target.value) },
      h('option', { value: '' }, placeholder), opts.map(([v, l]) => h('option', { value: v, selected: forgeC[k] === v ? true : null }, l)));
    const armes = o.armes || [];
    const autres = (o.autresArmes || []).filter((w) => !armes.some((x) => x.name === w.name));
    const armeSel = h('select', { class: 'field', disabled: forgeC.classe ? null : true, onchange: (e) => setForge('arme', e.target.value) },
      h('option', { value: '' }, forgeC.classe ? 'Peu importe (la plus jouée)' : 'Choisis d\'abord une classe'),
      armes.length ? h('optgroup', { label: 'Jouées par les joueurs de cette classe' }, armes.map((w) => h('option', { value: w.name, selected: forgeC.arme === w.name ? true : null }, `${w.fr}${pctTxt(w.pct)}`))) : null,
      autres.length ? h('optgroup', { label: 'Autres armes (peu ou pas jouées)' }, autres.map((w) => h('option', { value: w.name, selected: forgeC.arme === w.name ? true : null }, w.fr))) : null);
    const comp = h('input', { class: 'field', id: 'forgeSkill', placeholder: 'Peu importe, ou un nom : Flèche de foudre, Spark…', value: forgeC.competence, oninput: (e) => { forgeC.competence = e.target.value; } });
    const found = o.trouvesArme || o.trouves;
    const still = lastModal === 'forge';
    shownModal = 'forge';
    return h('div', { class: `modal bd forge${still ? ' still' : ''}`, role: 'dialog', 'aria-label': 'Créer mon build' },
      h('div', { class: 'modal-head' },
        iconBtn('back', 'Retour aux builds', () => { forgeOpen = false; buildsOpen = true; renderPanel(); }),
        h('div', { class: 'bd-title' }, h('b', {}, 'Créer mon build sur mesure'), h('small', {}, o.ligue ? `D'après les vrais joueurs · ligue ${o.ligue}` : 'D\'après les vrais joueurs de la ligue')),
        h('span', { class: 'spacer' }),
        forgeLoading ? h('span', { class: 'spinner' }) : null,
        iconBtn('close', 'Fermer', () => { forgeOpen = false; renderPanel(); })),
      h('div', { class: 'modal-scroll bd-body' },
        forgeErr ? h('div', { class: 'msg-error' }, forgeErr) : null,
        h('div', { class: 'fg-grid' },
          forgeField('Classe', select('classe', (o.classes || []).map((c) => [c.en, `${c.fr}${pctTxt(c.pct)}`]), 'Choisis…')),
          forgeField('Ascendance', h('select', { class: 'field', disabled: cls ? null : true, onchange: (e) => setForge('ascendance', e.target.value) },
            h('option', { value: '' }, 'Peu importe (la meilleure pour ton arme)'), (cls ? cls.asc : []).map((a) => h('option', { value: a.name, selected: forgeC.ascendance === a.name ? true : null }, `${a.name}${pctTxt(a.pct)}`)))),
          forgeField('Arme', armeSel),
          forgeField('Mode', select('mode', [['softcore', 'Normal'], ['hc', 'Hardcore'], ['ssf', 'SSF (solo)'], ['hcssf', 'Hardcore SSF']], 'Normal'))),
        forgeField('Compétence principale', comp, o.competences && o.competences.length ? null : 'Laisse vide : Tandem prend ce qui marche le mieux pour tes choix.'),
        o.competences && o.competences.length ? h('div', { class: 'chips small fg-sugg' }, o.competences.map((k) => h('button', { class: `chip${forgeC.competence === k.fr || forgeC.competence === k.name ? ' on' : ''}`, title: k.name, onclick: () => setForge('competence', forgeC.competence === k.fr ? '' : k.fr) }, `${k.fr}${pctTxt(k.pct)}`))) : null,
        found ? h('p', { class: 'note' }, `${found} personnages du classement jouent ${[forgeC.ascendance || o.ascendance, forgeC.arme && (armes.find((w) => w.name === forgeC.arme) || {}).fr].filter(Boolean).join(' avec ') || 'ça'}.`) : null,
        h('section', { class: 'bd-sec' }, h('h4', {}, 'Objectif'), forgeChips('objectif', [['Leveling', 'Leveling'], ['Fin de jeu', 'Fin de jeu'], ['Boss', 'Boss'], ['Nettoyage rapide', 'Nettoyage rapide'], ['Défensif', 'Très solide'], ['', 'Polyvalent']])),
        h('section', { class: 'bd-sec' }, h('h4', {}, 'Budget'), forgeChips('budget', [['faible', 'Faible (sans unique cher)'], ['moyen', 'Moyen'], ['élevé', 'Élevé']])),
        h('section', { class: 'bd-sec' }, h('h4', {}, 'Défense préférée'), forgeChips('defense', [['', 'Peu importe'], ['armure', 'Armure'], ['évasion', 'Évasion'], ['bouclier d\'énergie', 'Bouclier d\'énergie'], ['hybride', 'Hybride']])),
        h('section', { class: 'bd-sec' }, h('h4', {}, 'Difficulté'), forgeChips('difficulte', [['', 'Peu importe'], ['facile', 'Simple à jouer'], ['moyen', 'Normal'], ['exigeant', 'Exigeant mais fort']])),
        forgeField('Autre chose ?', h('textarea', { class: 'field', rows: 2, placeholder: 'Ex. : je débute, je déteste les créatures, je veux jouer à distance, j\'ai 20 divins…', oninput: (e) => { forgeC.notes = e.target.value; } }, forgeC.notes)),
        h('p', { class: 'note fg-about' }, 'Tandem lit les vrais joueurs qui ont fait ces choix (3 ou 4 personnages entiers sur poe.ninja), puis Sonnet écrit le build : gemmes et soutiens, leveling détaillé du niveau 1 à la fin de jeu (avec ce qu\'on met en attendant), ascendance, arbre à zoomer étape par étape, stats à viser, défenses, équipement par budget, et 3 ou 4 variantes. Compte 2 à 4 minutes ; tu peux continuer à jouer.'),
        h('div', { class: 'fg-go' },
          h('button', { class: 'btn primary', disabled: forgeC.classe || forgeC.competence ? null : true, title: forgeC.classe || forgeC.competence ? '' : 'Choisis au moins une classe ou une compétence', onclick: createForge }, icon('sparkle'), 'Créer le build complet'))));
  }

  function viewBuildDetail() {
    const b = gameBuilds().find((x) => x.id === buildDetail);
    if (!b) { buildDetail = null; return null; }
    const s = b.synth;
    const hasTree = !!(b.trees && b.trees.length);
    if (buildTab === 'arbre' && !hasTree) buildTab = 'resume';
    const tabsEl = h('nav', { class: 'bd-tabs' }, BUILD_TABS.filter(([id]) => id !== 'arbre' || hasTree).map(([id, l]) => h('button', { class: buildTab === id ? 'on' : '', onclick: () => { buildTab = id; renderPanel(); } }, l)));
    let body;
    if (!s) body = h('div', { class: 'bl-empty' }, synthState(b) || h('span', {}, 'Pas encore de synthèse.'), h('p', {}, b.forge ? 'Tandem lit les vrais joueurs sur poe.ninja, puis Sonnet écrit le build complet et ses variantes (2 à 4 minutes). Tu peux fermer cette fenêtre, continuer à jouer et à discuter : le build arrive dans ta bibliothèque.' : 'La synthèse se fait une fois, en arrière-plan, avec Sonnet. Tu peux continuer à jouer et à discuter pendant ce temps.'));
    else if (buildTab === 'gemmes') body = bdGems(s);
    else if (buildTab === 'mecaniques') body = bdMechanics(s);
    else if (buildTab === 'progression') body = bdProgress(s, b);
    else if (buildTab === 'alternatives') body = bdAlts(b, s);
    else if (buildTab === 'arbre') body = bdTree(b, s);
    else body = bdSummary(b, s);
    const fiche = b.ficheId && S.fiches.find((f) => f.id === b.ficheId);
    const still = lastModal === `bd:${b.id}`; // l'animation d'ouverture une seule fois, pas à chaque rendu
    shownModal = `bd:${b.id}`;
    return h('div', { class: `modal bd${buildTab === 'arbre' && treeBig ? ' tree-big' : ''}${still ? ' still' : ''}`, role: 'dialog', 'aria-label': b.title },
      h('div', { class: 'modal-head' },
        iconBtn('back', 'Retour aux builds', () => { buildDetail = null; buildsOpen = true; renderPanel(); }),
        h('div', { class: 'bd-title' }, h('b', {}, b.title), h('small', {}, [b.category, s && s.classe && [s.classe, s.ascendance].filter(Boolean).join(' · ')].filter(Boolean).join(' — '))),
        h('span', { class: 'spacer' }),
        b.followed ? h('span', { class: 'tag ok' }, icon('check'), 'Suivi') : h('button', { class: 'btn primary', onclick: () => buildAction(api.followBuildEntry, b.id) }, icon('pin'), 'Suivre'),
        iconBtn('close', 'Fermer', () => { buildDetail = null; renderPanel(); })),
      s ? tabsEl : null,
      h('div', { class: 'modal-scroll bd-body' }, body,
        h('div', { class: 'bd-foot' },
          fiche ? h('button', { class: 'btn ghost', onclick: () => { buildDetail = null; modalFiche = fiche.id; renderPanel(); } }, icon('cards'), 'Fiche complète') : null,
          b.url ? h('button', { class: 'btn ghost', onclick: () => api.openExternal(b.url) }, icon('ext'), 'Guide source') : null,
          s ? h('button', { class: 'btn ghost', title: 'Copie un code à envoyer à un ami : il le colle dans sa bibliothèque', onclick: () => shareBuild(b) }, icon(Date.now() - sharedAt < 2000 ? 'check' : 'ext'), Date.now() - sharedAt < 2000 ? 'Code copié' : 'Partager') : null,
          h('button', { class: 'btn ghost', title: b.forge ? 'Relire les vrais joueurs et réécrire le build avec les mêmes choix' : 'Refaire la synthèse avec Sonnet', onclick: () => buildAction(api.resynthBuild, b.id) }, icon('refresh'), b.forge ? 'Refaire le build' : 'Refaire la synthèse'),
          h('select', { class: 'field cat-pick', title: 'Catégorie', onchange: (e) => buildAction(api.setBuildCategory, b.id, e.target.value) }, BUILD_CATS.map((c) => h('option', { value: c, selected: b.category === c ? true : null }, c))))));
  }
  const bdList = (title, items) => (items && items.length ? h('section', { class: 'bd-sec' }, h('h4', {}, title), h('ul', {}, items.map((x) => h('li', {}, x)))) : null);
  function bdSummary(b, s) {
    const lvl = persoLevel(), step = stepFor(s, lvl);
    const quick = [...(s.questions || []), 'Je manque de dégâts, je change quoi ?', 'Je meurs trop, comment survivre ?', 'Je bloque sur un boss, comment le jouer ?'].slice(0, 6);
    return h('div', { class: 'bd-sum' },
      h('p', { class: 'lead' }, s.resume),
      h('div', { class: 'facts' },
        s.aptitude ? h('span', {}, h('small', {}, 'Aptitude'), gemLink(s, s.aptitude, 'v')) : null,
        s.style ? h('span', {}, h('small', {}, 'Style'), h('span', { class: 'v' }, s.style)) : null,
        s.difficulte ? h('span', {}, h('small', {}, 'Difficulté'), h('span', { class: 'v' }, s.difficulte)) : null,
        s.budget ? h('span', {}, h('small', {}, 'Budget'), h('span', { class: 'v' }, s.budget)) : null),
      step ? h('div', { class: 'now' }, h('small', {}, `Tu es niveau ${lvl} : ${step.titre}`), step.texte) : null,
      h('div', { class: 'two' }, bdList('Forces', s.forces), bdList('Faiblesses', s.faiblesses)),
      bdList('Ce que font les vrais joueurs', s.preuves),
      s.stats_cibles && s.stats_cibles.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Stats à viser'),
        h('div', { class: 'facts' }, s.stats_cibles.map((x) => h('span', {}, h('small', {}, x.stat), h('span', { class: 'v' }, x.valeur))))) : null,
      s.inconnues && s.inconnues.length ? h('p', { class: 'note warn-note' }, `À vérifier : poe2db ne connaît pas ${s.inconnues.join(', ')}. Demande à Tandem si tu as un doute.`) : null,
      bdMeta(b),
      b.sources && b.sources.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Construit à partir de'),
        h('div', { class: 'src-list' }, b.sources.map((x) => h('button', { class: 'linkbtn', title: x.url, onclick: () => api.openExternal(x.url) }, icon('ext'), x.titre)))) : null,
      h('section', { class: 'bd-sec' }, h('h4', {}, 'Vérifier mon personnage à l\'écran'),
        h('p', { class: 'note', style: { margin: '0 0 6px' } }, canSee() ? 'Ouvre l\'écran dans le jeu, puis ouvre Tandem et clique : il compare les dernières secondes de ton écran avec ce build.' : 'Choisis d\'abord la fenêtre de ton jeu (en haut du panneau) pour qu\'il puisse regarder.'),
        h('div', { class: 'check-row' }, [['Mes gemmes', 'le panneau des gemmes (aptitudes et soutiens)'], ['Mon arbre passif', 'l\'arbre passif'], ['Mon équipement', 'mon inventaire et mon équipement']].map(([l, what]) =>
          h('button', { class: 'btn', disabled: canSee() ? null : true, onclick: () => checkScreen(b, what) }, icon('eye'), l)))),
      h('section', { class: 'bd-sec' }, h('h4', {}, 'Demander à Tandem'),
        h('div', { class: 'quick' }, quick.map((q) => h('button', { class: 'suggest', onclick: () => askAbout(`À propos de mon build « ${b.title} » : ${q}`) }, q)))));
  }
  function checkScreen(b, what) {
    buildsOpen = false; buildDetail = null; tab = 'chat';
    // une seule image nette (pleine taille) : un écran de gemmes ou d'arbre se lit mieux qu'un clip réduit, pour moins de jetons
    ask({ text: `Regarde mon écran : j'ai ouvert ${what}. Compare avec mon build suivi « ${b.title} » et mon niveau : ce qui est bon, ce qui manque ou est mal placé, et les 3 changements à faire en priorité, avec les noms exacts.`, look: 'capture', from: 'text', useMark: true });
  }
  function buildAsText(s) {
    const L = [`${s.titre} — ${[s.classe, s.ascendance].filter(Boolean).join(' / ')}`];
    for (const g of s.gemmes) L.push(`${g.aptitude}${g.soutiens.length ? ` : ${g.soutiens.join(' > ')}` : ''}`);
    if (s.esprit.length) L.push(`Esprit : ${s.esprit.map((g) => `${g.gemme}${g.soutiens.length ? ` (${g.soutiens.join(', ')})` : ''}`).join(' ; ')}`);
    if (s.ascendance_ordre.length) L.push(`Ascendance : ${s.ascendance_ordre.join(' → ')}`);
    return L.join('\n');
  }
  async function copyBuild(s) {
    try { await navigator.clipboard.writeText(buildAsText(s)); copiedAt = Date.now(); renderPanel(); setTimeout(() => renderPanel(), 2100); } catch { flashError('Copie impossible.'); }
  }
  function bdGems(s) {
    return h('div', {},
      h('div', { class: 'bd-tools' }, h('button', { class: 'btn ghost', onclick: () => copyBuild(s) }, icon(Date.now() - copiedAt < 2000 ? 'check' : 'cards'), Date.now() - copiedAt < 2000 ? 'Copié' : 'Copier le build')),
      s.gemmes.map((g) => h('div', { class: 'gem-row' },
        h('div', { class: 'gem-main' }, gemLink(s, g.aptitude, 'gem big'), g.role ? h('span', { class: 'tag' }, g.role) : null),
        g.soutiens.length ? h('div', { class: 'gem-sup' }, g.soutiens.map((x, i) => h('span', { class: 'sup' }, h('i', {}, String(i + 1)), gemLink(s, x)))) : null,
        g.note ? h('p', { class: 'note' }, g.note) : null)),
      s.esprit.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Gemmes d\'esprit'),
        s.esprit.map((g) => h('div', { class: 'gem-row' }, h('div', { class: 'gem-main' }, gemLink(s, g.gemme, 'gem big spirit')),
          g.soutiens.length ? h('div', { class: 'gem-sup' }, g.soutiens.map((x, i) => h('span', { class: 'sup' }, h('i', {}, String(i + 1)), gemLink(s, x)))) : null,
          g.note ? h('p', { class: 'note' }, g.note) : null))) : null,
      Object.keys(s.liens || {}).length ? h('p', { class: 'note' }, 'Les noms soulignés ouvrent la gemme sur poe2db, en français.') : null);
  }
  function bdMechanics(s) {
    return h('div', {},
      s.mecaniques.map((m, i) => h('div', { class: 'mech' }, h('span', { class: 'num' }, String(i + 1)), h('div', {}, h('b', {}, m.titre), h('p', {}, m.texte)))),
      bdList('Jouer le build', s.jouer), bdList('Erreurs à éviter', s.erreurs));
  }
  function bdProgress(s, b) {
    const lvl = persoLevel();
    return h('div', {},
      s.etapes.length ? h('section', { class: 'bd-sec' }, h('h4', {}, lvl ? `Étapes (tu es niveau ${lvl})` : 'Étapes'),
        h('ol', { class: 'steps' }, s.etapes.map((e, i) => {
          const here = lvl && e.de && e.a && lvl >= e.de && lvl <= e.a, past = lvl && e.a && lvl > e.a;
          const done = (b.done || []).includes(i);
          return h('li', { class: `${here ? 'here' : past ? 'past' : ''}${done ? ' done' : ''}` },
            h('button', { class: 'step-check', role: 'checkbox', 'aria-checked': done ? 'true' : 'false', title: done ? 'Marquer comme à faire' : 'Marquer comme fait', onclick: () => buildAction(api.toggleBuildStep, b.id, i) }, done ? icon('check') : null),
            h('b', {}, `${e.de || e.a ? `Niv. ${e.de || '?'}–${e.a || '?'} · ` : ''}${e.titre}`), h('p', {}, e.texte),
            e.gemmes && e.gemmes.length ? h('div', { class: 'step-gems' }, e.gemmes.map((g) => h('div', {}, gemLink(s, g.aptitude, 'gem'), g.soutiens.length ? h('small', {}, ` + ${g.soutiens.join(', ')}`) : null))) : null,
            e.en_attendant ? h('p', { class: 'step-wait' }, h('b', {}, 'En attendant : '), e.en_attendant) : null,
            e.arbre || (e.notables && e.notables.length) ? h('div', { class: 'step-tree' },
              h('p', {}, h('b', {}, 'Arbre : '), e.arbre || ''),
              e.notables && e.notables.length ? h('div', { class: 'chips wrap' }, e.notables.map((n) => h('span', { class: 'chip-s' }, n))) : null,
              b.trees && b.trees.length && e.notables && e.notables.length ? h('button', { class: 'linkbtn', onclick: () => { treeSel = { id: b.id, perso: s.arbre_ref || 0, step: i }; buildTab = 'arbre'; renderPanel(); } }, 'Voir dans l\'arbre') : null) : null,
            e.objets ? h('p', { class: 'step-items' }, h('b', {}, 'Objets : '), e.objets) : null);
        }))) : null,
      bdList('Ascendance, dans l\'ordre', s.ascendance_ordre), bdList('Arbre passif', s.passifs), bdList('Défenses', s.defenses),
      s.paliers && s.paliers.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Équipement selon ton budget'),
        s.paliers.map((x) => h('div', { class: 'mech' }, h('div', {}, h('b', {}, x.titre), h('p', {}, x.texte))))) : null,
      s.equipement.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Équipement'),
        h('div', { class: 'gear' }, s.equipement.map((e) => h('div', {}, h('small', {}, e.emplacement), h('span', {}, e.priorite), e.unique ? h('em', {}, e.unique) : null)))) : null);
  }
  // ---------- onglet Arbre ----------
  function loadTree(version) {
    if (!treeData[version]) {
      treeData[version] = { loading: true };
      api.passiveTree(version).then((r) => { treeData[version] = r && r.tree ? { tree: r.tree } : { error: (r && r.error) || 'Arbre indisponible.' }; renderPanel(); })
        .catch((e) => { treeData[version] = { error: e.message }; renderPanel(); });
    }
    return treeData[version];
  }
  async function copyPob(b, t) {
    const r = await api.pobCode(b.id, t.perso);
    if (!r || !r.code) return flashError((r && r.error) || 'Code introuvable.');
    try { await navigator.clipboard.writeText(r.code); pobCopiedAt = Date.now(); renderPanel(); setTimeout(() => renderPanel(), 2100); } catch { flashError('Copie impossible.'); }
  }
  function bdTree(b, s) {
    const ref = s.arbre_ref || (b.trees[0] || {}).perso;
    if (treeSel.id !== b.id) treeSel = { id: b.id, perso: ref, step: null };
    const t = b.trees.find((x) => x.perso === (treeSel.perso || ref)) || b.trees[0];
    const d = loadTree(t.version || '1_0');
    const isRef = t.perso === ref;
    const steps = isRef ? (s.etapes || []).map((e) => e.notables || []) : [];
    const stepIdx = steps.map((x, i) => (x.length ? i : -1)).filter((i) => i >= 0);
    const step = isRef && stepIdx.includes(treeSel.step) ? treeSel.step : null;
    const label = (i) => { const e = s.etapes[i]; return e ? `${e.de || e.a ? `niv. ${e.de || '?'}–${e.a || '?'} · ` : ''}${e.titre}` : ''; };
    const altOf = (p) => (s.alternatives || []).find((a) => a.perso === p);
    const pick = b.trees.length > 1 ? h('select', { class: 'field', title: 'Arbre montré', onchange: (e) => { treeSel = { id: b.id, perso: +e.target.value, step: null }; renderPanel(); } },
      b.trees.map((x) => h('option', { value: x.perso, selected: x.perso === t.perso ? true : null }, `${x.label}${x.perso === ref ? ' — modèle du build' : altOf(x.perso) ? ` — variante « ${altOf(x.perso).titre} »` : ''}`))) : null;
    const head = h('div', { class: 'tree-head' },
      h('p', { class: 'note' }, isRef ? 'L\'arbre du personnage qui sert de modèle, tel qu\'il le joue. Choisis une étape : en jaune ce qu\'on prend pendant l\'étape, en bleu ce qui est déjà pris.' : 'L\'arbre de ce personnage, tel qu\'il le joue.'),
      pick,
      stepIdx.length ? h('div', { class: 'chips tree-steps' },
        h('button', { class: `chip${step == null ? ' on' : ''}`, onclick: () => { treeSel.step = null; renderPanel(); } }, 'Tout'),
        stepIdx.map((i) => h('button', { class: `chip${step === i ? ' on' : ''}`, title: label(i), onclick: () => { treeSel.step = i; renderPanel(); } }, s.etapes[i].de || s.etapes[i].a ? `${s.etapes[i].de || '?'}–${s.etapes[i].a || '?'}` : String(i + 1)))) : null);
    if (d.loading) return h('div', {}, head, h('div', { class: 'tree-wait' }, h('span', { class: 'spinner' }), 'Chargement de l\'arbre (Path of Building)…'));
    if (d.error) return h('div', {}, head, h('p', { class: 'note warn-note' }, d.error));
    if (!treeView) treeView = TandemTree.create({ height: 380 });
    treeView.el.classList.toggle('big', treeBig);
    const plan = treeView.set({ tree: d.tree, nodes: t.nodes, cls: t.cls, asc: t.asc, steps, step, label });
    const N = d.tree.nodes;
    const byName = {};
    for (const id of plan.A) if (N[id].n) byName[N[id].n.toLowerCase()] = N[id];
    const pts = [...plan.A].filter((id) => !N[id].a).length;
    const tools = h('div', { class: 'tree-tools' },
      iconBtn('plus', 'Zoomer', () => treeView.zoomIn()),
      h('button', { class: 'icon-btn', title: 'Dézoomer', 'aria-label': 'Dézoomer', onclick: () => treeView.zoomOut() }, h('span', { class: 'minus' }, '−')),
      h('button', { class: 'btn ghost', title: step != null ? 'Revenir sur l\'étape choisie' : 'Voir tout l\'arbre pris', onclick: () => treeView.fit() }, 'Recentrer'),
      t.asc ? h('button', { class: 'btn ghost', title: `Voir l'ascendance ${t.asc}`, onclick: () => treeView.fitAsc() }, 'Ascendance') : null,
      h('button', { class: 'btn ghost', onclick: () => { treeBig = !treeBig; renderPanel(); setTimeout(() => treeView.fit(), 60); } }, icon('open'), treeBig ? 'Réduire' : 'Agrandir'),
      h('span', { class: 'spacer' }),
      h('span', { class: 'tree-legend' }, step != null ? [h('i', { class: 'lg-done' }), 'déjà pris', h('i', { class: 'lg-now' }), 'à prendre', h('i', { class: 'lg-later' }), 'plus tard'] : [h('i', { class: 'lg-done' }), 'pris', h('i', { class: 'lg-asc' }), 'ascendance']));
    const notableRow = (n) => h('div', { class: 'tree-notable' }, h('b', {}, n.n, n.t === 'k' ? h('span', { class: 'tag' }, 'clé de voûte') : null), (n.s || []).map((x) => h('small', {}, x)));
    let detail;
    if (step != null) {
      const e = s.etapes[step];
      const list = (e.notables || []).map((nm) => byName[String(nm).toLowerCase()]).filter(Boolean);
      detail = h('section', { class: 'bd-sec' }, h('h4', {}, label(step)),
        e.arbre ? h('p', {}, e.arbre) : null,
        list.map(notableRow),
        step === stepIdx[stepIdx.length - 1] && plan.rest ? h('p', { class: 'note' }, `Plus ${plan.rest} petits passifs et attributs à remplir sur le chemin (en bleu clair sur l'arbre).`) : null);
    } else {
      const keys = [...plan.A].map((id) => N[id]).filter((n) => !n.a && n.t === 'k');
      const asc = [...plan.A].map((id) => N[id]).filter((n) => n.a && n.t === 'n');
      detail = h('div', {},
        keys.length ? h('section', { class: 'bd-sec' }, h('h4', {}, 'Clés de voûte'), keys.map(notableRow)) : null,
        asc.length ? h('section', { class: 'bd-sec' }, h('h4', {}, `Ascendance ${t.asc}`), asc.map(notableRow)) : null,
        h('section', { class: 'bd-sec' }, h('h4', {}, 'Tous les notables'),
          h('div', { class: 'chips wrap' }, [...plan.A].map((id) => N[id]).filter((n) => !n.a && n.t === 'n').map((n) => h('span', { class: 'chip-s', title: (n.s || []).join('\n') }, n.n)))));
    }
    const missing = steps.flat().filter((nm) => !byName[String(nm).toLowerCase()]);
    return h('div', { class: 'tree-tab' }, head,
      h('p', { class: 'note' }, `${pts} points dans l'arbre · ${t.label}. Glisse pour te déplacer, molette pour zoomer, survole un passif pour le lire.${isRef && s.pace ? ' Les notables de chaque étape tiennent dans les points que tu as à ce niveau (environ niveau − 1, plus les points de quêtes).' : ''}`),
      treeView.el, tools, detail,
      missing.length ? h('p', { class: 'note warn-note' }, `Pas trouvés dans cet arbre : ${[...new Set(missing)].join(', ')}.`) : null,
      h('div', { class: 'check-row' },
        t.hasCode ? h('button', { class: 'btn', title: 'Copie le code à coller dans Path of Building 2 (Importer)', onclick: () => copyPob(b, t) }, icon(Date.now() - pobCopiedAt < 2000 ? 'check' : 'cards'), Date.now() - pobCopiedAt < 2000 ? 'Code copié' : 'Copier pour Path of Building') : null,
        t.treeUrl ? h('button', { class: 'btn ghost', onclick: () => api.openExternal(t.treeUrl) }, icon('ext'), 'Arbre sur pathofexile.com') : null,
        t.url ? h('button', { class: 'btn ghost', onclick: () => api.openExternal(t.url) }, icon('ext'), 'Fiche poe.ninja') : null),
      h('p', { class: 'note' }, 'Données de l\'arbre : Path of Building Community (licence MIT). Noms des passifs en anglais, comme dans Path of Building.'));
  }
  function bdAlts(b, s) {
    if (!s.alternatives.length) return h('p', { class: 'note' }, 'Pas d\'alternative dans la synthèse.');
    return h('div', {}, s.alternatives.map((a) => h('div', { class: 'alt' },
      h('div', { class: 'alt-top' }, h('b', {}, a.titre), h('span', { class: 'tag' }, a.categorie)),
      a.idee ? h('p', {}, a.idee) : null, a.pour ? h('p', { class: 'note' }, `Pour : ${a.pour}`) : null,
      a.gemmes && a.gemmes.length ? h('div', { class: 'alt-gems' }, a.gemmes.map((g) => h('div', {}, gemLink(s, g.aptitude, 'gem'), g.soutiens.length ? h('small', {}, ` + ${g.soutiens.join(', ')}`) : null))) : null,
      a.changer && a.changer.length ? h('ul', { class: 'alt-change' }, a.changer.map((x) => h('li', {}, x))) : null,
      h('div', { class: 'check-row' },
        b.forge ? h('button', { class: 'btn primary', title: 'Un build complet de cette variante, à partir des vrais joueurs', onclick: () => forgeVariant(b, a) }, icon('sparkle'), 'Créer cette variante en entier') : null,
        h('button', { class: b.forge ? 'btn ghost' : 'btn', onclick: () => askVariant(b, a) }, icon('chat'), b.forge ? 'En parler' : 'Demander cette variante')))));
  }

  // ---------- conversation ----------
  function viewChat() {
    const wrap = h('div', { class: 'chat' });
    const hist = S.game.history || [];
    if (S.game.build) wrap.append(buildBar(S.game.build));
    const sess = S.mod && S.mod.status && S.mod.status.session;
    if (sess && sess.active && sess.minutes >= 5) wrap.append(sessionBar(sess));
    if (!hist.length && !busy) wrap.append(emptyChat());
    for (const m of hist) wrap.append(msgEl(m));
    if (busy) wrap.append(liveEl());
    if (notice) wrap.append(h('div', { class: 'msg-note' }, notice, noticeAction ? h('button', { class: 'btn note-act', onclick: () => { const a = noticeAction; notice = null; noticeAction = null; ask({ text: a.ask, look: null, from: 'text' }); } }, icon('sparkle'), noticeAction.label) : null));
    if (lastError) wrap.append(h('div', { class: 'msg-error' }, lastError));
    return wrap;
  }
  // Le build que Claude suit pour te guider : rappelé en haut de la conversation.
  function sessionBar(s) {
    const t = s.minutes >= 60 ? `${Math.floor(s.minutes / 60)} h ${String(s.minutes % 60).padStart(2, '0')}` : `${s.minutes} min`;
    const tip = [s.zones.length ? `Temps passé : ${s.zones.map((z) => `${z.zone} ${z.minutes} min`).join(', ')}` : '', s.mortsZones.length ? `Morts : ${s.mortsZones.map((z) => `${z.zone} ×${z.n}`).join(', ')}` : ''].filter(Boolean).join('\n');
    return h('div', { class: 'sessbar', title: tip },
      h('span', {}, h('b', {}, 'Session'), ` ${t}`),
      h('span', {}, s.niveaux > 0 ? `+${s.niveaux} niv.${s.parHeure ? ` · ${String(s.parHeure).replace('.', ',')}/h` : ''}` : `niv. ${s.a}`),
      h('span', { class: s.morts >= 3 ? 'warn' : '' }, `${s.morts} mort${s.morts > 1 ? 's' : ''}`),
      h('button', { class: 'btn ghost', title: 'Demander un point sur ta session', onclick: () => ask({ text: 'Fais un point rapide sur ma session en cours : mon rythme est-il bon pour mon niveau, où je perds du temps ou je meurs, et quoi faire ensuite ?', look: null, from: 'text' }) }, 'Mon rythme ?'));
  }
  function buildBar(b) {
    const e = b.id && gameBuilds().find((x) => x.id === b.id);
    const step = e && stepFor(e.synth, persoLevel());
    return h('div', { class: 'buildbar' }, icon('pin'),
      h('span', { class: 'bb-t', title: b.title }, h('small', {}, step ? `Build suivi · niv. ${persoLevel()} : ${step.titre}` : `Build suivi${e ? ` · ${e.category}` : ''}`), b.title),
      e ? h('button', { class: 'plus-btn', title: 'Détails : gemmes, comment il marche, progression, alternatives', onclick: () => openBuild(e.id) }, icon('plus'))
        : b.ficheId && S.fiches.some((f) => f.id === b.ficheId) ? h('button', { class: 'btn ghost', onclick: () => { modalFiche = b.ficheId; renderPanel(); } }, 'Fiche') : null,
      h('button', { class: 'btn ghost', title: 'Ne plus suivre ce build (la conversation continue)', onclick: async () => { S = await api.removeBuild(); renderAll(); } }, 'Ne plus suivre'));
  }
  function emptyChat() {
    const g = S.game;
    const ideas = g.key === 'general'
      ? ['Choisis ton jeu en haut, puis pose ta question', 'Quels sont les meilleurs jeux coop du moment ?']
      : [`Je débute sur ${g.name}, par quoi je commence ?`, 'Regarde mon écran : que dois-je faire ?', `Quelle est la méta actuelle sur ${g.name} ?`];
    const hk = S.settings.hotkeys;
    return h('div', { class: 'empty' },
      h('div', { class: 'big' }, logo()),
      h('h3', {}, `${name()} est prêt.`),
      h('p', {}, 'Écris ou parle-lui. Il voit ton écran en direct (une capture ou les dernières secondes), cherche sur le web et te prépare des fiches à garder à l\'écran.'),
      h('div', { class: 'suggests' }, ideas.map((t) => h('button', {
        class: 'suggest',
        onclick: () => {
          if (/^Choisis ton jeu/.test(t)) return openPicker();
          if (/^Regarde mon écran/.test(t)) return ask({ text: t, look: canSee() ? lookMode() : null, from: 'text', useMark: true });
          ask({ text: t, look: visionOn && canSee() ? lookMode() : null, from: 'text', useMark: true });
        },
      }, t))),
      h('div', { class: 'keys' },
        hk.talk ? h('span', {}, h('kbd', {}, hk.talk), ' parler') : null,
        hk.look ? h('span', {}, h('kbd', {}, hk.look), ' regarde mon écran') : null,
        hk.overlay ? h('span', {}, h('kbd', {}, hk.overlay), ' ouvrir / fermer') : null));
  }
  function msgEl(m) {
    if (m.role === 'user') {
      return h('div', { class: 'msg user' },
        m.preview ? h('div', { class: 'capwrap' }, h('img', { class: 'cap', src: m.preview, alt: m.look === 'clip' ? 'Dernière image du clip' : 'Capture du jeu' }),
          m.look === 'clip' ? h('span', { class: 'capbadge' }, icon('film'), `${m.clipSeconds || ''} s`) : null)
          : m.hadImage ? h('div', { class: 'kind' }, m.look === 'clip' ? 'Clip des dernières secondes joint' : 'Capture du jeu jointe') : null,
        m.kind ? h('div', { class: 'kind' }, `Fiche · ${KIND_LABEL[m.kind] || m.kind}`) : null,
        h('div', { class: 'md', html: md(m.text) }));
    }
    const f = m.ficheId ? S.fiches.find((x) => x.id === m.ficheId) : null;
    return h('div', { class: 'msg bot' },
      h('div', { class: 'who' }, logo(), name(), m.coach ? h('span', { class: 'coach-tag' }, 'coach') : null, h('span', {}, `· ${timeAgo(m.ts)}`)),
      h('div', { class: 'md', html: md(m.text) }),
      f ? h('div', { style: { marginTop: '9px' } }, ficheCard(f)) : null,
      m.followBuild ? h('div', { class: 'follow-note' }, icon('pin'), 'Build suivi : je m\'en sers pour te guider aux prochaines questions.') : null,
      !f && m.sources && m.sources.length ? sourcesEl(m.sources) : null);
  }
  function liveEl() {
    const v = visible(busy.raw);
    const el = h('div', { class: 'msg bot live' },
      h('div', { class: 'who' }, logo(), name()),
      v.text.trim() ? h('div', { class: 'md caret', html: md(v.text) }) : null,
      (busy.status && !v.text.trim()) || v.fenced
        ? h('div', { class: 'status' }, h('span', { class: 'spinner' }), v.fiche ? 'Je prépare la fiche…' : v.fenced ? 'Je note ça…' : busy.status)
        : null);
    return el;
  }
  function updateLive() {
    if (open && tab === 'chat' && !modalFiche) {
      const old = $('#panel .live');
      if (old) {
        const pb = $('#panel .pbody'), atBottom = pb.scrollHeight - pb.scrollTop - pb.clientHeight < 60;
        old.replaceWith(liveEl());
        if (atBottom) pb.scrollTop = pb.scrollHeight;
      } else renderPanel();
    }
    renderToast();
    renderBubble();
  }

  function composer() {
    const g = S.game, sending = !!busy;
    const ta = h('textarea', { id: 'q', rows: '1', placeholder: rec ? 'Je t\'écoute…' : `Demande à ${name()}…` });
    ta.value = draft;
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`; };
    ta.addEventListener('input', () => { draft = ta.value; grow(); $('#sendBtn').disabled = !draft.trim() && !draftKind && !busy; });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    requestAnimationFrame(grow);
    const see = canSee(), mode = lookMode(), sec = clipSeconds();
    return h('footer', { class: 'composer' },
      h('div', { class: 'chips' }, KINDS.map(([k, label]) => h('button', {
        class: `chip${draftKind === k ? ' on' : ''}`, style: { '--c': `var(--t-${k})` }, title: `Demander une fiche « ${label} »`,
        onclick: () => { draftKind = draftKind === k ? null : k; renderPanel(); $('#q') && $('#q').focus(); },
      }, h('i'), label))),
      h('div', { class: 'inrow' },
        ta,
        iconBtn(visionOn && see && mode === 'clip' ? 'film' : 'eye', see ? (visionOn ? `Il verra ${mode === 'clip' ? `les ${sec} dernières secondes` : 'une capture de ton écran'} (cliquer pour ne rien montrer)` : 'Lui montrer ton écran') : 'Choisis d\'abord ton jeu', () => {
          if (!see) return openPicker();
          visionOn = !visionOn; renderPanel();
        }, visionOn && see ? 'on' : ''),
        iconBtn('mic', rec ? 'Envoyer ce que j\'ai dit' : `Parler (${S.settings.hotkeys.talk || ''})`, () => (rec ? stopRec(true) : startRec('text')), `mic${rec ? ' rec' : ''}`),
        h('button', {
          id: 'sendBtn', class: `send${sending ? ' stop' : ''}`, title: sending ? 'Arrêter' : 'Envoyer (Entrée)',
          disabled: !sending && !draft.trim() && !draftKind ? true : null,
          onclick: () => (sending ? cancelAsk() : submit()),
        }, icon(sending ? 'stop' : 'send'))),
      h('div', { class: 'subline' },
        draftKind ? h('span', {}, `Fiche demandée : ${KIND_LABEL[draftKind]}`)
          : visionOn && see ? h('span', {}, 'Il verra : ', h('button', { class: 'modebtn', title: 'Changer : capture ou clip des dernières secondes', onclick: () => save({ vision: { mode: mode === 'clip' ? 'capture' : 'clip' } }) },
            mode === 'clip' ? `les ${sec} dernières secondes` : 'une capture'))
            : h('span', {}, `${S.settings.engine === 'api' ? 'Clé API' : 'Abonnement Claude'} · ${(MODELS.find((m) => m[0] === S.settings.model) || [0, S.settings.model])[1]}`),
        (g.history || []).length ? h('button', { onclick: clearChat, title: 'Repartir d\'une conversation vide (la mémoire et les fiches restent)' }, 'Nouvelle conversation') : null));
  }
  function submit() {
    const text = draft.trim();
    if (!text && !draftKind) return;
    const kind = draftKind;
    draft = ''; draftKind = null;
    ask({ text, kind, look: (visionOn || kind === 'analyse') && canSee() ? lookMode() : null, from: 'text', useMark: true });
  }
  async function clearChat() {
    S = await api.clearHistory();
    lastError = null;
    renderPanel();
  }

  // ---------- questions ----------
  // look : null (il ne voit rien), 'capture' (l'instant présent) ou 'clip' (les dernières secondes).
  // useMark : le clip montre les secondes d'avant le début de la parole ou l'ouverture de l'overlay.
  async function ask({ text, kind = null, look = null, from = 'text', useMark = false }) {
    lastError = null;
    stopSpeak();
    if (busy) await api.cancel();
    let shot = null;
    if (look && vision && vision.ready()) {
      try { shot = await vision.take({ mode: look, seconds: clipSeconds(), useMark }); } catch { shot = null; }
    }
    const r = await api.ask({ text, kind, vision: look, frames: shot ? shot.frames : null });
    busy = { id: r.id, raw: '', status: !look ? 'Je réfléchis…' : shot && shot.mode === 'clip' ? 'Je regarde les dernières secondes…' : 'Je regarde ton jeu…', from, text };
    renderAll();
    if (!open) showToast();
  }
  async function cancelAsk() { if (busy) { await api.cancel(); busy = null; renderAll(); } }

  api.onAskEvent((ev) => {
    if (!busy || ev.id !== busy.id) return;
    if (ev.type === 'status') { busy.status = ev.text; updateLive(); }
    else if (ev.type === 'reset') { busy.raw = ''; updateLive(); }
    else if (ev.type === 'delta') { busy.raw += ev.text; updateLive(); }
    else if (ev.type === 'done') {
      const from = busy.from;
      busy = null;
      S = ev.state;
      renderAll();
      const shouldSpeak = S.settings.speak === 'always' || (S.settings.speak === 'voice' && (from === 'voice' || from === 'hotkey'));
      if (shouldSpeak) speak(ev.answer);
      if (!open) showToast({ answer: ev.answer, fiche: ev.fiche });
    } else if (ev.type === 'error') {
      busy = null;
      lastError = ev.message;
      renderAll();
      if (!open) showToast({ error: ev.message });
    } else if (ev.type === 'cancelled') {
      busy = null; renderAll();
    }
  });

  // ---------- sélecteur de jeu ----------
  async function openPicker() {
    pickerOpen = true; windowsList = null; modalFiche = null;
    if (!open) setOpen(true);
    renderPanel();
    windowsList = await api.listWindows(false); // liste immédiate, puis les vignettes quand elles arrivent
    if (pickerOpen) renderPanel();
    const full = await api.listWindows(true);
    if (pickerOpen && full.length) { windowsList = full; renderPanel(); }
  }
  function viewPicker() {
    const g = S.game;
    const pick = async (w) => { S = await api.selectGame(w ? { id: w.id, name: w.name } : null); pickerOpen = false; visionOn = !!w && (visionOn || S.settings.visionDefault); renderAll(); };
    const others = S.games.filter((x) => x.key !== g.key);
    const nameInput = h('input', { id: 'gameName', class: 'field', value: g.key === 'general' ? '' : g.name, placeholder: 'Nom du jeu', maxlength: '48' });
    return h('div', { class: 'picker' },
      h('div', { class: 'picker-head' }, h('h3', {}, 'Quelle fenêtre est ton jeu ?'), iconBtn('close', 'Fermer', () => { pickerOpen = false; renderPanel(); })),
      h('div', { class: 'picker-scroll' },
        h('p', { class: 'note', style: { margin: '0 0 8px' } }, 'Choisis la fenêtre de ton jeu (de préférence en plein écran sans bordure). Tandem garde les dernières secondes de l\'écran dans sa mémoire pour te répondre ; rien ne part vers Claude tant que tu ne lui parles pas.'),
        windowsList == null ? h('div', { class: 'status' }, h('span', { class: 'spinner' }), 'Je liste les fenêtres…')
          : h('div', { class: 'win-grid' }, windowsList.map((w) => h('button', { class: `win${w.id === g.sourceId ? ' on' : ''}`, title: w.name, onclick: () => pick(w) },
            h('div', { class: 'thumb', style: w.thumb ? { backgroundImage: `url("${w.thumb}")` } : {} }),
            h('div', { class: 'wn' }, w.icon ? h('img', { src: w.icon, alt: '' }) : null, h('span', {}, w.name))))),
        g.key !== 'general' ? [
          h('h4', {}, 'Nom du jeu'),
          h('div', { class: 'add-row' }, nameInput, h('button', { class: 'btn', onclick: async () => { S = await api.renameGame(nameInput.value); renderAll(); } }, 'Renommer')),
        ] : null,
        others.length ? [h('h4', {}, 'Mes jeux'), h('div', { class: 'rowlist' }, others.map((x) => h('button', { class: 'rowbtn', onclick: async () => { S = await api.switchGame(x.key); pickerOpen = false; renderAll(); } },
          x.key === 'general' ? 'Général (aucun jeu)' : x.name, h('small', {}, x.hasWindow ? 'fenêtre connue' : ''))))] : null,
        g.key !== 'general' ? h('div', { style: { marginTop: '12px' } }, h('button', { class: 'btn ghost', onclick: () => pick(null) }, 'Aucun jeu (Général)')) : null));
  }

  // ---------- onglet fiches ----------
  function viewFiches() {
    const g = S.game;
    let list = S.fiches;
    if (ficheFilter.game === 'current') list = list.filter((f) => f.gameKey === g.key);
    else if (ficheFilter.game !== 'all') list = list.filter((f) => f.gameKey === ficheFilter.game);
    if (ficheFilter.type) list = list.filter((f) => f.type === ficheFilter.type);
    const gameOpts = [['current', `Jeu en cours (${g.name})`], ['all', 'Tous les jeux'], ...S.games.filter((x) => x.key !== g.key).map((x) => [x.key, x.name])];
    const sel = h('select', { onchange: (e) => { ficheFilter.game = e.target.value; renderPanel(); } }, gameOpts.map(([v, l]) => h('option', { value: v, selected: ficheFilter.game === v ? true : null }, l)));
    const memInput = h('input', { id: 'memAdd', class: 'field', placeholder: `Ajouter une info (ex. « je joue Jinx, rang or »)`, maxlength: '240' });
    const addMem = async () => { if (!memInput.value.trim()) return; S = await api.addMemory(memInput.value.trim()); renderPanel(); $('#memAdd') && $('#memAdd').focus(); };
    memInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addMem(); });
    const pinned = S.fiches.filter((f) => f.pinned).length;
    return h('div', { class: 'list-wrap' },
      h('div', { class: 'mem' },
        h('h3', {}, icon('brain'), `Ce que ${name()} retient${g.key === 'general' ? '' : ` sur ${g.name}`}`),
        h('p', { class: 'sub' }, 'Il s\'en sert pour tes prochaines questions. Il ajoute lui-même ce qui compte ; tu peux corriger ici.'),
        g.memory.length ? h('ul', {}, g.memory.map((m, i) => h('li', {}, h('span', {}, m.text), iconBtn('close', 'Oublier', async () => { S = await api.deleteMemory(i); renderPanel(); })))) : null,
        h('div', { class: 'add-row' }, memInput, h('button', { class: 'btn', onclick: addMem }, icon('plus'), 'Ajouter'))),
      h('div', { class: 'filters' }, sel,
        h('button', { class: `chip${!ficheFilter.type ? ' on' : ''}`, style: { '--c': 'var(--accent)' }, onclick: () => { ficheFilter.type = null; renderPanel(); } }, 'Toutes'),
        KINDS.map(([k, l]) => h('button', { class: `chip${ficheFilter.type === k ? ' on' : ''}`, style: { '--c': `var(--t-${k})` }, onclick: () => { ficheFilter.type = ficheFilter.type === k ? null : k; renderPanel(); } }, h('i'), l))),
      h('div', { class: 'note' }, `${pinned}/${MAX_PINS} épinglées · une fiche épinglée reste à l'écran même overlay fermé.`),
      list.length ? list.map((f) => ficheCard(f, { withDelete: true }))
        : h('div', { class: 'none' }, 'Aucune fiche ici. Demande un build, un plan ou un tutoriel dans la conversation : il arrivera ici.'));
  }
  function viewModal(f) {
    return h('div', { class: 'modal' },
      h('div', { class: 'modal-head' },
        iconBtn('back', 'Retour', () => { modalFiche = null; renderPanel(); }),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => togglePin(f) }, icon(f.pinned ? 'unpin' : 'pin'), f.pinned ? 'Désépingler' : 'Épingler'),
        h('button', { class: 'btn ghost danger', onclick: () => deleteFiche(f) }, icon('trash'))),
      h('div', { class: 'modal-scroll' }, h('div', { class: 'fiche', 'data-type': f.type }, ficheHead(f, h('div', { class: 'note', style: { marginTop: '6px' } }, timeAgo(f.createdAt))), ficheBody(f))));
  }

  // ---------- fiches épinglées ----------
  function renderPins() {
    const root = $('#pins');
    const pins = S.fiches.filter((f) => f.pinned);
    root.replaceChildren(...pins.map((f, i) => {
      const pos = f.pos || { x: 24 + i * 26, y: 24 + i * 40 };
      const card = h('div', { class: 'pin', 'data-type': f.type, style: { left: `${Math.min(pos.x, innerWidth - 80)}px`, top: `${Math.min(pos.y, innerHeight - 60)}px` } },
        h('div', { class: 'fiche', 'data-type': f.type }, ficheHead(f, iconBtn('close', 'Désépingler', () => togglePin(f), 'unpin')), ficheBody(f)));
      card.style.setProperty('--c', `var(--t-${f.type})`);
      const head = $('.f-head', card);
      head.addEventListener('pointerdown', (e) => {
        if (!open || e.button !== 0 || e.target.closest('button')) return;
        const r = card.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = (ev) => { card.style.left = `${Math.max(0, Math.min(ev.clientX - dx, innerWidth - 80))}px`; card.style.top = `${Math.max(0, Math.min(ev.clientY - dy, innerHeight - 40))}px`; };
        const up = async () => {
          removeEventListener('pointermove', move); removeEventListener('pointerup', up);
          const r2 = card.getBoundingClientRect();
          const res = await api.updateFiche(f.id, { pos: { x: r2.left, y: r2.top } });
          S = res.state;
        };
        addEventListener('pointermove', move); addEventListener('pointerup', up);
      });
      return card;
    }));
  }

  // ---------- performances ----------
  function syncPerf() {
    const need = (open && tab === 'perf') || (S && S.settings.ui && S.settings.ui.perfHud);
    if (need && !perfTimer) {
      const tick = async () => { perfData = await api.perf(); if (open && tab === 'perf' && !pickerOpen && !modalFiche) refreshPerf(); renderHud(); };
      tick(); perfTimer = setInterval(tick, 1500);
    } else if (!need && perfTimer) { clearInterval(perfTimer); perfTimer = null; }
  }
  function refreshPerf() { const el = $('#panel .perf'); if (el) el.replaceWith(viewPerf()); }
  const pct = (v) => (v == null ? '–' : Math.round(v));
  function tile(label, val, unit, ratio, sub) {
    const cls = ratio == null ? '' : ratio > 0.9 ? 'hot' : ratio > 0.75 ? 'warm' : '';
    return h('div', { class: 'tile' },
      h('div', { class: 'lbl' }, h('span', {}, label), sub ? h('span', {}, sub) : null),
      h('div', { class: 'val' }, val, unit ? h('small', {}, unit) : null),
      ratio != null ? h('div', { class: 'bar' }, h('i', { class: cls, style: { width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` } })) : null);
  }
  function viewPerf() {
    const d = perfData;
    if (!d) return h('div', { class: 'perf' }, h('div', { class: 'status' }, h('span', { class: 'spinner' }), 'Mesure en cours…'));
    const g = d.gpu;
    const pcieWarn = g && g.pcieMax != null && g.pcieHost != null && g.pcieMax < Math.min(4, g.pcieHost);
    return h('div', { class: 'perf' },
      h('div', { class: 'tiles' },
        tile('Processeur', pct(d.cpu), '%', d.cpu / 100),
        tile('Mémoire', d.ram.used.toFixed(1), `/ ${d.ram.total.toFixed(0)} Go`, d.ram.used / d.ram.total),
        g ? tile('Carte graphique', pct(g.util), '%', g.util != null ? g.util / 100 : null, g.clock != null ? `${g.clock} MHz` : '') : null,
        g ? tile('Mémoire vidéo', g.memUsed != null ? (g.memUsed / 1024).toFixed(1) : '–', g.memTotal ? `/ ${(g.memTotal / 1024).toFixed(0)} Go` : '', g.memUsed != null && g.memTotal ? g.memUsed / g.memTotal : null) : null,
        g ? tile('Température GPU', pct(g.temp), '°C', g.temp != null ? g.temp / 90 : null) : null,
        g ? tile('Conso GPU', g.power != null ? Math.round(g.power) : '–', 'W', null, g.pcieGen != null ? `PCIe ${g.pcieGen}${g.pcieMax != null ? `/${g.pcieMax}` : ''}` : '') : null),
      g ? (pcieWarn
        ? h('div', { class: 'alert' }, `Liaison PCIe de la carte graphique bloquée en Gen ${g.pcieMax} (l'ordinateur accepte Gen ${g.pcieHost}) : les jeux tournent nettement moins vite. Redémarre Windows (Redémarrer, pas Arrêter) pour la remettre en état.`)
        : null)
        : h('div', { class: 'note' }, 'Pas de carte NVIDIA détectée (nvidia-smi absent) : seuls le processeur et la mémoire sont affichés.'),
      h('div', { class: 'row', style: { borderBottom: 0 } },
        h('div', { class: 'lab' }, h('b', {}, 'Afficher en permanence'), h('small', {}, 'Une petite barre de stats reste à l\'écran pendant que tu joues.')),
        toggle(!!(S.settings.ui && S.settings.ui.perfHud), async (v) => { S = await api.saveSettings({ ui: { perfHud: v } }); syncPerf(); renderAll(); })),
      h('div', { class: 'note' }, `${d.cpuName ? `${d.cpuName.trim()}${g && g.name ? ` · ${g.name}` : ''}. ` : ''}Pas de compteur d'images par seconde : ${name()} ne s'injecte pas dans le jeu.`));
  }
  function renderHud() {
    const hud = $('#hud');
    const on = S.settings.ui && S.settings.ui.perfHud;
    hud.hidden = !on || !perfData;
    if (hud.hidden) return;
    const pos = (S.settings.ui && S.settings.ui.perfPos) || { x: 16, y: 16 };
    hud.style.left = `${pos.x}px`; hud.style.top = `${pos.y}px`;
    const g = perfData.gpu;
    const pcieWarn = g && g.pcieMax != null && g.pcieHost != null && g.pcieMax < Math.min(4, g.pcieHost);
    hud.replaceChildren(...[
      h('div', {}, h('span', {}, 'CPU'), `${pct(perfData.cpu)} %`),
      g ? h('div', {}, h('span', {}, 'GPU'), `${pct(g.util)} %`) : null,
      g && g.memUsed != null ? h('div', {}, h('span', {}, 'VRAM'), `${(g.memUsed / 1024).toFixed(1)} Go`) : null,
      g && g.temp != null ? h('div', { class: g.temp >= 85 ? 'warn' : '' }, `${Math.round(g.temp)} °C`) : null,
      g && g.power != null ? h('div', {}, `${Math.round(g.power)} W`) : null,
      pcieWarn ? h('div', { class: 'warn' }, `PCIe Gen ${g.pcieMax} !`) : null].filter(Boolean));
  }
  $('#hud').addEventListener('pointerdown', (e) => {
    if (!open || e.button !== 0) return;
    const hud = $('#hud'), r = hud.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => { hud.style.left = `${Math.max(0, ev.clientX - dx)}px`; hud.style.top = `${Math.max(0, ev.clientY - dy)}px`; };
    const up = async () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      const r2 = hud.getBoundingClientRect();
      S = await api.saveSettings({ ui: { perfPos: { x: Math.round(r2.left), y: Math.round(r2.top) } } });
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });

  // ---------- vision en direct ----------
  const canSee = () => !!(S && S.game.sourceId);
  const lookMode = () => ((S.settings.vision && S.settings.vision.mode) === 'capture' ? 'capture' : 'clip');
  const clipSeconds = () => Number(S.settings.vision && S.settings.vision.seconds) || 5;

  // Démarre, relance ou arrête le flux selon le jeu choisi et les réglages.
  async function syncVision(force = false) {
    if (!vision || !S) return;
    const v = S.settings.vision || {};
    const want = !DEMO && v.live && canSee();
    const key = want ? [S.game.key, S.game.windowName, String(S.game.sourceId).startsWith('screen:') ? S.game.sourceId : 'fenetre', v.source, S.display.width, S.display.height].join('|') : '';
    if (!force && key === visionKey) return;
    visionKey = key;
    clearTimeout(visionTimer);
    if (!key) { vision.stop(); return; }
    const src = await api.visionSource();
    if (visionKey !== key) return;
    if (src) vision.start(src); else vision.stop();
  }
  if (vision) {
    vision.onInfo((inf) => {
      if (inf.state === 'lost') { clearTimeout(visionTimer); visionTimer = setTimeout(() => syncVision(true), 3000); } // jeu fermé ou relancé
      if (inf.state === 'live' && inf.black && inf.kind === 'window') { // fenêtre capturée en noir : on regarde l'écran
        api.visionSource({ preferScreen: true }).then((src) => { if (src && visionKey) vision.start(src); });
      }
      if (S) { renderBubble(); refreshVisionStatus(); }
    });
  }

  function visionStatus() {
    const v = S.settings.vision || {};
    if (DEMO) return 'Démo dans le navigateur : pas de capture ici.';
    if (!v.live) return 'Coupée : il ne voit ton écran qu\'au moment où tu lui parles (une capture, pas de clip).';
    if (!canSee()) return 'Choisis d\'abord ton jeu en haut du panneau.';
    const i = vision ? vision.info() : { state: 'off' };
    if (i.state === 'live') {
      const black = i.black ? (i.kind === 'screen' ? ' · image noire : mets le jeu en plein écran sans bordure' : ' · image noire') : '';
      return `Regarde « ${i.label} »${i.w ? ` · ${i.w}×${i.h}` : ''} · ${i.fps} images/s${i.note ? ` (${i.note})` : ''}${black}`;
    }
    if (i.state === 'starting') return 'Démarrage…';
    if (i.state === 'error') return `Capture impossible : ${i.error}`;
    if (i.state === 'lost') return 'Fenêtre du jeu perdue : je la cherche…';
    return 'En attente.';
  }
  function refreshVisionStatus() {
    const el = $('#visionStatus');
    if (el) el.textContent = visionStatus();
  }
  // Aperçu de ce qu'il voit, rafraîchi chaque seconde quand l'onglet Réglages est ouvert.
  function syncPreview() {
    const want = open && tab === 'settings' && !!vision;
    if (want && !previewTimer) previewTimer = setInterval(updatePreview, 1000);
    if (!want && previewTimer) { clearInterval(previewTimer); previewTimer = null; }
    if (want) updatePreview();
  }
  function updatePreview() {
    const img = $('#visionPreview');
    const blob = vision && vision.latestBlob();
    if (!img) return;
    if (!blob) { img.hidden = true; return; }
    const url = URL.createObjectURL(blob);
    img.onload = img.onerror = () => { if (previewUrl && previewUrl !== url) URL.revokeObjectURL(previewUrl); previewUrl = url; };
    img.src = url;
    img.hidden = false;
    refreshVisionStatus();
  }

  function viewVisionSettings() {
    const s = S.settings, v = s.vision || {};
    return h('div', { class: 'group' },
      h('h3', {}, 'Vision'),
      row('Vision en direct', h('span', { id: 'visionStatus' }, visionStatus()), toggle(!!v.live, (x) => save({ vision: { live: x } }))),
      v.live && !DEMO ? h('img', { id: 'visionPreview', class: 'vision-preview', alt: 'Ce que voit Tandem', hidden: true }) : null,
      row('Ce qu\'il reçoit', v.mode === 'capture' ? 'L\'image de l\'instant où tu lui parles.' : 'Une image par seconde : il comprend ce qui vient de se passer.',
        seg([['capture', 'Une capture'], ['clip', 'Un clip']], v.mode === 'capture' ? 'capture' : 'clip', (x) => save({ vision: { mode: x } }))),
      v.mode !== 'capture' ? row('Durée du clip', 'Plus c\'est long, plus la réponse prend un peu de temps.', seg([[3, '3 s'], [4, '4 s'], [5, '5 s']], Number(v.seconds) || 5, (x) => save({ vision: { seconds: x } }))) : null,
      row('Ce qu\'il regarde', v.source === 'window' ? 'Seulement la fenêtre du jeu. Si elle reste noire, il regarde l\'écran à la place.' : 'L\'écran où s\'affiche Tandem : marche avec tous les jeux en plein écran sans bordure.',
        seg([['screen', 'L\'écran'], ['window', 'La fenêtre du jeu']], v.source === 'window' ? 'window' : 'screen', (x) => save({ vision: { source: x } }))),
      row('Avec les questions écrites', 'Valeur de départ de l\'œil dans la zone de saisie.', toggle(s.visionDefault, (x) => { visionOn = x; save({ visionDefault: x }); })),
      row('Avec les questions vocales', 'Le clip montre les secondes juste avant que tu parles, plus l\'instant présent.', toggle(s.voiceVision, (x) => save({ voiceVision: x }))),
      h('div', { class: 'note', style: { padding: '0 0 9px' } }, 'Les images restent quelques secondes dans la mémoire de Tandem, jamais sur le disque. Elles ne partent vers Claude que quand tu lui poses une question.'));
  }

  // ---------- coach en direct ----------
  // Pour économiser : une vérification au plus toutes les N secondes ; aucune quand tu parles, quand
  // l'overlay est ouvert ou qu'une réponse arrive ; écran figé (menu, pause, chargement) : on saute sans
  // rien envoyer ; 2 petites images (il y a 4 s et maintenant) ; plafond par jour.
  const COACH_TICK = 5000, STATIC_DIFF = 2.5;
  let coachTimer = null, coachLast = 0, coachSig = null, coachBusy = false, coachSkips = 0, coachError = '';
  const coachOn = () => !!(S && S.settings.coach && S.settings.coach.on);
  const everyLabel = (sec) => ({ 30: 'toutes les 30 s', 60: 'chaque minute', 120: 'toutes les 2 min', 300: 'toutes les 5 min' }[Number(sec)] || `toutes les ${sec} s`);
  const fmtK = (n) => (n < 1000 ? String(n || 0) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.', ',')} k`);
  const sigDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

  function syncCoach() {
    const want = !DEMO && coachOn();
    if (want && !coachTimer) { coachLast = Date.now(); coachSig = null; coachTimer = setInterval(coachTick, COACH_TICK); }
    else if (!want && coachTimer) { clearInterval(coachTimer); coachTimer = null; coachSig = null; }
  }

  async function coachTick() {
    const c = S.settings.coach || {};
    if (!coachOn() || coachBusy || busy || rec || speaking || open) return;
    const inf = vision ? vision.info() : null;
    if (!inf || inf.state !== 'live' || inf.black) return;
    if (Date.now() - coachLast < (Number(c.every) || 60) * 1000) return;
    const st = S.coachStats || {};
    if (c.maxPerDay && st.checks >= c.maxPerDay) return;
    coachLast = Date.now();
    const sig = vision.signature();
    if (!sig) return;
    if (coachSig && sigDiff(sig, coachSig) < STATIC_DIFF) { coachSkips++; refreshCoachStatus(); return; } // rien ne bouge : rien à envoyer
    coachSig = sig;
    const shot = await vision.take({ mode: 'clip', seconds: 4, step: 4, edge: (S.mod && S.mod.coachEdge) || 640 });
    if (!shot || !shot.frames.length) return;
    coachBusy = true;
    let r = null;
    try { r = await api.coach({ frames: shot.frames }); } catch { r = null; } finally { coachBusy = false; }
    if (!r) return;
    coachError = r.error || '';
    if (r.state) S = r.state; else if (r.stats) S.coachStats = r.stats;
    if (r.alert) {
      renderAll();
      if (!busy && !rec && !open) { // tu t'es mis à parler entre-temps : l'alerte reste dans la conversation
        showToast({ answer: r.alert, coach: true });
        if (c.speak !== false) speak(r.alert);
      }
    } else refreshCoachStatus();
  }

  async function toggleCoach(on = !coachOn()) {
    const patch = { coach: { on } };
    if (on) patch.vision = { live: true };
    await save(patch);
    if (on && !canSee()) { showInfo('Coach activé. Choisis ton jeu en haut du panneau pour qu\'il puisse regarder.'); return; }
    if (!open) showToast({ info: on ? `Coach activé : il regarde ta partie ${everyLabel(S.settings.coach.every)} et ne parle que si c'est important.` : 'Coach coupé.' });
  }

  function coachStatus() {
    const c = S.settings.coach || {}, st = S.coachStats || {};
    if (DEMO) return 'Démo dans le navigateur : le coach ne tourne pas ici.';
    if (!c.on) return `Coupé.${st.checks ? ` Aujourd'hui : ${st.checks} vérifications, ≈ ${fmtK(st.tokens)} jetons.` : ''}`;
    if (!canSee()) return 'Choisis d\'abord ton jeu en haut du panneau.';
    if (c.maxPerDay && st.checks >= c.maxPerDay) return `Plafond du jour atteint (${c.maxPerDay} vérifications) : en pause jusqu'à demain.`;
    const avg = st.checks ? fmtK(Math.round(st.tokens / st.checks)) : '';
    return `Actif, ${everyLabel(c.every)}. Aujourd'hui : ${st.checks || 0}/${c.maxPerDay} vérifications, ${st.alerts || 0} alerte${st.alerts > 1 ? 's' : ''}, ≈ ${fmtK(st.tokens)} jetons${avg ? ` (${avg} par vérification)` : ''}${coachSkips ? ` · ${coachSkips} sautée${coachSkips > 1 ? 's' : ''} (écran figé)` : ''}${coachError ? ` · erreur : ${coachError}` : ''}`;
  }
  function refreshCoachStatus() {
    const el = $('#coachStatus');
    if (el) el.textContent = coachStatus();
  }

  function viewCoachSettings() {
    const c = S.settings.coach || {};
    return h('div', { class: 'group' },
      h('h3', {}, 'Coach en direct'),
      row('Coach en direct', h('span', { id: 'coachStatus' }, coachStatus()), toggle(!!c.on, (x) => toggleCoach(x))),
      row('Fréquence', 'Plus c\'est espacé, moins ça consomme.', seg([[30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min']], Number(c.every) || 60, (x) => save({ coach: { every: x } }))),
      row('Modèle du coach', 'Sonnet, comme le reste. Chaque vérification compte dans ton abonnement : espace-les (2 ou 5 min) pour économiser.', h('span', { class: 'pill' }, 'Sonnet 5.5')),
      row('Plafond par jour', 'Au-delà, il se met en pause jusqu\'au lendemain.', seg([[60, '60'], [120, '120'], [300, '300']], Number(c.maxPerDay) || 120, (x) => save({ coach: { maxPerDay: x } }))),
      row('Il te prévient', null, seg([['voice', 'À voix haute'], ['text', 'Par écrit']], c.speak === false ? 'text' : 'voice', (x) => save({ coach: { speak: x === 'voice' } }))),
      h('div', { class: 'note', style: { padding: '0 0 9px' } }, 'Pour économiser : 2 petites images (il y a 4 s et maintenant), sans recherche web ni historique. Il ne dit rien quand tout va bien, et il ne vérifie pas quand l\'écran ne bouge pas (menu, pause, chargement), quand l\'overlay est ouvert ou quand tu parles.'));
  }

  // ---------- modules de jeu ----------
  // Une page (op.gg, Mobalytics…) demande de prouver qu'on est humain : c'est toi qui valides, une fois.
  let needHuman = null, buildDraft = '', buildBusy = false, gameBusy = '';
  api.onNeedHuman && api.onNeedHuman((x) => {
    needHuman = x;
    if (!open) showToast({ info: `${x.host} demande de vérifier que tu es humain. Ouvre ${name()} (${S.settings.hotkeys.overlay || 'raccourci'}) puis « Ouvrir la page » pour valider.` });
    renderPanel();
  });
  function humanBanner() {
    const x = needHuman;
    return h('div', { class: 'human card' },
      h('div', {}, h('b', {}, `${x.host} veut vérifier que tu es humain`),
        h('small', {}, `${name()} lit ce site avec son navigateur intégré, comme toi. Ouvre la page, valide la case si elle apparaît, puis ferme-la : la suite se fait seule.`)),
      h('div', { class: 'f-actions' },
        h('button', { class: 'btn', onclick: async () => {
          const r = await api.webVerify(x.url);
          needHuman = null;
          if (r && r.ok) showInfo(`${x.host} est validé. Repose ta question.`); else renderPanel();
        } }, icon('ext'), 'Ouvrir la page'),
        h('button', { class: 'btn ghost', onclick: () => { needHuman = null; renderPanel(); } }, 'Plus tard')));
  }

  // ---------- Jeux : choisir, ajouter, régler ce que Claude reçoit ----------
  let editGame = null, editOpen = false, lastModId = null, addingGame = false, addName = '', previewOf = null, previewData = null, confirmDel = null;
  const drafts = {}, srcTests = {}, newSrc = {};
  const TOOL_LABELS = {
    lol_build: 'Builds, runes et sorts (op.gg)', lol_matchup: 'Matchups (op.gg)', lol_contres: 'Contres (op.gg)',
    lol_champion: 'Sorts des champions (Riot)', lol_objet: 'Objets (Riot)', lol_notes_patch: 'Notes de patch (wiki LoL)',
    lol_wiki: 'Wiki LoL', lol_partie: 'Partie en cours (API de Riot)',
    poe2_builds: 'Liste des builds (Mobalytics)', poe2_build: 'Guides de build (Mobalytics)', poe2_notes_patch: 'Notes de patch (wiki PoE2)',
    poe2_wiki: 'Wiki PoE2', poe2_personnage: 'Ton personnage (journal du jeu)',
  };
  const URL_OK = /^https?:\/\/\S+\.\S+$/i;

  async function saveProfile(id, patch) {
    const r = await api.saveProfile(id, patch);
    if (r.error) flashError(r.error);
    S = r.state;
    if (previewOf === id) previewData = await api.previewGame(id);
    renderAll();
  }
  // Champ texte qui garde ce que tu tapes même si le panneau se redessine, et enregistre en sortant du champ.
  function draftInput(key, value, onSave, { placeholder = '', max = 500, area = 0 } = {}) {
    const el = area
      ? h('textarea', { id: `d-${key}`, class: 'field gtext', rows: String(area), placeholder, maxlength: String(max) })
      : h('input', { id: `d-${key}`, class: 'field', type: 'text', placeholder, maxlength: String(max) });
    el.value = key in drafts ? drafts[key] : value || '';
    el.addEventListener('input', () => { drafts[key] = el.value; });
    el.addEventListener('change', () => { const v = el.value; delete drafts[key]; onSave(v); });
    return el;
  }
  const gsec = (title, sub, ...content) => h('div', { class: 'gsec' }, h('div', { class: 'gsec-h' }, h('b', {}, title), sub ? h('small', {}, sub) : null), ...content);

  function viewGamesSettings() {
    const mods = S.modules || [];
    if (!mods.length) return null;
    const modId = S.mod ? S.mod.id : null;
    if (modId && modId !== lastModId) editGame = modId; // le jeu en cours change : l'éditeur le suit
    lastModId = modId;
    if (!editGame || !mods.some((m) => m.id === editGame)) editGame = modId || mods[0].id;
    const m = mods.find((x) => x.id === editGame);
    const picker = h('select', { id: 'gamePick', class: 'gpick', 'aria-label': 'Jeu à régler', onchange: (e) => {
      const v = e.target.value;
      if (v === '__add') { addingGame = true; e.target.value = editGame; } else { editGame = v; addingGame = false; previewOf = null; confirmDel = null; }
      renderPanel();
    } },
    mods.map((x) => h('option', { value: x.id, selected: x.id === editGame ? true : null }, `${x.name}${x.settings.on ? '' : ' (coupé)'}`)),
    h('option', { value: '__add' }, '＋ Ajouter un jeu…'));
    return h('div', { class: 'group gedit' },
      h('h3', {}, 'Jeux'),
      row('Reconnaître le jeu lancé', 'Tandem passe tout seul sur PoE 2 ou LoL quand tu les lances (d\'après les programmes ouverts).',
        toggle(S.settings.autoGame !== false, (v) => save({ autoGame: v }))),
      row('Alertes de partie', 'PoE 2 : nouvelle étape de ton build quand tu montes de niveau, aide proposée après 3 morts en 15 min.',
        toggle(S.settings.gameTips !== false, (v) => save({ gameTips: v }))),
      h('div', { class: 'note', style: { padding: '0 0 8px' } }, `Choisis un jeu, puis ⚙ Modifier pour régler ce que ${name()} utilise pour lui : consignes, infos, sources, lecture de l'écran. Ou ajoute le tien.`),
      h('div', { class: 'gpick-row' }, picker,
        h('button', { id: 'gameEdit', class: `btn${editOpen ? ' on' : ''}`, title: `Modifier les réglages de ${m.name}`, 'aria-expanded': editOpen ? 'true' : 'false', onclick: () => { editOpen = !editOpen; addingGame = false; renderPanel(); } }, icon('gear'), 'Modifier'),
        h('button', { id: 'gameAdd', class: `btn${addingGame ? ' on' : ''}`, onclick: () => { addingGame = !addingGame; renderPanel(); } }, icon('plus'), 'Ajouter')),
      addingGame ? addGameForm() : null,
      editOpen ? gameEditor(m) : gameSummary(m));
  }

  // Résumé du jeu choisi quand l'éditeur est fermé ; un clic l'ouvre.
  function gameSummary(m) {
    const c = m.settings || {}, st = m.status || {};
    const tools = (m.builtinTools || []).filter((t) => t.on).length + (c.sources || []).length;
    const mine = [c.consignes && 'tes consignes', c.notes && 'tes infos'].filter(Boolean);
    const parts = c.on
      ? [m.active ? 'jeu en cours' : null, st.patch, `${tools} source${tools > 1 ? 's' : ''}`, c.web === 'off' ? 'web coupé' : 'web si besoin', mine.length ? mine.join(' et ') : null].filter(Boolean)
      : ['coupé : Claude répond sans ce profil'];
    return h('button', { class: 'gsum', onclick: () => { editOpen = true; renderPanel(); } },
      h('span', { class: `dot${c.on ? ' on' : ''}` }), h('span', {}, parts.join(' · ')), icon('gear'));
  }

  function addGameForm() {
    const suggest = S.game.key !== 'general' && !S.mod ? S.game.name : '';
    const i = h('input', { id: 'addGame', class: 'field', type: 'text', placeholder: 'Nom du jeu (ex. Elden Ring)', maxlength: '40' });
    i.value = addName;
    i.addEventListener('input', () => { addName = i.value; });
    const add = async (n) => {
      if (!String(n || '').trim()) return;
      const r = await api.addGame(String(n).trim());
      if (r.error) { flashError(r.error); return; }
      S = r.state; editGame = r.id; editOpen = true; addingGame = false; addName = ''; renderAll();
    };
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(i.value); });
    return h('div', { class: 'gadd' },
      h('div', { class: 'add-row' }, i, h('button', { class: 'btn primary', onclick: () => add(addName) }, 'Ajouter'),
        h('button', { class: 'btn ghost', onclick: () => { addingGame = false; renderPanel(); } }, 'Annuler')),
      suggest ? h('button', { class: 'btn ghost', style: { marginTop: '6px' }, onclick: () => add(suggest) }, icon('plus'), `Ajouter « ${suggest} », le jeu choisi en haut`) : null,
      h('div', { class: 'note', style: { paddingTop: '6px' } }, 'Il est reconnu au titre de sa fenêtre quand tu le choisis en haut du panneau.'));
  }

  function gameEditor(m) {
    const c = m.settings || {}, st = m.status || {}, d = m.defaults || {};
    const save = (patch) => saveProfile(m.id, patch);
    const out = [];
    out.push(row(m.custom ? 'Utiliser ce profil' : `Module ${m.name}`, m.active ? 'Utilisé pour le jeu en cours.' : m.custom ? 'Quand la fenêtre du jeu correspond.' : 'Se lance quand tu choisis ce jeu.', toggle(!!c.on, (v) => save({ on: v }))));
    if (c.on) {
      const lines = [st.patch, st.live].filter(Boolean);
      if (lines.length) out.push(h('div', { class: 'note gstatus' }, lines.join(' · ')));
      if (m.active && S.game.build) {
        const b = S.game.build;
        out.push(row('Build suivi', `${b.title}${b.from === 'conversation' ? ' (proposé dans la conversation)' : b.from === 'guide' ? ' (guide lu pendant la conversation)' : ''}. Redonné à Claude à chaque question pour te guider.`, h('div', { class: 'f-actions', style: { margin: 0 } },
          b.ficheId ? h('button', { class: 'btn ghost', onclick: () => { modalFiche = b.ficheId; renderPanel(); } }, icon('open'), 'Fiche') : null,
          h('button', { class: 'btn ghost danger', onclick: async () => { S = await api.removeBuild(); renderAll(); } }, 'Ne plus suivre'))));
      }
      if (m.custom) {
        out.push(row('Nom', null, draftInput(`name-${m.id}`, c.name, (v) => v.trim() && save({ name: v }), { max: 40 })));
        out.push(row('Reconnu à', 'Mots du titre de sa fenêtre, séparés par des virgules.', draftInput(`kw-${m.id}`, (c.keywords || []).join(', '), (v) => save({ keywords: v }), { placeholder: 'elden, eldenring' })));
      } else {
        out.push(row('Données de partie', m.id === 'lol' ? 'API officielle de Riot sur ton PC : vie, or, objets, scores, objectifs.' : 'Journal du jeu (Client.txt) : niveau, classe, zone, morts.',
          toggle(c.live !== false, (v) => save({ live: v }))));
        if (m.id === 'poe2') out.push(...poe2Extras(m));
      }
      out.push(row('Recherche sur le web', '« Jamais » : seulement ses sources et ce qu\'il sait.', seg([['auto', 'Si besoin'], ['off', 'Jamais']], c.web === 'off' ? 'off' : 'auto', (v) => save({ web: v }))));
      out.push(gsec('Consignes pour Claude', 'Comment te répondre pour ce jeu : ton rôle, ton rang, la longueur, ce qui compte pour toi.',
        draftInput(`consignes-${m.id}`, c.consignes, (v) => save({ consignes: v }), { area: 3, max: 2000,
          placeholder: m.id === 'lol' ? 'Ex. : Je joue support en Émeraude 2. Donne le build en une ligne, puis 2 conseils de lane.' : m.id === 'poe2' ? 'Ex. : Je joue en Solo Self-Found, sans échange. Pas de build qui demande des objets chers.' : 'Ex. : Je débute. Explique les mécaniques simplement, sans spoiler l\'histoire.' })));
      out.push(gsec('À savoir', 'Des faits qu\'il doit tenir pour vrais : version, méta, ton personnage, ce qui a changé.',
        draftInput(`notes-${m.id}`, c.notes, (v) => save({ notes: v }), { area: 3, max: 4000,
          placeholder: m.custom ? 'Ex. : Version 1.16, DLC terminé. Mon perso : build force, niveau 120.' : 'Ex. : Mon main est Thresh. Le nerf du dernier patch rend Pyke faible.' })));
      out.push(gsec('Sources', m.custom ? 'Des pages qu\'il peut lire (wiki, builds, tier list). Mets {recherche} dans l\'adresse pour qu\'il puisse y chercher.' : 'Les sources intégrées, et les tiennes en plus. Mets {recherche} dans une adresse pour qu\'il puisse y chercher.',
        sourcesEditor(m)));
      out.push(gsec('Lecture de l\'écran', 'Ce qu\'il doit savoir pour comprendre tes images.',
        draftInput(`guide-${m.id}`, c.guide || d.guide, (v) => save({ guide: v.trim() === (d.guide || '').trim() ? '' : v }), { area: 4, max: 2000,
          placeholder: 'Ex. : La barre rouge en haut à gauche est la vie, la verte l\'endurance. La boussole en haut indique les objectifs.' }),
        c.guide && d.guide ? h('button', { class: 'btn ghost', onclick: () => { delete drafts[`guide-${m.id}`]; save({ guide: '' }); } }, icon('refresh'), 'Rétablir le texte de Tandem') : null));
      out.push(gsec('Coach : à surveiller', 'Ce qui vaut une alerte du coach en direct.',
        draftInput(`coach-${m.id}`, c.coachHint || d.coachHint, (v) => save({ coachHint: v.trim() === (d.coachHint || '').trim() ? '' : v }), { area: 2, max: 600,
          placeholder: 'Ex. : vie basse, flasques vides, boss qui charge une attaque, inventaire plein.' }),
        c.coachHint && d.coachHint ? h('button', { class: 'btn ghost', onclick: () => { delete drafts[`coach-${m.id}`]; save({ coachHint: '' }); } }, icon('refresh'), 'Rétablir le texte de Tandem') : null));
      out.push(previewBlock(m));
    }
    out.push(h('div', { class: 'f-actions gfoot' },
      !m.custom && c.on ? h('button', { class: 'btn ghost', disabled: gameBusy === m.id ? true : null, onclick: async () => {
        gameBusy = m.id; renderPanel();
        const r = await api.refreshGame(m.id);
        gameBusy = '';
        if (r.error) flashError(r.error);
        S = r.state; renderAll();
      } }, icon('refresh'), gameBusy === m.id ? 'Mise à jour…' : 'Mettre à jour le patch') : null,
      m.custom ? h('button', { class: 'btn ghost danger', style: { marginLeft: 'auto' }, onclick: async () => {
        if (confirmDel !== m.id) { confirmDel = m.id; renderPanel(); return; }
        confirmDel = null;
        const r = await api.removeGame(m.id);
        if (r.error) flashError(r.error);
        S = r.state; editGame = null; previewOf = null; renderAll();
      } }, icon('trash'), confirmDel === m.id ? 'Confirmer : supprimer ce jeu et ses réglages' : 'Supprimer ce jeu') : null));
    return h('div', { class: 'gbody' }, ...out);
  }

  function poe2Extras(m) {
    const c = m.settings || {}, st = m.status || {};
    const out = [h('div', { class: 'add-row', style: { padding: '6px 0' } },
      draftInput('poe2Log', c.logPath, (v) => saveProfile('poe2', { logPath: v.trim() }), { placeholder: st.logPath ? `trouvé : ${st.logPath}` : '…\\Path of Exile 2\\logs\\Client.txt', max: 400 })),
    row('Guides en français', 'poe2tutos.fr : Claude t\'envoie le lien de la bonne rubrique. Le site interdit aux IA de lire ses pages, il ne les lit donc pas.',
      h('div', { class: 'f-actions', style: { margin: 0 } },
        h('button', { class: 'btn ghost', title: 'Ouvrir poe2tutos.fr dans ton navigateur', onclick: () => api.openExternal('https://poe2tutos.fr') }, icon('ext'), 'Ouvrir'),
        toggle(c.guidesFr !== false, (v) => saveProfile('poe2', { guidesFr: v }))))];
    if (m.active && !S.game.build) {
      const u = h('input', { id: 'buildUrl', class: 'field', type: 'text', value: buildDraft, placeholder: 'https://mobalytics.gg/poe-2/builds/…' });
      u.addEventListener('input', () => { buildDraft = u.value; });
      out.push(gsec('Mon build', 'Colle l\'adresse d\'un guide Mobalytics : il est résumé une fois en fiche, puis suivi à chaque question.',
        h('div', { class: 'add-row' }, u,
          h('button', { class: 'btn', disabled: buildBusy ? true : null, onclick: async () => {
            if (!buildDraft.trim()) return;
            buildBusy = true; renderPanel();
            const r = await api.adoptBuild(buildDraft.trim());
            buildBusy = false;
            if (r.error) { if (r.needHuman) needHuman = { url: r.url, host: 'mobalytics.gg' }; flashError(r.error); }
            else { buildDraft = ''; S = r.state; renderAll(); }
          } }, buildBusy ? 'Lecture du guide…' : 'Suivre ce build'))));
    }
    return out;
  }

  function sourcesEditor(m) {
    const c = m.settings || {}, list = c.sources || [];
    const items = [];
    if (!m.custom && m.builtinTools && m.builtinTools.length) {
      items.push(h('div', { class: 'gtools' }, m.builtinTools.map((t) => h('div', { class: 'gtool' },
        h('div', { class: 'lab' }, h('b', {}, TOOL_LABELS[t.name] || t.name), h('small', { title: t.description }, t.description)),
        toggle(t.on, (v) => { const off = new Set(c.off || []); if (v) off.delete(t.name); else off.add(t.name); saveProfile(m.id, { off: [...off] }); })))));
    }
    list.forEach((src, i) => items.push(sourceCard(m, src, i)));
    if (list.length < 8) items.push(newSourceForm(m));
    return items;
  }

  function sourceCard(m, src, i) {
    const list = (m.settings && m.settings.sources) || [];
    const key = `${m.id}-${i}`;
    const upd = (patch) => {
      if ('url' in patch && !URL_OK.test(patch.url.trim())) { delete drafts[`su-${key}`]; flashError('L\'adresse doit commencer par https:// (source inchangée).'); renderPanel(); return; }
      delete srcTests[key];
      saveProfile(m.id, { sources: list.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
    };
    const t = srcTests[key];
    return h('div', { class: 'gsrc' },
      h('div', { class: 'add-row' },
        draftInput(`sn-${key}`, src.nom, (v) => upd({ nom: v }), { placeholder: 'Nom', max: 40 }),
        draftInput(`su-${key}`, src.url, (v) => upd({ url: v }), { placeholder: 'https://…' })),
      draftInput(`sw-${key}`, src.usage, (v) => upd({ usage: v }), { placeholder: 'Quand s\'en servir (ex. builds, boss, tier list)', max: 240 }),
      h('div', { class: 'gsrc-foot' },
        toggle(!!src.navigateur, (v) => upd({ navigateur: v })),
        h('span', { class: 'note' }, src.navigateur ? 'Lue dans le navigateur de Tandem' : 'Lecture simple'),
        h('button', { class: 'btn ghost', style: { marginLeft: 'auto' }, disabled: t && t.pending ? true : null, onclick: async () => {
          srcTests[key] = { pending: true }; renderPanel();
          srcTests[key] = await api.testSource(m.id, i);
          if (srcTests[key].needHuman) needHuman = { url: srcTests[key].url, host: (srcTests[key].url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0] };
          renderPanel();
        } }, t && t.pending ? 'Test…' : 'Tester'),
        h('button', { class: 'btn ghost danger', title: 'Retirer cette source', 'aria-label': 'Retirer cette source', onclick: () => { delete srcTests[key]; saveProfile(m.id, { sources: list.filter((_, k) => k !== i) }); } }, icon('trash'))),
      t && !t.pending ? h('div', { class: `okline ${t.ok ? 'ok' : 'bad'}` }, t.ok ? `Répond en ${(t.ms / 1000).toFixed(1)} s : ${t.title ? `« ${t.title} », ` : ''}${t.len} caractères lus.` : t.error) : null);
  }

  function newSourceForm(m) {
    const list = (m.settings && m.settings.sources) || [];
    const ns = newSrc[m.id] || (newSrc[m.id] = { nom: '', url: '', usage: '' });
    const inp = (k, placeholder, max = 500) => {
      const i = h('input', { id: `ns-${m.id}-${k}`, class: 'field', type: 'text', placeholder, maxlength: String(max) });
      i.value = ns[k];
      i.addEventListener('input', () => { ns[k] = i.value; });
      return i;
    };
    return h('div', { class: 'gsrc new' },
      h('div', { class: 'add-row' }, inp('nom', 'Nom (ex. Wiki)', 40), inp('url', 'https://… ({recherche} pour chercher)')),
      h('div', { class: 'add-row' }, inp('usage', 'Quand s\'en servir', 240),
        h('button', { class: 'btn', onclick: async () => {
          const url = ns.url.trim();
          if (!URL_OK.test(url)) { flashError('Il faut une adresse qui commence par https://'); return; }
          newSrc[m.id] = null;
          await saveProfile(m.id, { sources: [...list, { nom: ns.nom.trim(), url, usage: ns.usage.trim(), navigateur: false }] });
          const key = `${m.id}-${list.length}`; // essai tout de suite : on sait si le site répond, ou s'il refuse les IA
          srcTests[key] = { pending: true }; renderPanel();
          srcTests[key] = await api.testSource(m.id, list.length);
          renderPanel();
        } }, icon('plus'), 'Ajouter la source')));
  }

  function previewBlock(m) {
    const shown = previewOf === m.id;
    const btn = h('button', { class: 'btn', onclick: async () => {
      if (shown) { previewOf = null; renderPanel(); return; }
      previewOf = m.id; previewData = null; renderPanel();
      previewData = await api.previewGame(m.id);
      renderPanel();
    } }, icon('eye'), shown ? 'Masquer' : 'Voir ce que Claude reçoit');
    if (!shown) return h('div', { class: 'gsec' }, btn);
    const d = previewData;
    let body;
    if (!d) body = h('div', { class: 'note' }, 'Préparation…');
    else if (d.error) body = h('div', { class: 'okline bad' }, d.error);
    else {
      body = h('div', { class: 'gprev' },
        h('div', { class: 'note' }, `≈ ${fmtK(d.tokens)} jetons de consignes · ${d.tools.length} outil${d.tools.length > 1 ? 's' : ''} · web ${d.web ? 'si besoin' : 'coupé'}${d.sameGame ? '' : ' · aperçu sans la mémoire de partie'}`),
        h('b', {}, 'Consignes'), h('pre', {}, d.system),
        d.tools.length ? [h('b', {}, 'Outils'), h('pre', {}, d.tools.map((t) => `${t.name}\n  ${t.description}`).join('\n\n'))] : null,
        d.live ? [h('b', {}, 'Devant ta question, en ce moment'), h('pre', {}, d.live)] : null);
    }
    return h('div', { class: 'gsec' }, btn, body);
  }

  // ---------- réglages ----------
  function toggle(on, onchange) {
    return h('button', { class: `switch${on ? ' on' : ''}`, role: 'switch', 'aria-checked': on ? 'true' : 'false', onclick: () => onchange(!on) });
  }
  function seg(options, value, onchange) {
    return h('div', { class: 'seg' }, options.map(([v, l]) => h('button', { class: v === value ? 'on' : '', onclick: () => onchange(v) }, l)));
  }
  function row(title, sub, control) {
    return h('div', { class: 'row' }, h('div', { class: 'lab' }, h('b', {}, title), sub ? h('small', {}, sub) : null), control);
  }
  async function save(patch) { S = await api.saveSettings(patch); renderAll(); }

  function viewSettings() {
    const s = S.settings;
    const engineOpt = (id, title, sub) => h('button', { class: `opt${s.engine === id ? ' on' : ''}`, onclick: () => { engineTest = null; save({ engine: id }); } },
      h('span', { class: 'radio' }), h('div', {}, h('b', {}, title), h('small', {}, sub)));
    const keyInput = h('input', { id: 'apiKey', type: 'password', placeholder: s.hasApiKey ? 'Clé enregistrée (chiffrée)' : 'sk-ant-…', value: apiKeyDraft, style: { maxWidth: 'none', flex: '1' } });
    keyInput.addEventListener('input', () => { apiKeyDraft = keyInput.value; });
    const voiceList = voices.filter((v) => /^fr/i.test(v.lang));
    const hk = s.hotkeys || {};
    return h('div', { class: 'settings' },
      h('div', { class: 'group' },
        h('h3', {}, 'Cerveau'),
        h('div', { class: 'engine' },
          engineOpt('cli', 'Mon abonnement Claude', S.claudeCli ? 'Passe par Claude Code installé sur ce PC et ton compte claude.ai. Rien à payer en plus.' : 'Claude Code (claude.exe) est introuvable sur ce PC.'),
          engineOpt('api', 'Clé API Anthropic', 'Plus rapide à répondre, facturé à l\'usage sur ton compte console.anthropic.com.')),
        s.engine === 'api' ? h('div', { class: 'add-row', style: { paddingBottom: '8px' } }, keyInput,
          h('button', { class: 'btn', onclick: async () => { const r = await api.setApiKey(apiKeyDraft); if (r && r.error) flashError(r.error); else { S = r; apiKeyDraft = ''; engineTest = null; renderPanel(); } } }, 'Enregistrer')) : null,
        row('Modèle', 'Tandem répond toujours avec Sonnet 5.5, en réflexion normale : il suit bien une conversation et un build sans trop consommer.', h('span', { class: 'pill' }, 'Sonnet 5.5 · normal')),
        row('Recherche sur le web', 'En dernier recours : les modules de jeu donnent déjà le patch, les builds et le wiki.', toggle(s.webSearch, (v) => save({ webSearch: v }))),
        h('div', { class: 'row' },
          h('div', { class: 'lab' }, h('b', {}, 'Tester la connexion'),
            engineTest ? h('small', { class: `okline ${engineTest.ok ? 'ok' : 'bad'}` }, engineTest.pending ? 'Test en cours…' : engineTest.ok ? `Ça marche : « ${engineTest.text} » en ${(engineTest.ms / 1000).toFixed(1)} s` : engineTest.text) : null),
          h('button', { class: 'btn', onclick: async () => { engineTest = { pending: true, ok: true }; renderPanel(); engineTest = await api.testEngine(); renderPanel(); } }, 'Tester'))),
      viewGamesSettings(),
      h('div', { class: 'group' },
        h('h3', {}, 'Voix'),
        row('Reconnaissance vocale', S.voice.ok ? `whisper.cpp en local (modèle ${s.whisperModel}) : ta voix ne quitte pas le PC.` : `Indisponible : ${S.voice.reason}.`,
          seg([['base', 'Base'], ['small', 'Small']], s.whisperModel, (v) => save({ whisperModel: v }))),
        row('Lire les réponses à voix haute', null, seg([['never', 'Jamais'], ['voice', 'Quand je parle'], ['always', 'Toujours']], s.speak, (v) => save({ speak: v }))),
        row('Voix', voiceList.length ? null : 'Aucune voix française installée dans Windows.',
          h('select', { onchange: (e) => save({ ttsVoice: e.target.value }) }, h('option', { value: '' }, 'Automatique'),
            voiceList.map((v) => h('option', { value: v.name, selected: s.ttsVoice === v.name ? true : null }, v.name.replace(/^Microsoft\s+/, '').replace(/\s+-.*$/, ''))))),
        row('Vitesse de lecture', `${Number(s.ttsRate).toFixed(2)}×`, (() => { const r = h('input', { type: 'range', min: '0.8', max: '1.5', step: '0.05', value: String(s.ttsRate) }); r.addEventListener('change', () => save({ ttsRate: Number(r.value) })); return r; })())),
      viewVisionSettings(),
      viewCoachSettings(),
      h('div', { class: 'group' },
        h('h3', {}, 'Raccourcis'),
        HOTKEYS.map(([k, label]) => row(label, (S.hotkeyErrors || []).includes(k) ? 'Déjà pris par une autre appli : choisis-en un autre.' : null,
          h('button', {
            class: `kbd-btn${hotkeyWait === k ? ' wait' : ''}${(S.hotkeyErrors || []).includes(k) ? ' err' : ''}`,
            title: 'Cliquer puis appuyer sur la combinaison (Retour arrière pour désactiver)',
            onclick: () => { hotkeyWait = hotkeyWait === k ? null : k; renderPanel(); },
          }, hotkeyWait === k ? 'Appuie…' : hk[k] || 'Aucun'))),
        h('div', { class: 'note', style: { padding: '0 0 9px' } }, 'Raccourcis Windows classiques (comme Discord ou OBS) : pas de crochet clavier, rien n\'est simulé dans le jeu.')),
      h('div', { class: 'group' },
        h('h3', {}, 'Overlay'),
        row('Nom de l\'assistant', null, (() => { const i = h('input', { id: 'setName', type: 'text', value: s.assistantName, maxlength: '24' }); i.addEventListener('change', () => save({ assistantName: i.value.trim() || 'Tandem' })); return i; })()),
        row('Ton prénom', 'Pour qu\'il s\'adresse à toi.', (() => { const i = h('input', { id: 'setPlayer', type: 'text', value: s.playerName, maxlength: '24', placeholder: 'facultatif' }); i.addEventListener('change', () => save({ playerName: i.value.trim() })); return i; })()),
        row('Bulle dans le coin', null, seg([['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']], (s.ui && s.ui.bubbleCorner) || 'br', (v) => save({ ui: { bubbleCorner: v } }))),
        row('Afficher la bulle', 'Sinon elle n\'apparaît que quand il écoute ou répond.', toggle(s.showBubble, (v) => save({ showBubble: v }))),
        row('Cacher l\'overlay des captures et des streams', 'Discord, OBS et ses propres captures ne le voient pas.', toggle(s.hideFromCapture, (v) => save({ hideFromCapture: v })))),
      h('div', { class: 'foot' }, h('span', {}, 'Tandem 0.1 · propulsé par Claude'), h('button', { class: 'btn ghost danger', onclick: () => api.quit() }, 'Quitter Tandem')));
  }

  // capture d'un raccourci clavier
  const CODE_KEY = (e) => {
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
    if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
    if (/^F\d{1,2}$/.test(e.code)) return e.code;
    if (/^Numpad\d$/.test(e.code)) return `num${e.code.slice(6)}`;
    return { Space: 'Space', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown' }[e.code] || null;
  };
  window.addEventListener('keydown', async (e) => {
    if (hotkeyWait) {
      e.preventDefault();
      if (e.key === 'Escape') { hotkeyWait = null; renderPanel(); return; }
      if (e.key === 'Backspace') { const k = hotkeyWait; hotkeyWait = null; await save({ hotkeys: { [k]: '' } }); return; }
      const key = CODE_KEY(e);
      if (!key) return; // touche modificatrice seule : on attend la suite
      const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
      if (!mods.length && !/^F\d+$/.test(key)) return; // il faut un modificateur, sauf pour F1-F24
      const k = hotkeyWait; hotkeyWait = null;
      await save({ hotkeys: { [k]: [...mods, key].join('+') } });
      return;
    }
    if (e.key === 'Escape' && open) {
      if (modalFiche) { modalFiche = null; renderPanel(); } else if (buildDetail) { buildDetail = null; renderPanel(); } else if (buildsOpen) { toggleBuilds(false); } else if (pickerOpen) { pickerOpen = false; renderPanel(); } else setOpen(false);
    }
  });

  // ---------- toast (overlay fermé) ----------
  function showToast(data) {
    toastData = data || null;
    clearTimeout(toastTimer);
    renderToast();
    if (data && !speaking) armToastHide(data);
  }
  function armToastHide(data) {
    clearTimeout(toastTimer);
    const len = data && data.answer ? data.answer.length : 0;
    toastTimer = setTimeout(() => { toastData = null; renderToast(); }, data && data.error ? 9000 : Math.min(30000, 9000 + len * 45));
  }
  function renderToast() {
    const t = $('#toast');
    const corner = (S.settings.ui && S.settings.ui.bubbleCorner) || 'br';
    Object.assign(t.style, { left: '', right: '', top: '', bottom: '' });
    if (corner.includes('r')) t.style.right = '80px'; else t.style.left = '80px';
    if (corner.includes('b')) t.style.bottom = '22px'; else t.style.top = '22px';
    if (open) { t.hidden = true; return; }
    let content = null;
    if (rec) {
      t.className = 'listen';
      content = [h('div', { class: 't-head' }, h('span', { class: 'spinner', style: { borderTopColor: 'var(--bad)' } }), h('b', {}, 'Je t\'écoute…')),
        h('div', { class: 't-hint' }, `${S.settings.hotkeys.talk || ''} pour envoyer · ${S.settings.hotkeys.stop || ''} pour annuler`)];
    } else if (busy) {
      t.className = '';
      const v = visible(busy.raw);
      content = [h('div', { class: 't-head' }, logo(), h('b', {}, name()), (!v.text.trim() || v.fenced) ? h('span', {}, v.fiche ? '· prépare une fiche…' : `· ${busy.status || '…'}`) : null),
        v.text.trim() ? h('div', { class: 'md', html: md(v.text) }) : null];
    } else if (toastData && toastData.error) {
      t.className = '';
      content = [h('div', { class: 't-head' }, logo(), h('b', {}, name())), h('div', { class: 'md', style: { color: '#fecaca' } }, toastData.error)];
    } else if (toastData && toastData.info) {
      t.className = '';
      content = [h('div', { class: 't-head' }, logo(), h('b', {}, name())), h('div', { class: 'md' }, toastData.info)];
    } else if (toastData && (toastData.answer || toastData.fiche)) {
      t.className = '';
      const f = toastData.fiche;
      content = [h('div', { class: 't-head' }, logo(), h('b', {}, name()), toastData.coach ? h('span', { class: 'coach-tag' }, 'coach') : null),
        toastData.answer ? h('div', { class: 'md', html: md(toastData.answer) }) : null,
        f ? h('div', { class: 'fiche', 'data-type': f.type, style: { marginTop: '8px' } }, ficheHead(f)) : null,
        f ? h('div', { class: 't-hint' }, `${S.settings.hotkeys.overlay || ''} pour l'ouvrir et l'épingler`) : null];
    }
    t.hidden = !content;
    if (content) t.replaceChildren(...content.filter(Boolean));
  }
  function flashError(msg) {
    lastError = msg;
    if (!open) showToast({ error: msg });
    renderPanel();
  }

  // ---------- synthèse vocale ----------
  function loadVoices() { voices = speechSynthesis.getVoices(); }
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.addEventListener('voiceschanged', () => { loadVoices(); if (open && tab === 'settings') renderPanel(); }); }
  function pickVoice() {
    const want = S.settings.ttsVoice;
    return (want && voices.find((v) => v.name === want)) || voices.find((v) => /^fr/i.test(v.lang) && /hortense|julie|denise/i.test(v.name)) || voices.find((v) => /^fr/i.test(v.lang)) || null;
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    stopSpeak();
    const clean = stripMd(text).slice(0, 1200);
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'fr-FR';
    u.rate = Number(S.settings.ttsRate) || 1;
    u.onend = u.onerror = () => { speaking = false; renderBubble(); if (toastData) armToastHide({ answer: '' }); };
    speaking = true;
    renderBubble();
    speechSynthesis.speak(u);
  }
  function stopSpeak() { if ('speechSynthesis' in window) speechSynthesis.cancel(); speaking = false; }

  // ---------- micro + whisper ----------
  async function startRec(from = 'voice') {
    if (rec) return;
    if (vision && !open) vision.markNow(); // le clip montrera ce qui s'est passé juste avant que tu parles
    if (!S.voice.ok) { flashError(`Voix indisponible : ${S.voice.reason}. Vérifie whisper.cpp dans Réglages.`); return; }
    stopSpeak();
    api.voiceWarmup();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      flashError('Micro inaccessible : vérifie Paramètres Windows > Confidentialité > Microphone (« Autoriser les applications de bureau »).');
      return;
    }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks = [];
    proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      let sum = 0; for (let i = 0; i < d.length; i += 8) sum += d[i] * d[i];
      $('#bubble').style.setProperty('--lvl', Math.min(1, Math.sqrt(sum / (d.length / 8)) * 6).toFixed(2));
    };
    src.connect(proc); proc.connect(ctx.destination);
    rec = { stream, ctx, proc, chunks, from, started: Date.now(), timer: setTimeout(() => stopRec(true), 60000) };
    renderAll();
    if (!open) showToast();
  }
  async function stopRec(sendIt) {
    const r = rec;
    if (!r) return;
    rec = null;
    clearTimeout(r.timer);
    r.proc.disconnect();
    r.stream.getTracks().forEach((t) => t.stop());
    const rate = r.ctx.sampleRate;
    await r.ctx.close();
    $('#bubble').style.setProperty('--lvl', 0);
    renderAll();
    if (!sendIt) { if (!open) { toastData = null; renderToast(); } return; }
    if (Date.now() - r.started < 500) { showInfo('Trop court : maintiens la parole un peu plus longtemps.'); return; }
    const wav = encodeWav(downsample(merge(r.chunks), rate, 16000), 16000);
    busy = { id: '__stt', raw: '', status: 'Je transcris ce que tu as dit…', from: r.from, text: '' };
    renderAll();
    if (!open) showToast();
    const res = await api.transcribe(wav);
    if (!busy || busy.id !== '__stt') return; // annulé entre-temps
    busy = null;
    if (res.error) { flashError(res.error); renderAll(); return; }
    if (!res.text) { renderAll(); showInfo('Je n\'ai rien entendu.'); return; }
    if (open && tab === 'chat' && r.from === 'text' && draft.trim()) draft = `${draft.trim()} ${res.text}`;
    ask({ text: res.text, look: S.settings.voiceVision && canSee() ? lookMode() : null, from: 'voice', useMark: true });
  }
  function showInfo(msg) { if (!open) showToast({ info: msg }); else { lastError = msg; renderPanel(); } }
  function merge(chunks) { const n = chunks.reduce((a, c) => a + c.length, 0), out = new Float32Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out; }
  function downsample(buf, inRate, outRate) {
    if (inRate === outRate) return buf;
    const ratio = inRate / outRate, n = Math.floor(buf.length / ratio), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.min(buf.length, Math.floor((i + 1) * ratio)); let s = 0; for (let j = a; j < b; j++) s += buf[j]; out[i] = s / Math.max(1, b - a); }
    return out;
  }
  function encodeWav(samples, rate) {
    const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) { const x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return buf;
  }

  // ---------- ouverture / fermeture ----------
  function setOpen(v) {
    if (open === v) return;
    open = v;
    if (!open) { pickerOpen = false; hotkeyWait = null; }
    else if (vision) vision.markNow();
    api.setOverlay(open);
    if (open) { toastData = null; clearTimeout(toastTimer); }
    renderAll();
    syncPerf();
    if (open && tab === 'chat') requestAnimationFrame(() => { const q = $('#q'); if (q) q.focus(); });
  }
  api.onOverlay((v) => {
    if (open === v) return;
    open = v;
    if (!open) { pickerOpen = false; hotkeyWait = null; }
    else { toastData = null; clearTimeout(toastTimer); if (vision) vision.markNow(); }
    renderAll(); syncPerf();
    if (open && tab === 'chat') requestAnimationFrame(() => { const q = $('#q'); if (q) q.focus(); });
  });
  $('#scrim').addEventListener('click', () => setOpen(false));
  $('#bubble').addEventListener('click', () => setOpen(!open));

  api.onHotkey((k) => {
    if (k === 'talk') { if (rec) stopRec(true); else startRec('voice'); }
    else if (k === 'stop') {
      if (rec) stopRec(false);
      stopSpeak();
      if (busy) { busy = null; }
      toastData = null; clearTimeout(toastTimer);
      renderAll();
    } else if (k === 'look') {
      if (!canSee()) { showInfo('Choisis d\'abord ton jeu (ouvre l\'overlay, puis le bouton en haut).'); return; }
      const clip = lookMode() === 'clip';
      ask({ text: clip ? 'Regarde ce qui vient de se passer dans mon jeu : qu\'est-ce qui compte là, tout de suite, et que dois-je faire ?' : 'Regarde mon écran : qu\'est-ce qui compte là, tout de suite, et que dois-je faire ?', look: lookMode(), from: 'hotkey' });
    } else if (k === 'coach') toggleCoach();
    else if (k === 'settings') { tab = 'settings'; renderPanel(); }
  });
  api.onState((st) => { S = st; renderAll(); syncPerf(); });
  // Annonce discrète (jeu reconnu…) : quelques secondes dans la conversation, ou une bulle si l'overlay est fermé.
  if (api.onNotice) api.onNotice((msg) => {
    if (msg && typeof msg === 'object') noticeAction = msg.action || null; else noticeAction = null;
    if (msg && typeof msg === 'object') msg = msg.text;
    if (!open) {
      showToast({ info: noticeAction ? `${msg} Ouvre ${name()} (${S.settings.hotkeys.overlay || 'raccourci'}) : « ${noticeAction.label} ».` : msg });
      if (!noticeAction) return;
      notice = msg; clearTimeout(noticeTimer); // gardé dans la conversation pour quand tu ouvres le panneau
      noticeTimer = setTimeout(() => { notice = null; noticeAction = null; renderPanel(); }, 5 * 60e3);
      return;
    }
    notice = msg; clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice = null; noticeAction = null; renderPanel(); }, noticeAction ? 30000 : 7000);
    renderPanel();
  });

  // ---------- démarrage ----------
  (async () => {
    S = await api.getState();
    open = !!S.overlayOpen;
    visionOn = !!S.settings.visionDefault && !!S.game.sourceId;
    renderAll();
    syncPerf();
  })();
})();
