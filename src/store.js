'use strict';
// Stockage local en JSON : réglages, jeux (mémoire + conversation), fiches.
const fs = require('fs');
const path = require('path');
const os = require('os');

const FICHE_TYPES = ['build', 'plan', 'tutoriel', 'comparatif', 'analyse', 'ressources', 'pratique'];
const MAX_PINS = 6;
const MAX_HISTORY = 60;
const MAX_MEMORY = 40;
// Au-delà, la conversation Claude Code (qui garde les images) est trop lourde : on en ouvre une
// nouvelle, avec un résumé texte des derniers échanges.
const CLI_CONTEXT_LIMIT = 80000; // au-delà, nouvelle conversation reprise par un résumé (les vieilles images ne sont plus relues à chaque question)

function defaultWhisperExe() {
  const p = path.join(os.homedir(), 'tools', 'whisper', 'Release', 'whisper-server.exe');
  return fs.existsSync(p) ? p : '';
}

const DEFAULT_SETTINGS = {
  engine: 'cli',                 // 'cli' = Claude Code (abonnement), 'api' = clé API Anthropic
  model: 'claude-sonnet-5-5',  // Tandem utilise uniquement Sonnet, réflexion normale
  effort: 'medium',              // low | medium | high
  webSearch: true,
  assistantName: 'Tandem',
  playerName: '',
  hotkeys: { overlay: 'Alt+G', talk: 'Alt+B', stop: 'Alt+X', look: 'Alt+N', coach: '' },
  speak: 'voice',                // 'never' | 'voice' (quand je parle) | 'always'
  ttsVoice: '',
  ttsRate: 1.08,
  visionDefault: true,           // montrer l'écran avec les questions écrites (œil allumé au départ)
  voiceVision: true,             // montrer l'écran avec les questions vocales
  vision: {
    live: true,                  // garder les dernières secondes de l'écran en mémoire
    mode: 'clip',                // 'capture' (une image) | 'clip' (une image par seconde)
    seconds: 5,                  // durée du clip : 3, 4 ou 5 s
    source: 'screen',            // 'screen' (l'écran, marche avec tous les jeux) | 'window' (la fenêtre seule)
  },
  coach: {                       // coach en direct : il regarde la partie et ne parle que si c'est important
    on: false,
    every: 60,                   // secondes entre deux vérifications : 30, 60, 120 ou 300
    model: 'claude-sonnet-5-5',  // comme le reste de Tandem
    maxPerDay: 120,              // plafond de vérifications par jour : 60, 120 ou 300
    speak: true,                 // alerte à voix haute (sinon par écrit seulement)
  },
  coachStats: { day: '', checks: 0, alerts: 0, repeats: 0, tokens: 0 },
  whisperExe: defaultWhisperExe(),
  whisperModel: 'small',
  hideFromCapture: true,
  showBubble: true,
  claudePath: '',
  apiKeyEnc: '',
  currentGame: 'general',
  autoGame: true,
  gameTips: true,               // étape du build et morts rapprochées (journal du jeu)                // passer tout seul au jeu lancé (PoE 2, partie ou client LoL)
  ui: { panel: null, perfHud: false, perfPos: null, bubbleCorner: 'br' },
};

function slug(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'general';
}

function cleanTitle(name) {
  return String(name || '')
    .replace(/\(TM\)|™|®|©/gi, '')
    .replace(/\s+[-–|]\s+(Steam|Epic Games|DirectX ?\d+|DX\d+|Vulkan|OpenGL).*$/i, '')
    .replace(/\s*\((DX\d+|DirectX ?\d+|Vulkan|64-bit|x64)\)\s*/gi, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 48) || 'Jeu';
}

function deepMerge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = base && typeof base[k] === 'object' && base[k] && !Array.isArray(base[k]) && v && typeof v === 'object' && !Array.isArray(v)
      ? deepMerge(base[k], v) : v;
  }
  return out;
}

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.timers = {};
    this.settings = deepMerge(DEFAULT_SETTINGS, this.read('settings.json', {}));
    if (!this.settings.whisperExe) this.settings.whisperExe = defaultWhisperExe();
    this.games = this.read('games.json', {});
    this.fiches = this.read('fiches.json', []);
    if (!this.games.general) this.games.general = this.newGame('general', 'Général');
    if (!this.games[this.settings.currentGame]) this.settings.currentGame = 'general';
    // Sonnet seulement, en réflexion normale (choix du joueur, le 12/12/2026).
    this.settings.model = 'claude-sonnet-5-5';
    this.settings.effort = 'medium';
    this.settings.coach = { ...(this.settings.coach || {}), model: 'claude-sonnet-5-5' };
  }

  read(file, fallback) {
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, file), 'utf8')); } catch { return fallback; }
  }

  write(file, data, now = false) {
    const go = () => {
      const p = path.join(this.dir, file), tmp = p + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
      fs.renameSync(tmp, p);
    };
    clearTimeout(this.timers[file]);
    if (now) return go();
    this.timers[file] = setTimeout(go, 250);
  }

  flush() {
    this.write('settings.json', this.settings, true);
    this.write('games.json', this.games, true);
    this.write('fiches.json', this.fiches, true);
  }

  saveSettings() { this.write('settings.json', this.settings); }
  saveGames() { this.write('games.json', this.games); }
  saveFiches() { this.write('fiches.json', this.fiches); }

  newGame(key, name) {
    return { key, name, sourceId: '', windowName: '', memory: [], history: [], cliSession: '' };
  }

  current() { return this.games[this.settings.currentGame] || this.games.general; }

  gameList() {
    return Object.values(this.games).map((g) => ({ key: g.key, name: g.name, hasWindow: !!g.windowName }))
      .sort((a, b) => (a.key === 'general' ? -1 : b.key === 'general' ? 1 : a.name.localeCompare(b.name)));
  }

  selectWindow(src) {
    if (!src || !src.id) { this.settings.currentGame = 'general'; this.saveSettings(); return this.current(); }
    const isScreen = String(src.id).startsWith('screen:');
    const name = src.gameName ? String(src.gameName).slice(0, 48) : isScreen ? this.current().name : cleanTitle(src.name);
    const key = isScreen ? this.current().key : slug(name);
    const g = this.games[key] || (this.games[key] = this.newGame(key, name));
    g.sourceId = src.id;
    g.windowName = src.name;
    this.settings.currentGame = key;
    this.saveGames(); this.saveSettings();
    return g;
  }

  // Jeu reconnu sans fenêtre trouvée : on garde l'écran comme source d'images.
  selectGame(name, screenSrc = null) {
    const clean = String(name || '').trim().slice(0, 48);
    if (!clean) return this.current();
    const key = slug(clean);
    const g = this.games[key] || (this.games[key] = this.newGame(key, clean));
    if (screenSrc && screenSrc.id) { g.sourceId = screenSrc.id; g.windowName = ''; }
    this.settings.currentGame = key;
    this.saveGames(); this.saveSettings();
    return g;
  }

  switchGame(key) {
    if (this.games[key]) { this.settings.currentGame = key; this.saveSettings(); }
    return this.current();
  }

  renameGame(name) {
    const g = this.current();
    const clean = String(name || '').trim().slice(0, 48);
    if (!clean || g.key === 'general') return g;
    const oldKey = g.key, key = slug(clean);
    if (key !== oldKey) {
      if (this.games[key]) { // fusion avec un jeu existant
        const t = this.games[key];
        t.sourceId = g.sourceId; t.windowName = g.windowName;
        t.memory = [...t.memory, ...g.memory].slice(-MAX_MEMORY);
        t.history = [...t.history, ...g.history].slice(-MAX_HISTORY);
        delete this.games[oldKey];
      } else {
        delete this.games[oldKey];
        g.key = key; g.name = clean;
        this.games[key] = g;
      }
      this.settings.currentGame = key;
      for (const f of this.fiches) if (f.gameKey === oldKey) { f.gameKey = key; f.game = this.games[key].name; }
      this.saveFiches();
    } else g.name = clean;
    this.saveGames(); this.saveSettings();
    return this.current();
  }

  addHistory(entry) {
    const g = this.current();
    g.history.push({ ts: Date.now(), ...entry });
    if (g.history.length > MAX_HISTORY) g.history = g.history.slice(-MAX_HISTORY);
    this.saveGames();
  }

  // Alerte du coach : rangée dans la conversation, en gardant seulement les 10 dernières.
  addCoachAlert(text) {
    const g = this.current();
    g.history.push({ ts: Date.now(), role: 'assistant', text, coach: true });
    const idx = g.history.map((h, i) => (h.coach ? i : -1)).filter((i) => i >= 0);
    if (idx.length > 10) { const drop = new Set(idx.slice(0, idx.length - 10)); g.history = g.history.filter((_, i) => !drop.has(i)); }
    if (g.history.length > MAX_HISTORY) g.history = g.history.slice(-MAX_HISTORY);
    this.saveGames();
  }

  // Compteur du coach, remis à zéro chaque jour.
  coachStats() {
    const day = new Date().toLocaleDateString('fr-CA');
    if (!this.settings.coachStats || this.settings.coachStats.day !== day) this.settings.coachStats = { day, checks: 0, alerts: 0, repeats: 0, tokens: 0 };
    return this.settings.coachStats;
  }

  clearHistory() {
    const g = this.current();
    g.history = []; g.cliSession = '';
    this.saveGames();
  }

  setCliSession(id, contextTokens = 0) {
    const g = this.current();
    const next = contextTokens > CLI_CONTEXT_LIMIT ? '' : (id || '');
    if (g.cliSession !== next) { g.cliSession = next; this.saveGames(); }
  }

  applyMemory({ retenir = [], oublier = [] } = {}) {
    const g = this.current();
    const norm = (s) => String(s).toLowerCase().trim();
    if (oublier.length) {
      const drop = oublier.map(norm);
      g.memory = g.memory.filter((m) => !drop.some((d) => norm(m.text) === d || norm(m.text).includes(d)));
    }
    for (const t of retenir) {
      const text = String(t).trim().slice(0, 240);
      if (text && !g.memory.some((m) => norm(m.text) === norm(text))) g.memory.push({ text, ts: Date.now() });
    }
    if (g.memory.length > MAX_MEMORY) g.memory = g.memory.slice(-MAX_MEMORY);
    this.saveGames();
  }

  deleteMemory(i) { const g = this.current(); g.memory.splice(i, 1); this.saveGames(); }

  addFiche(f) {
    const g = this.current();
    const fiche = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), game: g.name, gameKey: g.key, createdAt: Date.now(), pinned: false, pos: null, ...f };
    this.fiches.unshift(fiche);
    if (this.fiches.length > 300) this.fiches.length = 300;
    this.saveFiches();
    return fiche;
  }

  updateFiche(id, patch) {
    const f = this.fiches.find((x) => x.id === id);
    if (!f) return { error: 'Fiche introuvable' };
    if ('pinned' in patch) {
      if (patch.pinned && !f.pinned && this.fiches.filter((x) => x.pinned).length >= MAX_PINS) {
        return { error: `Tu as déjà ${MAX_PINS} fiches épinglées : retires-en une d'abord.` };
      }
      f.pinned = !!patch.pinned;
    }
    if (patch.pos && Number.isFinite(patch.pos.x) && Number.isFinite(patch.pos.y)) f.pos = { x: Math.round(patch.pos.x), y: Math.round(patch.pos.y) };
    this.saveFiches();
    return { ok: true };
  }

  deleteFiche(id) { this.fiches = this.fiches.filter((x) => x.id !== id); this.saveFiches(); }
}

module.exports = { Store, FICHE_TYPES, MAX_PINS, DEFAULT_SETTINGS, deepMerge };
