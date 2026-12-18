// L'arbre passif de PoE2 dessiné dans un canevas : glisser pour se déplacer, molette pour zoomer,
// survol pour lire un passif. Les nœuds pris sont colorés selon l'étape du leveling où on les prend.
(() => {
  'use strict';
  const C = {
    base: 'rgba(160,185,230,0.10)', baseNode: 'rgba(160,185,230,0.22)',
    done: '#5b9dff', now: '#fbbf24', later: 'rgba(91,157,255,0.42)', asc: '#c084fc', start: '#e7ecf5', hover: '#ffffff',
  };
  const RADIUS = { s: 26, a: 26, n: 46, k: 70, j: 42, c: 80, A: 50 };
  const MIN_PX = { s: 1.3, a: 1.3, n: 2.6, k: 4, j: 2.4, c: 4, A: 3 };

  const prepared = new WeakMap();
  function adjOf(tree) {
    let adj = prepared.get(tree);
    if (adj) return adj;
    adj = new Map();
    const push = (a, b) => { let l = adj.get(a); if (!l) adj.set(a, (l = [])); l.push(b); };
    for (const [a, b] of tree.edges) { push(a, b); push(b, a); }
    prepared.set(tree, adj);
    return adj;
  }

  // Range les nœuds pris dans les étapes : pour chaque notable d'une étape, le plus court chemin (dans les
  // nœuds pris) depuis ce qui est déjà placé. Le reste (petits passifs isolés, attributs) va à la dernière étape.
  function plan(tree, nodes, cls, steps) {
    const adj = adjOf(tree);
    const A = new Set(nodes.filter((id) => tree.nodes[id]));
    const stepOf = new Map();
    const reached = new Set();
    const start = tree.starts[cls];
    if (start) reached.add(start);
    const byName = new Map();
    for (const id of A) {
      const n = tree.nodes[id];
      if (n.a) continue;
      const k = n.n.toLowerCase();
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push(id);
    }
    const path = (target) => {
      const prev = new Map(), q = [...reached], seen = new Set(q);
      for (let i = 0; i < q.length; i++) {
        const u = q[i];
        if (u === target) break;
        for (const v of adj.get(u) || []) if (!seen.has(v) && A.has(v)) { seen.add(v); prev.set(v, u); q.push(v); }
      }
      if (!seen.has(target)) return [];
      const out = [];
      for (let v = target; v != null && !reached.has(v); v = prev.get(v)) out.push(v);
      return out.reverse();
    };
    const found = steps.map(() => []);
    steps.forEach((names, i) => {
      for (const nm of names) {
        const ids = byName.get(String(nm).toLowerCase()) || [];
        if (ids.length) found[i].push(ids[0]);
        for (const t of ids) {
          if (reached.has(t)) continue;
          for (const v of path(t)) { reached.add(v); stepOf.set(v, i); }
        }
      }
    });
    const last = Math.max(0, steps.length - 1);
    let rest = 0;
    for (const id of A) if (!tree.nodes[id].a && !stepOf.has(id) && id !== start) { stepOf.set(id, last); rest++; }
    return { A, stepOf, start, found, rest };
  }

  function create({ height = 380, onHover } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'tree-view';
    const canvas = document.createElement('canvas');
    const tip = document.createElement('div');
    tip.className = 'tree-tip';
    tip.hidden = true;
    wrap.append(canvas, tip);
    let st = null; // { tree, plan, asc, step, label }
    const cam = { x: 0, y: 0, k: 0.03 };
    let w = 0, hgt = height, hover = null, raf = 0, drag = null;

    const toScreen = (x, y) => [(x - cam.x) * cam.k + w / 2, (y - cam.y) * cam.k + hgt / 2];
    const toWorld = (sx, sy) => [(sx - w / 2) / cam.k + cam.x, (sy - hgt / 2) / cam.k + cam.y];
    const visible = (n) => !n.a || n.a === st.asc;
    const colorOf = (id) => {
      const n = st.tree.nodes[id];
      if (!st.plan.A.has(id)) return id === st.plan.start ? C.start : null;
      if (n.a) return C.asc;
      if (st.step == null) return C.done;
      const s = st.plan.stepOf.get(id);
      return s == null ? C.done : s < st.step ? C.done : s === st.step ? C.now : C.later;
    };

    function draw() {
      raf = 0;
      if (!st) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.round(w * dpr), ch = Math.round(hgt * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; canvas.style.width = `${w}px`; canvas.style.height = `${hgt}px`; }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      const { nodes, edges } = st.tree;
      const [x0, y0] = toWorld(-50, -50), [x1, y1] = toWorld(w + 50, hgt + 50);
      const inView = (n) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1;
      // traits : d'abord les autres, puis ceux des nœuds pris, par-dessus
      const line = (a, b) => {
        const p = nodes[a], q = nodes[b];
        if (p.g && p.g === q.g && p.o === q.o) { // même cercle : un arc
          const [cx, cy] = toScreen(p.gx, p.gy);
          const r = Math.hypot(p.x - p.gx, p.y - p.gy) * cam.k;
          let d = q.an - p.an;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d < -Math.PI) d += 2 * Math.PI;
          const t = p.an - Math.PI / 2;
          const [sx, sy] = toScreen(p.x, p.y);
          ctx.moveTo(sx, sy); // sinon l'arc partirait du point précédent
          ctx.arc(cx, cy, r, t, t + d, d < 0);
        } else {
          const [ax, ay] = toScreen(p.x, p.y), [bx, by] = toScreen(q.x, q.y);
          ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
        }
      };
      const lw = Math.max(1, Math.min(4, 14 * cam.k));
      ctx.lineWidth = lw * 0.7;
      ctx.strokeStyle = C.base;
      ctx.beginPath();
      const mine = [];
      for (const [a, b] of edges) {
        const p = nodes[a], q = nodes[b];
        if (!visible(p) || !visible(q) || (!inView(p) && !inView(q))) continue;
        const ca = colorOf(a), cb = colorOf(b);
        if (ca && cb && ca !== C.start) { mine.push([a, b, ca === C.now || cb === C.now ? C.now : ca === C.later || cb === C.later ? C.later : ca]); continue; }
        if (ca === C.start && cb) { mine.push([a, b, cb]); continue; }
        line(a, b);
      }
      ctx.stroke();
      ctx.lineWidth = lw * 1.6;
      for (const [a, b, col] of mine) { ctx.strokeStyle = col; ctx.beginPath(); line(a, b); ctx.stroke(); }
      // nœuds
      const labels = [];
      for (const id in nodes) {
        const n = nodes[id];
        if (!visible(n) || !inView(n)) continue;
        const nid = +id, col = colorOf(nid);
        const r = Math.max(MIN_PX[n.t] || 1.3, (RADIUS[n.t] || 26) * cam.k) * (col ? 1.15 : 1);
        const [sx, sy] = toScreen(n.x, n.y);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        if (col) { ctx.fillStyle = col; ctx.fill(); } else { ctx.fillStyle = C.baseNode; ctx.fill(); }
        if (n.t === 'k' || n.t === 'j' || n.t === 'A' || n.t === 'c') { ctx.lineWidth = 1; ctx.strokeStyle = col || 'rgba(160,185,230,0.4)'; ctx.stroke(); }
        if (nid === hover) { ctx.lineWidth = 2; ctx.strokeStyle = C.hover; ctx.beginPath(); ctx.arc(sx, sy, r + 3, 0, Math.PI * 2); ctx.stroke(); }
        if (col && col !== C.start && (n.t === 'n' || n.t === 'k') && (cam.k > 0.07 || (col === C.now && cam.k > 0.03))) labels.push([sx, sy + r + 11, n.n, col]);
      }
      if (labels.length) {
        ctx.font = '11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        for (const [x, y, t, col] of labels) {
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,14,22,0.85)'; ctx.strokeText(t, x, y);
          ctx.fillStyle = col === C.later ? '#a6c8ff' : col; ctx.fillText(t, x, y);
        }
      }
    }
    // une image dès que possible : requestAnimationFrame, ou un minuteur si la fenêtre est ralentie
    // (overlay sans le focus, pendant que le jeu tourne)
    const soon = (fn) => { let done = false; const run = () => { if (!done) { done = true; fn(); } }; requestAnimationFrame(run); setTimeout(run, 40); };
    const redraw = () => { if (!raf) { raf = 1; soon(draw); } };

    function measure() { w = wrap.clientWidth || 400; hgt = wrap.clientHeight || height; }
    // what : 'all' (tout l'arbre pris), 'step' (l'étape montrée, sinon tout), 'asc' (l'ascendance)
    function fit(what = 'step') {
      if (!st) return;
      measure();
      let pts = [...st.plan.A].map((id) => st.tree.nodes[id]).filter((n) => n && !n.a);
      const s = st.tree.nodes[st.plan.start];
      if (s) pts.push(s);
      if (what === 'asc') {
        const a = Object.values(st.tree.nodes).filter((n) => n.a === st.asc);
        if (a.length) pts = a;
      } else if (what === 'step' && st.step != null) {
        const cur = [...st.plan.A].filter((id) => st.plan.stepOf.get(id) === st.step).map((id) => st.tree.nodes[id]);
        if (cur.length) pts = cur;
      }
      if (!pts.length) { cam.x = 0; cam.y = 0; cam.k = Math.min(w, hgt) / 27000; return redraw(); }
      const xs = pts.map((n) => n.x), ys = pts.map((n) => n.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      cam.x = (minX + maxX) / 2; cam.y = (minY + maxY) / 2;
      const pad = what === 'all' ? 1600 : 2600;
      cam.k = Math.min(w / (maxX - minX + pad), hgt / (maxY - minY + pad), what === 'step' ? 0.14 : 0.3);
      redraw();
    }
    function zoom(f, sx = w / 2, sy = hgt / 2) {
      const [wx, wy] = toWorld(sx, sy);
      cam.k = Math.min(0.6, Math.max(0.008, cam.k * f));
      cam.x = wx - (sx - w / 2) / cam.k; cam.y = wy - (sy - hgt / 2) / cam.k;
      redraw();
    }
    function nodeAt(sx, sy) {
      if (!st) return null;
      let best = null, bd = 12 * 12;
      for (const id in st.tree.nodes) {
        const n = st.tree.nodes[id];
        if (!visible(n)) continue;
        const [x, y] = toScreen(n.x, n.y);
        const d = (x - sx) ** 2 + (y - sy) ** 2;
        if (d < bd) { bd = d; best = +id; }
      }
      return best;
    }
    function showTip(id, sx, sy) {
      if (id == null) { tip.hidden = true; return; }
      const n = st.tree.nodes[id];
      const s = st.plan.stepOf.get(id);
      const taken = st.plan.A.has(id);
      const what = { k: 'Clé de voûte', n: 'Notable', j: 'Emplacement de joyau', a: 'Attribut', c: 'Départ', A: 'Départ d\'ascendance', s: 'Passif' }[n.t] || '';
      tip.replaceChildren();
      const b = document.createElement('b'); b.textContent = n.n || what; tip.append(b);
      const sm = document.createElement('small');
      sm.textContent = [what, n.a ? `ascendance ${n.a}` : '', taken ? (n.a ? 'pris' : s != null && st.label ? `pris : ${st.label(s)}` : 'pris') : 'pas pris'].filter(Boolean).join(' · ');
      tip.append(sm);
      for (const x of n.s || []) { const p = document.createElement('p'); p.textContent = x; tip.append(p); }
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = `${Math.min(w - tw - 4, Math.max(4, sx + 14))}px`;
      tip.style.top = `${sy + 14 + th > hgt ? Math.max(4, sy - th - 10) : sy + 14}px`;
    }

    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        cam.x = drag.cx - dx / cam.k; cam.y = drag.cy - dy / cam.k;
        tip.hidden = true;
        return redraw();
      }
      const id = nodeAt(sx, sy);
      if (id !== hover) { hover = id; redraw(); if (onHover) onHover(id); }
      showTip(id, sx, sy);
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; tip.hidden = true; redraw(); } });
    canvas.addEventListener('dblclick', (e) => { const r = canvas.getBoundingClientRect(); zoom(1.8, e.clientX - r.left, e.clientY - r.top); });
    new ResizeObserver(() => { const ow = w, oh = hgt; measure(); if (ow !== w || oh !== hgt) redraw(); }).observe(wrap);

    return {
      el: wrap,
      // tree : données de l'arbre ; nodes : nœuds pris ; steps : notables par étape ; step : étape montrée (null = tout)
      set({ tree, nodes, cls, asc, steps, step, label, refit }) {
        const key = `${tree.version}|${cls}|${asc}|${nodes.join(',')}|${JSON.stringify(steps)}`;
        const same = st && st.key === key, moved = !st || st.step !== step;
        st = { key, tree, plan: same ? st.plan : plan(tree, nodes, cls, steps), asc, step, label };
        if (!same || refit || moved) soon(() => fit()); else redraw();
        return st.plan;
      },
      fit: () => fit('step'), fitAll: () => fit('all'), fitAsc: () => fit('asc'), zoomIn: () => zoom(1.4), zoomOut: () => zoom(1 / 1.4), redraw: () => { measure(); redraw(); },
    };
  }

  window.TandemTree = { create, plan };
})();
