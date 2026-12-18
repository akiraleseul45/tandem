'use strict';
// Tandem : coéquipier IA en overlay pour les jeux sur Windows, propulsé par Claude.
const { app, BrowserWindow, globalShortcut, ipcMain, screen, Tray, Menu, nativeImage, shell, session, safeStorage } = require('electron');
const path = require('path');
const { Store, deepMerge } = require('./src/store');
const prompt = require('./src/prompt');
const engineApi = require('./src/engine-api');
const engineCli = require('./src/engine-cli');
const voice = require('./src/voice');
const perf = require('./src/perf');
const capture = require('./src/capture');
const detect = require('./src/detect');
const builds = require('./src/builds');
const poe2data = require('./src/games/poe2data');
const icon = require('./src/icon');
const { WebReader, PARTITION } = require('./src/web');
const { Games } = require('./src/games');
const { startBridge } = require('./src/bridge');

app.setName('Tandem');
app.setAppUserModelId('app.tandem.overlay');
// L'overlay doit continuer à se dessiner quand un jeu plein écran (sans bordure) est devant.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let store, win, tray;
let overlayOpen = false;
let current = null; // demande en cours { id, ctrl }
let coachCtrl = null; // vérification du coach en cours
let hotkeyErrors = [];
let web = null, games = null, bridge = null; // sources de jeu, modules, pont des outils pour Claude Code

const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };

function apiKey() {
  const enc = store.settings.apiKeyEnc;
  if (enc && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { /* clé illisible */ }
  }
  return '';
}

function activeMod(g = store.current()) {
  const v = games ? games.view(g) : null;
  return v ? { id: v.id, name: v.name, short: v.short, custom: v.custom, coachEdge: v.coachEdge, status: v.inst.status() } : null;
}

// Ce que Claude reçoit pour un jeu (onglet Réglages > Jeux > « Voir ce que Claude reçoit »).
function previewGame(id) {
  const v = games && games.compose(id);
  if (!v) return { error: 'Jeu inconnu.' };
  const cur = store.current();
  const a = games.active(cur);
  const g = a && a.id === id ? cur : { key: `apercu-${id}`, name: v.name, windowName: '', memory: [], history: [] };
  const s = store.settings;
  const system = prompt.buildSystemPrompt({ settings: s, game: g, mod: games.promptMod(v, g) });
  const live = v.liveText();
  const tools = v.tools.map((t) => ({ name: t.name, description: t.description }));
  const web = s.webSearch && v.web;
  const chars = system.length + tools.reduce((n, t) => n + t.name.length + t.description.length + 120, 0);
  return { system, live, tools, web, chars, tokens: Math.round(chars / 3.6), sameGame: g === cur };
}

function publicState() {
  const s = store.settings;
  const g = store.current();
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  return {
    settings: { ...s, apiKeyEnc: undefined, hasApiKey: !!s.apiKeyEnc || !!process.env.ANTHROPIC_API_KEY },
    game: { key: g.key, name: g.name, sourceId: g.sourceId, windowName: g.windowName, memory: g.memory, history: g.history,
      build: g.build ? { id: g.build.id || null, url: g.build.url, title: g.build.title, ficheId: g.build.ficheId, at: g.build.at } : null,
      builds: builds.list(g) },
    mod: activeMod(g),
    modules: games ? games.status(g) : [],
    games: store.gameList(),
    fiches: store.fiches,
    voice: voice.available(s),
    claudeCli: engineCli.findClaude(s),
    hotkeyErrors,
    coachStats: store.coachStats(),
    display: { width: d.bounds.width, height: d.bounds.height },
    overlayOpen,
  };
}
const pushState = () => send('state', publicState());
let pushTimer = null;
const pushSoon = () => { if (!pushTimer) pushTimer = setTimeout(() => { pushTimer = null; pushState(); }, 1500); };

// ---------- modules de jeu ----------
async function startGames() {
  web = new WebReader({
    dir: path.join(app.getPath('userData'), 'data'),
    electron: { session, BrowserWindow },
    onNeedHuman: (x) => send('web:needHuman', x),
  });
  // Les pages lues pour Claude n'ont droit à rien (micro, caméra, notifications…).
  const ws = session.fromPartition(PARTITION);
  ws.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  ws.setPermissionCheckHandler(() => false);
  games = new Games({ web, store, onChange: () => { pushSoon(); watchGame(); } });
  games.sync();
  bridge = await startBridge({ list: () => games.tools(store.current()), call: toolCall }).catch(() => null);
}

// Outils des jeux appelés par Claude. Ce qu'il lit d'un guide de build pendant une question est gardé :
// le guide devient le build suivi et ses parties lues sont redonnées aux questions suivantes.
async function toolCall(n, a) {
  const q = current;
  const r = await games.call(n, a);
  if (q && q.reads && n === 'poe2_build' && a && a.url && r && !r.isError) q.reads.push({ url: String(a.url).trim().split('#')[0], section: String(a.section || '').trim(), text: r.text });
  return r;
}

// Le guide lu pendant la question (un seul guide : s'il en a comparé plusieurs, rien n'est suivi).
function followGuide(g, reads, fiche) {
  const urls = [...new Set(reads.map((x) => x.url))];
  let followed = false;
  if (fiche && fiche.type === 'build') {
    const srcs = fiche.sources || [];
    const guide = urls.length === 1 ? { url: urls[0] } : srcs.find((x) => /mobalytics\.gg\/poe-2\/builds\//.test(x.url)) || srcs[0];
    g.build = { url: guide ? guide.url : '', title: fiche.titre, sheet: prompt.ficheToText(fiche), ficheId: fiche.id, at: Date.now(), from: 'conversation' };
    followed = true;
  } else if (urls.length === 1 && (!g.build || g.build.url !== urls[0])) {
    const title = reads[0].text.split('\n')[0].replace(/\s+—\s+section.*$/, '').trim().slice(0, 120) || 'Guide de build';
    g.build = { url: urls[0], title, sheet: '', at: Date.now(), from: 'guide' };
    followed = true;
  }
  if (g.build && urls.includes(g.build.url)) {
    const parts = g.build.parts || {};
    for (const x of reads.filter((r) => r.url === g.build.url)) {
      const key = x.section || 'Plan du guide';
      delete parts[key];
      parts[key] = x.text.replace(/\nSource : \S+\s*$/, '').split('\n').slice(1).join('\n').trim().slice(0, 1800);
    }
    const keys = Object.keys(parts);
    for (const k of keys.slice(0, Math.max(0, keys.length - 4))) delete parts[k]; // les 4 dernières parties lues
    g.build.parts = parts;
  }
  return followed;
}

// ---------- la partie en cours, d'après le journal du jeu ----------
// Passage à une nouvelle étape du build suivi (en montant de niveau) et morts rapprochées : Tandem prévient,
// avec un bouton pour demander de l'aide. Rien au démarrage (le journal est relu en entier).
let watch = null;
function watchGame() {
  const g = store.current();
  const m = activeMod(g);
  const p = m && m.status && m.status.perso;
  if (!p) return;
  const e = g.build && g.build.id && (g.builds || []).find((x) => x.id === g.build.id);
  const steps = (e && e.synth && e.synth.etapes) || [];
  const stepOf = (lvl) => steps.findIndex((s) => s.de && s.a && lvl >= s.de && lvl <= s.a);
  const now = Date.now();
  const deaths = (p.morts || []).filter((d) => now - d.at < 15 * 60e3);
  const key = `${g.key}|${p.nom}`;
  const sess = m.status.session;
  if (!watch || watch.key !== key) { watch = { key, level: p.niveau, step: stepOf(p.niveau), deathAt: (p.morts || []).length ? p.morts[p.morts.length - 1].at : 0, nudged: 0, reported: sess && !sess.active ? sess.debut : 0 }; return; }
  if (store.settings.gameTips === false) { watch.level = p.niveau; return; }
  if (sess && !sess.active && sess.minutes >= 20 && watch.reported !== sess.debut) { // fin de session : 10 min sans rien dans le journal
    watch.reported = sess.debut;
    const h = sess.minutes >= 60 ? `${Math.floor(sess.minutes / 60)} h ${String(sess.minutes % 60).padStart(2, '0')}` : `${sess.minutes} min`;
    send('notice', { text: `Bilan de ta session : ${h}, niveau ${sess.de} → ${sess.a}${sess.parHeure ? ` (${String(sess.parHeure).replace('.', ',')}/h)` : ''}, ${sess.morts} mort${sess.morts > 1 ? 's' : ''}${sess.mortsZones.length ? ` dont ${sess.mortsZones[0].n} à ${sess.mortsZones[0].zone}` : ''}.`,
      action: { label: 'Prépare ma prochaine session', ask: 'Fais le bilan de ma dernière session (rythme, morts, zones) et dis-moi en 3 points quoi préparer ou changer pour la prochaine, en tenant compte de mon build suivi.' } });
  }
  if (p.niveau > watch.level) {
    const i = stepOf(p.niveau);
    if (i >= 0 && i !== watch.step) {
      const s = steps[i];
      send('notice', { text: `Niveau ${p.niveau} : nouvelle étape de ton build — ${s.titre}. ${s.texte}`.slice(0, 420), action: { label: 'Que faire maintenant ?', ask: `Je viens de passer niveau ${p.niveau}. D'après mon build suivi, qu'est-ce que je change maintenant (gemmes, soutiens, passifs, équipement) ?` } });
      watch.step = i;
    }
    watch.level = p.niveau;
  }
  const last = (p.morts || []).length ? p.morts[p.morts.length - 1].at : 0;
  if (last > watch.deathAt) {
    watch.deathAt = last;
    if (deaths.length >= 3 && now - watch.nudged > 20 * 60e3) {
      watch.nudged = now;
      const zone = deaths[deaths.length - 1].zone;
      send('notice', { text: `${deaths.length} morts en 15 minutes${zone ? ` (${zone})` : ''}. Je peux regarder ce qui cloche dans tes défenses.`, action: { label: 'Pourquoi je meurs ?', ask: `Je suis mort ${deaths.length} fois en 15 minutes${zone ? ` dans ${zone}` : ''}. Avec mon niveau et mon build, qu'est-ce qui cloche (résistances, vie, défenses, charmes) et que dois-je changer en priorité ?` } });
    }
  }
}

// ---------- bibliothèque de builds ----------
// Chaque build suivi est synthétisé une fois, en arrière-plan, par Sonnet (une à la fois) : catégorie,
// gemmes en français du jeu, mécaniques, alternatives… La synthèse remplace ensuite le résumé du build suivi.
let synthChain = Promise.resolve();
function queueSynth(g, entry, extra = {}) {
  if (entry && entry.forge && !extra.force) return; // un build de l'atelier se refait par startForge
  if (!entry || (entry.status === 'ok' && !extra.force) || entry.status === 'running') return;
  entry.status = 'queued'; entry.error = '';
  const gameKey = g.key, id = entry.id;
  synthChain = synthChain.then(() => synthBuild(gameKey, id, extra)).catch(() => {});
}
async function synthBuild(gameKey, id, { page = null, answer = '' } = {}) {
  const g = store.games[gameKey];
  const e = g && (g.builds || []).find((x) => x.id === id);
  if (!e) return;
  e.status = 'running'; pushState();
  const src = [`Jeu : ${g.name}`, `Build : ${e.title}`];
  if (e.wish) src.push(`Ce que le joueur a demandé : ${e.wish}`);
  const fiche = e.ficheId && store.fiches.find((f) => f.id === e.ficheId);
  if (fiche) src.push(`Fiche du build (faite par Tandem) :\n${prompt.ficheToText(fiche, 7000)}`);
  if (answer) src.push(`Réponse de Tandem quand il a proposé ce build :\n${answer.slice(0, 2500)}`);
  const a = games && games.active(g);
  if (!page && e.url && a && a.id === 'poe2' && a.inst.buildPage) page = await a.inst.buildPage(e.url).catch(() => null);
  if (page) src.push(`Guide « ${page.title} » (${page.url}) :\n${page.text.slice(0, 50000)}`);
  if (g.build && g.build.id === id && g.build.parts) for (const [k, v] of Object.entries(g.build.parts)) src.push(`Partie lue du guide — ${k} :\n${v}`);
  const s = store.settings;
  const set = { ...s, model: 'claude-sonnet-5-5', effort: 'medium', webSearch: false };
  try {
    const r = s.engine === 'api'
      ? await engineApi.run({ system: builds.SYNTH_PROMPT, history: [], text: src.join('\n\n'), images: [], settings: set, apiKey: apiKey(), onEvent: () => {}, maxTokens: 8000 })
      : await engineCli.run({ system: builds.SYNTH_PROMPT, text: src.join('\n\n'), images: [], settings: set, sessionId: '', ephemeral: true, cwd: app.getPath('userData'), onEvent: () => {} });
    let synth = builds.parse(r.text);
    if (!synth) throw new Error('synthèse illisible');
    const db = a && a.id === 'poe2' && a.inst.db;
    if (db) synth = await builds.frenchify(synth, db.frName);
    e.synth = synth; e.status = 'ok'; e.error = ''; e.synthAt = Date.now();
    if (!e.category) e.category = synth.categorie;
    if (g.build && g.build.id === id) g.build.sheet = builds.toText(synth);
    if (a && a.inst.metaOf) e.meta = await a.inst.metaOf({ ascendance: synth.ascendance, aptitude: synth.aptitude }).catch(() => e.meta || null); // poe.ninja : est-il joué ?
  } catch (err) {
    e.status = 'error'; e.error = (s.engine === 'api' ? engineApi.friendlyError(err).message : err.message) || 'échec';
  }
  store.saveGames();
  pushState();
}
// ---------- atelier de build (PoE2) ----------
// Le joueur choisit classe, ascendance, arme, compétence, objectif, budget… Tandem lit ce que font les vrais
// joueurs qui ont fait ces choix (poe.ninja : répartitions + 3 ou 4 personnages entiers), puis Sonnet écrit
// un build complet avec ses variantes. Tout se fait en arrière-plan, dans la bibliothèque.
const FORGE_KEYS = ['classe', 'ascendance', 'arme', 'competence', 'objectif', 'budget', 'mode', 'defense', 'difficulte', 'notes', 'variante', 'base'];
function cleanChoices(c) {
  const o = {};
  for (const k of FORGE_KEYS) if (c && typeof c[k] === 'string' && c[k].trim()) o[k] = c[k].trim().slice(0, k === 'notes' || k === 'variante' ? 500 : 60);
  if (o.mode && !['softcore', 'hc', 'ssf', 'hcssf'].includes(o.mode)) delete o.mode;
  return o;
}
const MODES_FR = { softcore: 'normal', hc: 'hardcore', ssf: 'SSF (solo, sans échange)', hcssf: 'hardcore SSF' };
function forgeAsk(g, c, d) {
  const ninja = require('./src/games/poeninja');
  const L = ['Choix du joueur :'];
  const cls = ninja.CLASSES.find((x) => x.en === c.classe);
  L.push(`- Classe : ${cls ? `${cls.fr} (${cls.en})` : c.classe || 'peu importe'} ; ascendance : ${c.ascendance || `peu importe (la plus jouée pour ce choix : ${d.ascendance || '?'})`}`);
  L.push(`- Arme : ${c.arme ? `${ninja.weaponFr(c.arme)} (${c.arme})` : 'peu importe'} ; aptitude principale : ${c.competence || 'à choisir d\'après les vrais joueurs'}`);
  L.push(`- Objectif : ${c.objectif || 'polyvalent'} ; budget : ${c.budget || 'moyen'} ; mode : ${MODES_FR[c.mode || 'softcore']} ; défense préférée : ${c.defense || 'peu importe'} ; difficulté voulue : ${c.difficulte || 'peu importe'}`);
  if (c.notes) L.push(`- Remarques du joueur : ${c.notes}`);
  if (c.variante) L.push(`- C'est une VARIANTE d'un build existant : ${c.variante}. Construis cette variante en entier.`);
  const base = c.base && (g.builds || []).find((x) => x.id === c.base);
  if (base && base.synth) L.push(`Build de départ dont c'est la variante :\n${builds.toText(base.synth, 3000)}`);
  const a = games && games.active(g);
  const live = a && a.inst.liveText ? a.inst.liveText({ brief: true }) : '';
  if (live) L.push(`Personnage du joueur en ce moment (journal du jeu) : ${live}`);
  L.push(`Dossier (données réelles, ligue ${d.ligue}) :\n${d.text}`);
  return L.join('\n');
}
function startForge(g, choices) {
  const ninja = require('./src/games/poeninja');
  const c = cleanChoices(choices);
  const title = c.variante ? `Variante : ${c.variante.split(':')[0].slice(0, 60)}` : ['Atelier', c.ascendance || (ninja.CLASSES.find((x) => x.en === c.classe) || {}).fr, c.arme && ninja.weaponFr(c.arme), c.competence].filter(Boolean).join(' · ');
  const e = builds.upsert(g, { title, from: 'atelier', wish: [c.objectif, c.budget && `budget ${c.budget}`, c.notes].filter(Boolean).join(', ') });
  e.forge = c; e.synth = e.synth || null; e.status = 'queued'; e.error = ''; e.stage = 'En attente…';
  if (builds.CATEGORIES.includes(c.objectif)) e.category = c.objectif;
  const gameKey = g.key, id = e.id;
  synthChain = synthChain.then(() => forgeBuild(gameKey, id)).catch(() => {});
  store.saveGames();
  return e;
}
async function forgeBuild(gameKey, id) {
  const g = store.games[gameKey];
  const e = g && (g.builds || []).find((x) => x.id === id);
  if (!e || !e.forge) return;
  const a = games && games.active(g);
  const fail = (msg) => { e.status = 'error'; e.error = msg; e.stage = ''; store.saveGames(); pushState(); };
  if (!a || a.id !== 'poe2' || !a.inst.forgeDossier) return fail('L\'atelier de build ne marche que pour Path of Exile 2.');
  e.status = 'running'; e.stage = 'Lecture des vrais joueurs sur poe.ninja…'; pushState();
  let d;
  try { d = await a.inst.forgeDossier(e.forge); } catch (err) { return fail(`poe.ninja : ${err.message}`); }
  e.sources = d.sources;
  e.trees = d.trees || [];
  e.stage = `Sonnet écrit le build complet (${d.found || 0} personnages trouvés)…`; pushState();
  const s = store.settings;
  const set = { ...s, model: 'claude-sonnet-5-5', effort: 'high', webSearch: false }; // un build complet : on laisse Sonnet réfléchir plus
  const text = forgeAsk(g, e.forge, d);
  try {
    const r = s.engine === 'api'
      ? await engineApi.run({ system: builds.FORGE_PROMPT, history: [], text, images: [], settings: set, apiKey: apiKey(), onEvent: () => {}, maxTokens: 20000 })
      : await engineCli.run({ system: builds.FORGE_PROMPT, text, images: [], settings: set, sessionId: '', ephemeral: true, cwd: app.getPath('userData'), onEvent: () => {} });
    let synth = builds.parse(r.text);
    if (!synth) throw new Error('build illisible');
    e.stage = 'Noms des gemmes en français…'; pushState();
    synth = await builds.frenchify(synth, a.inst.db.frName);
    // l'arbre : le personnage modèle choisi par Sonnet, et des étapes qui tiennent dans les points de chaque niveau
    const ref = (d.trees || []).find((t) => t.perso === synth.arbre_ref) || (d.trees || [])[0];
    if (ref) {
      synth.arbre_ref = ref.perso;
      try { synth.pace = poe2data.paceSteps(await a.inst.passiveTree(ref.version), ref.nodes, ref.cls, synth.etapes); } catch { /* arbre indisponible : étapes telles quelles */ }
    }
    e.synth = synth; e.status = 'ok'; e.error = ''; e.stage = ''; e.synthAt = Date.now();
    e.title = synth.titre || e.title;
    if (!builds.CATEGORIES.includes(e.forge.objectif)) e.category = synth.categorie;
    e.meta = await a.inst.metaOf({ ascendance: synth.ascendance || d.ascendance, aptitude: synth.aptitude }).catch(() => null);
    if (g.build && g.build.id === id) g.build.sheet = builds.toText(synth);
  } catch (err) {
    return fail((s.engine === 'api' ? engineApi.friendlyError(err).message : err.message) || 'échec');
  }
  store.saveGames();
  pushState();
}
function followEntry(id) {
  const g = store.current();
  const e = (g.builds || []).find((x) => x.id === id);
  if (!e) return { error: 'Build introuvable.' };
  const same = g.build && g.build.id === id;
  g.build = { url: e.url, title: (e.synth && e.synth.titre) || e.title, sheet: e.synth ? builds.toText(e.synth) : '', ficheId: e.ficheId, at: Date.now(), from: 'bibliotheque', id, parts: same ? g.build.parts : undefined };
  if (!g.build.sheet && e.ficheId) { const f = store.fiches.find((x) => x.id === e.ficheId); if (f) g.build.sheet = prompt.ficheToText(f); }
  store.saveGames();
  return { state: publicState() };
}

// Un guide de build (Mobalytics) résumé une fois en fiche, puis donné à Claude à chaque question.
async function adoptBuild(url) {
  const g = store.current();
  const a = games && games.active(g);
  if (!a || a.id !== 'poe2') return { error: 'Choisis d\'abord Path of Exile 2 comme jeu (bouton en haut du panneau).' };
  let page;
  try { page = await a.inst.buildPage(url); } catch (err) { return { error: err.message, needHuman: !!err.needHuman, url }; }
  const s = store.settings;
  const set = { ...s, model: 'claude-sonnet-5-5', effort: 'low', webSearch: false };
  const text = `Guide : ${page.title}\nAdresse : ${page.url}\n\n${page.text.slice(0, 60000)}`;
  let r;
  try {
    r = s.engine === 'api'
      ? await engineApi.run({ system: prompt.BUILD_SHEET_PROMPT, history: [], text, images: [], settings: set, apiKey: apiKey(), onEvent: () => {}, maxTokens: 8000 })
      : await engineCli.run({ system: prompt.BUILD_SHEET_PROMPT, text, images: [], settings: set, sessionId: '', ephemeral: true, cwd: app.getPath('userData'), onEvent: () => {} });
  } catch (err) {
    const f = s.engine === 'api' ? engineApi.friendlyError(err) : { message: err.message };
    return { error: f.message };
  }
  const fiche = prompt.parseReply(r.text).fiche;
  if (!fiche) return { error: 'Claude n\'a pas réussi à résumer ce guide. Réessaie.' };
  if (!fiche.sources.length) fiche.sources = [{ titre: page.title, url: page.url }];
  const saved = store.addFiche({ ...fiche, type: 'build' });
  g.build = { url: page.url, title: page.title, sheet: prompt.ficheToText(fiche), ficheId: saved.id, at: Date.now(), from: 'guide' };
  const entry = builds.upsert(g, g.build);
  queueSynth(g, entry, { page, force: true });
  store.saveGames();
  return { ok: true, fiche: saved, tokens: r.tokens || 0, state: publicState() };
}

// ---------- fenêtre overlay ----------
function createWindow() {
  const d = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    ...d.bounds,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'Tandem',
    backgroundColor: '#00000000',
    icon: nativeImage.createFromBuffer(icon.png(64)),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true);
  win.setContentProtection(!!store.settings.hideFromCapture);
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
  win.on('closed', () => { win = null; });

  const fit = () => {
    if (!win) return;
    const disp = screen.getDisplayMatching(win.getBounds());
    win.setBounds(disp.bounds);
    pushState();
  };
  screen.on('display-metrics-changed', fit);
  screen.on('display-removed', fit);
}

function setOverlay(open) {
  if (!win) return;
  overlayOpen = !!open;
  if (VERIFY > 0) { send('overlay', overlayOpen); return; } // mode vérification : jamais affiché
  if (overlayOpen) {
    win.setIgnoreMouseEvents(false);
    win.show();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
    win.focus();
  } else {
    win.setIgnoreMouseEvents(true);
    win.blur(); // rend la main au jeu
  }
  send('overlay', overlayOpen);
}

// ---------- raccourcis globaux (RegisterHotKey de Windows, pas de crochet clavier) ----------
function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeyErrors = [];
  const actions = {
    overlay: () => setOverlay(!overlayOpen),
    talk: () => send('hotkey', 'talk'),
    stop: () => { cancelAsk(); send('hotkey', 'stop'); },
    look: () => send('hotkey', 'look'),
    coach: () => send('hotkey', 'coach'),
  };
  for (const [name, acc] of Object.entries(store.settings.hotkeys || {})) {
    if (!acc || !actions[name]) continue;
    try { if (!globalShortcut.register(acc, actions[name])) hotkeyErrors.push(name); } catch { hotkeyErrors.push(name); }
  }
}

// ---------- zone de notification ----------
function createTray() {
  tray = new Tray(nativeImage.createFromBuffer(icon.png(32)));
  tray.setToolTip('Tandem');
  const menu = () => Menu.buildFromTemplate([
    { label: `Ouvrir Tandem (${store.settings.hotkeys.overlay || 'pas de raccourci'})`, click: () => setOverlay(true) },
    { label: 'Réglages', click: () => { setOverlay(true); send('hotkey', 'settings'); } },
    { label: 'Vision en direct', type: 'checkbox', checked: !!store.settings.vision.live, click: (item) => { store.settings.vision.live = item.checked; if (!item.checked) store.settings.coach.on = false; store.saveSettings(); pushState(); } },
    { label: 'Coach en direct', type: 'checkbox', checked: !!store.settings.coach.on, click: (item) => { store.settings.coach.on = item.checked; if (item.checked) store.settings.vision.live = true; store.saveSettings(); pushState(); } },
    { type: 'separator' },
    { label: 'Quitter Tandem', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu());
  tray.on('click', () => setOverlay(!overlayOpen));
  tray.on('right-click', () => tray.setContextMenu(menu()));
}

function openExternal(url) {
  if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
}

// ---------- questions à Claude ----------
function cancelAsk() {
  if (current) { current.ctrl.abort(); current = null; }
}

// Ce que Tandem regarde pour le jeu en cours : la fenêtre du jeu, ou l'écran où s'affiche l'overlay.
async function liveSource({ preferScreen = false } = {}) {
  const g = store.current();
  if (!g.sourceId) return null;
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const src = await capture.resolveSource({ sourceId: g.sourceId, windowName: g.windowName, prefer: preferScreen ? 'screen' : store.settings.vision.source, displayId: d.id });
  if (src && src.kind === 'window' && src.id !== g.sourceId) { g.sourceId = src.id; store.saveGames(); }
  return src;
}

// Vocabulaire donné à la dictée (whisper) : le jeu, ses mots, le build suivi et la fin de la dernière réponse.
// Les noms du jeu (« Rôdeur », « Flèche de foudre », « gemmes de soutien ») sont alors bien écrits.
function voiceHint() {
  const g = store.current();
  const act = games ? games.view(g) : null;
  const parts = ['Un joueur parle à son coéquipier pendant une partie de jeu vidéo.'];
  const last = [...g.history].reverse().find((x) => x.role === 'assistant' && !x.coach && x.text);
  if (last) {
    const t = last.text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/Sources? :[^\n]*/g, '')
      .replace(/\*\*|[#>`_]/g, '').replace(/\s+/g, ' ').trim();
    const cut = t.length > 260 ? t.slice(t.length - 260) : t;
    parts.push(t.length > 260 ? cut.slice(Math.max(0, cut.search(/[.!?…] /) + 2)) : cut);
  }
  const gameName = act ? act.name : g.name;
  if (g.key !== 'general' && !(act && act.vocab && act.vocab.startsWith(gameName))) parts.push(`Jeu : ${gameName}.`);
  if (g.build && g.build.title) parts.push(`Build : ${g.build.title}.`);
  // les gemmes du build suivi : noms rares que la dictée écorcherait (« Flèche paratonnerre », « Innervation »)
  const e = g.build && g.build.id && (g.builds || []).find((x) => x.id === g.build.id);
  if (e && e.synth) {
    const names = [...new Set([...e.synth.gemmes.flatMap((x) => [x.aptitude, ...x.soutiens]), ...e.synth.esprit.map((x) => x.gemme)])].slice(0, 14);
    if (names.length) parts.push(`Gemmes : ${names.join(', ')}.`);
  }
  if (act && act.vocab) parts.push(act.vocab);
  return parts.join(' ').slice(-800);
}

const isJpeg = (b) => b && b.length > 200 && b[0] === 0xff && b[1] === 0xd8;
const previewOf = (buf) => {
  try { return `data:image/jpeg;base64,${nativeImage.createFromBuffer(buf).resize({ width: 320 }).toJPEG(70).toString('base64')}`; } catch { return null; }
};

async function handleAsk({ text, vision, kind, frames } = {}) {
  cancelAsk();
  if (coachCtrl) coachCtrl.abort(); // une vraie question passe avant le coach
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const ctrl = new AbortController();
  current = { id, ctrl, reads: [] };
  const me = current;
  const ev = (e) => { if (current && current.id === id) send('ask:event', { id, ...e }); };
  const question = prompt.decorateQuestion(text, kind);

  (async () => {
    const s = store.settings;
    const g = store.current();
    // Images : celles du flux en direct (capture ou clip des dernières secondes), sinon une capture ponctuelle.
    let images = (Array.isArray(frames) ? frames : []).slice(-8)
      .map((f) => ({ buffer: Buffer.from((f && f.data) || []), ago: Math.max(0, Number(f && f.ago) || 0) }))
      .filter((im) => isJpeg(im.buffer) && im.buffer.length < 6e6);
    if (!images.length && (vision || kind === 'analyse')) {
      const src = await liveSource().catch(() => null);
      const buf = src ? await capture.grab(src.id).catch(() => null) : null;
      if (buf) images = [{ buffer: buf, ago: 0 }];
      else ev({ type: 'status', text: g.sourceId ? 'Je n\'arrive pas à capturer ton écran : je réponds sans.' : 'Aucun jeu choisi : je réponds sans voir ton écran.' });
    }
    const look = images.length > 1 ? 'clip' : images.length ? 'capture' : null;
    const clipSeconds = look === 'clip' ? Math.max(1, Math.round(images[0].ago / 1000)) : 0;
    const history = g.history.slice();
    store.addHistory({ role: 'user', text: prompt.displayQuestion(text, kind) || question, kind: kind || null, hadImage: !!look, look, clipSeconds,
      preview: look ? previewOf(images[images.length - 1].buffer) : null });
    pushState();
    ev({ type: 'status', text: look === 'clip' ? 'Je regarde les dernières secondes…' : look ? 'Je regarde ton jeu…' : 'Je réfléchis…' });

    // Module du jeu : données à jour (patch, build préparé) dans les consignes, état de la partie devant la question.
    // Le profil du joueur pour ce jeu (consignes, infos, sources) s'ajoute aux données du module.
    const act = games ? games.view(g) : null;
    const system = prompt.buildSystemPrompt({ settings: s, game: g, mod: games ? games.promptMod(act, g) : null });
    const asked = prompt.withLive(question, act ? act.liveText() : '');
    const set = act && !act.web ? { ...s, webSearch: false } : s; // « Recherche web : jamais » pour ce jeu
    const pics = prompt.labelImages(images);
    const t0 = Date.now();
    let result;
    if (s.engine === 'api') {
      result = await engineApi.run({ system, history, text: asked, images: pics, settings: set, apiKey: apiKey(), signal: ctrl.signal, onEvent: ev,
        tools: act ? act.tools : [], runTool: act && act.tools.length ? (n, a) => games.call(n, a) : null });
    } else {
      const unseen = [];
      for (let i = history.length - 1; i >= 0 && history[i].coach; i--) unseen.unshift(history[i].text);
      const withCoach = unseen.length && g.cliSession ? `[Entre-temps, ton mode coach m'a dit : ${unseen.map((t) => `« ${t} »`).join(' ; ')}]\n${asked}` : asked;
      result = await engineCli.run({ system, text: withCoach, images: pics, recap: prompt.recap(history), settings: set, sessionId: g.cliSession, cwd: app.getPath('userData'), signal: ctrl.signal, onEvent: ev,
        mcp: act && act.tools.length && bridge ? bridge.mcpConfig() : null });
      store.setCliSession(result.sessionId, result.contextTokens);
    }
    if (!current || current.id !== id) return;

    const parsed = prompt.parseReply(result.text);
    let fiche = null;
    if (parsed.fiche) {
      if (!parsed.fiche.sources.length && result.sources && result.sources.length) parsed.fiche.sources = result.sources;
      fiche = store.addFiche(parsed.fiche);
    }
    // Un build proposé dans la conversation devient le build suivi : il est redonné à Claude à chaque question,
    // pour qu'il guide le joueur avec (gemmes, passifs, objets) sans repartir de zéro.
    const followed = g.key !== 'general' && followGuide(g, me.reads, fiche);
    if (followed) {
      const e = builds.upsert(g, Object.assign(g.build, { wish: text }));
      delete g.build.wish;
      if (e.synth) g.build.sheet = builds.toText(e.synth); else queueSynth(g, e, { answer: parsed.answer });
    }
    if (g.key !== 'general') store.saveGames();
    if (parsed.memory.retenir.length || parsed.memory.oublier.length) store.applyMemory(parsed.memory);
    const answer = parsed.answer || (fiche ? `Voici la fiche « ${fiche.titre} ».` : '…');
    store.addHistory({ role: 'assistant', text: answer, ficheId: fiche ? fiche.id : null, ficheTitle: fiche ? fiche.titre : null, sources: result.sources || [], ms: Date.now() - t0, followBuild: followed || null });
    current = null;
    send('ask:event', { id, type: 'done', answer, fiche, remembered: parsed.memory.retenir, state: publicState() });
  })().catch((err) => {
    if (!current || current.id !== id) return;
    current = null;
    const f = store.settings.engine === 'api' ? engineApi.friendlyError(err) : { message: err.message, cancelled: !!err.cancelled };
    send('ask:event', { id, type: f.cancelled ? 'cancelled' : 'error', message: f.message });
  });
  return { id };
}

// ---------- coach en direct ----------
// Une vérification = 2 petites images, consignes courtes, modèle léger, sans outils ni historique,
// sans session gardée sur le disque. Réponse « RAS » la plupart du temps.
async function coachCheck({ frames } = {}) {
  const s = store.settings, c = s.coach, g = store.current();
  const stats = store.coachStats();
  if (!c.on) return { stats };
  if (c.maxPerDay && stats.checks >= c.maxPerDay) return { capped: true, stats };
  if (current || coachCtrl) return { stats }; // une question est déjà en cours
  const images = (Array.isArray(frames) ? frames : []).slice(-3)
    .map((f) => ({ buffer: Buffer.from((f && f.data) || []), ago: Math.max(0, Number(f && f.ago) || 0) }))
    .filter((im) => isJpeg(im.buffer) && im.buffer.length < 2e6);
  if (!images.length) return { stats };
  const recent = g.history.filter((h) => h.coach && Date.now() - h.ts < 15 * 60000).slice(-4).map((h) => h.text);
  const act = games ? games.view(g) : null;
  const system = prompt.buildCoachPrompt({ settings: s, game: g, recent, mod: act ? { coachHint: act.coachHint } : null, live: act ? act.liveText({ brief: true }) : '' });
  const set = { ...s, model: c.model, effort: 'low', webSearch: false };
  const ctrl = new AbortController();
  coachCtrl = ctrl;
  let r;
  try {
    const text = prompt.COACH_QUESTION;
    r = s.engine === 'api'
      ? await engineApi.run({ system, history: [], text, images: prompt.labelImages(images), settings: set, apiKey: apiKey(), signal: ctrl.signal, onEvent: () => {}, maxTokens: 300 })
      : await engineCli.run({ system, text, images: prompt.labelImages(images), settings: set, sessionId: '', ephemeral: true, cwd: app.getPath('userData'), signal: ctrl.signal, onEvent: () => {} });
  } catch (err) {
    const f = s.engine === 'api' ? engineApi.friendlyError(err) : { message: err.message, cancelled: !!err.cancelled };
    return { error: f.cancelled ? '' : f.message, cancelled: !!f.cancelled, stats };
  } finally { if (coachCtrl === ctrl) coachCtrl = null; }
  stats.checks++;
  stats.tokens += r.tokens || 0;
  let alert = prompt.parseCoach(r.text);
  if (alert && g.history.some((h) => h.coach && Date.now() - h.ts < 3 * 60000 && prompt.similarTips(h.text, alert))) { stats.repeats++; alert = null; }
  if (alert) { stats.alerts++; store.addCoachAlert(alert); }
  store.saveSettings();
  return alert ? { alert, stats, state: publicState() } : { stats };
}

async function testEngine() {
  const s = store.settings;
  const t0 = Date.now();
  const sys = 'Tu testes une connexion. Réponds exactement : OK';
  try {
    const r = s.engine === 'api'
      ? await engineApi.run({ system: sys, history: [], text: 'Test', images: [], settings: { ...s, webSearch: false, effort: 'low' }, apiKey: apiKey(), onEvent: () => {} })
      : await engineCli.run({ system: sys, text: 'Test', images: [], settings: { ...s, webSearch: false, effort: 'low' }, sessionId: '', cwd: app.getPath('userData'), onEvent: () => {} });
    return { ok: true, text: String(r.text).trim().slice(0, 80), ms: Date.now() - t0 };
  } catch (err) {
    const f = s.engine === 'api' ? engineApi.friendlyError(err) : { message: err.message };
    return { ok: false, text: f.message, ms: Date.now() - t0 };
  }
}

// ---------- IPC ----------
function wireIpc() {
  ipcMain.handle('state:get', () => publicState());
  ipcMain.handle('windows:list', (_e, withThumbs) => capture.listWindows(withThumbs !== false).catch(() => []));
  ipcMain.handle('vision:source', async (_e, opts) => {
    if (!store.settings.vision.live) return null;
    const src = await liveSource({ preferScreen: !!(opts && opts.preferScreen) }).catch(() => null);
    return src ? { id: src.id, kind: src.kind, label: src.name, note: opts && opts.preferScreen ? 'la fenêtre du jeu restait noire, je regarde l\'écran' : '' } : null;
  });
  ipcMain.handle('game:select', (_e, src) => { store.selectWindow(src); return publicState(); });
  ipcMain.handle('game:switch', (_e, key) => { store.switchGame(key); return publicState(); });
  ipcMain.handle('game:rename', (_e, name) => { store.renameGame(name); return publicState(); });
  ipcMain.handle('ask', (_e, q) => handleAsk(q));
  ipcMain.handle('coach:check', (_e, q) => coachCheck(q));
  ipcMain.handle('ask:cancel', () => { if (current) { const id = current.id; cancelAsk(); send('ask:event', { id, type: 'cancelled' }); } return true; });
  ipcMain.handle('history:clear', () => { store.clearHistory(); return publicState(); });
  ipcMain.handle('settings:save', (_e, patch) => {
    const allowed = ['engine', 'model', 'effort', 'webSearch', 'assistantName', 'playerName', 'hotkeys', 'speak', 'ttsVoice', 'ttsRate',
      'visionDefault', 'voiceVision', 'vision', 'coach', 'games', 'whisperExe', 'whisperModel', 'hideFromCapture', 'showBubble', 'claudePath', 'ui', 'autoGame', 'gameTips'];
    const clean = {};
    if (patch && 'autoGame' in patch) patch = { ...patch, autoGame: !!patch.autoGame };
    if (patch && 'gameTips' in patch) patch = { ...patch, gameTips: !!patch.gameTips };
    for (const k of allowed) if (patch && k in patch) clean[k] = patch[k];
    delete clean.model; delete clean.effort; // toujours Sonnet, réflexion normale
    if ('vision' in clean) {
      const v = clean.vision || {}, ok = {};
      if ('live' in v) ok.live = !!v.live;
      if (['capture', 'clip'].includes(v.mode)) ok.mode = v.mode;
      if ([3, 4, 5].includes(Number(v.seconds))) ok.seconds = Number(v.seconds);
      if (['screen', 'window'].includes(v.source)) ok.source = v.source;
      clean.vision = ok;
    }
    if ('coach' in clean) {
      const c = clean.coach || {}, ok = {};
      if ('on' in c) ok.on = !!c.on;
      if ([30, 60, 120, 300].includes(Number(c.every))) ok.every = Number(c.every);
      if ([60, 120, 300].includes(Number(c.maxPerDay))) ok.maxPerDay = Number(c.maxPerDay);
      if ('speak' in c) ok.speak = !!c.speak;
      clean.coach = ok;
      if (ok.on) clean.vision = { ...(clean.vision || {}), live: true }; // le coach a besoin de la vision en direct
    }
    if (clean.vision && clean.vision.live === false) clean.coach = { ...(clean.coach || {}), on: false };
    if ('games' in clean) { // réglages des modules de jeu
      const gm = clean.games || {}, ok = {};
      for (const id of ['lol', 'poe2']) {
        const m = gm[id];
        if (!m || typeof m !== 'object') continue;
        const o = {};
        if ('on' in m) o.on = !!m.on;
        if ('live' in m) o.live = !!m.live;
        if (id === 'lol' && ['fr', 'en'].includes(m.lang)) o.lang = m.lang;
        if (id === 'poe2' && typeof m.logPath === 'string' && (m.logPath === '' || /\.txt$/i.test(m.logPath))) o.logPath = m.logPath.trim().slice(0, 400);
        ok[id] = o;
      }
      clean.games = ok;
    }
    const prevHotkeys = JSON.stringify(store.settings.hotkeys);
    const prevWhisper = `${store.settings.whisperExe}|${store.settings.whisperModel}`;
    store.settings = deepMerge(store.settings, clean);
    store.saveSettings();
    if (JSON.stringify(store.settings.hotkeys) !== prevHotkeys) registerHotkeys();
    if (`${store.settings.whisperExe}|${store.settings.whisperModel}` !== prevWhisper) voice.stop();
    if ('hideFromCapture' in clean && win) win.setContentProtection(!!store.settings.hideFromCapture);
    if ('games' in clean && games) games.sync();
    return publicState();
  });
  ipcMain.handle('apikey:set', (_e, key) => {
    const k = String(key || '').trim();
    if (!k) store.settings.apiKeyEnc = '';
    else if (safeStorage.isEncryptionAvailable()) store.settings.apiKeyEnc = safeStorage.encryptString(k).toString('base64');
    else return { error: 'Le chiffrement de Windows n\'est pas disponible : clé non enregistrée.' };
    store.saveSettings();
    return publicState();
  });
  ipcMain.handle('engine:test', () => testEngine());
  ipcMain.handle('fiche:update', (_e, id, patch) => { const r = store.updateFiche(id, patch || {}); return { ...r, state: publicState() }; });
  ipcMain.handle('fiche:delete', (_e, id) => { store.deleteFiche(id); return publicState(); });
  ipcMain.handle('memory:add', (_e, text) => { store.applyMemory({ retenir: [text] }); return publicState(); });
  ipcMain.handle('memory:delete', (_e, i) => { store.deleteMemory(i); return publicState(); });
  ipcMain.handle('perf:get', () => perf.sample());
  ipcMain.handle('voice:warmup', () => voice.ensureServer(store.settings).then(() => true, () => false));
  ipcMain.handle('voice:transcribe', async (_e, buf) => {
    try { return { text: await voice.transcribe(Buffer.from(buf), store.settings, voiceHint()) }; } catch (err) { return { error: err.message }; }
  });
  ipcMain.handle('overlay:set', (_e, open) => { setOverlay(open); return overlayOpen; });
  ipcMain.handle('open:external', (_e, url) => openExternal(url));
  ipcMain.handle('app:quit', () => app.quit());
  ipcMain.handle('games:profile', (_e, id, patch) => {
    try { games.saveProfile(String(id), patch || {}); return { state: publicState() }; } catch (err) { return { error: err.message, state: publicState() }; }
  });
  ipcMain.handle('games:add', (_e, name, keywords) => {
    try { const id = games.addGame(name, keywords); games.sync(); return { id, state: publicState() }; } catch (err) { return { error: err.message, state: publicState() }; }
  });
  ipcMain.handle('games:remove', (_e, id) => {
    try { games.removeGame(String(id)); return { state: publicState() }; } catch (err) { return { error: err.message, state: publicState() }; }
  });
  ipcMain.handle('games:preview', (_e, id) => previewGame(String(id)));
  ipcMain.handle('games:testSource', async (_e, id, i) => { // lit une source du joueur une fois, pour vérifier qu'elle répond
    const v = games && games.compose(String(id));
    const src = v && (games.cfg(v.id).sources || [])[Number(i)];
    if (!src) return { error: 'Source introuvable.' };
    const t0 = Date.now();
    try {
      const r = await require('./src/games/profile').readSource(web, src, /\{recherche\}/.test(src.url) ? v.name : '');
      return { ok: true, ms: Date.now() - t0, title: r.title, len: r.text.length, head: r.text.split('\n').slice(1, 4).join(' ').slice(0, 220) };
    } catch (err) { return { error: err.message, needHuman: !!err.needHuman, url: err.url, ms: Date.now() - t0 }; }
  });
  ipcMain.handle('games:refresh', async (_e, id) => {
    try { if (games && games.inst[id]) await games.inst[id].refresh(); return { state: publicState() }; } catch (err) { return { error: err.message, state: publicState() }; }
  });
  ipcMain.handle('web:verify', async (_e, url) => ({ ok: web ? await web.verify(String(url || '')) : false }));
  ipcMain.handle('build:adopt', (_e, url) => adoptBuild(String(url || '').trim()));
  ipcMain.handle('build:remove', () => { const g = store.current(); delete g.build; store.saveGames(); return publicState(); }); // la conversation continue
  ipcMain.handle('builds:follow', (_e, id) => followEntry(String(id)));
  ipcMain.handle('builds:delete', (_e, id) => {
    const g = store.current();
    g.builds = (g.builds || []).filter((x) => x.id !== id);
    if (g.build && g.build.id === id) delete g.build;
    store.saveGames(); return { state: publicState() };
  });
  ipcMain.handle('builds:resynth', (_e, id) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id);
    if (!e) return { error: 'Build introuvable.' };
    if (e.forge) { startForge(g, e.forge); return { state: publicState() }; } // un build de l'atelier se refait à partir des mêmes choix
    queueSynth(g, e, { force: true }); return { state: publicState() };
  });
  ipcMain.handle('forge:options', async (_e, c) => {
    const g = store.current(); const a = games && games.active(g);
    if (!a || a.id !== 'poe2' || !a.inst.forgeOptions) return { error: 'L\'atelier de build est pour Path of Exile 2.' };
    try { return { options: await a.inst.forgeOptions(cleanChoices(c)) }; } catch (err) { return { error: `poe.ninja : ${err.message}` }; }
  });
  // L'arbre passif de PoE2 (données de Path of Building), dessiné dans l'onglet Arbre d'un build.
  ipcMain.handle('poe2:tree', async (_e, version) => {
    const g = store.current(); const a = games && games.active(g);
    if (!a || a.id !== 'poe2' || !a.inst.passiveTree) return { error: 'L\'arbre passif est pour Path of Exile 2.' };
    try { return { tree: await a.inst.passiveTree(String(version || '1_0')) }; } catch (err) { return { error: `Arbre indisponible : ${err.message}` }; }
  });
  // Le code Path of Building d'un personnage lu pour ce build (à coller dans Path of Building 2).
  ipcMain.handle('builds:pobcode', (_e, id, perso) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id);
    const t = e && (e.trees || []).find((x) => x.perso === perso);
    return t && t.code ? { code: t.code } : { error: 'Code introuvable.' };
  });
  ipcMain.handle('builds:forge', (_e, c) => {
    const g = store.current(); const a = games && games.active(g);
    if (!a || a.id !== 'poe2') return { error: 'L\'atelier de build est pour Path of Exile 2.' };
    const e = startForge(g, c || {});
    return { state: publicState(), id: e.id };
  });
  // Partager un build : un code texte (synthèse comprise) qu'un ami colle dans sa bibliothèque, sans appel à Claude.
  ipcMain.handle('builds:export', (_e, id) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id);
    if (!e || !e.synth) return { error: 'Ce build n\'a pas encore de synthèse à partager.' };
    const data = { v: 1, jeu: g.name, title: e.title, url: e.url || '', category: e.category || e.synth.categorie, synth: e.synth };
    return { code: `TANDEM-BUILD:${Buffer.from(JSON.stringify(data), 'utf8').toString('base64')}` };
  });
  ipcMain.handle('builds:import', (_e, text) => {
    const g = store.current();
    const m = /TANDEM-BUILD:([A-Za-z0-9+/=]+)/.exec(String(text || ''));
    if (!m) return { error: 'Pas de build Tandem dans le presse-papier : copie d\'abord le code « TANDEM-BUILD:… ».' };
    let d; try { d = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')); } catch { return { error: 'Code de build abîmé.' }; }
    if (!d || !d.synth) return { error: 'Code de build incomplet.' };
    if (d.jeu && d.jeu !== g.name) return { error: `Ce build est pour ${d.jeu} : choisis ce jeu d'abord.` };
    const synth = builds.clean(d.synth);
    const e = builds.upsert(g, { title: String(synth.titre || d.title || 'Build').slice(0, 120), url: /^https:\/\//.test(d.url) ? d.url : '', from: 'partage' });
    e.synth = synth; e.status = 'ok'; e.error = '';
    if (builds.CATEGORIES.includes(d.category)) e.category = d.category;
    store.saveGames();
    return { state: publicState(), id: e.id };
  });
  ipcMain.handle('builds:meta', async (_e, id) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id); const a = games && games.active(g);
    if (!e || !e.synth || !a || !a.inst.metaOf) return { error: 'Pas de données de joueurs pour ce build.' };
    try { e.meta = await a.inst.metaOf({ ascendance: e.synth.ascendance, aptitude: e.synth.aptitude }); } catch (err) { return { error: `poe.ninja : ${err.message}` }; }
    store.saveGames(); return { state: publicState() };
  });
  ipcMain.handle('builds:step', (_e, id, i) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id);
    if (e && Number.isInteger(i) && i >= 0 && i < 20) { const d = new Set(e.done || []); if (d.has(i)) d.delete(i); else d.add(i); e.done = [...d]; store.saveGames(); }
    return { state: publicState() };
  });
  ipcMain.handle('builds:category', (_e, id, cat) => {
    const g = store.current(); const e = (g.builds || []).find((x) => x.id === id);
    if (e && builds.CATEGORIES.includes(cat)) { e.category = cat; store.saveGames(); }
    return { state: publicState() };
  });
}

// ---------- jeu lancé reconnu tout seul ----------
// Toutes les 15 s, la liste des programmes ouverts : si un jeu connu vient d'être lancé et que ce n'est pas
// le jeu choisi, Tandem passe dessus (sa conversation, son module). Un choix fait à la main reste tant
// qu'aucun autre jeu n'est lancé.
let lastDetected = null, detectTimer = null;
async function autoDetect() {
  if (!store || !games) return;
  if (store.settings.autoGame === false) { lastDetected = null; return; }
  let det = null;
  try { det = await detect.scan(); } catch { return; }
  const key = det ? det.id : '';
  if (key === lastDetected) return;
  if (current) return; // une question est en cours : on change de jeu au passage suivant
  lastDetected = key;
  const m = det && games.mod(det.id);
  if (!m) return;
  const cur = store.current();
  if (cur.key !== 'general' && m.match(cur)) return; // déjà sur ce jeu
  let list = [];
  try { list = await capture.listWindows(false); } catch { /* sans fenêtre : l'écran */ }
  const w = list.find((x) => !x.screen && m.match({ name: x.name, windowName: x.name }));
  const scr = list.find((x) => x.screen);
  if (w) store.selectWindow({ id: w.id, name: w.name, gameName: det.name });
  else store.selectGame(det.name, scr || null);
  pushState();
  send('notice', `Jeu reconnu : ${det.name}. Je passe sur sa conversation.`);
}
function startDetect() {
  clearInterval(detectTimer);
  detectTimer = setInterval(() => { autoDetect().catch(() => {}); try { watchGame(); } catch { /* journal pas prêt */ } }, 15000);
  autoDetect().catch(() => {});
}

// ---------- vérification sans écran : `electron . --verifier <dossier>` ----------
// Fenêtre cachée, aucun raccourci, aucune icône : charge l'interface, relève les erreurs et quitte.
const VERIFY = process.argv.indexOf('--verifier');
if (VERIFY > 0) app.setPath('userData', path.join(require('os').tmpdir(), 'tandem-verification'));
async function verify(outDir) {
  const fs = require('fs');
  const report = { errors: [] };
  win = new BrowserWindow({ show: false, width: 1280, height: 800, transparent: true, frame: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  win.webContents.on('console-message', (details) => { if (details.level === 'error' || details.level === 3) report.errors.push(details.message); });
  win.webContents.on('preload-error', (_e, _p, err) => report.errors.push(`preload: ${err.message}`));
  await win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  await new Promise((r) => setTimeout(r, 1500));
  report.renderer = await win.webContents.executeJavaScript(`({ bridge: typeof window.tandem, bubble: !!document.querySelector('#bubble svg'), panelHidden: document.querySelector('#panel').hidden })`);
  overlayOpen = true; send('overlay', true); // sans win.show() : rien n'apparaît à l'écran
  await new Promise((r) => setTimeout(r, 800));
  report.open = await win.webContents.executeJavaScript(`({ panel: !document.querySelector('#panel').hidden, tabs: document.querySelectorAll('.tab').length, composer: !!document.querySelector('#q') })`);
  for (const t of [1, 2, 3]) { await win.webContents.executeJavaScript(`document.querySelectorAll('.tab')[${t}].click()`); await new Promise((r) => setTimeout(r, 600)); }
  await win.webContents.executeJavaScript(`document.querySelectorAll('.tab')[0].click()`);
  await new Promise((r) => setTimeout(r, 400));
  if (outDir) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, 'verif-overlay.png'), img.toPNG()); }
  report.state = Object.keys(publicState());
  report.safeStorage = safeStorage.isEncryptionAvailable();
  const tq = Date.now(); report.windowsQuick = (await capture.listWindows(false)).length; report.windowsQuickMs = Date.now() - tq;
  report.claude = engineCli.findClaude(store.settings);
  report.voice = voice.available(store.settings).ok;
  report.perf = !!(await perf.sample()).gpu;
  if (process.argv.includes('--vision')) { // flux de l'écran quelques secondes : rien n'est affiché ni enregistré
    const d = screen.getPrimaryDisplay();
    const src = await capture.resolveSource({ sourceId: 'screen:?', prefer: 'screen', displayId: d.id });
    report.visionSource = src && { kind: src.kind, name: src.name };
    if (src) {
      await win.webContents.executeJavaScript(`TandemVision.start(${JSON.stringify({ id: src.id, kind: src.kind, label: src.name })})`);
      await new Promise((r) => setTimeout(r, 6000));
      report.vision = await win.webContents.executeJavaScript(`(async () => {
        const i = TandemVision.info();
        const t0 = performance.now();
        const clip = await TandemVision.take({ mode: 'clip', seconds: 5 });
        const t1 = performance.now();
        const cap = await TandemVision.take({ mode: 'capture' });
        let lum = null;
        if (cap) { // luminosité moyenne de la dernière image (l'image n'est ni enregistrée ni gardée)
          const bmp = await createImageBitmap(new Blob([cap.frames[0].data], { type: 'image/jpeg' }));
          const c = document.createElement('canvas'); c.width = 64; c.height = 36;
          const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, 64, 36);
          const px = x.getImageData(0, 0, 64, 36).data; let s = 0; for (let k = 0; k < px.length; k += 4) s += (px[k] + px[k + 1] + px[k + 2]) / 3;
          lum = Math.round(s / (px.length / 4));
        }
        const small = await TandemVision.take({ mode: 'clip', seconds: 4, step: 4, edge: 640 });
        const sig1 = TandemVision.signature(); await new Promise((r) => setTimeout(r, 1000)); const sig2 = TandemVision.signature();
        let dsum = 0; for (let k = 0; k < sig1.length; k++) dsum += Math.abs(sig1[k] - sig2[k]);
        TandemVision.stop();
        return { coachFrames: small && { n: small.frames.length, agoMs: small.frames.map((f) => f.ago), kb: small.frames.map((f) => Math.round(f.data.length / 1024)) },
          signature: sig1.length, staticDiff1s: Math.round(dsum / sig1.length * 10) / 10,
          state: i.state, size: i.w + 'x' + i.h, frames: i.frames, black: i.black, error: i.error, lum,
          clip: clip && { n: clip.frames.length, agoMs: clip.frames.map((f) => f.ago), kb: clip.frames.map((f) => Math.round(f.data.length / 1024)), ms: Math.round(t1 - t0) },
          capture: cap && { kb: Math.round(cap.frames[0].data.length / 1024) } };
      })()`);
    }
  }
  // Réglages : valeurs refusées, coach qui allume la vision, vision coupée qui coupe le coach.
  report.settings = await win.webContents.executeJavaScript(`(async () => {
    let st = await tandem.saveSettings({ coach: { on: true, every: 999, model: 'gpt', maxPerDay: 5 }, vision: { live: false } });
    const a = { on: st.settings.coach.on, every: st.settings.coach.every, model: st.settings.coach.model, max: st.settings.coach.maxPerDay, live: st.settings.vision.live };
    st = await tandem.saveSettings({ vision: { live: false } });
    const b = { coachOn: st.settings.coach.on, live: st.settings.vision.live };
    st = await tandem.saveSettings({ coach: { on: false, every: 120 }, vision: { live: true } });
    return { a, b, c: { on: st.settings.coach.on, every: st.settings.coach.every, live: st.settings.vision.live, stats: !!st.coachStats } };
  })()`);
  if (process.argv.includes('--coach-test') && outDir) { // vraie vérification du coach avec de fausses images de jeu
    const img = (f) => ({ data: fs.readFileSync(path.join(outDir, 'clip', f)), ago: f === 's1.jpg' || f === 's0a.jpg' ? 4000 : 300 });
    store.settings.coach.on = true;
    const runs = {};
    for (const [name, fr] of [['danger', ['s1.jpg', 's2.jpg']], ['calme', ['s0.jpg', 's0.jpg']], ['redite', ['s1.jpg', 's2.jpg']]]) {
      const t0 = Date.now();
      const r = await coachCheck({ frames: fr.map(img) });
      runs[name] = { ms: Date.now() - t0, alert: r.alert || null, error: r.error || null, checks: r.stats.checks, tokens: r.stats.tokens, repeats: r.stats.repeats };
    }
    store.settings.coach.on = false;
    report.coach = runs;
    report.coachHistory = store.current().history.filter((h) => h.coach).slice(-3).map((h) => h.text);
  }
  if (process.argv.includes('--jeux')) { // modules de jeu : vraies sources, navigateur caché, aucune fenêtre visible
    const human = [];
    await startGames();
    web.onNeedHuman = (x) => human.push(x.host);
    const t = async (f, n = 700) => { const t0 = Date.now(); try { const r = String(await f()); return { ms: Date.now() - t0, len: r.length, head: r.slice(0, n) }; } catch (e) { return { ms: Date.now() - t0, error: e.message, needHuman: !!e.needHuman }; } };
    const poe = games.inst.poe2;
    await poe.refresh().catch(() => {});
    report.jeux = { builds: await t(() => poe._test.builds({ filtre: 'Stormweaver' }), 1500) };
    const m = /https:\/\/mobalytics\.gg\/poe-2\/builds\/[\w-]+/.exec(report.jeux.builds.head || '');
    if (m) {
      report.jeux.build = await t(() => poe._test.build({ url: m[0] }), 1800);
      report.jeux.section = await t(() => poe._test.build({ url: m[0], section: 'Skill Gems' }), 900);
    }
    report.jeux.webStats = { ...web.stats };
    report.jeux.human = human;
    store.selectWindow({ id: 'window:verif', name: 'Path of Exile 2' }); // jeu fictif dans le dossier de test
    report.jeux.active = activeMod();
    if (process.argv.includes('--jeux-claude')) { // vraie question à Claude Code, outils de Tandem seulement
      const g = store.current();
      const act = games.view(g);
      const calls = [];
      const prev = bridge;
      bridge = await startBridge({ list: () => games.tools(g), call: (n, a) => { calls.push(`${n} ${JSON.stringify(a)}`); return games.call(n, a); } });
      const system = prompt.buildSystemPrompt({ settings: store.settings, game: g, mod: games.promptMod(act, g) });
      const t0 = Date.now();
      const statuses = [];
      try {
        const r = await engineCli.run({ system, text: prompt.withLive('Donne-moi un build Stormweaver populaire en ce moment et ses 3 gemmes principales. 4 phrases max.', act.liveText()),
          images: [], settings: { ...store.settings, webSearch: false, model: 'claude-opus-5-5', effort: 'medium' }, sessionId: '', ephemeral: true, mcp: bridge.mcpConfig(), cwd: app.getPath('userData'),
          onEvent: (e) => { if (e.type === 'status') statuses.push(`${Date.now() - t0}ms ${e.text}`); } });
        report.jeux.claude = { ms: Date.now() - t0, tokens: r.tokens, calls, statuses, text: r.text };
      } catch (e) { report.jeux.claude = { error: e.message, calls, statuses }; }
      bridge.close(); bridge = prev;
    }
    if (process.argv.includes('--jeux-adopt') && m) { // un guide Mobalytics résumé en fiche (Sonnet, une fois)
      const t0 = Date.now();
      const r = await adoptBuild(m[0]);
      const g = store.current();
      report.jeux.adopt = r.error ? { error: r.error } : { ms: Date.now() - t0, tokens: r.tokens, titre: r.fiche.titre, sections: r.fiche.sections.map((x) => `${x.titre} (${(x.etapes || x.liste || []).length})`), sheet: g.build.sheet.slice(0, 1500), sheetLen: g.build.sheet.length,
        inKnowledge: games.active(g).inst.knowledge(g).includes(g.build.title) };
    }
    pushState();
    await new Promise((r) => setTimeout(r, 500));
    await win.webContents.executeJavaScript(`document.querySelectorAll('.tab')[3].click()`);
    await new Promise((r) => setTimeout(r, 600));
    await new Promise((r) => setTimeout(r, 1800)); // laisse passer la mise à jour d'état en attente
    report.jeux.ui = await win.webContents.executeJavaScript(`(() => { const g = [...document.querySelectorAll('.group h3')].find((x) => x.textContent === 'Jeux'); if (g) { const b = document.querySelector('.pbody'); b.scrollTop = g.parentElement.offsetTop - 8; } return { group: !!g, cards: document.querySelectorAll('#gamePick option').length - 1, editing: (document.querySelector('#gamePick') || {}).value, chip: (document.querySelector('.mod-tag') || {}).textContent || '', buildInput: !!document.querySelector('#buildUrl') }; })()`);
    await new Promise((r) => setTimeout(r, 300));
    if (outDir) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, 'verif-jeux.png'), img.toPNG()); }
    games.stop();
  }
  if (process.argv.includes('--meta')) { // poe.ninja : méta réelle, sans Claude
    if (!games) await startGames();
    const t0 = Date.now();
    const run = async (a) => { const t = Date.now(); try { return { ms: Date.now() - t, text: await games.call('poe2_meta', a).then((r) => r.text) }; } catch (e) { return { error: e.message }; } };
    report.meta = { tout: await run({}), deadeye: await run({ ascendance: 'Deadeye' }), skill: await run({ competence: 'Flèche de foudre' }), total: Date.now() - t0 };
    try { report.meta.metaOf = await games.inst.poe2.metaOf({ ascendance: 'Deadeye', aptitude: 'Flèche de foudre' }); } catch (e) { report.meta.metaOf = { error: e.message }; }
    if (process.argv.includes('--meta-claude')) { // une vraie question à Claude (Sonnet, normal) : utilise-t-il les vrais chiffres ?
      store.selectWindow({ id: 'window:meta-poe2', name: 'Path of Exile 2', gameName: 'Path of Exile 2' });
      const g = store.current(); const act = games.view(g); const calls = []; const prev = bridge;
      bridge = await startBridge({ list: () => games.tools(g), call: (n, a) => { calls.push(`${n} ${JSON.stringify(a)}`); return games.call(n, a); } });
      const t1 = Date.now();
      try {
        const r = await engineCli.run({ system: prompt.buildSystemPrompt({ settings: store.settings, game: g, mod: games.promptMod(act, g) }),
          text: 'Quels sont les 3 meilleurs builds en ce moment pour un joueur moyen ? Courte réponse, avec les chiffres.', images: [],
          settings: { ...store.settings, webSearch: false, model: 'claude-sonnet-5-5', effort: 'medium' }, sessionId: '', ephemeral: true, mcp: bridge.mcpConfig(), cwd: app.getPath('userData'), onEvent: () => {} });
        report.meta.claude = { ms: Date.now() - t1, tokens: r.tokens, calls, text: r.text };
      } catch (e) { report.meta.claude = { error: e.message, calls }; }
      bridge.close(); bridge = prev;
    }
  }
  // le build dans le vrai panneau : Progression puis Arbre, avec une capture
  async function forgeUiCheck(e) {
    report.forge.pace = e.synth.pace;
    win.webContents.setBackgroundThrottling(false);
        pushState();
        await new Promise((r) => setTimeout(r, 800));
        report.forge.ui = await win.webContents.executeJavaScript(`(async () => {
          const w = (ms) => new Promise((r) => setTimeout(r, ms));
          const out = {};
          const btn = document.querySelector('.bl-btn'); if (!btn) return { error: 'pas de bouton Builds' };
          btn.click(); await w(400);
          const card = [...document.querySelectorAll('.bl-title')].find((x) => x.querySelector('b').textContent === ${JSON.stringify(e.title)});
          if (!card) return { error: 'build absent de la liste' };
          card.click(); await w(500);
          const tabs = [...document.querySelectorAll('.bd-tabs button')].map((b) => b.textContent);
          out.tabs = tabs;
          [...document.querySelectorAll('.bd-tabs button')].find((b) => b.textContent === 'Progression').click(); await w(300);
          out.progression = { etapes: document.querySelectorAll('.steps li').length, gemmes: document.querySelectorAll('.step-gems').length, attente: document.querySelectorAll('.step-wait').length, notables: document.querySelectorAll('.step-tree .chip-s').length, voir: [...document.querySelectorAll('.step-tree .linkbtn')].length };
          [...document.querySelectorAll('.bd-tabs button')].find((b) => b.textContent === 'Arbre').click();
          for (let i = 0; i < 60 && !document.querySelector('.tree-view canvas'); i++) await w(250);
          const t0 = Date.now();
          for (let i = 0; i < 40 && (document.querySelector('.tree-view canvas') || {}).width === 300; i++) await w(100);
          out.firstDrawMs = Date.now() - t0;
          const cv = document.querySelector('.tree-view canvas');
          if (!cv) return { ...out, error: (document.querySelector('.tree-tab .warn-note, .bd-body .warn-note') || {}).textContent || 'pas de canevas' };
          const px = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let blue = 0, gold = 0, any = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 0) any++; if (d[i] < 120 && d[i + 2] > 200 && d[i + 3] > 200) blue++; if (d[i] > 230 && d[i + 1] > 170 && d[i + 2] < 80 && d[i + 3] > 200) gold++; } return { any, blue, gold }; };
          out.canvas = { w: cv.width, h: cv.height, ...px(cv) };
          out.steps = [...document.querySelectorAll('.tree-steps .chip')].map((c) => c.textContent);
          out.notes = [...document.querySelectorAll('.tree-tab > .note')].map((n) => n.textContent.slice(0, 160));
          out.missing = (document.querySelector('.tree-tab .warn-note') || {}).textContent || null;
          out.codeBtn = !!document.querySelector('.tree-tab .check-row .btn');
          const chips = [...document.querySelectorAll('.tree-steps .chip')];
          if (chips[2]) { chips[2].click(); await w(700); const c2 = document.querySelector('.tree-view canvas'); out.step2 = { ...px(c2), titre: (document.querySelector('.tree-tab .bd-sec h4') || {}).textContent, lignes: document.querySelectorAll('.tree-tab .tree-notable').length }; }
          return out;
        })()`).catch((err) => ({ error: err.message }));
        report.forge.modalOuvert = await win.webContents.executeJavaScript(`(() => { const m = document.querySelector('.modal.bd'); if (!m) return null; const r = m.getBoundingClientRect(), cs = getComputedStyle(m); const p = m.parentElement, pr = p.getBoundingClientRect(); return { rect: [r.x, r.y, r.width, r.height].map(Math.round), display: cs.display, vis: cs.visibility, op: cs.opacity, z: cs.zIndex, pos: cs.position, parent: p.id || p.className, prect: [pr.x, pr.y, pr.width, pr.height].map(Math.round), phidden: p.hidden, panel: (() => { const q = document.querySelector('#panel').getBoundingClientRect(); return [q.x, q.y, q.width, q.height].map(Math.round); })(), win: [innerWidth, innerHeight] }; })()`);
        await win.webContents.executeJavaScript(`(async () => { const c = [...document.querySelectorAll('.tree-steps .chip')]; if (c[4]) c[4].click(); await new Promise((r) => setTimeout(r, 300)); const v = document.querySelector('.tree-view canvas'); if (v) for (let i = 0; i < 3; i++) v.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: v.getBoundingClientRect().x + 200, clientY: v.getBoundingClientRect().y + 190, bubbles: true, cancelable: true })); })()`);
        win.webContents.invalidate(); await new Promise((r) => setTimeout(r, 1200));
        try { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(process.argv[VERIFY + 1], 'arbre.png'), img.toPNG()); } catch (err) { report.forge.capture = err.message; }
        }
  if (process.argv.includes('--forge-ui')) { // le dernier build de l'atelier déjà fait, sans rappeler Claude
      store.selectWindow({ id: 'window:forge-poe2', name: 'Path of Exile 2', gameName: 'Path of Exile 2' });
      const last = (store.current().builds || []).filter((x) => x.forge && x.synth && (x.trees || []).length).pop();
      report.forge = {};
      if (last) { if (!games) await startGames(); await forgeUiCheck(last); } else report.forge.ui = { error: 'aucun build de l\'atelier' };
  }
  if (process.argv.includes('--forge')) { // atelier de build : choix -> dossier poe.ninja (sans Claude), puis un vrai build avec --forge-claude
    if (!games) await startGames();
    const poe = games.inst.poe2;
    const t = async (f) => { const t0 = Date.now(); try { const r = await f(); return { ms: Date.now() - t0, ...r }; } catch (e) { return { error: e.message, ms: Date.now() - t0 }; } };
    report.forge = {};
    report.forge.options = await t(async () => { const o = await poe.forgeOptions({}); return { ligue: o.ligue, classes: o.classes.map((c) => `${c.fr} ${c.pct}% [${c.asc.map((a) => `${a.name} ${a.pct}`).join(', ')}]`) }; });
    report.forge.guerrier = await t(async () => { const o = await poe.forgeOptions({ classe: 'Warrior' }); return { asc: o.ascendance, trouves: o.trouves, armes: o.armes.map((w) => `${w.fr} ${w.pct}`), comp: o.competences.map((k) => `${k.fr} (${k.name}) ${k.pct}`) }; });
    report.forge.guerrierMasse = await t(async () => { const o = await poe.forgeOptions({ classe: 'Warrior', arme: 'Two Handed Mace' }); return { trouves: o.trouvesArme, comp: o.competences.map((k) => `${k.fr} ${k.pct}`) }; });
    const choix = { classe: 'Huntress', arme: 'Spear / Buckler', objectif: 'Fin de jeu', budget: 'moyen' };
    report.forge.dossier = await t(async () => { const d = await poe.forgeDossier(choix); fs.writeFileSync(path.join(process.argv[VERIFY + 1], 'dossier.txt'), d.text); return { asc: d.ascendance, found: d.found, relaxed: d.relaxed, chars: d.text.length, sources: d.sources, trees: d.trees.map((x) => `${x.label} : ${x.nodes.length} nœuds, arbre ${x.version}, code ${x.code ? x.code.length : 0}`) }; });
    report.forge.arbre = await t(async () => { const tr = await poe.passiveTree('1_0'); return { nodes: Object.keys(tr.nodes).length, edges: tr.edges.length, starts: Object.keys(tr.starts).length }; });
    if (process.argv.includes('--forge-claude')) {
      store.selectWindow({ id: 'window:forge-poe2', name: 'Path of Exile 2', gameName: 'Path of Exile 2' });
      const g = store.current();
      const t1 = Date.now();
      const e = startForge(g, choix);
      while (['queued', 'running'].includes(e.status) && Date.now() - t1 < 420000) await new Promise((r) => setTimeout(r, 1000));
      const sy = e.synth;
      report.forge.claude = { ms: Date.now() - t1, status: e.status, error: e.error, title: e.title, category: e.category, meta: e.meta,
        resume: sy && sy.resume, aptitude: sy && sy.aptitude, gemmes: sy && sy.gemmes.map((x) => `${x.aptitude} : ${x.soutiens.join(', ')}`), esprit: sy && sy.esprit.map((x) => x.gemme),
        etapes: sy && sy.etapes.map((x) => `${x.de}-${x.a} ${x.titre} | gemmes : ${x.gemmes.map((g) => g.aptitude).join(', ')} | attendant : ${x.en_attendant.slice(0, 120)} | notables : ${x.notables.length}`), arbre_ref: sy && sy.arbre_ref, trees: (e.trees || []).length, preuves: sy && sy.preuves, stats: sy && sy.stats_cibles, paliers: sy && sy.paliers.length, defenses: sy && sy.defenses.length,
        alternatives: sy && sy.alternatives.map((a) => `${a.titre} [${a.aptitude}] ${a.gemmes.length} gemmes, ${a.changer.length} changements`), inconnues: sy && sy.inconnues };
      if (sy) fs.writeFileSync(path.join(process.argv[VERIFY + 1], 'build.json'), JSON.stringify(sy, null, 1));
      if (sy) await forgeUiCheck(e);
    }
  }
  if (process.argv.includes('--mesure')) { // ce que chaque question coûte : consignes, outils, état de la partie
    if (!games) await startGames();
    await games.inst.poe2.refresh().catch(() => {});
    const m = {};
    const sys = (g) => prompt.buildSystemPrompt({ settings: store.settings, game: g, mod: games.promptMod(games.view(g), g) });
    for (const [id, gameName] of [['general', ''], ['lol', 'League of Legends'], ['poe2', 'Path of Exile 2']]) {
      if (id === 'general') store.selectWindow({ id: '', name: '', gameName: '' }); else store.selectWindow({ id: `window:mesure-${id}`, name: gameName, gameName });
      const g = store.current(); const v = games.view(g);
      const a = sys(g), b = sys(g);
      m[id] = { key: g.key, system: a.length, stable: a === b, outils: v ? JSON.stringify(games.toolsOf(v.id).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema || t.input_schema }))).length : 0,
        nbOutils: v ? games.toolsOf(v.id).length : 0, live: v ? (v.liveText() || '').length : 0, savoir: v && v.knowledge ? v.knowledge(g).length : 0,
        coach: prompt.buildCoachPrompt({ settings: store.settings, game: g, recent: [], mod: null, live: '' }).length, build: g.build ? (g.build.sheet || '').length : 0, memoire: g.memory.length, historique: g.history.length };
    }
    report.mesure = m;
  }
  if (process.argv.includes('--suivi')) { // une suite de questions comme en partie : le build proposé est-il suivi ?
    if (!games) await startGames();
    if (!bridge) bridge = await startBridge({ list: () => games.tools(store.current()), call: toolCall });
    const calls = [];
    const realCall = games.call.bind(games);
    games.call = async (n, a) => { calls.push(`${n} ${JSON.stringify(a).slice(0, 120)}`); return realCall(n, a); };
    // jeu reconnu : on part du client LoL choisi à la main, PoE 2 tourne sur le PC
    store.selectWindow({ id: 'window:verif-lol', name: 'League of Legends Client', gameName: 'League of Legends Client' });
    lastDetected = null;
    await autoDetect();
    report.detect = { scan: await detect.scan(), current: store.current().key, source: store.current().sourceId };
    report.buildsFr = (await games.call('poe2_builds', { filtre: 'Rôdeur Flèche de foudre leveling' })).text.slice(0, 900);
    if (process.argv.includes('--alertes')) { // journal simulé : montée de niveau vers une nouvelle étape, puis 3 morts
      store.selectWindow({ id: 'window:verif-poe2', name: 'Path of Exile 2', gameName: 'Path of Exile 2' });
      const g = store.current();
      g.builds = [{ id: 'bt', key: 'titre:test', title: 'Test', status: 'ok', synth: builds.clean({ titre: 'Test', etapes: [{ de: 1, a: 12, titre: 'Acte 1', texte: 'Flèche de foudre.' }, { de: 13, a: 30, titre: 'Acte 2', texte: 'Ajoute Flèche paratonnerre.' }], gemmes: [{ aptitude: 'Flèche de foudre', soutiens: [] }] }) }];
      g.build = { id: 'bt', title: 'Test', url: '', sheet: '', at: Date.now() };
      const inst = games.inst.poe2, real = inst.status.bind(inst);
      let fake = { nom: 'Verif', classe: 'Rôdeuse', niveau: 12, zone: 'Clearfell', morts: [] };
      inst.status = () => ({ ...real(), perso: fake });
      overlayOpen = true; send('overlay', true); pushState();
      await new Promise((r) => setTimeout(r, 500));
      const notes = [];
      const grab = async () => notes.push(await win.webContents.executeJavaScript(`(() => { const n = document.querySelector('.msg-note'); return n ? n.textContent : null; })()`));
      watchGame(); // départ : rien
      await new Promise((r) => setTimeout(r, 300)); await grab();
      fake = { ...fake, niveau: 13 }; watchGame();
      await new Promise((r) => setTimeout(r, 300)); await grab();
      const t = Date.now();
      fake = { ...fake, morts: [{ at: t - 60e3, zone: 'Grelwood' }, { at: t - 30e3, zone: 'Grelwood' }, { at: t, zone: 'Grelwood' }] }; watchGame();
      await new Promise((r) => setTimeout(r, 300)); await grab();
      // fin de session : 10 min sans rien dans le journal après 40 min de jeu
      const real2 = inst.status;
      inst.status = () => ({ ...real(), perso: fake, session: { debut: t - 50 * 60e3, fin: t - 11 * 60e3, minutes: 40, active: false, niveaux: 3, de: 10, a: 13, parHeure: 4.5, morts: 3, mortsZones: [{ zone: 'Grelwood', n: 3 }], zones: [] } });
      watchGame(); await new Promise((r) => setTimeout(r, 300)); await grab();
      inst.status = real2;
      // partage : export puis import dans un autre jeu de la même clé
      const ex = (() => { const e = g.builds[0]; return { synth: e.synth }; })();
      const code = `TANDEM-BUILD:${Buffer.from(JSON.stringify({ v: 1, jeu: g.name, title: 'Partagé', category: 'Boss', synth: { ...ex.synth, titre: 'Build partagé' } }), 'utf8').toString('base64')}`;
      const before = g.builds.length;
      const imp = await win.webContents.executeJavaScript(`window.tandem.importBuild(${JSON.stringify(code)}).then((r) => ({ error: r.error || null, id: r.id || null }))`);
      const exp = await win.webContents.executeJavaScript(`window.tandem.exportBuild(${JSON.stringify(imp.id || '')}).then((r) => (r.code || r.error || '').slice(0, 20))`);
      const got = store.current().builds.find((x) => x.id === imp.id);
      report.partage = { avant: before, apres: store.current().builds.length, import: imp, titre: got && got.synth && got.synth.titre, categorie: got && got.category, status: got && got.status, export: exp };
      report.alertes = { notes, button: await win.webContents.executeJavaScript(`(document.querySelector('.note-act') || {}).textContent || null`) };
      inst.status = real;
    }
    if (!process.argv.includes('--sans-claude')) {
    const mi = process.argv.indexOf('--modele');
    store.settings.model = mi > 0 ? process.argv[mi + 1] : 'claude-sonnet-5-5';
    store.settings.effort = process.argv.includes('--effort-bas') ? 'low' : 'medium';
    store.selectWindow({ id: 'window:verif-poe2', name: 'Path of Exile 2', gameName: 'Path of Exile 2' });
    const g = store.current();
    const ti = process.argv.indexOf('--tours');
    const turns = ['Je joue au Rôdeur, je veux un build leveling avec Flèche de foudre. Tu peux me le faire ?',
      'Ok, je mets quoi comme gemmes de soutien sur Flèche de foudre ?',
      'Et pour l\'équipement, je cherche quoi en priorité ?'].slice(0, ti > 0 ? Number(process.argv[ti + 1]) || 3 : 3);
    if (process.argv.includes('--neuf')) { g.history = []; g.builds = []; delete g.build; g.cliSession = ''; }
    report.suivi = { model: store.settings.model, effort: store.settings.effort, turns: [] };
    for (const text of turns) {
      const before = g.history.length, n0 = calls.length, t0 = Date.now();
      await handleAsk({ text });
      while (g.history.length < before + 2 && Date.now() - t0 < 240000) await new Promise((r) => setTimeout(r, 500));
      const last = g.history[g.history.length - 1] || {};
      report.suivi.turns.push({ q: text, ms: Date.now() - t0, a: last.role === 'assistant' ? last.text : '(pas de réponse)', fiche: last.ficheTitle || null, followBuild: !!last.followBuild, tools: calls.slice(n0),
        build: g.build ? `${g.build.title} (${g.build.from || ''}) ${g.build.url}` : null, parts: g.build && g.build.parts ? Object.keys(g.build.parts) : [], sheet: g.build && last.followBuild ? (g.build.sheet || '').slice(0, 1500) : undefined });
    }
    if (g.build) report.suivi.system = prompt.buildSystemPrompt({ settings: store.settings, game: g, mod: games.promptMod(games.view(g), g) }).split('Build suivi\n')[1].slice(0, 1200);
    report.suivi.ctx = g.contextTokens || null;
    // la synthèse du build se fait en arrière-plan : on l'attend (4 min au plus)
    const t1 = Date.now();
    while ((g.builds || []).some((b) => ['queued', 'running'].includes(b.status)) && Date.now() - t1 < 240000) await new Promise((r) => setTimeout(r, 1000));
    report.suivi.bibliotheque = { ms: Date.now() - t1, builds: (g.builds || []).map((b) => ({ id: b.id, status: b.status, error: b.error, category: b.category, title: b.title, followed: g.build && g.build.id === b.id,
      synth: b.synth ? { titre: b.synth.titre, categorie: b.synth.categorie, classe: b.synth.classe, ascendance: b.synth.ascendance, gemmes: b.synth.gemmes.map((x) => `${x.aptitude} + ${x.soutiens.join(', ')}`), esprit: b.synth.esprit.map((x) => x.gemme), liens: Object.keys(b.synth.liens || {}).length,
        mecaniques: b.synth.mecaniques.map((m) => m.titre), etapes: b.synth.etapes.map((e) => `${e.de}-${e.a} ${e.titre}`), alternatives: b.synth.alternatives.map((a) => `${a.titre} (${a.categorie})`), questions: b.synth.questions } : null })),
      sheet: g.build ? (g.build.sheet || '').slice(0, 1500) : null };
    report.suivi.voiceHint = voiceHint();
    games.call = realCall;
    pushState();
    await new Promise((r) => setTimeout(r, 700));
    report.suivi.ui = await win.webContents.executeJavaScript(`(() => ({ bar: (document.querySelector('.buildbar') || {}).textContent || null, notes: document.querySelectorAll('.follow-note').length }))()`);
    if (outDir) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, 'verif-suivi.png'), img.toPNG()); }
    report.suivi.uiBuilds = await win.webContents.executeJavaScript(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); const b = document.querySelector('.bl-btn'); if (!b) return { btn: false }; b.click(); await w(300);
      const cards = [...document.querySelectorAll('.bl-card')].map((c) => c.querySelector('.bl-title b').textContent); const plus = document.querySelector('.bl-card .plus-btn'); if (plus) plus.click(); await w(300);
      const tabs = [...document.querySelectorAll('.bd-tabs button')].map((x) => x.textContent); const gems = (() => { const t = document.querySelectorAll('.bd-tabs button')[1]; if (t) t.click(); return null; })(); await w(200);
      return { btn: true, cards, tabs, gemRows: document.querySelectorAll('.gem-row').length, links: document.querySelectorAll('.gem.link').length }; })()`);
    if (outDir) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, 'verif-builds.png'), img.toPNG()); }
    }
  }
  if (process.argv.includes('--profils')) { // profils de jeu : jeu ajouté, source du joueur, vraie question à Claude
    if (!games) await startGames();
    const id = games.addGame('Elden Ring', ['elden ring', 'eldenring']);
    games.saveProfile(id, { web: 'off', consignes: 'Je débute. Réponds en 3 phrases maximum, sans spoiler l\'histoire.', notes: 'Le joueur est en version 1.16, DLC Shadow of the Erdtree compris.',
      sources: [{ nom: 'Wiki Fextralife', url: 'https://eldenring.wiki.fextralife.com/{recherche}', usage: 'armes, boss, sorts, emplacements', navigateur: false }] });
    games.saveProfile('lol', { consignes: 'Je joue support.' });
    store.selectWindow({ id: 'window:verif-er', name: 'ELDEN RING™' });
    const g = store.current();
    report.profils = { active: activeMod(g), preview: (() => { const p = previewGame(id); return { tokens: p.tokens, tools: p.tools.map((t) => t.name), web: p.web, hasNotes: p.system.includes('1.16'), hasConsignes: p.system.includes('sans spoiler') }; })() };
    if (process.argv.includes('--profils-claude')) {
      const v = games.view(g);
      const calls = [], statuses = [];
      const prev = bridge;
      bridge = await startBridge({ list: () => games.tools(g), call: (n, a) => { calls.push(`${n} ${JSON.stringify(a)}`); return games.call(n, a); } });
      const t0 = Date.now();
      try {
        const r = await engineCli.run({ system: prompt.buildSystemPrompt({ settings: store.settings, game: g, mod: games.promptMod(v, g) }), text: 'Où je trouve la Moonveil et elle demande quelles stats ?',
          images: [], settings: { ...store.settings, webSearch: v.web && store.settings.webSearch, model: 'claude-opus-5-5', effort: 'medium' }, sessionId: '', ephemeral: true, mcp: bridge.mcpConfig(), cwd: app.getPath('userData'),
          onEvent: (e) => { if (e.type === 'status') statuses.push(`${Date.now() - t0}ms ${e.text}`); } });
        report.profils.claude = { ms: Date.now() - t0, tokens: r.tokens, calls, statuses, text: r.text };
      } catch (e) { report.profils.claude = { error: e.message, calls, statuses }; }
      bridge.close(); bridge = prev;
    }
    overlayOpen = true; send('overlay', true);
    pushState();
    await new Promise((r) => setTimeout(r, 600));
    report.profils.ui = await win.webContents.executeJavaScript(`(async () => {
      document.querySelectorAll('.tab')[3].click();
      await new Promise((r) => setTimeout(r, 400));
      const sel = document.querySelector('#gamePick');
      const out = { closedSummary: (document.querySelector('.gsum') || {}).textContent || '', editorBefore: !!document.querySelector('.gbody') };
      document.querySelector('#gameEdit').click();
      await new Promise((r) => setTimeout(r, 300));
      Object.assign(out, { options: [...sel.options].map((o) => o.text), selected: document.querySelector('#gamePick').selectedOptions[0].text, editorAfter: !!document.querySelector('.gbody'), sections: [...document.querySelectorAll('.gsec-h b')].map((b) => b.textContent), sources: document.querySelectorAll('.gsrc').length });
      const ta = document.querySelector('[id^="d-consignes-"]');
      ta.value = 'Je débute. Réponds en 2 phrases.'; ta.dispatchEvent(new Event('input')); ta.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 500));
      [...document.querySelectorAll('.gsrc .btn')].find((b) => b.textContent.includes('Tester')).click();
      await new Promise((r) => setTimeout(r, 4000));
      out.test = (document.querySelector('.gsrc .okline') || {}).textContent || '';
      [...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('Voir ce que Claude')).click();
      await new Promise((r) => setTimeout(r, 800));
      out.preview = !!document.querySelector('.gprev pre');
      document.querySelector('.gsrc').scrollIntoView({ block: 'start' });
      return out;
    })()`);
    { // source que le site interdit aux IA : refusée avec un message clair
      const cur = games.cfg(id).sources || [];
      games.saveProfile(id, { sources: [...cur, { nom: 'Tutos', url: 'https://poe2tutos.fr/guides-debutant', usage: '', navigateur: false }] });
      report.profils.blockedSource = await win.webContents.executeJavaScript(`window.tandem.testSource(${JSON.stringify(id)}, ${cur.length})`);
      const t0 = Date.now();
      try { const r = (await games.call('lol_wiki', { recherche: 'baron nashor buff duration' })).text; report.profils.lolWiki = { ms: Date.now() - t0, head: r.split('\n').slice(0, 2).join(' | ').slice(0, 160), len: r.length }; } catch (e) { report.profils.lolWiki = { error: e.message }; }
      const p2 = previewGame('poe2');
      report.profils.poe2Tutos = { links: (p2.system.match(/https:\/\/poe2tutos\.fr\/[\w./-]+/g) || []).length, noRead: p2.system.includes('interdit aux IA de lire'), tokens: p2.tokens };
      games.saveProfile('poe2', { guidesFr: false });
      report.profils.poe2TutosOff = !previewGame('poe2').system.includes('poe2tutos');
      report.profils.webStats = web.stats;
    }
    report.profils.saved = games.cfg(store.current().key === g.key ? games.view(g).id : '').consignes;
    await new Promise((r) => setTimeout(r, 300));
    if (outDir) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, 'verif-profils.png'), img.toPNG()); }
    games.stop();
  }
  console.log(`VERIF ${JSON.stringify(report)}`);
  app.exit(report.errors.length ? 1 : 0);
}

// ---------- démarrage ----------
if (VERIFY > 0) {
  app.whenReady().then(() => {
    store = new Store(path.join(app.getPath('userData'), 'data'));
    Menu.setApplicationMenu(null);
    wireIpc();
    verify(process.argv[VERIFY + 1]).catch((err) => { console.log(`VERIF-ECHEC ${err.stack}`); app.exit(1); });
  });
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => setOverlay(true));
  app.whenReady().then(() => {
    store = new Store(path.join(app.getPath('userData'), 'data'));
    for (const g of Object.values(store.games || {})) for (const b of g.builds || []) // un build en cours quand Tandem a été fermé : à relancer d'un clic
      if (['queued', 'running'].includes(b.status)) { b.status = 'error'; b.error = 'interrompu (Tandem fermé)'; b.stage = ''; }
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');
    Menu.setApplicationMenu(null);
    wireIpc();
    createWindow();
    createTray();
    registerHotkeys();
    startGames().then(() => { pushState(); if (VERIFY < 0) startDetect(); }).catch(() => {});
  });
  app.on('window-all-closed', () => { /* reste dans la zone de notification */ });
  app.on('will-quit', () => {
    clearInterval(detectTimer);
    globalShortcut.unregisterAll();
    cancelAsk();
    voice.stop();
    if (games) games.stop();
    if (bridge) bridge.close();
    if (store) store.flush();
  });
}
