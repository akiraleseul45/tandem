'use strict';
// Lecteur web de Tandem : lit les pages des sources de jeu (op.gg, wikis, Mobalytics, notes de patch).
//
// 1. D'abord une lecture simple, avec le réseau de Chromium (même session que le navigateur ci-dessous).
// 2. Si le site affiche sa page de vérification anti-robot, la page est ouverte dans un vrai navigateur
//    (le Chromium d'Electron, caché, sans rien déguiser) qui l'exécute comme n'importe quel navigateur.
// 3. Si le site demande une action humaine (case à cocher), rien n'est résolu automatiquement :
//    Tandem ouvre la page à l'écran pour que TU la valides, une fois ; ensuite le site te reconnaît.
//
// Tout est mis en cache sur le disque, et un même site n'est jamais interrogé plus d'une fois par seconde.
// Avant tout, Tandem lit le robots.txt du site : un site qui interdit les assistants IA n'est pas lu (src/robots.js).
const crypto = require('crypto');
const robots = require('./robots');
const fs = require('fs');
const path = require('path');
const { title: htmlTitle } = require('./games/util');

const PARTITION = 'persist:tandem-web';
const CHALLENGE_TITLE = /just a moment|attention required|un instant|checking your browser|verify you are human|vérifi|pas un robot|not a bot/i;
// Page de vérification servie avec un code 200 (Anubis, par exemple) : titre sans ambiguïté seulement.
const CHALLENGE_200 = /just a moment|checking your browser|verify you are human|pas un robot|not a bot/i;
// Les lectures simples (API des wikis, JSON) se présentent comme ce qu'elles sont : une appli, pas un navigateur.
// C'est ce que demandent les règles des API MediaWiki, et ça ne déguise rien.
const APP_UA = 'Tandem/0.1 (assistant de jeu, usage personnel)';
const CHALLENGE_BODY = /cf-chl|challenge-platform|cf_chl_opt|cf-turnstile|challenges\.cloudflare\.com/i;
const PROBE = `(() => {
  const t = document.title || '';
  const ch = ${CHALLENGE_TITLE}.test(t) || !!document.querySelector('#challenge-form, #challenge-stage, .cf-turnstile, iframe[src*="challenges.cloudflare.com"]');
  const root = document.querySelector('main') || document.body;
  return { ch, len: root ? root.innerText.length : 0 };
})()`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };

class NeedHuman extends Error {
  constructor(url) {
    super(`${hostOf(url)} demande de vérifier que tu es humain.`);
    this.needHuman = true;
    this.url = url;
    this.host = hostOf(url);
  }
}

// Le site interdit aux assistants IA de lire ses pages : on ne le lit pas, on le dit.
class Blocked extends Error {
  constructor(url, reason) {
    const h = hostOf(url);
    super(reason === 'ai-input'
      ? `${h} refuse que ses pages servent de réponse à une IA (règle de son robots.txt) : Tandem ne les lit pas. Tu peux l'ouvrir toi-même : ${url}`
      : `${h} interdit aux assistants IA comme Claude de lire ses pages (règle de son robots.txt) : Tandem ne les lit pas. Tu peux l'ouvrir toi-même : ${url}`);
    this.blocked = true;
    this.url = url;
    this.host = h;
  }
}

class WebReader {
  // electron : { session, BrowserWindow } dans Tandem ; absent dans les tests (lecture simple seulement).
  constructor({ dir, electron = null, onNeedHuman = () => {} } = {}) {
    this.dir = dir ? path.join(dir, 'web-cache') : '';
    this.electron = electron;
    this.onNeedHuman = onNeedHuman;
    this.mem = new Map();
    this.inflight = new Map();
    this.lastHit = new Map();
    this.chain = Promise.resolve();
    this.stats = { plain: 0, browser: 0, cache: 0, errors: 0, blocked: 0 };
    this.robots = new Map();
    if (this.dir) {
      fs.mkdirSync(this.dir, { recursive: true });
      this.prune();
    }
  }

  session() { return this.electron.session.fromPartition(PARTITION); }

  prune() {
    try {
      const files = fs.readdirSync(this.dir).map((f) => ({ f, t: fs.statSync(path.join(this.dir, f)).mtimeMs }));
      const old = Date.now() - 7 * 864e5;
      files.sort((a, b) => b.t - a.t).forEach((x, i) => { if (x.t < old || i > 400) fs.rmSync(path.join(this.dir, x.f), { force: true }); });
    } catch { /* rien */ }
  }

  readCache(key, ttl) {
    const now = Date.now();
    let c = this.mem.get(key);
    if (!c && this.dir) {
      try { c = JSON.parse(fs.readFileSync(path.join(this.dir, `${key}.json`), 'utf8')); this.mem.set(key, c); } catch { c = null; }
    }
    if (c && now - c.at < ttl) return c;
    return null;
  }

  writeCache(key, url, value) {
    const c = { url, at: Date.now(), value };
    this.mem.set(key, c);
    if (this.mem.size > 80) this.mem.delete(this.mem.keys().next().value);
    if (this.dir) { try { fs.writeFileSync(path.join(this.dir, `${key}.json`), JSON.stringify(c)); } catch { /* rien */ } }
  }

  async throttle(url) {
    const h = hostOf(url);
    const wait = (this.lastHit.get(h) || 0) + 1100 - Date.now();
    this.lastHit.set(h, Date.now() + Math.max(0, wait));
    if (wait > 0) await sleep(wait);
  }

  // as : 'html' (texte brut de la page), 'json', ou 'page' (navigateur : { title, text, data }).
  // browser : passer tout de suite par le navigateur (pages qui se remplissent en JavaScript).
  // script : expression JavaScript évaluée dans la page (mode navigateur), renvoyée dans data.
  async get(url, { ttl = 3 * 3600e3, as = 'html', browser = false, script = null, minText = 300, force = false, stale = true } = {}) {
    await this.gate(url);
    const key = crypto.createHash('sha1').update(JSON.stringify([url, as, browser ? 1 : 0, script || ''])).digest('hex').slice(0, 24);
    if (!force) {
      const c = this.readCache(key, ttl);
      if (c) { this.stats.cache++; return c.value; }
    }
    if (this.inflight.has(key)) return this.inflight.get(key);
    const job = (async () => {
      let value;
      try {
        let useBrowser = browser || as === 'page';
        if (!useBrowser) {
          const r = await this.plain(url, as);
          if (r.challenged) {
            if (!this.electron) throw new NeedHuman(url);
            useBrowser = true;
          } else value = r.value;
        }
        if (useBrowser) {
          const page = await this.browse(url, { script, minText });
          value = as === 'page' ? page : as === 'json' ? JSON.parse(page.text) : page.html;
        }
      } catch (err) {
        this.stats.errors++;
        if (err.needHuman) this.onNeedHuman({ url: err.url, host: err.host });
        // Hors ligne ou site en panne : une ancienne copie vaut mieux que rien.
        const old = stale ? this.readCache(key, 30 * 864e5) : null;
        if (old && !err.needHuman) return old.value;
        throw err;
      }
      this.writeCache(key, url, value);
      return value;
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  // Le robots.txt d'un site, lu une fois toutes les 12 h (10 min si le site ne répond pas).
  async robotsText(origin) {
    const key = `robots-${crypto.createHash('sha1').update(origin).digest('hex').slice(0, 16)}`;
    const c = this.readCache(key, 12 * 3600e3);
    if (c && (c.value.ok || Date.now() - c.at < 600e3)) return c.value.text;
    if (this.robots.has(origin)) return this.robots.get(origin);
    const job = (async () => {
      let text = '', ok = true;
      try {
        await this.throttle(origin);
        const doFetch = this.electron ? (u, i) => this.session().fetch(u, i) : fetch;
        const res = await doFetch(`${origin}/robots.txt`, { headers: { 'User-Agent': APP_UA, Accept: 'text/plain,*/*;q=0.5' }, signal: AbortSignal.timeout(10000) });
        const body = await res.text();
        if (res.ok && !/^\s*</.test(body)) text = body.slice(0, 500000); // une page HTML à la place = pas de règles
        if (res.status >= 500) ok = false;
      } catch { ok = false; }
      this.writeCache(key, `${origin}/robots.txt`, { text, ok });
      return text;
    })().finally(() => this.robots.delete(origin));
    this.robots.set(origin, job);
    return job;
  }

  async gate(url) {
    let u;
    try { u = new URL(url); } catch { return; }
    if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return;
    const verdict = robots.check(await this.robotsText(u.origin), url);
    if (!verdict.ok) { this.stats.blocked++; throw new Blocked(url, verdict.reason); }
  }

  async plain(url, as) {
    await this.throttle(url);
    this.stats.plain++;
    const doFetch = this.electron ? (u, i) => this.session().fetch(u, i) : fetch;
    const res = await doFetch(url, {
      headers: { 'User-Agent': APP_UA, 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8', Accept: as === 'json' ? 'application/json' : 'text/html,application/xhtml+xml,*/*;q=0.8' },
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.text();
    if ([403, 429, 503].includes(res.status) && (CHALLENGE_BODY.test(body) || CHALLENGE_TITLE.test(htmlTitle(body)))) return { challenged: true };
    if (res.ok && /^\s*</.test(body) && CHALLENGE_200.test(htmlTitle(body))) return { challenged: true };
    if (!res.ok) throw new Error(`${hostOf(url)} a répondu ${res.status}.`);
    if (as === 'json') {
      try { return { value: JSON.parse(body) }; } catch { throw new Error(`${hostOf(url)} n'a pas renvoyé de données lisibles.`); }
    }
    return { value: body };
  }

  // Une page à la fois dans le navigateur caché.
  browse(url, opts) {
    const run = this.chain.then(() => this.browseNow(url, opts));
    this.chain = run.catch(() => {});
    return run;
  }

  async browseNow(url, { script, minText = 300, timeout = 30000 } = {}) {
    if (!this.electron) throw new Error('Navigateur indisponible.');
    await this.throttle(url);
    this.stats.browser++;
    const { BrowserWindow } = this.electron;
    const w = new BrowserWindow({
      show: false, width: 1280, height: 900,
      webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    try {
      w.loadURL(url).catch(() => {});
      const t0 = Date.now();
      let lastLen = -1, challenged = false, ready = false;
      while (Date.now() - t0 < timeout) {
        await sleep(800);
        if (w.isDestroyed()) throw new Error('Page fermée.');
        let r;
        try { r = await w.webContents.executeJavaScript(PROBE, true); } catch { continue; }
        challenged = r.ch;
        if (r.ch) continue;
        if (r.len >= minText && r.len === lastLen) { ready = true; break; } // la page ne bouge plus
        lastLen = r.len;
      }
      if (challenged) throw new NeedHuman(url);
      if (!ready && lastLen < Math.min(minText, 50)) throw new Error(`${hostOf(url)} n'a rien affiché.`);
      return await w.webContents.executeJavaScript(`(() => {
        const root = document.querySelector('main') || document.body;
        let data = null;
        ${script ? `try { data = (${script}); } catch (e) { data = null; }` : ''}
        return { title: document.title, text: root ? root.innerText : '', html: document.documentElement.outerHTML, data };
      })()`, true);
    } finally {
      if (!w.isDestroyed()) w.destroy();
    }
  }

  // Ouvre la page à l'écran pour que le joueur passe lui-même la vérification du site.
  verify(url) {
    if (!this.electron) return Promise.resolve(false);
    const { BrowserWindow } = this.electron;
    const w = new BrowserWindow({
      show: true, width: 1100, height: 820, title: `Tandem — vérification de ${hostOf(url)}`, autoHideMenuBar: true,
      webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    w.setAlwaysOnTop(true, 'screen-saver', 1);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.loadURL(url).catch(() => {});
    return new Promise((resolve) => {
      let done = false;
      const end = (ok) => { if (done) return; done = true; clearInterval(timer); resolve(ok); };
      const timer = setInterval(async () => {
        if (w.isDestroyed()) return end(false);
        try {
          const r = await w.webContents.executeJavaScript(PROBE, true);
          if (!r.ch && r.len > 200) { end(true); setTimeout(() => { if (!w.isDestroyed()) w.close(); }, 1500); }
        } catch { /* la page charge encore */ }
      }, 1000);
      w.on('closed', () => end(false));
    });
  }
}

module.exports = { WebReader, NeedHuman, Blocked, PARTITION, hostOf };
