// Vision en direct : Tandem garde les dernières secondes de l'écran (ou de la fenêtre du jeu)
// dans sa mémoire, 2 images par seconde. Rien n'est écrit sur le disque, et rien ne part vers
// Claude tant que tu ne poses pas de question : à ce moment-là, il envoie soit la dernière
// image (capture), soit quelques images des dernières secondes (clip).
(() => {
  'use strict';
  const FPS = 2;              // images gardées par seconde
  const KEEP_MS = 7000;       // un peu plus que le clip le plus long (5 s)
  const BUF_EDGE = 1568;      // grand côté des images gardées (taille utile maximale pour Claude)
  const CLIP_EDGE = 1024;     // grand côté des images d'un clip, sauf la dernière (moins de jetons)
  const MARK_TTL = 45000;     // un repère plus vieux que ça n'est plus « ce qui vient de se passer »
  const BLACK_CHECKS = 3;
  const SAME_DIFF = 1.5;       // écart moyen (0-255, en 32×18 gris) sous lequel deux images d'un clip sont « la même » : on n'en envoie qu'une     // vérifications noires d'affilée avant de déclarer l'image noire

  let stream = null, video = null, canvas = null, ctx = null, timer = null, checker = null;
  let frames = [];            // { t, blob, w, h } du plus ancien au plus récent
  let mark = null;            // { t, frames } : copie du tampon à un moment clé (début de la parole…)
  let encoding = false, blackCount = 0, gen = 0;
  let info = { state: 'off', kind: '', label: '', w: 0, h: 0, error: '', black: false };
  const listeners = [];

  const now = () => performance.now();
  function setInfo(patch) {
    info = { ...info, ...patch };
    for (const f of listeners) { try { f(info); } catch { /* écouteur fautif */ } }
  }
  const toBlob = (c, q) => new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  const fit = (w, h, edge) => { const k = Math.min(1, edge / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };

  async function start(src) {
    stop();
    const my = ++gen;
    if (!src || !src.id) return;
    setInfo({ state: 'starting', kind: src.kind || '', label: src.label || '', note: src.note || '', error: '', black: false, w: 0, h: 0 });
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, maxWidth: 1920, maxHeight: 1080, maxFrameRate: 5 } },
      });
    } catch (err) {
      if (my === gen) setInfo({ state: 'error', error: (err && err.message) || String(err) });
      return;
    }
    if (my !== gen) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = s;
    try { await video.play(); } catch { /* lecture auto refusée : les images arrivent quand même */ }
    const track = s.getVideoTracks()[0];
    if (track) track.addEventListener('ended', () => { if (my === gen) { stop(); setInfo({ state: 'lost' }); } });
    canvas = document.createElement('canvas');
    ctx = canvas.getContext('2d', { alpha: false });
    timer = setInterval(tick, Math.round(1000 / FPS));
    checker = setInterval(checkBlack, 2000);
    setInfo({ state: 'live' });
  }

  function stop() {
    gen++;
    clearInterval(timer); clearInterval(checker);
    timer = checker = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (video) { video.srcObject = null; video = null; }
    stream = null; canvas = null; ctx = null;
    frames = []; mark = null; encoding = false; blackCount = 0;
    if (info.state !== 'off') setInfo({ state: 'off', w: 0, h: 0, black: false });
  }

  async function tick() {
    if (!video || encoding || video.readyState < 2 || !video.videoWidth) return;
    const my = gen;
    const [w, h] = fit(video.videoWidth, video.videoHeight, BUF_EDGE);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    encoding = true;
    try {
      ctx.drawImage(video, 0, 0, w, h);
      const t = now();
      const blob = await toBlob(canvas, 0.82);
      if (my !== gen || !blob) return;
      frames.push({ t, blob, w, h, sig: sigOf(canvas) });
      while (frames.length && t - frames[0].t > KEEP_MS) frames.shift();
      if (info.w !== w || info.h !== h) setInfo({ w, h });
    } finally { encoding = false; }
  }

  // Une fenêtre de jeu capturée par Windows peut sortir toute noire : on le détecte
  // (noir parfait, ce qu'un vrai jeu n'affiche presque jamais) pour basculer sur l'écran.
  const probe = document.createElement('canvas');
  probe.width = 32; probe.height = 18;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  function checkBlack() {
    if (!video || video.readyState < 2) return;
    pctx.drawImage(video, 0, 0, 32, 18);
    const d = pctx.getImageData(0, 0, 32, 18).data;
    let max = 0;
    for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
    blackCount = max <= 4 ? blackCount + 1 : 0;
    const black = blackCount >= BLACK_CHECKS;
    if (black !== info.black) setInfo({ black });
  }

  function sigOf(src) {
    pctx.drawImage(src, 0, 0, 32, 18);
    const d = pctx.getImageData(0, 0, 32, 18).data;
    const g = new Uint8Array(d.length / 4);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
    return g;
  }
  const diff = (a, b) => { if (!a || !b) return 255; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

  async function shrink(f, edge) {
    if (Math.max(f.w, f.h) <= edge) return f.blob;
    const [w, h] = fit(f.w, f.h, edge);
    const bmp = await createImageBitmap(f.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d', { alpha: false }).drawImage(bmp, 0, 0);
    bmp.close();
    return toBlob(c, 0.8);
  }

  // Images à envoyer avec une question.
  // mode 'capture' : la dernière image. mode 'clip' : une image par seconde sur `seconds` secondes.
  // useMark : si un repère récent existe (début de la parole, ouverture de l'overlay), le clip montre
  // les secondes AVANT ce repère, plus l'image actuelle.
  // step : secondes entre deux images ; edge : taille de toutes les images (petites pour le coach).
  async function take({ mode = 'capture', seconds = 5, useMark = false, step = 1, edge = 0 } = {}) {
    const t = now();
    let skipped = 0;
    const live = frames.slice();
    const m = useMark && mark && t - mark.t < MARK_TTL && mark.frames.length ? mark : null;
    mark = null;
    const base = m ? m.frames : live;
    if (!base.length) return null;
    let picked;
    if (mode === 'clip') {
      const sec = Math.max(1, Math.min(6, Math.round(seconds) || 5));
      const st = Math.max(1, Math.round(step) || 1);
      const end = base[base.length - 1].t;
      picked = [];
      for (let i = 0; i <= sec; i += st) {
        const target = end - (sec - i) * 1000;
        let best = null;
        for (const f of base) if (!best || Math.abs(f.t - target) < Math.abs(best.t - target)) best = f;
        if (best && Math.abs(best.t - target) <= 700 && !picked.includes(best)) picked.push(best);
      }
      const latest = live[live.length - 1];
      if (m && latest && latest.t - end > 1200) picked.push(latest);
      // Écran figé (menu, inventaire, arbre passif) : les images identiques n'apprennent rien à Claude et coûtent
      // chacune des centaines de jetons. On garde la première d'une suite identique, et toujours la dernière.
      const kept = [];
      for (let i = 0; i < picked.length; i++) {
        const last = i === picked.length - 1;
        if (last) { if (kept.length && diff(kept[kept.length - 1].sig, picked[i].sig) < SAME_DIFF) kept.pop(); kept.push(picked[i]); }
        else if (!kept.length || diff(kept[kept.length - 1].sig, picked[i].sig) >= SAME_DIFF) kept.push(picked[i]);
      }
      skipped += picked.length - kept.length;
      picked = kept;
    } else {
      picked = [live.length ? live[live.length - 1] : base[base.length - 1]];
    }
    const out = [];
    for (let i = 0; i < picked.length; i++) {
      const f = picked[i];
      const last = i === picked.length - 1;
      const blob = edge ? await shrink(f, edge) : last ? f.blob : await shrink(f, CLIP_EDGE);
      out.push({ data: new Uint8Array(await blob.arrayBuffer()), ago: Math.max(0, Math.round(t - f.t)), last });
    }
    return { mode: out.length > 1 ? 'clip' : 'capture', frames: out, same: skipped, source: info.label, gapMs: m ? Math.round(t - m.t) : 0 };
  }

  // Repère « ce qui vient de se passer » : copie du tampon au moment où tu commences à parler
  // ou où tu ouvres l'overlay.
  function markNow() { if (frames.length) mark = { t: now(), frames: frames.slice() }; }

  function latestBlob() { return frames.length ? frames[frames.length - 1].blob : null; }

  // Empreinte de l'image actuelle (32×18 en gris) : sert à voir, sans rien envoyer, si l'écran bouge.
  function signature() {
    if (!video || video.readyState < 2) return null;
    pctx.drawImage(video, 0, 0, 32, 18);
    const d = pctx.getImageData(0, 0, 32, 18).data;
    const g = new Uint8Array(d.length / 4);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
    return g;
  }

  window.TandemVision = {
    start, stop, take, markNow, latestBlob, signature,
    info: () => ({ ...info, frames: frames.length, fps: FPS }),
    ready: () => frames.length > 0,
    onInfo: (f) => { listeners.push(f); },
  };
})();
