'use strict';
// Modules de jeu : chaque jeu connu a ses sources (patch, builds, wiki), ses données de partie
// et ses outils que Claude peut appeler. Le joueur peut aussi ajouter ses propres jeux, et pour chaque
// jeu régler ce que Claude reçoit (profil : consignes, infos, sources, lecture de l'écran, coach).
const crypto = require('crypto');
const { makeCustom } = require('./custom');
const { cleanProfile, sourceTools } = require('./profile');

const BUILTIN = [require('./lol'), require('./poe2')];
const MAX_CUSTOM = 20;

class Games {
  constructor({ web, store, onChange = () => {} }) {
    this.store = store;
    this.web = web;
    this.onChange = onChange;
    this.inst = {};
    this.customDefs = {};
    for (const m of BUILTIN) this.inst[m.id] = m.create({ web, settings: () => this.cfg(m.id), onChange });
  }

  static modules() { return BUILTIN; }

  customList() {
    const list = this.store.settings.customGames;
    return Array.isArray(list) ? list : [];
  }
  // Tous les modules : intégrés puis ajoutés par le joueur.
  mods() {
    const out = [...BUILTIN];
    for (const p of this.customList()) {
      if (!this.customDefs[p.id]) this.customDefs[p.id] = makeCustom(p.id, () => this.customList().find((x) => x.id === p.id));
      if (!this.inst[p.id]) this.inst[p.id] = this.customDefs[p.id].create();
      out.push(this.customDefs[p.id]);
    }
    return out;
  }
  mod(id) { return this.mods().find((m) => m.id === id); }

  cfg(id) {
    const m = this.mod(id);
    if (!m) return {};
    if (m.custom) return { ...m.defaults, ...(this.customList().find((x) => x.id === id) || {}) };
    const all = (this.store.settings && this.store.settings.games) || {};
    return { web: 'auto', sources: [], off: [], ...m.defaults, ...(all[id] || {}) };
  }

  sync() {
    for (const m of this.mods()) {
      if (this.cfg(m.id).on) this.inst[m.id].start();
      else this.inst[m.id].stop();
    }
  }
  stop() { for (const m of this.mods()) this.inst[m.id].stop(); }

  // Le module du jeu choisi ; sans jeu choisi, celui d'un jeu détecté (partie LoL, journal PoE2 actif).
  active(game) {
    const g = game || this.store.current();
    const mods = this.mods();
    for (const m of mods) if (this.cfg(m.id).on && m.match(g)) return { mod: m, inst: this.inst[m.id], id: m.id };
    if (g.key === 'general') for (const m of mods) if (this.cfg(m.id).on && this.inst[m.id].running()) return { mod: m, inst: this.inst[m.id], id: m.id };
    return null;
  }

  // Outils d'un module : ses outils intégrés (sauf ceux coupés) + les sources du joueur.
  toolsOf(id) {
    const m = this.mod(id);
    if (!m) return [];
    const p = this.cfg(id);
    const off = new Set(p.off || []);
    const prefix = m.custom ? id : `${id}_src`;
    return [...this.inst[id].tools.filter((t) => !off.has(t.name)), ...sourceTools(prefix, m.name, p.sources, this.web)];
  }

  // Tout ce que Claude reçoit pour un jeu, profil du joueur compris.
  compose(id) {
    const m = this.mod(id);
    if (!m) return null;
    const p = this.cfg(id), inst = this.inst[id];
    const tools = this.toolsOf(id);
    return {
      id, mod: m, inst, name: m.name, short: m.short, custom: !!m.custom, coachEdge: m.coachEdge || 640,
      knowledge: (g) => [inst.knowledge(g), p.notes ? `Ce que le joueur veut que tu saches sur ${m.name} (tiens-le pour vrai, c'est plus récent que ta mémoire) :\n${p.notes}` : ''].filter(Boolean).join('\n\n'),
      consignes: p.consignes || '',
      guide: p.guide || inst.guide || '',
      coachHint: p.coachHint || inst.coachHint || '',
      web: p.web !== 'off',
      tools,
      vocab: m.custom ? [m.name, ...(p.keywords || [])].join(', ') : (m.vocab || ''),
      liveText: (o) => inst.liveText(o),
    };
  }
  view(game) {
    const a = this.active(game);
    return a ? this.compose(a.id) : null;
  }
  // Ce que buildSystemPrompt attend.
  promptMod(v, game) {
    return v ? { name: v.name, knowledge: v.knowledge(game), guide: v.guide, consignes: v.consignes, trusted: !v.custom, hasTools: v.tools.length > 0 } : null;
  }

  tools(game) {
    const v = this.view(game);
    return v ? v.tools : [];
  }

  async call(name, args) {
    for (const m of this.mods()) {
      if (!this.cfg(m.id).on) continue;
      const t = this.toolsOf(m.id).find((x) => x.name === name);
      if (!t) continue;
      try {
        const out = await t.run(args && typeof args === 'object' ? args : {});
        return { text: String(out || '(rien)') };
      } catch (err) {
        if (err.needHuman) return { text: `${err.message} Tandem affiche un bouton pour que le joueur ouvre la page et valide lui-même ; en attendant, réponds avec ce que tu sais et dis-lui que la source est bloquée.`, isError: true };
        return { text: `Échec : ${err.message}`, isError: true };
      }
    }
    return { text: `Outil inconnu : ${name}.`, isError: true };
  }

  // ---------- profils ----------
  saveProfile(id, patch) {
    const m = this.mod(id);
    if (!m) throw new Error('Jeu inconnu.');
    const clean = cleanProfile(patch, { custom: !!m.custom, toolNames: this.inst[id].tools.map((t) => t.name), id });
    const s = this.store.settings;
    if (m.custom) {
      const p = this.customList().find((x) => x.id === id);
      Object.assign(p, clean);
    } else {
      s.games = { ...(s.games || {}), [id]: { ...((s.games || {})[id] || {}), ...clean } };
    }
    this.store.saveSettings();
    this.sync();
    return clean;
  }
  addGame(name, keywords) {
    const n = String(name || '').trim().slice(0, 40);
    if (!n) throw new Error('Donne un nom au jeu.');
    if (this.customList().length >= MAX_CUSTOM) throw new Error(`${MAX_CUSTOM} jeux ajoutés au plus.`);
    const id = `g${crypto.randomBytes(3).toString('hex')}`;
    const clean = cleanProfile({ name: n, keywords: keywords && keywords.length ? keywords : [n] }, { custom: true });
    const s = this.store.settings;
    s.customGames = [...this.customList(), { id, on: true, web: 'auto', consignes: '', notes: '', guide: '', coachHint: '', sources: [], ...clean }];
    this.store.saveSettings();
    return id;
  }
  removeGame(id) {
    const s = this.store.settings;
    if (!this.customList().some((x) => x.id === id)) throw new Error('Seuls les jeux ajoutés peuvent être supprimés.');
    if (this.inst[id]) this.inst[id].stop();
    delete this.inst[id];
    delete this.customDefs[id];
    s.customGames = this.customList().filter((x) => x.id !== id);
    this.store.saveSettings();
  }

  status(game) {
    const a = this.active(game);
    return this.mods().map((m) => {
      const p = this.cfg(m.id), inst = this.inst[m.id];
      return {
        id: m.id, name: m.name, short: m.short, custom: !!m.custom, sources: m.sources,
        settings: p,
        defaults: { guide: inst.guide || '', coachHint: inst.coachHint || '' },
        builtinTools: inst.tools.map((t) => ({ name: t.name, description: t.description, on: !(p.off || []).includes(t.name) })),
        active: !!(a && a.id === m.id),
        running: inst.running(),
        status: inst.status(),
      };
    });
  }
}

module.exports = { Games, BUILTIN };
