class Component extends DCLogic {
  // ---------- board camera: drag to pan, wheel / pinch / buttons to zoom ----------
  getView() {
    if (!this.view) this.view = { x: 16, y: 16, k: 1 };
    return this.view;
  }
  vpRect() {
    const el = document.getElementById('board-vp');
    return el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 700, height: 700 };
  }
  apply() {
    const v = this.getView();
    const layer = document.getElementById('board-layer');
    if (layer) layer.style.transform = 'translate(' + v.x + 'px, ' + v.y + 'px) scale(' + v.k + ')';
    const lab = document.getElementById('zoom-label');
    if (lab) lab.textContent = Math.round(v.k * 100) + '%';
  }
  clampK(k) { return Math.min(2.5, Math.max(0.25, k)); }
  zoomAt(px, py, k2) {
    const v = this.getView();
    const k = this.clampK(k2);
    v.x = px - (px - v.x) * (k / v.k);
    v.y = py - (py - v.y) * (k / v.k);
    v.k = k;
    this.apply();
  }
  zoomBy(f) {
    const r = this.vpRect();
    this.zoomAt(r.width / 2, r.height / 2, this.getView().k * f);
  }
  fit() {
    const r = this.vpRect();
    const d = this.dims || { w: 1800, h: 1400 };
    const v = this.getView();
    v.k = this.clampK(Math.min(r.width / d.w, r.height / d.h));
    v.x = (r.width - d.w * v.k) / 2;
    v.y = (r.height - d.h * v.k) / 2;
    this.apply();
  }
  down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.ptrs = this.ptrs || {};
    this.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    const ids = Object.keys(this.ptrs);
    const v = this.getView();
    if (ids.length === 1) {
      this.drag = { sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y, moved: false };
      this.pinch = null;
    } else if (ids.length === 2) {
      const a = this.ptrs[ids[0]], b = this.ptrs[ids[1]];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: v.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: v.x, vy: v.y };
      this.drag = null;
    }
  }
  move(e) {
    if (!this.ptrs || !this.ptrs[e.pointerId]) return;
    this.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    const ids = Object.keys(this.ptrs);
    const v = this.getView();
    if (ids.length >= 2 && this.pinch) {
      const a = this.ptrs[ids[0]], b = this.ptrs[ids[1]];
      const p = this.pinch;
      const r = this.vpRect();
      const k = this.clampK(p.k * Math.hypot(a.x - b.x, a.y - b.y) / p.d);
      const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
      const wx = (p.cx - r.left - p.vx) / p.k, wy = (p.cy - r.top - p.vy) / p.k;
      v.k = k;
      v.x = cx - wx * k;
      v.y = cy - wy * k;
      this.apply();
    } else if (this.drag) {
      const dx = e.clientX - this.drag.sx, dy = e.clientY - this.drag.sy;
      if (!this.drag.moved && Math.hypot(dx, dy) > 4) {
        this.drag.moved = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (this.drag.moved) {
        v.x = this.drag.vx + dx;
        v.y = this.drag.vy + dy;
        this.apply();
      }
    }
  }
  up(e) {
    if (!this.ptrs) return;
    const wasMoved = !!((this.drag && this.drag.moved) || this.pinch);
    delete this.ptrs[e.pointerId];
    const ids = Object.keys(this.ptrs);
    if (ids.length === 0) {
      this.drag = null;
      this.pinch = null;
      if (wasMoved) {
        this.swallow = true;
        setTimeout(() => { this.swallow = false; }, 60);
      }
    } else if (ids.length === 1) {
      const p = this.ptrs[ids[0]];
      const v = this.getView();
      this.pinch = null;
      this.drag = { sx: p.x, sy: p.y, vx: v.x, vy: v.y, moved: true };
    }
  }

  // ---------- day map hover card ----------
  hover(band, e) {
    const bandEl = document.getElementById('band-' + band);
    const strip = document.getElementById('strip');
    const tip = document.getElementById('tip');
    const hl = document.getElementById('hl');
    if (!bandEl || !strip || !tip || !hl || !this.cellInfo) return;
    // which day is under the pointer: always the original, unscaled cell
    const r = bandEl.getBoundingClientRect();
    const NC = this.cols || 158;
    const cw = r.width / NC, ch = r.height / 7;
    const col = Math.min(NC - 1, Math.max(0, Math.floor((e.clientX - r.left) / cw)));
    const row = Math.min(6, Math.max(0, Math.floor((e.clientY - r.top) / ch)));
    const info = this.cellInfo[(band * NC + col) * 7 + row];
    if (!info) { this.hoverOut(); return; }
    const sr = strip.getBoundingClientRect();
    const cx = r.left - sr.left + col * cw;
    const cy = r.top - sr.top + row * ch;

    // the square grows by 50% around its centre (a separate overlay, so the hover area never changes)
    hl.style.left = (cx - cw * 0.25) + 'px';
    hl.style.top = (cy - ch * 0.25) + 'px';
    hl.style.width = (cw * 1.5) + 'px';
    hl.style.height = (ch * 1.5) + 'px';
    hl.style.background = info.bg;
    hl.style.display = 'block';

    this.fillTip(info);
    tip.style.display = 'flex';

    // keep the card clear of the hovered week's column: beside it, else below the strip
    const tw = Math.min(420, sr.width - 16);
    tip.style.width = tw + 'px';
    const colL = cx, colR = cx + cw;
    let left, top = 8;
    if (colR + 14 + tw <= sr.width - 8) left = colR + 14;
    else if (colL - 14 - tw >= 8) left = colL - 14 - tw;
    else {
      left = Math.max(8, Math.min(sr.width - tw - 8, colL + cw / 2 - tw / 2));
      top = sr.height + 6;
    }
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  fillTip(info) {
    // card: header, then one card per task tracked on that day (same look as the to do list)
    const $ = (id) => document.getElementById(id);
    $('tip-date').textContent = info.label;
    $('tip-h').textContent = info.h;
    $('tip-e').textContent = info.eff;
    for (let j = 0; j < 4; j++) {
      const el = $('tc' + j);
      const c = info.tasks[j];
      if (!el) continue;
      if (!c) { el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.background = c.bg;
      el.style.border = c.border;
      el.style.boxShadow = c.glow || 'none';
      const b = $('tc' + j + '-b'), o = $('tc' + j + '-o');
      b.style.width = c.baseW; b.style.background = c.fill;
      o.style.left = c.baseW; o.style.width = c.overW; o.style.background = c.overBg; o.style.borderLeft = c.overEdge;
      $('tc' + j + '-m').style.color = c.metaColor;
      const d = $('tc' + j + '-d'); d.textContent = c.dur; d.style.color = c.run ? '#F0B429' : c.metaColor;
      $('tc' + j + '-s').textContent = c.span;
      const ef = $('tc' + j + '-e'); ef.textContent = c.eff; ef.style.color = c.effColor; ef.style.fontWeight = c.effWeight;
      $('tc' + j + '-g').textContent = c.group;
      $('tc' + j + '-n').textContent = c.name;
    }
    const more = $('tip-more');
    more.textContent = '+' + info.more + ' more ' + (info.more === 1 ? 'task' : 'tasks') + ' · click the day to see everything';
    more.style.display = info.more > 0 ? 'block' : 'none';
    $('tip-empty').style.display = info.count ? 'none' : 'block';
  }
  openDay(band, e) {
    const bandEl = document.getElementById('band-' + band);
    if (!bandEl || !this.cellInfo) return;
    const r = bandEl.getBoundingClientRect();
    const NC = this.cols || 158;
    const col = Math.min(NC - 1, Math.max(0, Math.floor((e.clientX - r.left) / (r.width / NC))));
    const row = Math.min(6, Math.max(0, Math.floor((e.clientY - r.top) / (r.height / 7))));
    const info = this.cellInfo[(band * NC + col) * 7 + row];
    if (!info) return;
    this.hoverOut();
    this.setState({ day: info.idx, per: 'day', task: null, group: null, tab: 'days' });
  }
  pCol(e) {
    const box = document.getElementById('pplot');
    const pc = this.pcols;
    if (!box || !pc || !pc.n) return null;
    const r = box.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right) return null;
    const cw = r.width / pc.n;
    const c = Math.min(pc.n - 1, Math.max(0, Math.floor((e.clientX - r.left) / cw)));
    return { c: c, r: r, cw: cw, pc: pc };
  }
  pHover(e) {
    const strip = document.getElementById('strip');
    const tip = document.getElementById('tip');
    const hl = document.getElementById('phl');
    const q = this.pCol(e);
    if (!strip || !tip || !hl || !q) { this.pOut(); return; }
    const info = q.pc.infos[q.c];
    // the strip grows by half and is outlined, like a hovered day on the minimap
    const gw = Math.max(q.cw * 1.5, 5);
    hl.style.left = (q.c * q.cw + q.cw / 2 - gw / 2) + 'px';
    hl.style.width = gw + 'px';
    hl.style.display = 'block';
    this.fillTip(info);
    tip.style.display = 'flex';
    const sr = strip.getBoundingClientRect();
    const tw = Math.min(420, sr.width - 16);
    tip.style.width = tw + 'px';
    // the same day (or, for a week strip, the whole week column) on the minimap
    const mhl = document.getElementById('hl');
    const cp = this.cellPos && this.cellPos[q.pc.starts[q.c]];
    const bandEl = cp && document.getElementById('band-' + cp.band);
    if (mhl && bandEl) {
      const br = bandEl.getBoundingClientRect();
      const mcw = br.width / (this.cols || 158), mch = br.height / 7;
      const bx = br.left - sr.left + cp.c * mcw, by = br.top - sr.top;
      mhl.style.left = (bx - mcw * 0.25) + 'px';
      mhl.style.width = (mcw * 1.5) + 'px';
      if (q.pc.weekly) {
        mhl.style.top = by + 'px';
        mhl.style.height = br.height + 'px';
        mhl.style.background = 'rgba(255,255,255,0.12)';
      } else {
        mhl.style.top = (by + cp.d * mch - mch * 0.25) + 'px';
        mhl.style.height = (mch * 1.5) + 'px';
        mhl.style.background = cp.bg;
      }
      mhl.style.display = 'block';
    }
    const colL = q.r.left - sr.left + q.c * q.cw, colR = colL + q.cw;
    let left;
    if (colR + 14 + tw <= sr.width - 8) left = colR + 14;
    else if (colL - 14 - tw >= 8) left = colL - 14 - tw;
    else left = Math.max(8, Math.min(sr.width - tw - 8, colL + q.cw / 2 - tw / 2));
    const maxTop = window.innerHeight - sr.top - tip.offsetHeight - 8;
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, Math.min(q.r.top - sr.top, maxTop)) + 'px';
  }
  pOut() {
    const tip = document.getElementById('tip');
    const hl = document.getElementById('phl');
    const mhl = document.getElementById('hl');
    if (tip) tip.style.display = 'none';
    if (hl) hl.style.display = 'none';
    if (mhl) mhl.style.display = 'none';
  }
  pClick(e) {
    const q = this.pCol(e);
    if (!q) return;
    this.pOut();
    const f = q.pc.starts[q.c];
    this.setState(q.pc.weekly ? { day: f, per: 'week' } : { day: f, per: 'day' });
  }
  hoverOut() {
    const tip = document.getElementById('tip');
    const hl = document.getElementById('hl');
    if (tip) tip.style.display = 'none';
    if (hl) hl.style.display = 'none';
  }

  attach(tries) {
    if (!this.wheelFn) {
      this.wheelFn = (e) => {
        e.preventDefault();
        const r = this.vpRect();
        const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
        this.zoomAt(e.clientX - r.left, e.clientY - r.top, this.getView().k * f);
      };
    }
    const el = document.getElementById('board-vp');
    if (el && el !== this.vpEl) {
      if (this.vpEl) this.vpEl.removeEventListener('wheel', this.wheelFn);
      this.vpEl = el;
      el.addEventListener('wheel', this.wheelFn, { passive: false });
    }
    if (!el && (tries || 0) < 10) setTimeout(() => this.attach((tries || 0) + 1), 300);
    this.apply();
    if (!this.resizeFn) {
      this.resizeFn = () => this.measure();
      window.addEventListener('resize', this.resizeFn);
    }
    this.measure();
  }
  measure() {
    const el = document.getElementById('pplot');
    if (!el) return;
    const w = Math.round(el.getBoundingClientRect().width);
    const cur = (this.state && this.state.pw) || 0;
    if (w > 0 && Math.abs(w - cur) > 2) this.setState({ pw: w });
  }
  componentDidMount() {
    this.attach(0);
    this.initData();
    this.tickT = setInterval(() => this.tick(), 1000);
  }
  persistLayout() {
    const f = this.layoutFix;
    if (!f || !this.ready || this.gd || this.rs || this.fixT) return;
    this.fixT = setTimeout(() => {
      this.fixT = null;
      const g = this.layoutFix;
      this.layoutFix = null;
      if (!g || this.gd || this.rs) return;
      const S = this.getS();
      const ops = Object.keys(g).filter((id) => S.groups[id] && ((S.groups[id].x || 0) !== g[id].x || (S.groups[id].y || 0) !== g[id].y))
        .map((id) => ({ c: 'groups', id: id, data: Object.assign({}, S.groups[id], g[id]) }));
      if (ops.length) this.commit(ops, null);
    }, 0);
  }
  componentDidUpdate() {
    this.persistLayout();
    this.attach(0);
    this.fillFields();
    this.syncFields();
  }
  componentWillUnmount() {
    if (this.tickT) clearInterval(this.tickT);
    this.edgeStop();
    this.unlisten();
    if (this.bumpT) clearTimeout(this.bumpT);
    if (this.loadTimer) clearTimeout(this.loadTimer);
    (this.unsubs || []).forEach((u) => { try { u(); } catch (e) {} });
    if (this.resizeFn) window.removeEventListener('resize', this.resizeFn);
    if (this.vpEl && this.wheelFn) this.vpEl.removeEventListener('wheel', this.wheelFn);
  }

  // ======================= data layer =======================
  // Everything lives in the artifact's shared database: groups/{id}, tasks/{id}, months/{YYYY-MM} (all entries
  // that start in that month, in one document), settings/main and timer/now. Edits are applied here first,
  // then written; the listeners below keep every device on the same data.
  getS() {
    if (!this.S) this.S = { groups: {}, tasks: {}, months: {}, settings: {}, timer: {} };
    return this.S;
  }
  refresh() { this.setState({ rv: ((this.state && this.state.rv) || 0) + 1 }); }
  bump() {
    if (this.bumpT) return;
    this.bumpT = setTimeout(() => { this.bumpT = null; this.refresh(); }, 40);
  }
  browserTz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }
  // ---------- the timeline range (Settings: first and last day shown on the minimap and in the lists) ----------
  parseIso(v) {
    const q = String(v || '').split('-');
    if (q.length !== 3) return null;
    const d = new Date(+q[0], +q[1] - 1, +q[2]);
    return isNaN(d.getTime()) || d.getFullYear() !== +q[0] || d.getFullYear() < 1900 || d.getFullYear() > 2200 ? null : d;
  }
  isoOfDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  range(cfg) {
    const D = this.cfgDefaults();
    let a = this.parseIso(cfg && cfg.from) || this.parseIso(D.from);
    let b = this.parseIso(cfg && cfg.to) || this.parseIso(D.to);
    if (b < a) { a = this.parseIso(D.from); b = this.parseIso(D.to); }
    const cap = new Date(a.getFullYear() + 40, a.getMonth(), a.getDate() - 1);
    if (b > cap) b = cap;
    const ix = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2024, 11, 30)) / 864e5);
    return { a: a, b: b, first: ix(a), last: ix(b), minIso: this.isoOfDate(a), maxIso: this.isoOfDate(b) };
  }
  setRange(which, v) {
    const cur = this.range(this.cfg());
    const a = which === 'from' ? this.parseIso(v) : cur.a;
    const b = which === 'to' ? this.parseIso(v) : cur.b;
    if (!a || !b) return;
    let err = '';
    if (b < a) err = 'The timeline cannot end before it starts.';
    else if (b > new Date(a.getFullYear() + 40, a.getMonth(), a.getDate() - 1)) err = 'The timeline can cover at most 40 years.';
    if (err) { this.setState({ rangeErr: err }); return; }
    this.setState({ rangeErr: '' });
    this.setCfg({ from: this.isoOfDate(a), to: this.isoOfDate(b) }, null);
  }
  cfgDefaults() {
    return {
      home: this.browserTz(), dayStart: 0, metric: 'effective', from: '2025-01-01', to: '2030-12-31',
      stops: [
        { id: 's0', v: 0, c: '#000000' }, { id: 's1', v: 0.25, c: '#2B1A55' }, { id: 's2', v: 2, c: '#4A2D91' },
        { id: 's3', v: 4, c: '#7B4BE0' }, { id: 's4', v: 7, c: '#B79CFF' }
      ],
      fxOver: true, fxToday: true
    };
  }
  // ---------- minimap thresholds: hours + a colour (or a gradient) each ----------
  stopsOf(cfg) {
    const hex = (v, f) => (/^#[0-9a-fA-F]{6}$/.test(v || '') ? v : f);
    const l = Array.isArray(cfg.stops) && cfg.stops.length ? cfg.stops : this.cfgDefaults().stops;
    return l.map((x, i) => ({ id: x.id || 's' + i, v: isFinite(+x.v) ? +x.v : 0, c: hex(x.c, '#000000'), g: !!x.g, a: hex(x.a, hex(x.c, '#000000')), b: hex(x.b, hex(x.c, '#000000')), d: isFinite(+x.d) ? +x.d : 135 }));
  }
  editStop(id, patch) {
    // colour pickers fire while you drag; save once they settle
    this.stopPend = this.stopPend || {};
    this.stopPend[id] = Object.assign(this.stopPend[id] || {}, patch);
    clearTimeout(this.stopT);
    this.stopT = setTimeout(() => this.flushStops(), 250);
  }
  flushStops() {
    clearTimeout(this.stopT);
    const p = this.stopPend || {};
    this.stopPend = {};
    if (!Object.keys(p).length) return;
    this.setCfg({ stops: this.stopsOf(this.cfg()).map((x) => (p[x.id] ? Object.assign({}, x, p[x.id]) : x)) }, null);
  }
  addStop() {
    this.flushStops();
    const l = this.stopsOf(this.cfg()).sort((a, b) => a.v - b.v);
    const last = l[l.length - 1];
    l.push({ id: this.uid('s'), v: last ? Math.round((last.v + 2) * 100) / 100 : 0, c: last ? last.c : '#7B4BE0', g: false, a: last ? last.a : '#7B4BE0', b: last ? last.b : '#7B4BE0', d: 135 });
    this.setCfg({ stops: l }, null);
  }
  delStop(id) {
    this.flushStops();
    const l = this.stopsOf(this.cfg());
    if (l.length <= 1) { this.showToast('Keep at least one threshold', true); return; }
    this.setCfg({ stops: l.filter((x) => x.id !== id) }, null);
  }
  tzLabel(z) {
    this.tzLab = this.tzLab || {};
    if (!this.tzLab[z]) { let o = ''; try { o = this.offLabel(Date.now(), z); } catch (e) { o = ''; } this.tzLab[z] = z.replace(/_/g, ' ') + (o ? '  (' + o + ')' : ''); }
    return this.tzLab[z];
  }
  cfg() {
    return Object.assign(this.cfgDefaults(), this.getS().settings.main || {});
  }
  tzList() {
    if (!this.tzl) {
      let l = [];
      try { l = Intl.supportedValuesOf('timeZone').slice(); } catch (e) { l = []; }
      if (!l.length) l = ['Europe/London', 'Europe/Berlin', 'Europe/Kyiv', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Asia/Tokyo', 'Asia/Kolkata', 'Australia/Sydney'];
      if (l.indexOf('UTC') < 0) l.unshift('UTC');
      this.tzl = l;
    }
    return this.tzl;
  }
  async initData() {
    if (this.started) return;
    this.started = true;
    this.loaded = {};
    this.hold = {};
    this.undoStack = [];
    let db = null;
    try { db = await claude.use('db'); } catch (e) { db = null; }
    this.dbh = db;
    if (!db) {
      // no database in this view: the page still works, but nothing is kept
      this.ready = true;
      this.offline = true;
      this.seed();
      return;
    }
    this.unsubs = [];
    ['groups', 'tasks', 'months', 'settings', 'timer'].forEach((col) => {
      try {
        this.unsubs.push(db.collection(col).onSnapshot((snap) => this.onSnap(col, snap), (err) => this.saveFail(err)));
      } catch (e) { this.saveFail(e); }
    });
    // if the first definitive answer never comes (no connection), start with what we have
    this.loadTimer = setTimeout(() => {
      ['groups', 'tasks', 'months', 'settings', 'timer'].forEach((c) => { this.loaded[c] = true; });
      this.afterLoad();
    }, 6000);
  }
  onSnap(col, snap) {
    const S = this.getS();
    const next = {};
    snap.docs.forEach((d) => { next[d.id] = d.data(); });
    const cur = S[col];
    const t = Date.now();
    Object.keys(this.hold || {}).forEach((k) => {
      if (k.indexOf(col + '/') !== 0 || this.hold[k] <= t) return;
      const id = k.slice(col.length + 1);
      if (cur[id] === undefined) delete next[id]; else next[id] = cur[id];
    });
    S[col] = next;
    if (!(snap.metadata && snap.metadata.fromCache)) this.loaded[col] = true;
    this.afterLoad();
  }
  afterLoad() {
    const L = this.loaded;
    if (!(L.groups && L.tasks && L.months && L.settings && L.timer)) { if (this.ready) this.bump(); return; }
    if (!this.ready) {
      this.ready = true;
      if (this.loadTimer) clearTimeout(this.loadTimer);
      // your own data starts empty; Settings > Load sample data fills in examples
      if (!this.getS().settings.main) this.setCfg({ home: this.browserTz() }, null);
    }
    this.bump();
  }
  commit(ops, label) {
    const S = this.getS();
    const inv = [];
    const t = Date.now();
    this.hold = this.hold || {};
    ops.forEach((op) => {
      const m = S[op.c];
      inv.push({ c: op.c, id: op.id, data: m[op.id] === undefined ? null : m[op.id] });
      if (op.data === null) delete m[op.id]; else m[op.id] = op.data;
      this.hold[op.c + '/' + op.id] = t + 30000;
    });
    if (label) {
      this.undoStack = this.undoStack || [];
      this.undoStack.push({ label: label, ops: inv.reverse() });
      if (this.undoStack.length > 40) this.undoStack.shift();
    }
    this.send(ops);
    if (label) this.showToast(label); else this.refresh();
  }
  send(ops) {
    const db = this.dbh;
    if (!db) return;
    ops.forEach((op) => {
      const key = op.c + '/' + op.id;
      let p;
      try {
        const ref = db.doc(key);
        p = op.data === null ? ref.delete() : ref.set(op.data);
      } catch (e) { this.saveFail(e); return; }
      Promise.resolve(p).then(() => { this.hold[key] = Date.now() + 800; }).catch((e) => { delete this.hold[key]; this.saveFail(e); });
    });
  }
  saveFail(e) {
    const m = (e && (e.message || e.code)) || 'unknown error';
    this.setState({ err: 'Could not reach the shared database (' + m + ')' });
  }
  undo() {
    const u = this.undoStack && this.undoStack.pop();
    if (!u) return;
    this.commit(u.ops, null);
    this.showToast('Undone: ' + u.label.charAt(0).toLowerCase() + u.label.slice(1), true);
  }
  showToast(label, noUndo) {
    this.toastN = (this.toastN || 0) + 1;
    const n = this.toastN;
    this.setState({ toast: { label: label, undo: !noUndo, n: n }, rv: ((this.state && this.state.rv) || 0) + 1 });
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => { if (this.toastN === n) this.setState({ toast: null }); }, 8000);
  }
  uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // ---------- time zones ----------
  tzFmt(tz) {
    this.fmts = this.fmts || {};
    if (!this.fmts[tz]) {
      const o = { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' };
      let f;
      try { f = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, o)); }
      catch (e) { f = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'UTC' }, o)); }
      this.fmts[tz] = f;
    }
    return this.fmts[tz];
  }
  tzParts(ms, tz) {
    const o = {};
    this.tzFmt(tz).formatToParts(ms).forEach((p) => { if (p.type !== 'literal') o[p.type] = parseInt(p.value, 10); });
    return { y: o.year, m: o.month - 1, d: o.day, h: o.hour % 24, mi: o.minute, s: o.second };
  }
  tzOff(ms, tz) {
    const p = this.tzParts(ms, tz);
    return (Date.UTC(p.y, p.m, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000) / 60000;
  }
  // wall-clock time in a zone -> instant (handles daylight saving shifts)
  tzMs(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m, d, h, mi);
    const off = this.tzOff(guess, tz);
    let t = guess - off * 60000;
    const off2 = this.tzOff(t, tz);
    if (off2 !== off) t = guess - off2 * 60000;
    return t;
  }
  offLabel(ms, tz) {
    const o = this.tzOff(ms, tz);
    const a = Math.abs(o);
    return 'UTC' + (o < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + (a % 60 < 10 ? '0' : '') + (a % 60) : '');
  }
  tzCity(tz) { return String(tz).split('/').pop().replace(/_/g, ' '); }
  // the day an instant belongs to (day index counted from Mon 30 Dec 2024) and its minute inside that day
  dayOf(ms, tz, SH) {
    const p = this.tzParts(ms, tz);
    const mins = p.h * 60 + p.mi;
    let t = Date.UTC(p.y, p.m, p.d);
    if (mins < SH * 60) t -= 864e5;
    return { i: Math.round((t - Date.UTC(2024, 11, 30)) / 864e5), pos: (mins - SH * 60 + 1440) % 1440 };
  }
  dayEdge(i, tz, SH) {
    const t = new Date(Date.UTC(2024, 11, 30) + (i + 1) * 864e5);
    return this.tzMs(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), SH, 0, tz);
  }
  // an entry never crosses the start of a day: longer ones become one entry per day
  splitEntry(en, SH) {
    const out = [];
    let s = en.s, n = 0;
    while (s < en.e && n < 400) {
      const di = this.dayOf(s, en.z, SH).i;
      let edge = this.dayEdge(di, en.z, SH);
      if (edge <= s) edge = s + 864e5;
      const e2 = Math.min(en.e, edge);
      out.push({ id: n === 0 ? en.id : en.id + '_' + n, t: en.t, s: s, e: e2, z: en.z });
      s = e2;
      n++;
    }
    return out;
  }
  monthKeyOf(ms) {
    const d = new Date(ms);
    return d.getUTCFullYear() + '-' + (d.getUTCMonth() < 9 ? '0' : '') + (d.getUTCMonth() + 1);
  }
  // collects changes to entries, then turns them into month documents to write
  mEdit() {
    const S = this.getS();
    const SH = this.cfg().dayStart;
    const work = {};
    const get = (k) => { if (!work[k]) work[k] = ((S.months[k] && S.months[k].l) || []).slice(); return work[k]; };
    const api = {
      add: (en) => { this.splitEntry(en, SH).forEach((p) => { get(this.monthKeyOf(p.s)).push(p); }); },
      removeWhere: (fn) => {
        Object.keys(S.months).forEach((k) => {
          const l = get(k);
          const keep = l.filter((x) => !fn(x));
          if (keep.length !== l.length) work[k] = keep;
        });
      },
      remove: (id) => { api.removeWhere((x) => x.id === id || x.id.indexOf(id + '_') === 0); },
      ops: () => Object.keys(work).filter((k) => {
        const had = S.months[k] && S.months[k].l ? S.months[k].l.length : 0;
        return work[k].length !== had || work[k].some((x, j) => !(S.months[k] && S.months[k].l && S.months[k].l[j] === x));
      }).map((k) => ({ c: 'months', id: k, data: work[k].length ? { l: work[k] } : null }))
    };
    return api;
  }
  allEntries() {
    const S = this.getS();
    const out = [];
    Object.keys(S.months).forEach((k) => { ((S.months[k] && S.months[k].l) || []).forEach((x) => out.push(x)); });
    return out;
  }

  // ---------- sample data (what a fresh database starts with) ----------
  sampleOps() {
    const ops = [];
    const cfg = this.cfg();
    let gi = 0, ti = 0;
    const pool = [];
    const addG = (id, name, parent, x, y, color, extra) => ops.push({ c: 'groups', id: id, data: Object.assign({ name: name, parent: parent, x: x, y: y, color: color || '', order: gi++ }, extra || {}) });
    const addT = (gid, list) => list.forEach((t) => {
      const id = 't' + (++ti);
      ops.push({ c: 'tasks', id: id, data: { name: t[0], group: gid, done: t[1] === 'done', e: t[3], order: ti } });
      if (t[2] > 0) pool.push({ id: id });
    });
    addG('thesis', "Master's thesis on speech models", '', 24, 24, 'purple');
    addG('lit', 'Literature review and source reading', 'thesis', 0, 0, '');
    addT('lit', [
      ['Survey recent transformer papers on speech recognition from 2022 to 2024', 'done', 6.0, 100],
      ['Read and annotate Chen et al. 2023, highlighting the methods and evaluation setup', 'done', 4.5, 90],
      ['Read and annotate Ito et al. 2024, then compare its results with the Chen paper', 'done', 5.0, 80],
      ['Write one-page summaries of each paper with the main claim, method and limitations', 'done', 6.5, 95],
      ['Double-check every citation in the draft against the original bibliography entries', 'done', 2.0, 100]
    ]);
    addG('exp', 'Model training experiments for chapter 4', 'thesis', 270, 20, 'teal');
    addG('models', 'Baseline and ablation models', 'exp', 0, 0, '');
    addT('models', [
      ['Clean and normalize the audio dataset, removing clipped and silent recordings first', 'done', 12.0, 70],
      ['Train the baseline recognition model on the full dataset for fifty epochs', 'done', 16.5, 85],
      ['Run the ablation study on attention layers, removing one head group at a time', 'todo', 9.5, 100]
    ]);
    addG('sweeps', 'Hyperparameter sweeps on the cluster', 'exp', 270, 40, 'rose');
    addT('sweeps', [
      ['Sweep learning rate from 1e-5 to 1e-3 using a logarithmic grid of nine values', 'done', 4.0, 60],
      ['Sweep batch size across four settings and record the memory use of every run', 'done', 3.0, 100],
      ['Sweep dropout rate with three random seeds to check how stable the results are', 'todo', 0, 100],
      ['Compare all runs in one summary table sorted by word error rate and training cost', 'todo', 1.5, 90]
    ]);
    addG('writing', 'Writing the thesis text chapters', 'thesis', 0, 400, '');
    addT('writing', [
      ['Draft the outline for every chapter and agree on the section order with the supervisor', 'done', 3.5, 100],
      ['Write the introduction and motivation, including the problem statement and the research questions', 'todo', 4.0, 80],
      ['Prepare the abstract for the committee and a short summary slide for the defense', 'todo', 0, 100]
    ]);
    addG('side', 'Side projects and personal tools', '', 900, 40, 'orange', { dw: 860 });
    addG('tta', 'Time tracker app for everyday use', 'side', 0, 0, '');
    addG('design', 'Interface design and prototypes', 'tta', 0, 0, '');
    addT('design', [
      ['Sketch low-fidelity wireframes of the main screens: board, to do list and minimap', 'done', 6.0, 100],
      ['Build the high-fidelity mockup, version 3, with the purple color scheme and dark mode', 'done', 9.0, 120],
      ['Write the landing page marketing copy and three short taglines for the hero section', 'todo', 1.0, 110]
    ]);
    addG('backend', 'Backend, database and sync logic', 'tta', 270, 40, 'blue');
    addT('backend', [
      ['Design the database schema for sessions, tasks and nested groups with efficiency', 'done', 7.0, 100],
      ['Implement the time logging REST API with endpoints for starting, stopping and editing sessions', 'todo', 0, 100],
      ['Choose between SQLite and IndexedDB for local storage and decide how syncing will work', 'todo', 0, 100]
    ]);
    addG('blog', 'Personal blog redesign and launch', 'side', 560, 100, '');
    addT('blog', [
      ['Pick and install a new blog theme that supports dark mode and fast image loading', 'done', 2.5, 100],
      ['Rewrite the about page and author bio so they mention the thesis and side projects', 'done', 5.5, 95]
    ]);
    addG('fitness', 'Health and fitness routine', '', 24, 820, 'green');
    addG('gym', 'Gym sessions and strength work', 'fitness', 0, 0, '');
    addT('gym', [
      ['Push day: chest, shoulders and triceps with four working sets for every exercise', 'done', 6.0, 110],
      ['Pull day: back, biceps and rear delts finishing with two sets of face pulls', 'done', 6.5, 90],
      ['Cardio session on the rowing machine, twenty minutes at a steady moderate pace', 'done', 7.5, 80],
      ['Core stability and plank progression with side planks and slow dead bug repetitions', 'done', 3.0, 100],
      ['Overhead press technique practice with an empty bar and a slow controlled tempo', 'done', 4.0, 85],
      ['Deadlift form check with a coach, filming every set from the side and from behind', 'done', 5.0, 90],
      ['Bench press personal record attempt after a proper warm-up and a rest day before', 'done', 5.5, 90],
      ['Arm day: curls and cable extensions with a superset finisher and a short stretch', 'done', 3.5, 100],
      ['Leg day: squats, lunges and calf raises with a longer rest between the heavy sets', 'todo', 0, 100],
      ['Mobility and stretching after training focused on hips, shoulders and the lower back', 'todo', 0, 100]
    ]);
    addG('running', 'Running plan for the spring race', 'fitness', 500, 40, 'blue');
    addT('running', [
      ['Easy 5k run at conversational pace on flat ground, keeping the heart rate low', 'done', 4.0, 90],
      ['Steady 10k run along the river, holding an even pace and drinking water at halfway', 'done', 10.0, 115],
      ['Long weekend run of at least 15 km at an easy pace, with a gel after the first hour', 'todo', 0, 100]
    ]);
    addG('errands', 'Errands and paperwork this month', '', 900, 540, 'rose');
    addT('errands', [
      ['File the annual tax documents online after collecting all the receipts and invoices', 'done', 2.5, 100],
      ['Buy groceries for the whole week, including vegetables, oats, eggs and some snacks', 'done', 1.5, 100],
      ['Renew the international passport at the service center and book the appointment first', 'todo', 0, 100],
      ['Call the dentist to book a checkup and ask about the earliest free evening slots', 'todo', 0, 100]
    ]);

    // a couple of years of made-up sessions, so the minimap has something to show
    const frac = (x) => x - Math.floor(x);
    const ed = this.mEdit();
    const today = this.tzParts(Date.now(), cfg.home);
    const todayI = Math.round((Date.UTC(today.y, today.m, today.d) - Date.UTC(2024, 11, 30)) / 864e5);
    const SH = cfg.dayStart;
    for (let i = 2; i < todayI && pool.length; i++) {
      const w = Math.floor(i / 7), d = i % 7;
      const weekday = d <= 4;
      const away = (w >= 44 && w <= 47) || (w >= 82 && w <= 84);
      const warm = w < 14 ? 0.3 : 1;
      const r1 = frac(Math.sin(i * 12.9898 + 4.1) * 43758.5453);
      const r2 = frac(Math.sin(i * 78.233 + 1.7) * 12345.6789);
      const on = !away && r1 > (weekday ? 1 - 0.82 * warm : 1 - 0.4 * warm);
      const hrs = on ? Math.round((0.5 + r2 * (weekday ? 5.5 : 3.5)) * 10) / 10 : 0;
      if (hrs <= 0) continue;
      const total = Math.round(hrs * 60);
      const k = hrs < 1.5 ? 1 : hrs < 3 ? 2 : hrs < 5 ? 3 : 4;
      const ws = [];
      let sum = 0;
      for (let j = 0; j < k; j++) { const x = 0.5 + frac(Math.sin((i * 7 + j) * 17.17 + 3.3) * 9371.7); ws.push(x); sum += x; }
      let cur = 7 * 60 + Math.floor(frac(Math.sin(i * 5.5 + 2.2) * 5731.1) * 180);
      let left = total;
      const dt = new Date(Date.UTC(2024, 11, 30) + i * 864e5);
      for (let j = 0; j < k; j++) {
        const dur = j === k - 1 ? left : Math.max(10, Math.min(Math.round(total * ws[j] / sum), left - 10 * (k - 1 - j)));
        left -= dur;
        const p = pool[Math.floor(frac(Math.sin((i * 13 + j * 31) * 12.9898) * 43758.5453) * pool.length)];
        const s = this.tzMs(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), Math.floor(cur / 60), cur % 60, cfg.home);
        ed.add({ id: 'e' + i + '_' + j, t: p.id, s: s, e: s + dur * 60000, z: cfg.home });
        cur += dur + 10 + Math.floor(frac(Math.sin((i * 3 + j) * 4.7 + 1.1) * 8123.3) * 80);
      }
    }
    ed.ops().forEach((o) => ops.push(o));
    ops.push({ c: 'settings', id: 'main', data: Object.assign({}, this.getS().settings.main || {}, { seeded: true, home: cfg.home }) });
    return ops;
  }
  seed() { this.commit(this.sampleOps(), null); }

  // ---------- timer: one task at a time ----------
  startTimer(tid) {
    const S = this.getS();
    const ops = [];
    if (S.timer.now) this.stopOps(ops);
    ops.push({ c: 'timer', id: 'now', data: { t: tid, s: Date.now(), z: this.browserTz() } });
    this.commit(ops, null);
  }
  stopOps(ops) {
    const tm = this.getS().timer.now;
    if (!tm) return;
    const end = Date.now();
    if (end - tm.s >= 5000) {
      const ed = this.mEdit();
      ed.add({ id: this.uid('e'), t: tm.t, s: tm.s, e: end, z: tm.z || this.browserTz() });
      ed.ops().forEach((o) => ops.push(o));
    }
    ops.push({ c: 'timer', id: 'now', data: null });
  }
  stopTimer(finish) {
    const tm = this.getS().timer.now;
    if (!tm) return;
    const ops = [];
    this.stopOps(ops);
    this.commit(ops, 'Timer stopped');
    if (finish) this.editTask(tm.t, true);
  }

  // ---------- dialogs ----------
  openDlg(dlg, vals) {
    this.fillVals = vals || {};
    this.fillPending = true;
    const v0 = vals || {};
    const pv = v0['f-group'] !== undefined ? v0['f-group'] : v0['f-parent'] !== undefined ? v0['f-parent'] : '';
    const open = {};
    const G = this.getS().groups;
    let g = pv, n = 0;
    while (g && G[g] && n++ < 30) { g = G[g].parent; if (g) open[g] = true; }
    this.setState({ dlg: dlg, dlgErr: '', arm: false, pv: pv, pickOpen: open });
  }
  closeDlg() { this.setState({ dlg: null, dlgErr: '', arm: false }); }
  val(id) { const el = document.getElementById(id); return el ? el.value : ''; }
  chk(id) { const el = document.getElementById(id); return !!(el && el.checked); }
  fillFields() {
    if (!this.fillPending) return;
    this.fillPending = false;
    const v = this.fillVals || {};
    Object.keys(v).forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (typeof v[id] === 'boolean') el.checked = v[id]; else el.value = v[id];
    });
    const first = document.getElementById(this.fillFocus || 'f-name');
    this.fillFocus = null;
    if (first && first.focus) { try { first.focus(); } catch (e) {} }
  }
  syncFields() {
    // settings inputs always show the saved value (unless you are typing in that very field)
    const v = this.fieldVals || {};
    Object.keys(v).forEach((id) => {
      const el = document.getElementById(id);
      if (!el || document.activeElement === el) return;
      if (typeof v[id] === 'boolean') { if (el.checked !== v[id]) el.checked = v[id]; } else if (el.value !== String(v[id])) el.value = v[id];
    });
  }
  hasKids(gid) {
    const G = this.getS().groups;
    return Object.keys(G).some((k) => G[k].parent === gid);
  }
  hasTasks(gid) {
    const T = this.getS().tasks;
    return Object.keys(T).some((k) => T[k].group === gid);
  }
  newTask(gid) {
    this.openDlg({ k: 'task', id: null }, { 'f-name': '', 'f-group': gid || this.defaultGroup(), 'f-eff': '100', 'f-done': false });
  }
  defaultGroup() {
    const G = this.getS().groups;
    const ids = Object.keys(G).filter((k) => !this.hasKids(k));
    return ids.length ? ids[0] : '';
  }
  editTask(id, finish) {
    const t = this.getS().tasks[id];
    if (!t) return;
    this.fillFocus = finish ? 'f-eff' : 'f-name';
    this.openDlg({ k: 'task', id: id }, { 'f-name': t.name, 'f-group': t.group, 'f-eff': String(t.e === undefined ? 100 : t.e), 'f-done': finish ? true : !!t.done });
  }
  saveTask() {
    const S = this.getS();
    const dlg = this.state.dlg;
    const name = this.val('f-name').trim();
    if (!name) { this.setState({ dlgErr: 'Give the task a name.' }); return; }
    const g = this.state.pv || '';
    if (!S.groups[g] || this.hasKids(g)) { this.setState({ dlgErr: 'Pick a group that holds tasks. Create a group first if there is none.' }); return; }
    let e = parseFloat(this.val('f-eff'));
    if (!isFinite(e)) e = 100;
    e = Math.max(0, Math.min(999, Math.round(e * 10) / 10));
    const done = this.chk('f-done');
    const ops = [];
    if (done && S.timer.now && S.timer.now.t === (dlg && dlg.id)) this.stopOps(ops);
    const id = (dlg && dlg.id) || this.uid('t');
    const cur = (dlg && dlg.id && S.tasks[dlg.id]) || { order: Date.now() };
    ops.push({ c: 'tasks', id: id, data: Object.assign({}, cur, { name: name, group: g, e: e, done: done }) });
    if (!(dlg && dlg.id) || cur.group !== g) this.touchOps(g).forEach((o) => ops.push(o));
    this.commit(ops, dlg && dlg.id ? 'Task saved' : 'Task added');
    this.closeDlg();
  }
  deleteTask() {
    const dlg = this.state.dlg;
    if (!dlg || !dlg.id) return;
    if (!this.state.arm) { this.setState({ arm: true }); return; }
    const ops = [];
    const S = this.getS();
    if (S.timer.now && S.timer.now.t === dlg.id) ops.push({ c: 'timer', id: 'now', data: null });
    const ed = this.mEdit();
    ed.removeWhere((x) => x.t === dlg.id);
    ed.ops().forEach((o) => ops.push(o));
    ops.push({ c: 'tasks', id: dlg.id, data: null });
    this.commit(ops, 'Task deleted');
    this.setState({ dlg: null, arm: false, task: null, focus: this.state.focus && this.state.focus.id === dlg.id ? null : this.state.focus });
  }
  childPos(parent) {
    // where a new group goes: top-level groups below everything, children below their siblings
    if (!parent) return { x: 24, y: this.dims ? Math.max(24, this.dims.h - 40 + 24) : 24 };
    const b = (this.kidBottom && this.kidBottom[parent]) || 0;
    return { x: 0, y: b ? b + 20 : 0 };
  }
  newGroup(parent) {
    this.openDlg({ k: 'group', id: null }, { 'f-name': '', 'f-parent': parent || '' });
  }
  editGroup(id) {
    const g = this.getS().groups[id];
    if (!g) return;
    this.openDlg({ k: 'group', id: id }, { 'f-name': g.name, 'f-parent': g.parent || '' });
  }
  descendants(id) {
    const G = this.getS().groups;
    const out = [id];
    for (let i = 0; i < out.length && i < 2000; i++) Object.keys(G).forEach((k) => { if (G[k].parent === out[i] && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  saveGroup() {
    const S = this.getS();
    const dlg = this.state.dlg;
    const name = this.val('f-name').trim();
    if (!name) { this.setState({ dlgErr: 'Give the group a name.' }); return; }
    const parent = this.state.pv || '';
    if (parent && !S.groups[parent]) { this.setState({ dlgErr: 'That parent group no longer exists.' }); return; }
    if (parent && this.hasTasks(parent) && !(dlg.id && S.groups[dlg.id] && S.groups[dlg.id].parent === parent)) { this.setState({ dlgErr: 'A group that holds tasks cannot also hold groups. Pick another parent.' }); return; }
    if (dlg.id && parent && this.descendants(dlg.id).indexOf(parent) >= 0) { this.setState({ dlgErr: 'A group cannot be moved into itself.' }); return; }
    const id = dlg.id || this.uid('g');
    const cur = dlg.id ? S.groups[dlg.id] : null;
    const moved = !cur || (cur.parent || '') !== parent;
    const pos = moved ? this.childPos(parent) : { x: cur.x, y: cur.y };
    const data = Object.assign({ color: '', order: Date.now() }, cur || {}, { name: name, parent: parent, x: pos.x, y: pos.y, collapsed: false });
    this.commit([{ c: 'groups', id: id, data: data }], dlg.id ? 'Group saved' : 'Group added');
    this.closeDlg();
  }
  deleteGroup() {
    const dlg = this.state.dlg;
    if (!dlg || !dlg.id) return;
    if (!this.state.arm) { this.setState({ arm: true }); return; }
    const S = this.getS();
    const gids = this.descendants(dlg.id);
    const tids = Object.keys(S.tasks).filter((k) => gids.indexOf(S.tasks[k].group) >= 0);
    const ops = [];
    if (S.timer.now && tids.indexOf(S.timer.now.t) >= 0) ops.push({ c: 'timer', id: 'now', data: null });
    const ed = this.mEdit();
    ed.removeWhere((x) => tids.indexOf(x.t) >= 0);
    ed.ops().forEach((o) => ops.push(o));
    tids.forEach((k) => ops.push({ c: 'tasks', id: k, data: null }));
    gids.forEach((k) => ops.push({ c: 'groups', id: k, data: null }));
    this.commit(ops, 'Group deleted');
    const fo = this.state.focus;
    this.setState({ dlg: null, arm: false, group: null, task: null, focus: fo && (gids.indexOf(fo.id) >= 0 || tids.indexOf(fo.id) >= 0) ? null : fo });
  }
  patchGroup(id, patch, label) {
    const cur = this.getS().groups[id];
    if (!cur) return;
    this.commit([{ c: 'groups', id: id, data: Object.assign({}, cur, patch) }], label || null);
  }

  // ---------- entries ----------
  pad2(n) { return (n < 10 ? '0' : '') + n; }
  newEntry(dayIso) {
    const S = this.getS();
    const tz = this.browserTz();
    const ents = this.allEntries();
    const last = ents.length ? ents.reduce((a, b) => (b.s > a.s ? b : a)) : null;
    const t = (this.state.task && S.tasks[this.state.task] ? this.state.task : last && S.tasks[last.t] ? last.t : Object.keys(S.tasks)[0]) || '';
    if (!t) { this.showToast('Create a task first', true); return; }
    this.fillFocus = 'f-start';
    this.openDlg({ k: 'entry', id: null }, { 'f-task': t, 'f-date': dayIso, 'f-start': '09:00', 'f-end': '10:00', 'f-tz': tz });
  }
  editEntry(mk, id) {
    const m = this.getS().months[mk];
    const en = m && m.l.filter((x) => x.id === id)[0];
    if (!en) return;
    const a = this.tzParts(en.s, en.z), b = this.tzParts(en.e, en.z);
    const p2 = (n) => this.pad2(n);
    this.fillFocus = 'f-start';
    this.openDlg({ k: 'entry', id: id, mk: mk }, {
      'f-task': en.t, 'f-date': a.y + '-' + p2(a.m + 1) + '-' + p2(a.d), 'f-start': p2(a.h) + ':' + p2(a.mi), 'f-end': p2(b.h) + ':' + p2(b.mi), 'f-tz': en.z
    });
  }
  saveEntry() {
    const S = this.getS();
    const dlg = this.state.dlg;
    const t = this.val('f-task');
    if (!S.tasks[t]) { this.setState({ dlgErr: 'Pick a task.' }); return; }
    const ds = this.val('f-date').split('-'), a = this.val('f-start').split(':'), b = this.val('f-end').split(':');
    if (ds.length !== 3 || a.length < 2 || b.length < 2 || !this.val('f-start') || !this.val('f-end')) { this.setState({ dlgErr: 'Fill in the date, start and end.' }); return; }
    const tz = this.val('f-tz') || this.browserTz();
    const y = +ds[0], m = +ds[1] - 1, d = +ds[2];
    const s = this.tzMs(y, m, d, +a[0], +a[1], tz);
    let e = this.tzMs(y, m, d, +b[0], +b[1], tz);
    if (e <= s) e = this.tzMs(y, m, d + 1, +b[0], +b[1], tz);
    if (e - s > 72 * 3600 * 1000) { this.setState({ dlgErr: 'An entry can be at most three days long.' }); return; }
    const SH = this.cfg().dayStart;
    const i0 = this.dayOf(s, tz, SH).i;
    const rg = this.range(this.cfg());
    if (i0 < rg.first || i0 > rg.last) { this.setState({ dlgErr: 'This day is outside your timeline (' + rg.minIso + ' to ' + rg.maxIso + '). Widen it in Settings first.' }); return; }
    const ed = this.mEdit();
    let id = dlg.id;
    if (id) ed.remove(id); else id = this.uid('e');
    ed.add({ id: id, t: t, s: s, e: e, z: tz });
    this.commit(ed.ops(), dlg.id ? 'Entry saved' : 'Entry added');
    this.closeDlg();
    this.setState({ day: i0, per: 'day', task: null, group: null });
  }
  deleteEntry(id) {
    const ed = this.mEdit();
    ed.remove(id);
    this.commit(ed.ops(), 'Entry deleted');
    this.closeDlg();
  }

  // ---------- settings ----------
  setCfg(patch, label) {
    const cur = this.getS().settings.main || {};
    this.commit([{ c: 'settings', id: 'main', data: Object.assign({}, cur, patch) }], label || null);
  }
  eraseAll() {
    if (!this.state.eraseArm) { this.setState({ eraseArm: true }); return; }
    const S = this.getS();
    const ops = [];
    ['groups', 'tasks', 'months'].forEach((c) => { Object.keys(S[c]).forEach((k) => ops.push({ c: c, id: k, data: null })); });
    if (S.timer.now) ops.push({ c: 'timer', id: 'now', data: null });
    this.commit(ops, 'Erased all data');
    this.setState({ eraseArm: false, task: null, group: null, focus: null });
  }
  loadSample() {
    this.commit(this.sampleOps(), 'Sample data loaded');
  }

  // ---------- CSV ----------
  csvCell(v) {
    const s = String(v === undefined || v === null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  groupPath(gid) {
    const G = this.getS().groups;
    const out = [];
    let g = gid, n = 0;
    while (g && G[g] && n++ < 20) { out.unshift(G[g].name); g = G[g].parent; }
    return out.join(' / ');
  }
  async exportCsv() {
    const S = this.getS();
    const rows = [['Task', 'Group', 'Start (UTC)', 'End (UTC)', 'Time zone', 'Minutes', 'Efficiency %', 'Done']];
    this.allEntries().sort((a, b) => a.s - b.s).forEach((x) => {
      const t = S.tasks[x.t];
      if (!t) return;
      rows.push([t.name, this.groupPath(t.group), new Date(x.s).toISOString(), new Date(x.e).toISOString(), x.z, Math.round((x.e - x.s) / 600) / 100, t.e, t.done ? 'yes' : 'no']);
    });
    const csv = rows.map((r) => r.map((c) => this.csvCell(c)).join(',')).join('\r\n');
    let dl = null;
    try { dl = await claude.use('downloads'); } catch (e) { dl = null; }
    if (!dl) { this.showToast('Downloads are not available in this view', true); return; }
    try { await dl.save({ filename: 'timetree-entries.csv', data: csv }); } catch (e) { if (!e || e.code !== 'declined') this.showToast('Could not save the file', true); }
  }
  parseCsv(text) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell);
    if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }
  async importCsv(e) {
    const f = e && e.target && e.target.files && e.target.files[0];
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch (err) { this.showToast('Could not read that file', true); return; }
    try { e.target.value = ''; } catch (err) {}
    const rows = this.parseCsv(text.replace(/^﻿/, ''));
    if (rows.length < 2) { this.showToast('That file has no rows', true); return; }
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const col = (names) => { for (let i = 0; i < head.length; i++) if (names.some((n) => head[i].indexOf(n) === 0)) return i; return -1; };
    const cT = col(['task']), cG = col(['group']), cS = col(['start']), cE = col(['end']), cZ = col(['time zone', 'timezone', 'zone', 'tz']), cF = col(['efficiency']), cD = col(['done']);
    if (cT < 0 || cS < 0 || cE < 0) { this.showToast('Needs the columns Task, Start and End', true); return; }
    const S = this.getS();
    const cfg = this.cfg();
    const ops = [];
    const groups = Object.assign({}, S.groups), tasks = Object.assign({}, S.tasks);
    const newG = {}, newT = {};
    const ed = this.mEdit();
    const parseT = (v, tz) => {
      v = String(v || '').trim();
      if (!v) return NaN;
      if (/(Z|[+-]\d\d:?\d\d)$/.test(v)) return Date.parse(v.replace(' ', 'T'));
      const m = v.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/);
      return m ? this.tzMs(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], tz) : NaN;
    };
    const groupFor = (path) => {
      const names = (path || '').split(' / ').map((s) => s.trim()).filter(Boolean);
      if (!names.length) names.push('Imported');
      let parent = '';
      names.forEach((nm) => {
        let id = Object.keys(groups).filter((k) => groups[k].name === nm && (groups[k].parent || '') === parent)[0];
        if (!id) {
          id = this.uid('g');
          const pos = parent ? { x: 0, y: 0 } : this.childPos('');
          groups[id] = { name: nm, parent: parent, x: pos.x, y: pos.y + Object.keys(newG).filter((k) => !newG[k].parent).length * 300, color: '', order: Date.now() };
          newG[id] = groups[id];
        }
        parent = id;
      });
      return parent;
    };
    let ok = 0, bad = 0;
    for (let r = 1; r < rows.length; r++) {
      const x = rows[r];
      const name = (x[cT] || '').trim();
      const tz = (cZ >= 0 && x[cZ] ? x[cZ].trim() : '') || cfg.home;
      const s = parseT(x[cS], tz), en = parseT(x[cE], tz);
      if (!name || !isFinite(s) || !isFinite(en) || en <= s) { bad++; continue; }
      const gid = groupFor(cG >= 0 ? x[cG] : '');
      let tid = Object.keys(tasks).filter((k) => tasks[k].name === name && tasks[k].group === gid)[0];
      if (!tid) {
        const eff = cF >= 0 ? parseFloat(x[cF]) : NaN;
        tid = this.uid('t') + ok;
        tasks[tid] = { name: name, group: gid, done: cD >= 0 && /^(yes|true|1)$/i.test((x[cD] || '').trim()), e: isFinite(eff) ? eff : 100, order: Date.now() + r };
        newT[tid] = tasks[tid];
      }
      ed.add({ id: this.uid('e') + r, t: tid, s: s, e: en, z: tz });
      ok++;
    }
    Object.keys(newG).forEach((k) => ops.push({ c: 'groups', id: k, data: newG[k] }));
    Object.keys(newT).forEach((k) => ops.push({ c: 'tasks', id: k, data: newT[k] }));
    ed.ops().forEach((o) => ops.push(o));
    if (!ok) { this.showToast('No usable rows in that file', true); return; }
    this.commit(ops, 'Imported ' + ok + ' entries' + (bad ? ' (' + bad + ' skipped)' : ''));
  }

  // ---------- board: drag a group by its header, resize it by its right edge ----------
  // Pointer tracking runs on the window while a drag or resize is in progress, so a fast pointer that leaves the
  // header (or the thin resize edge) never drops the gesture.
  listen(move, up) {
    this.unlisten();
    this.winMove = move; this.winUp = up;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  unlisten() {
    if (this.winMove) window.removeEventListener('pointermove', this.winMove);
    if (this.winUp) { window.removeEventListener('pointerup', this.winUp); window.removeEventListener('pointercancel', this.winUp); }
    this.winMove = null; this.winUp = null;
  }
  // the board scrolls by itself while the pointer rests near one of its edges (also while dragging a group)
  edgeMove(e) {
    const r = this.vpRect();
    const Z = 44, MAX = 16;
    const f = (d) => (d < Z ? Math.pow((Z - Math.max(0, d)) / Z, 1.5) * MAX : 0);
    const x = e.clientX - r.left, y = e.clientY - r.top;
    this.edge = { sx: f(x) - f(r.width - x), sy: f(y) - f(r.height - y), cx: e.clientX, cy: e.clientY };
    if ((this.edge.sx || this.edge.sy) && !this.edgeRaf) {
      const step = () => {
        const ed = this.edge;
        if (!ed || (!ed.sx && !ed.sy) || (this.drag && this.drag.moved) || this.pinch || this.rs) { this.edgeRaf = null; return; }
        const v = this.getView();
        v.x += ed.sx; v.y += ed.sy;
        this.apply();
        if (this.gd && this.gd.moved) this.gMove({ pointerId: this.gd.pid, clientX: ed.cx, clientY: ed.cy });
        this.edgeRaf = requestAnimationFrame(step);
      };
      this.edgeRaf = requestAnimationFrame(step);
    }
  }
  edgeStop() {
    this.edge = null;
    if (this.edgeRaf) { cancelAnimationFrame(this.edgeRaf); this.edgeRaf = null; }
  }
  gDown(e, id) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.gd || this.rs) return;
    e.stopPropagation();
    const layer = document.getElementById('board-layer');
    if (!layer || !this.eff || !this.eff[id]) return;
    const v0 = this.getView();
    this.gd = { id: id, sx: e.clientX, sy: e.clientY, vx: v0.x, vy: v0.y, k: v0.k, moved: false, dx: 0, dy: 0, pid: e.pointerId, els: Array.prototype.slice.call(layer.querySelectorAll('[data-anc~="' + id + '"]')) };
    this.listen((ev) => this.gMove(ev), (ev) => this.gUp(ev));
  }
  gMove(e) {
    const g = this.gd;
    if (!g || g.pid !== e.pointerId) return;
    const v = this.getView();
    const dx = (e.clientX - g.sx - (v.x - g.vx)) / g.k, dy = (e.clientY - g.sy - (v.y - g.vy)) / g.k;
    if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 5) g.moved = true;
    if (!g.moved) return;
    if (e.cancelable) e.preventDefault();
    // a box never goes past the left or top edge of the space it lives in
    const ef = this.eff[g.id];
    g.dx = Math.max(-ef.x, dx); g.dy = Math.max(-ef.y, dy);
    g.els.forEach((el) => { el.style.translate = g.dx + 'px ' + g.dy + 'px'; el.style.zIndex = '20'; });
  }
  gUp(e) {
    const g = this.gd;
    if (!g || g.pid !== e.pointerId) return;
    this.gd = null;
    this.unlisten();
    g.els.forEach((el) => { el.style.translate = ''; el.style.zIndex = ''; });
    if (!g.moved) return;
    this.swallow = true;
    setTimeout(() => { this.swallow = false; }, 80);
    const cur = this.getS().groups[g.id];
    if (!cur) return;
    const pk = cur.parent && this.rects[cur.parent] ? cur.parent : '';
    const items = (this.rects[pk] || []).map((o) => Object.assign({}, o));
    const me = items.filter((o) => o.id === g.id)[0];
    if (!me) return;
    const snap = (v) => Math.max(0, Math.round(v / 10) * 10);
    me.x = snap(me.x + g.dx); me.y = snap(me.y + g.dy);
    // the group you dropped stays where you put it unless it lands on another one; then it slides aside
    this.resolveList(items, null, g.id);
    this.applyLayout(items, 'Group moved', g.id);
  }
  rDown(e, id, leaf) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.gd || this.rs) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    const box = document.getElementById('gb-' + id);
    const ef = this.eff && this.eff[id];
    if (!box || !ef) return;
    this.rs = { id: id, leaf: leaf, sx: e.clientX, w: ef.w, h: ef.h, minW: ef.minW || 240, n: ef.n || 0, k: this.getView().k, pid: e.pointerId, box: box, moved: false };
    this.listen((ev) => this.rMove(ev), (ev) => this.rUp(ev));
  }
  rMove(e) {
    const r = this.rs;
    if (!r || r.pid !== e.pointerId) return;
    if (e.cancelable) e.preventDefault();
    r.moved = true;
    let w = r.w + (e.clientX - r.sx) / r.k;
    if (r.leaf) {
      const cols = Math.max(1, Math.min(Math.max(1, r.n), Math.round((w - 20 + 6) / 226)));
      const rows = Math.ceil(Math.max(1, r.n) / cols);
      r.cols = cols;
      r.nw = 20 + cols * 220 + (cols - 1) * 6;
      r.nh = 72 + rows * 55 + (rows - 1) * 6 + 10;
      r.box.style.height = r.nh + 'px';
    } else {
      // a group holding groups can be made wider, or narrower down to what its groups need
      r.nw = Math.max(r.minW, Math.round(w / 10) * 10);
      r.nh = r.h;
    }
    r.box.style.width = r.nw + 'px';
  }
  rUp(e) {
    const r = this.rs;
    if (!r || r.pid !== e.pointerId) return;
    this.rs = null;
    this.unlisten();
    // back to the drawn size; the redraw after saving applies the new one
    r.box.style.width = r.w + 'px'; r.box.style.height = r.h + 'px';
    if (!r.moved || r.nw === undefined) return;
    this.swallow = true;
    setTimeout(() => { this.swallow = false; }, 80);
    const cur = this.getS().groups[r.id];
    if (!cur) return;
    const pk = cur.parent && this.rects[cur.parent] ? cur.parent : '';
    const items = (this.rects[pk] || []).map((o) => Object.assign({}, o));
    const me = items.filter((o) => o.id === r.id)[0];
    if (!me) return;
    me.w = r.nw; me.h = r.nh;
    if (r.leaf) me.cols = r.cols;
    else me.dw = r.nw <= r.minW ? 0 : r.nw;
    // the group you resized keeps its place; whatever it now covers slides aside
    this.resolveList(items, r.id, null);
    this.applyLayout(items, 'Group resized', r.id);
  }
  // Pushes overlapping boxes apart. Boxes are placed one by one: the one being handled first, then the most
  // recently moved or resized, then top to bottom. A box that hits one already placed slides sideways, always in
  // the same direction (the nearer side at the first hit), until it is clear.
  resolveList(items, firstId, lastId) {
    const M = 14, G = 20;
    const rank = (a) => (a.id === firstId ? 2 : a.id === lastId ? 0 : 1);
    const order = items.slice().sort((a, b) => (rank(b) - rank(a)) || ((b.t || 0) - (a.t || 0)) || (a.y - b.y) || (a.x - b.x));
    const placed = [];
    order.forEach((it) => {
      let dir = 0;
      for (let n = 0; n < 200; n++) {
        const hit = placed.filter((o) => it.x < o.x + o.w + M && o.x < it.x + it.w + M && it.y < o.y + o.h + M && o.y < it.y + it.h + M)[0];
        if (!hit) break;
        const right = hit.x + hit.w + G, left = hit.x - it.w - G;
        if (!dir) dir = left >= 0 && it.x - left < right - it.x ? -1 : 1;
        if (dir < 0 && left < 0) dir = 1;
        it.x = dir < 0 ? left : right;
      }
      placed.push(it);
    });
  }
  // Saves positions so what is stored is what is drawn. The group just handled (and the groups around it) are
  // stamped as most recent, so from now on they keep their place and others make room.
  applyLayout(items, label, touchId) {
    const S = this.getS();
    const now = Date.now();
    const patches = {};
    const add = (id, p) => { patches[id] = Object.assign(patches[id] || {}, p); };
    items.forEach((it) => {
      const cur = S.groups[it.id];
      if (!cur) return;
      if (cur.x !== it.x) add(it.id, { x: it.x });
      if (cur.y !== it.y) add(it.id, { y: it.y });
      if (it.cols !== undefined) add(it.id, { cols: it.cols });
      if (it.dw !== undefined) add(it.id, { dw: it.dw });
    });
    let g = touchId, n = 0;
    while (g && S.groups[g] && n++ < 30) { add(g, { t: now }); g = S.groups[g].parent; }
    const ops = Object.keys(patches).filter((id) => S.groups[id]).map((id) => ({ c: 'groups', id: id, data: Object.assign({}, S.groups[id], patches[id]) }));
    if (ops.length) this.commit(ops, label);
  }
  touchOps(gid) {
    // a group that grows (new task, expanded) keeps its place, and so do the groups around it
    const S = this.getS();
    const ops = [];
    const now = Date.now();
    let g = gid, n = 0;
    while (g && S.groups[g] && n++ < 30) { ops.push({ c: 'groups', id: g, data: Object.assign({}, S.groups[g], { t: now }) }); g = S.groups[g].parent; }
    return ops;
  }

  // ---------- live clock of the running timer (no full redraw each second) ----------
  hms(sec) {
    sec = Math.max(0, Math.floor(sec));
    const p = (n) => (n < 10 ? '0' : '') + n;
    return p(Math.floor(sec / 3600)) + ':' + p(Math.floor(sec / 60) % 60) + ':' + p(sec % 60);
  }
  tick() {
    const tm = this.getS().timer.now;
    this.ticks = (this.ticks || 0) + 1;
    if (tm) {
      const el = (Date.now() - tm.s) / 1000;
      const nodes = document.querySelectorAll('[data-live]');
      for (let i = 0; i < nodes.length; i++) {
        const b = nodes[i].getAttribute('data-live');
        if (b === '' || b === null) continue;
        const txt = this.hms(parseFloat(b) + el) + (/\s\u00b7$/.test(nodes[i].textContent) ? ' \u00b7' : '');
        if (nodes[i].textContent !== txt) nodes[i].textContent = txt;
      }
    }
    if (this.ticks % 60 === 0 && this.ready) this.refresh();
  }

  renderVals() {
    const st = this.state || {};
    const S = this.getS();
    const tab = st.tab || 'todo';
    const cfg = this.cfg();
    const SH = cfg.dayStart || 0;
    const homeTz = cfg.home;
    const timer = S.timer.now || null;
    const nowMs = Date.now();
    const q = (st.q || '').trim().toLowerCase();
    const qm = (a, b) => !q || (a + ' ' + (b || '')).toLowerCase().indexOf(q) >= 0;

    // ---------- board geometry ----------
    const TW = 220, TH = 55, GAP = 6, PAD = 10, HEAD = 72, PER_COL = 8, MINW = 240;

    const two = (n) => (n < 10 ? '0' : '') + n;
    // every duration is shown as HH:MM (hours can pass 99); a running task shows :SS too
    const hmm = (hrs) => { const m = Math.round(hrs * 60); return two(Math.floor(m / 60)) + ':' + two(m % 60); };
    const fmt = hmm;
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    // last-active timestamp as HH:MM DD.MM.YY, e.g. 16:20 14.10.25
    const fmtTs = (ts) => ts
      ? two(ts[3]) + ':' + two(ts[4]) + ' ' + two(ts[2]) + '.' + two(ts[1]) + '.' + String(ts[0]).slice(2)
      : '—';

    // ---------- the groups and tasks, built from the database ----------
    const GR = S.groups, TKS = S.tasks;
    const kidsOf = {}, tasksIn = {};
    Object.keys(GR).forEach((id) => {
      const p = GR[id].parent && GR[GR[id].parent] ? GR[id].parent : '';
      (kidsOf[p] = kidsOf[p] || []).push(id);
    });
    Object.keys(TKS).forEach((id) => { const g = TKS[id].group; if (GR[g]) (tasksIn[g] = tasksIn[g] || []).push(id); });
    const ordBy = (M) => (a, b) => ((M[a].order || 0) - (M[b].order || 0)) || (String(M[a].name) < String(M[b].name) ? -1 : 1);
    const ordG = ordBy(GR), ordT = ordBy(TKS);
    const mkNode = (id, depth) => {
      const r = GR[id];
      const kids = depth < 12 ? (kidsOf[id] || []) : [];
      if (kids.length) {
        const node = {
          id: id, name: r.name, leaf: false, collapsed: false, dw: r.dw || 0, raw: r,
          kids: kids.slice().sort(ordG).map((k) => ({ x: GR[k].x || 0, y: GR[k].y || 0, g: mkNode(k, depth + 1) }))
        };
        node.done = node.kids.every((k) => k.g.done);
        return node;
      }
      const ts = (tasksIn[id] || []).slice().sort(ordT).map((tid) => {
        const t = TKS[tid];
        return { id: tid, name: t.name, s: timer && timer.t === tid ? 'run' : t.done ? 'done' : 'todo', t: 0, ef: 0, e: t.e === undefined ? 100 : t.e, ts: null, raw: t, gid: id };
      });
      return { id: id, name: r.name, leaf: true, collapsed: false, cols: r.cols || 0, tasks: ts, raw: r, done: ts.length > 0 && ts.every((t) => t.s === 'done') };
    };
    const tops = (kidsOf[''] || []).slice().sort(ordG).map((id) => ({ x: GR[id].x || 0, y: GR[id].y || 0, g: mkNode(id, 0) }));

    // pass 1: sizes, bottom-up. A leaf is sized by its task columns; a parent stretches to fit its kids.
    const colsOf = (g) => { const n = g.tasks.length; return Math.max(1, g.cols ? Math.min(g.cols, Math.max(1, n)) : Math.ceil(n / PER_COL)); };
    const rowsOf = (g) => { const n = g.tasks.length; if (!n) return 1; return g.cols ? Math.ceil(n / colsOf(g)) : Math.min(n, PER_COL); };
    this.kidBottom = {};
    this.eff = {};
    this.rects = {};
    this.layoutFix = null;
    const resolve = (pk, items) => {
      this.resolveList(items, null, null);
      // a box that had to make room is saved where it is drawn, so nothing jumps later
      items.forEach((o) => {
        const r = GR[o.id];
        if (r && ((r.x || 0) !== o.x || (r.y || 0) !== o.y)) { this.layoutFix = this.layoutFix || {}; this.layoutFix[o.id] = { x: o.x, y: o.y }; }
      });
      this.rects[pk] = items;
      items.forEach((o) => { this.eff[o.id] = o; });
    };
    const size = (g) => {
      if (g.leaf) {
        const cols = colsOf(g), rows = rowsOf(g);
        // exactly as wide as its task columns, no empty space on the right
        g.w = 2 * PAD + cols * TW + (cols - 1) * GAP;
        g.minW = g.w;
        g.h = HEAD + rows * TH + (rows - 1) * GAP + PAD;
      } else {
        let r = 0, b = 0;
        g.kids.forEach((k) => { size(k.g); });
        const items = g.kids.map((k) => ({ id: k.g.id, x: k.x, y: k.y, w: k.g.w, h: k.g.h, minW: k.g.minW, t: k.g.raw.t || 0, n: k.g.leaf ? k.g.tasks.length : 0, leaf: k.g.leaf }));
        resolve(g.id, items);
        g.kids.forEach((k, j) => {
          k.x = items[j].x; k.y = items[j].y;
          r = Math.max(r, k.x + k.g.w);
          b = Math.max(b, k.y + k.g.h);
        });
        this.kidBottom[g.id] = b;
        g.minW = Math.max(2 * PAD + r, MINW);
        g.w = Math.max(g.minW, g.dw || 0);
        g.h = HEAD + b + PAD;
      }
    };
    // effective hours = tracked hours x efficiency, so 120% counts for more than it tracked
    const hoursOf = (g) => {
      if (g.leaf) return g.tasks.reduce((s, t) => s + t.ef, 0);
      return g.kids.reduce((s, k) => s + hoursOf(k.g), 0);
    };
    const trackedOf = (g) => {
      if (g.leaf) return g.tasks.reduce((s, t) => s + t.t, 0);
      return g.kids.reduce((s, k) => s + trackedOf(k.g), 0);
    };
    const hitOf = (g) => (g.leaf ? g.tasks.some((t) => qm(t.name, g.name)) || qm(g.name, '') : g.kids.some((k) => hitOf(k.g)) || qm(g.name, ''));

    const hexRgb = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const mix = (a, b, t) => {
      const x = hexRgb(a), y = hexRgb(b);
      return '#' + [0, 1, 2].map((i) => {
        const v = Math.round(x[i] + (y[i] - x[i]) * t);
        return (v < 16 ? '0' : '') + v.toString(16);
      }).join('');
    };
    // Every group has one of these colours, set on it or inherited from its nearest coloured parent.
    // f = finished tasks, hot = the shade used above 100% efficiency. All other shades derive from them.
    const BASE_BG = '#0D0A14';
    const HUES = {
      purple: { f: '#5B34B8', hot: '#B83FC6' },
      teal: { f: '#1B6F6D', hot: '#2E9B4A' },
      blue: { f: '#3B4FC8', hot: '#1E88C0' },
      orange: { f: '#A8501C', hot: '#C98A12' },
      rose: { f: '#B03466', hot: '#D1503A' },
      green: { f: '#25703A', hot: '#7BA82A' }
    };
    // A colour picked from the grid is any hex colour. Its hue and saturation are kept, but its lightness is
    // pulled into the range the cards can use (white text must stay readable), keeping light picks lighter than dark ones.
    const hexHsl = (hex) => {
      const q = hexRgb(hex).map((v) => v / 255);
      const mx = Math.max(q[0], q[1], q[2]), mn = Math.min(q[0], q[1], q[2]), l = (mx + mn) / 2;
      const d = mx - mn;
      let h = 0, sat = 0;
      if (d > 0) {
        sat = d / (1 - Math.abs(2 * l - 1));
        h = mx === q[0] ? ((q[1] - q[2]) / d + 6) % 6 : mx === q[1] ? (q[2] - q[0]) / d + 2 : (q[0] - q[1]) / d + 4;
        h *= 60;
      }
      return [h, sat, l];
    };
    const hslHex = (h, sat, l) => {
      const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
      const r = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return '#' + r.map((v) => { const n = Math.round((v + m) * 255); return (n < 16 ? '0' : '') + n.toString(16); }).join('');
    };
    const lumHex = (hex) => {
      const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const q = hexRgb(hex);
      return 0.2126 * lin(q[0]) + 0.7152 * lin(q[1]) + 0.0722 * lin(q[2]);
    };
    const withLum = (h, sat, target) => {
      let lo = 0, hi = 1;
      for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; if (lumHex(hslHex(h, sat, mid)) < target) lo = mid; else hi = mid; }
      return hslHex(h, sat, (lo + hi) / 2);
    };
    const customHue = (hex) => {
      const t = hexHsl(hex);
      const sat = Math.min(0.75, Math.max(0.4, t[1] * 0.9));
      const y = 0.02 + 0.1 * t[2];
      return { f: withLum(t[0], sat, y), hot: withLum((t[0] + 45) % 360, Math.max(0.6, sat), y + 0.07) };
    };
    const palCache = {};
    const palOf = (key) => {
      if (palCache[key]) return palCache[key];
      const h = HUES[key] || (typeof key === 'string' && key.charAt(0) === '#' ? customHue(key) : HUES.purple);
      const f = h.f;
      const p = {
        f: f,
        hot: h.hot,
        fd: mix(f, BASE_BG, 0.5),
        hotD: mix(h.hot, BASE_BG, 0.5),
        cardBg: mix(f, BASE_BG, 0.82),
        doneBorder: mix(f, '#FFFFFF', 0.25),
        todoBorder: mix(mix(f, BASE_BG, 0.5), '#FFFFFF', 0.22),
        metaDone: mix(f, '#FFFFFF', 0.85),
        metaTodo: mix(f, '#FFFFFF', 0.65),
        box: [0, 1, 2, 3].map((d) => mix(BASE_BG, f, 0.10 + 0.025 * d)),
        boxBorder: [0, 1, 2, 3].map((d) => mix(BASE_BG, mix(f, '#FFFFFF', 0.4), 0.7 + 0.1 * d)),
        doneBox: mix(BASE_BG, f, 0.5),
        doneBoxBorder: mix(f, '#FFFFFF', 0.5),
        hours: mix(f, '#FFFFFF', 0.5),
        hoursDone: mix(f, '#FFFFFF', 0.8),
        plus: mix(f, '#FFFFFF', 0.6),
        dot: typeof key === 'string' && key.charAt(0) === '#' ? key : mix(f, '#FFFFFF', 0.3)
      };
      palCache[key] = p;
      return p;
    };
    // Efficiency fill. Up to 100% the fill covers that share of the card. Above 100% the whole card is filled and
    // the share beyond the 100% mark (capped at 150% visually) turns into a bright, striped band with a white
    // divider at the 100% mark, and the card gets a glowing outline, so it cannot be missed.
    const fillOf = (e, done, pal) => {
      const c = done
        ? { f: pal.f, a: mix(pal.f, pal.hot, 0.25), b: pal.hot }
        : { f: pal.fd, a: mix(pal.fd, pal.hotD, 0.25), b: pal.hotD };
      if (e <= 100) return { baseW: e + '%', overW: '0%', overBg: 'transparent', overEdge: 'none', fill: c.f, glow: 'none' };
      const cap = Math.min(e, 150);
      const base = 100 / cap * 100;
      const t = Math.min(1, (e - 100) / 20);
      if (!cfg.fxOver) {
        return { baseW: base.toFixed(2) + '%', overW: (100 - base).toFixed(2) + '%', overBg: 'linear-gradient(90deg, ' + c.f + ' 0%, ' + mix(c.a, c.b, t) + ' 100%)', overEdge: 'none', fill: c.f, glow: 'none' };
      }
      const bright = mix(done ? pal.hot : mix(pal.hotD, pal.hot, 0.75), '#FFFFFF', 0.14);
      const mid = mix(c.f, bright, 0.5);
      return {
        baseW: base.toFixed(2) + '%',
        overW: (100 - base).toFixed(2) + '%',
        overBg: 'linear-gradient(90deg, ' + c.f + ' 0%, ' + mid + ' 35%, ' + bright + ' 100%)',
        overEdge: 'none',
        fill: c.f,
        glow: '0 0 0 1px ' + bright + '88, 0 0 12px ' + bright + '66'
      };
    };
    const effTxt = (e) => (e > 100 && cfg.fxOver ? '▲ ' : '') + e + '%';

    // Group colours. A group with its own colour uses it; a group without one takes the colour of
    // its nearest parent that has one (not the topmost). Tasks always use their group's colour.
    const ownColor = (g) => g.raw.color || '';
    const pickers = [], swatches = [];
    const PICK_GRID = [
      ['#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc'],
      ['#dd7e6b', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#a2c4c9', '#a4c2f4', '#9fc5e8', '#b4a7d6', '#d5a6bd'],
      ['#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0'],
      ['#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#3d85c6', '#674ea7', '#a64d79'],
      ['#85200c', '#990000', '#b45f06', '#bf9000', '#38761d', '#134f5c', '#1155cc', '#0b5394', '#351c75', '#741b47'],
      ['#5b0f00', '#660000', '#783f04', '#7f6000', '#274e13', '#0c343d', '#1c4587', '#073763', '#20124d', '#4c1130']
    ];
    const frac = (x) => x - Math.floor(x);
    const shift = (dt, n) => { const x = new Date(dt); x.setDate(dt.getDate() + n); return x; };
    const seasonKey = (dt) => {
      const m = dt.getMonth();
      return (m === 11 ? dt.getFullYear() + 1 : dt.getFullYear()) * 4 + Math.floor(((m + 1) % 12) / 3);
    };
    const monthKey = (dt) => dt.getFullYear() * 12 + dt.getMonth();
    const boundary = (a, b) => {
      if (a.getFullYear() !== b.getFullYear()) return 3;
      if (seasonKey(a) !== seasonKey(b)) return 2;
      if (monthKey(a) !== monthKey(b)) return 1;
      return 0;
    };
    const line = (lvl) => lvl === 1 ? [1, '#FFFFFF'] : lvl === 2 ? [2, '#FFFFFF'] : [2, '#FF4D4F'];

    // ---------- day map: the timeline range from Settings, in two bands that each hold whole months ----------
    const RG = this.range(cfg);
    const rangeStart = RG.a;
    const rangeEnd = RG.b;
    const start = new Date(2024, 11, 30); // day 0 of every day index: a Monday, so weeks always start on Monday
    const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const monOn = (d) => addD(d, -((d.getDay() + 6) % 7));
    // 1-3 calendar years: one row. Longer: the first row holds exactly three calendar years, the second row the rest.
    const split = rangeEnd.getFullYear() - rangeStart.getFullYear() + 1 > 3 ? new Date(rangeStart.getFullYear() + 3, 0, 1) : null;
    const BF = [rangeStart, split || addD(rangeEnd, 1)];
    const BT = [split ? addD(split, -1) : rangeEnd, rangeEnd];
    const BS = [monOn(BF[0]), monOn(BF[1])];
    const weeksOf = (k) => (BT[k] < BF[k] ? 0 : Math.ceil((Math.round((BT[k].getTime() - BS[k].getTime()) / 86400000) + 1) / 7));
    const COLS = Math.max(105, weeksOf(0), weeksOf(1));
    this.cols = COLS;
    const dowShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthsFull = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const todayIdx = this.dayOf(nowMs, homeTz, SH).i;
    // special days (settings.marks: [{d: 'YYYY-MM-DD', label}]), outlined in gold on the minimap
    const isoIdx = (iso) => { const q = String(iso || '').split('-'); return q.length === 3 ? Math.round((Date.UTC(+q[0], +q[1] - 1, +q[2]) - Date.UTC(2024, 11, 30)) / 864e5) : null; };
    const marks = {};
    (Array.isArray(cfg.marks) ? cfg.marks : []).forEach((m) => { const n = isoIdx(m.d); if (n !== null) marks[n] = m.label || 'Special day'; });
    const startIdx = (() => { const l = (Array.isArray(cfg.marks) ? cfg.marks : []).map((m) => isoIdx(m.d)).filter((n) => n !== null).sort((a, b) => a - b); return l.length ? l[0] : null; })();
    const today = new Date(2024, 11, 30 + todayIdx);
    const firstIdx = Math.round((rangeStart.getTime() - start.getTime()) / 86400000);
    const lastIdx = Math.round((rangeEnd.getTime() - start.getTime()) / 86400000);
    const hm = (m) => { m = Math.round(m); return two(Math.floor(m / 60)) + ':' + two(m % 60); };
    const fmtDur = hm;
    // wall-clock text of a minute position inside a day (days can start later than midnight)
    const clk = (m) => { let v = Math.round(m) + SH * 60; if (SH > 0) v %= 1440; return hm(v); };

    // ---------- tasks and groups with their colours ----------
    const taskMeta = {}, groupMeta = {}, todoRaw = [];
    const collect = (g, inherited) => {
      const key = ownColor(g) || inherited;
      let ids = [];
      if (g.leaf) {
        g.tasks.forEach((t) => {
          taskMeta[t.id] = { id: t.id, name: t.name, e: t.e, key: key, color: palOf(key).f, group: g.name, gid: g.id, s: t.s, task: t };
          ids.push(t.id);
          if (t.s !== 'done') todoRaw.push({ id: t.id, name: t.name, group: g.name, task: t, key: key });
        });
      } else {
        g.kids.forEach((k) => { ids = ids.concat(collect(k.g, key)); });
      }
      groupMeta[g.id] = { id: g.id, name: g.name, key: key, names: ids };
      return ids;
    };
    tops.forEach((k) => collect(k.g, 'purple'));

    // ---------- every entry, grouped by day ----------
    // A task's total is the sum of its entries and its "last active" is the end of its latest one, so the
    // cards, the lists and the history always agree.
    let outside = 0;
    const dayRaw = {}, entriesOf = {}, spent = {}, baseSec = {}, lastMs = {};
    const addRaw = (en, mkey, run, canEdit) => {
      const tm = taskMeta[en.t];
      if (!tm) return;
      const z = en.z || homeTz;
      const inf = this.dayOf(en.s, z, SH);
      if (inf.i < firstIdx || inf.i > lastIdx) { if (!run && canEdit) outside++; return; }
      (dayRaw[inf.i] = dayRaw[inf.i] || []).push({ id: en.t, start: inf.pos, dur: (en.e - en.s) / 60000, e: tm.e, color: tm.color, run: run, eid: en.id, mk: mkey, z: z, s: en.s, en: en.e, canEdit: canEdit, i: inf.i });
    };
    Object.keys(S.months).forEach((mkey) => {
      ((S.months[mkey] && S.months[mkey].l) || []).forEach((en) => { addRaw(en, mkey, false, true); });
    });
    if (timer && taskMeta[timer.t]) {
      const pieces = this.splitEntry({ id: 'timer', t: timer.t, s: timer.s, e: Math.max(nowMs, timer.s + 1000), z: timer.z || homeTz }, SH);
      pieces.forEach((p, j) => { addRaw(p, '', j === pieces.length - 1, false); });
    }
    Object.keys(dayRaw).forEach((k) => {
      const i = +k;
      dayRaw[i].sort((a, b) => a.start - b.start);
      dayRaw[i].forEach((x) => {
        spent[x.id] = (spent[x.id] || 0) + x.dur;
        if (!x.run) baseSec[x.id] = (baseSec[x.id] || 0) + x.dur * 60;
        (entriesOf[x.id] = entriesOf[x.id] || []).push(x);
        if (!(lastMs[x.id] >= x.en)) lastMs[x.id] = x.en;
      });
    });
    // Time added to a task without a place on the timeline (task.off: [{m, em, note}], minutes and effective
    // minutes) counts in the task's totals and its groups', but never on the minimap or in a day.
    const offOf = (id) => {
      const l = (TKS[id] && Array.isArray(TKS[id].off)) ? TKS[id].off : [];
      return { m: l.reduce((a, x) => a + (+x.m || 0), 0), em: l.reduce((a, x) => a + (+x.em || 0), 0), list: l };
    };
    Object.keys(taskMeta).forEach((id) => {
      const tk = taskMeta[id].task;
      const off = offOf(id);
      tk.offMin = off.m;
      tk.t = ((spent[id] || 0) + off.m) / 60;
      tk.ef = ((spent[id] || 0) * tk.e / 100 + off.em) / 60;
      if (lastMs[id]) {
        const p = this.tzParts(lastMs[id], homeTz);
        tk.ts = [p.y, p.m + 1, p.d, p.h, p.mi];
      }
    });
    const totMin = (id) => taskMeta[id].task.t * 60;
    const runSec = timer ? ':' + two(Math.floor(((nowMs - timer.s) / 1000) % 60)) : '';
    const runDur = (x) => hm(x.dur) + runSec;
    const noteOf = (x) => {
      if (!x.z || x.z === homeTz) return '';
      if (this.tzOff(x.s, x.z) === this.tzOff(x.s, homeTz)) return '';
      return this.tzCity(x.z) + ' · ' + this.offLabel(x.s, x.z);
    };
    const hhmm = (p) => two(p.h) + ':' + two(p.mi);
    const rangeOf = (x) => {
      const a = this.tzParts(x.s, x.z), b = this.tzParts(x.en, x.z);
      const endS = b.h === 0 && b.mi === 0 && SH === 0 && x.en > x.s ? '24:00' : hhmm(b);
      return hhmm(a) + '–' + endS;
    };

    const dayIdx = Math.max(firstIdx, Math.min(lastIdx, st.day === undefined ? todayIdx : st.day));
    const taskSel = st.task && taskMeta[st.task] ? st.task : null;
    const grpSel = !taskSel && st.group && groupMeta[st.group] ? st.group : null;
    const per = st.per || 'day';
    const inDayView = tab === 'days' && !taskSel && !grpSel && per === 'day';

    // Focus: the minimap and the Entries tab show one task or group alone, in its colour, with every threshold halved.
    let focusNames = null, focusKey = null, focusLabel = '';
    const fo = st.focus;
    if (fo && fo.kind === 'task' && taskMeta[fo.id]) { focusNames = new Set([fo.id]); focusKey = taskMeta[fo.id].key; focusLabel = taskMeta[fo.id].name; }
    else if (fo && fo.kind === 'group' && groupMeta[fo.id]) { focusNames = new Set(groupMeta[fo.id].names); focusKey = groupMeta[fo.id].key; focusLabel = groupMeta[fo.id].name; }
    const fpal = focusKey ? palOf(focusKey) : null;
    // Minimap colour: the thresholds sorted by hours; a value between two of them gets a colour mixed linearly between
    // theirs. A threshold can be a gradient (two colours and a direction); mixing then runs on both ends and the angle.
    const stopList = this.stopsOf(cfg).sort((a, b) => a.v - b.v);
    const paintOf = (x) => (x.g ? { a: x.a, b: x.b, d: x.d, g: true } : { a: x.c, b: x.c, d: null, g: false });
    const lerpDeg = (x, y, t) => { const dd = ((y - x) % 360 + 540) % 360 - 180; return Math.round(x + dd * t); };
    const cssOf = (q) => (q.g ? 'linear-gradient(' + q.d + 'deg, ' + q.a + ', ' + q.b + ')' : q.a);
    const colorAt = (x, list) => {
      if (!list.length) return '#000000';
      if (x <= list[0].v) return cssOf(paintOf(list[0]));
      const last = list[list.length - 1];
      if (x >= last.v) return cssOf(paintOf(last));
      let i = 0;
      while (i < list.length - 2 && x >= list[i + 1].v) i++;
      const p = paintOf(list[i]), r = paintOf(list[i + 1]);
      const span = list[i + 1].v - list[i].v;
      const t = span > 0 ? (x - list[i].v) / span : 1;
      const A = mix(p.a, r.a, t), B = mix(p.b, r.b, t);
      if (!p.g && !r.g) return A;
      const d = p.g && r.g ? lerpDeg(p.d, r.d, t) : p.g ? p.d : r.d;
      return 'linear-gradient(' + d + 'deg, ' + A + ', ' + B + ')';
    };
    const ramp = focusKey
      ? ['#000000', mix('#000000', fpal.f, 0.45), mix('#000000', fpal.f, 0.8), mix(fpal.f, '#FFFFFF', 0.2), mix(fpal.f, '#FFFFFF', 0.55)]
      : ['#000000', '#2B1A55', '#4A2D91', '#7B4BE0', '#B79CFF'];
    // one task or group alone: the same thresholds at half the hours, in that group's colours
    const rampAt = (t) => { const k = Math.min(3, Math.floor(t * 4)); return mix(ramp[k], ramp[k + 1], t * 4 - k); };
    const focusStops = stopList.map((x, i) => ({ v: x.v * 0.5, c: rampAt(stopList.length > 1 ? i / (stopList.length - 1) : 1), g: false }));
    const mapStops = focusNames ? focusStops : stopList;
    const mine = (raw) => (focusNames ? raw.filter((x) => focusNames.has(x.id)) : raw);
    // the search box narrows the Entries tab lists
    const seen = (raw) => (q ? raw.filter((x) => qm(taskMeta[x.id].name, taskMeta[x.id].group)) : raw);

    // card look of a task (the same one the to do list uses; finished tasks are brighter)
    const cardFx = (tm, running) => {
      const pal = palOf(tm.key);
      const done = tm.s === 'done';
      const f = fillOf(tm.e, done, pal);
      const meta = done ? pal.metaDone : pal.metaTodo;
      return {
        baseW: f.baseW, overW: f.overW, overBg: f.overBg, overEdge: f.overEdge, fill: f.fill, glow: f.glow,
        bg: done ? pal.cardBg : '#15101F',
        border: running ? '1.5px solid #F0B429' : done ? '1px solid ' + pal.doneBorder : '1px solid ' + pal.todoBorder,
        metaColor: meta,
        effColor: tm.e > 100 ? '#FFFFFF' : meta,
        effWeight: tm.e > 100 ? 700 : 400
      };
    };
    // one day, one card per task: time that day / total time, first start to last activity
    const sumDay = (raw) => {
      const by = {}, order = [];
      raw.forEach((x) => {
        if (!by[x.id]) { by[x.id] = { id: x.id, min: 0, first: x.start, last: x.start + x.dur, run: false }; order.push(by[x.id]); }
        const o = by[x.id];
        o.min += x.dur;
        o.first = Math.min(o.first, x.start);
        o.last = Math.max(o.last, x.start + x.dur);
        if (x.run) o.run = true;
      });
      order.sort((p, r) => p.first - r.first);
      return order.map((o) => {
        const tm = taskMeta[o.id];
        const sec = o.run ? runSec : '';
        return Object.assign({}, cardFx(tm, o.run), {
          name: tm.name, group: tm.group, run: o.run,
          dur: fmtDur(o.min) + sec + ' / ' + fmtDur(totMin(o.id)) + sec + ' ·',
          span: clk(o.first) + '–' + clk(o.last) + ' ·',
          eff: effTxt(tm.e) + ' ·'
        });
      });
    };

    // ---------- the board ----------
    const boxes = [], cards = [];
    let maxR = 0, maxB = 0;
    const place = (g, ax, ay, depth, inherited, anc) => {
      const key = ownColor(g) || inherited;
      const pal = palOf(key);
      const lv = Math.min(depth, 3);
      const myAnc = anc ? anc + ' ' + g.id : g.id;
      const hit = hitOf(g);
      boxes.push({
        id: g.id, anc: myAnc,
        name: g.name, meta: (() => { const tr = trackedOf(g), ef = hoursOf(g); return fmt(tr) + ' / ' + fmt(ef) + ' / ' + (tr > 0 ? (Math.round(ef / tr * 1000) / 10).toFixed(1) + '%' : '—'); })(),
        left: ax, top: ay, w: g.w, h: g.h,
        bg: g.done ? pal.doneBox : pal.box[lv],
        border: g.done ? pal.doneBoxBorder : pal.boxBorder[lv],
        radius: [16, 12, 10, 10][lv],
        nameSize: [14, 12, 12, 11][lv],
        nameColor: g.done ? '#FFFFFF' : '#EAE4F7',
        hoursColor: g.done ? pal.hoursDone : pal.hours,
        plus: pal.plus,
        dot: pal.dot,
        dim: hit ? 1 : 0.35,
        pick: () => this.setState({ picker: st.picker === g.id ? null : g.id }),
        open: () => this.setState({ group: g.id, task: null, focus: { kind: 'group', id: g.id }, tab: 'days' }),
        add: g.leaf ? () => this.newTask(g.id) : () => this.newGroup(g.id),
        addLabel: g.leaf ? 'Add a task to ' + g.name : 'Add a group inside ' + g.name,
        edit: () => this.editGroup(g.id),
        editLabel: 'Edit ' + g.name,
        gdown: (e) => this.gDown(e, g.id),
        gmove: (e) => this.gMove(e),
        gup: (e) => this.gUp(e),
        rdown: (e) => this.rDown(e, g.id, g.leaf),
        rmove: (e) => this.rMove(e),
        rup: (e) => this.rUp(e),
        resizable: true
      });
      if (st.picker === g.id) {
        const cur = ownColor(g);
        const left = ax + 12, top = ay + 36;
        pickers.push({
          left: left, top: top, name: g.name, canInherit: depth > 0,
          h: 176 + (depth > 0 ? 44 : 0),
          inherit: () => { this.setState({ picker: null }); this.patchGroup(g.id, { color: '' }, null); },
          inhBorder: !cur ? '1.5px solid #FFC83D' : '1px solid #3A2D5E'
        });
        // a grid of tints and shades: one column per hue, light to dark from top to bottom
        PICK_GRID.forEach((row, ri) => row.forEach((hex, ci) => swatches.push({
          left: left + 12 + ci * 22, top: top + 36 + ri * 22,
          c: hex,
          b: cur && cur.toLowerCase() === hex ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.18)',
          n: 'Use ' + hex + ' for ' + g.name,
          k: () => { this.setState({ picker: null }); this.patchGroup(g.id, { color: hex }, null); }
        })));
      }
      if (depth === 0) { maxR = Math.max(maxR, ax + g.w); maxB = Math.max(maxB, ay + g.h); }
      if (g.leaf) {
        const rows = rowsOf(g);
        g.tasks.forEach((t, i) => {
          const col = Math.floor(i / rows), row = i % rows;
          const done = t.s === 'done', run = t.s === 'run';
          const over = t.e > 100;
          const f = fillOf(t.e, done, pal);
          const meta = done ? pal.metaDone : pal.metaTodo;
          cards.push({
            id: t.id, anc: myAnc,
            name: t.name,
            open: () => this.setState({ task: t.id, group: null, focus: { kind: 'task', id: t.id }, tab: 'days' }),
            play: () => (run ? this.stopTimer(false) : this.startTimer(t.id)),
            playPath: run ? 'M4 4h8v8H4z' : 'M5 3l8 5-8 5z',
            playLabel: (run ? 'Stop tracking ' : 'Start tracking ') + t.name,
            playColor: run ? '#F0B429' : '#EAE4F7',
            canPlay: !done || run,
            left: ax + PAD + col * (TW + GAP),
            top: ay + HEAD + row * (TH + GAP),
            baseW: f.baseW, overW: f.overW, overBg: f.overBg, overEdge: f.overEdge, fill: f.fill, glow: f.glow,
            bg: done ? pal.cardBg : 'transparent',
            border: done ? '1px solid ' + pal.doneBorder : run ? '2px solid #F0B429' : '1px solid ' + pal.todoBorder,
            metaColor: meta,
            timeColor: run ? '#F0B429' : meta,
            time: run ? this.hms((baseSec[t.id] || 0) + (nowMs - timer.s) / 1000) : hmm(t.t),
            live: run ? String(baseSec[t.id] || 0) : '',
            mid: ' · ' + fmtTs(t.ts) + ' · ',
            eff: effTxt(t.e),
            effColor: over ? '#FFFFFF' : meta,
            effWeight: over ? 700 : 400,
            dim: qm(t.name, g.name) ? 1 : 0.28,
            label: t.name + ', ' + g.name + ', ' + t.e + '% efficiency' + (done ? ', done' : run ? ', tracking now' : ', to do')
          });
        });
      } else {
        g.kids.forEach((k) => place(k.g, ax + PAD + k.x, ay + HEAD + k.y, depth + 1, key, myAnc));
      }
    };
    tops.forEach((k) => { size(k.g); });
    {
      const items = tops.map((k) => ({ id: k.g.id, x: k.x, y: k.y, w: k.g.w, h: k.g.h, minW: k.g.minW, t: k.g.raw.t || 0, n: k.g.leaf ? k.g.tasks.length : 0, leaf: k.g.leaf }));
      resolve('', items);
      tops.forEach((k, j) => { k.x = items[j].x; k.y = items[j].y; });
    }
    tops.forEach((k) => { place(k.g, k.x, k.y, 0, 'purple', ''); });

    // to do list: running task first; cards use their group's colour (darker shade, unfinished)
    const todoSorted = todoRaw.filter((t) => qm(t.name, t.group)).sort((a, b) => (b.task.s === 'run' ? 1 : 0) - (a.task.s === 'run' ? 1 : 0));
    const todo = todoSorted.map((r) => {
      const t = r.task;
      const run = t.s === 'run';
      const pal = palOf(r.key);
      const f = fillOf(t.e, false, pal);
      const over = t.e > 100;
      return {
        id: t.id, name: t.name,
        open: () => this.setState({ task: t.id, group: null, focus: { kind: 'task', id: t.id }, tab: 'days' }),
        play: () => (run ? this.stopTimer(false) : this.startTimer(t.id)),
        playPath: run ? 'M4 4h8v8H4z' : 'M5 3l8 5-8 5z',
        playLabel: (run ? 'Stop tracking ' : 'Start tracking ') + t.name,
        playColor: run ? '#F0B429' : '#EAE4F7',
        playBg: run ? 'rgba(240,180,41,0.16)' : 'rgba(255,255,255,0.07)',
        edit: () => this.editTask(t.id),
        editLabel: 'Edit ' + t.name,
        group: r.group,
        time: (run ? this.hms((baseSec[t.id] || 0) + (nowMs - timer.s) / 1000) : hmm(t.t)) + ' ·',
        live: run ? String(baseSec[t.id] || 0) : '',
        date: fmtTs(t.ts) + ' ·',
        eff: effTxt(t.e) + ' ·',
        metaColor: pal.metaTodo,
        effColor: over ? '#FFFFFF' : pal.metaTodo,
        effWeight: over ? 700 : 400,
        timeColor: run ? '#F0B429' : pal.metaTodo,
        baseW: f.baseW, overW: f.overW, overBg: f.overBg, overEdge: f.overEdge, fill: f.fill, glow: f.glow,
        bg: '#15101F',
        border: run ? '1.5px solid #F0B429' : '1px solid ' + pal.todoBorder,
        label: 'Open the history of ' + t.name + ', ' + r.group + ', ' + t.e + '% efficiency'
      };
    });

    const idxOf = (dt) => Math.round((dt.getTime() - start.getTime()) / 86400000);
    const dOf = (n) => shift(start, n);
    const clampI = (n) => Math.max(firstIdx, Math.min(lastIdx, n));
    const m7 = (n) => ((n % 7) + 7) % 7;
    const dshort = (n) => dOf(n).getDate() + ' ' + mon[dOf(n).getMonth()];
    const dfull = (n) => dshort(n) + ' ' + dOf(n).getFullYear();
    let pFrom = dayIdx, pTo = dayIdx, pLabel = '';
    if (per === 'week') { pFrom = dayIdx - m7(dayIdx); pTo = pFrom + 6; pLabel = dshort(pFrom) + ' – ' + dfull(clampI(pTo)); }
    else if (per === 'month') {
      const dt = dOf(dayIdx);
      pFrom = idxOf(new Date(dt.getFullYear(), dt.getMonth(), 1)); pTo = idxOf(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
      pLabel = monthsFull[dt.getMonth()] + ' ' + dt.getFullYear();
    } else if (per === 'year') {
      const y = dOf(dayIdx).getFullYear();
      pFrom = idxOf(new Date(y, 0, 1)); pTo = idxOf(new Date(y, 11, 31)); pLabel = String(y);
    } else if (per === 'custom') {
      pFrom = clampI(st.pFrom === undefined ? dayIdx - 29 : st.pFrom);
      pTo = clampI(st.pTo === undefined ? dayIdx : st.pTo);
      if (pTo < pFrom) pTo = pFrom;
    }
    pFrom = clampI(pFrom); pTo = clampI(pTo);
    const pSpan = pTo - pFrom + 1;
    const periodSel = tab === 'days' && !taskSel && !grpSel && per !== 'day';
    const bands = [[], []];
    const info = [];
    const pos = {};
    const byIdx = {};
    // band 0 = the first half of the range, band 1 = the second. Each band starts on the Monday of its first week; days of the
    // neighbouring band that share that week are left empty, so a month never continues in the other row.
    const bandStart = BS, bandFrom = BF, bandTo = BT;
    for (let band = 0; band < (split ? 2 : 1); band++) {
      for (let c = 0; c < COLS; c++) {
        for (let d = 0; d < 7; d++) {
          const date = shift(bandStart[band], c * 7 + d);
          const i = Math.round((date.getTime() - start.getTime()) / 86400000);
          if (date < bandFrom[band] || date > bandTo[band]) {
            bands[band].push({ bg: 'transparent', shadow: 'none', tf: 'none', z: 0 });
            info.push(null);
            continue;
          }
          let bg = '#000000';
          let h = 0, eff = 0;
          const raw = mine(dayRaw[i] || []);
          if (raw.length) {
            h = Math.round(raw.reduce((q, x) => q + x.dur, 0) / 6) / 10;
            eff = Math.round(raw.reduce((q, x) => q + x.dur / 60 * x.e / 100, 0) * 10) / 10;
          }
          const mv = cfg.metric === 'hours' ? h : eff;
          bg = colorAt(mv, mapStops);
          const tl = sumDay(raw);
          // Month, season and year lines only run between two days of the timeline. Every outer
          // edge of a day (end of a row or column, or next to a day outside the timeline) gets a
          // thin white outline, never a thick or red one. Days outside the range get nothing.
          // lv per edge: 0 = no line, -1 = plain outline, 1-3 = month / season / year line.
          const inR = (dt) => dt >= bandFrom[band] && dt <= bandTo[band];
          const isToday = i === todayIdx && cfg.fxToday;
          const mark = marks[i];
          const isSel = i === dayIdx && inDayView;
          const pl = shift(date, -7), pt = shift(date, -1), nr = shift(date, 7), nb = shift(date, 1);
          const parts = [];
          {
            const lv = (c === 0 || !inR(pl)) ? -1 : boundary(pl, date);
            if (lv > 0) { const l = line(lv); parts.push('inset ' + l[0] + 'px 0 0 0 ' + l[1]); }
            else if (lv < 0) parts.push('inset 1px 0 0 0 #FFFFFF');
          }
          {
            const lv = (d === 0 || !inR(pt)) ? -1 : boundary(pt, date);
            if (lv > 0) { const l = line(lv); parts.push('inset 0 ' + l[0] + 'px 0 0 ' + l[1]); }
            else if (lv < 0) parts.push('inset 0 1px 0 0 #FFFFFF');
          }
          {
            // a separator to the right is drawn by the next column, so it simply wins here
            const lv = (c === COLS - 1 || !inR(nr)) ? -1 : boundary(date, nr);
            if (lv < 0) parts.push('inset -1px 0 0 0 #FFFFFF');
          }
          {
            // the top line of the lower row already separates the two rows, so only the lower row closes at the bottom
            let lv = 0;
            if (d < 6) lv = inR(nb) ? boundary(date, nb) : -1;
            else if (band === 1) lv = -1;
            else {
              // last row of the top band: close it wherever the square below it (top row of the lower band) is empty
              const below = shift(bandStart[1], c * 7);
              lv = below >= bandFrom[1] && below <= bandTo[1] ? 0 : -1;
            }
            if (lv < 0) parts.push('inset 0 -1px 0 0 #FFFFFF');
          }
          // Today, and the day picked for the Days tab, look like a hovered day: grown by half and outlined in white.
          // a picked week / month / year / custom period: a thin white outline around the whole region, like a picked day's
          const inSelF = (n) => periodSel && n >= pFrom && n <= pTo;
          const selParts = [];
          if (inSelF(i)) {
            // a 2px grey line just outside the region's edge (like a picked day's enlarged outline), drawn over the
            // neighbours' month / season / year lines
            const L = c === 0 || !(inSelF(i - 7) && inR(pl));
            const R = c === COLS - 1 || !(inSelF(i + 7) && inR(nr));
            const T = d === 0 || !(inSelF(i - 1) && inR(pt));
            const B = d === 6 || !(inSelF(i + 1) && inR(nb));
            // On the outer edge of the map there is no room outside (it would be cut off), so the line goes inside there.
            const eL = c === 0, eR = c === COLS - 1, eT = d === 0 && band === 0, eB = d === 6 && (band === 1 || !split);
            if (L) selParts.push(eL ? 'inset 2px 0 0 0 #FFC83D' : '-2px 0 0 0 #FFC83D');
            if (R) selParts.push(eR ? 'inset -2px 0 0 0 #FFC83D' : '2px 0 0 0 #FFC83D');
            if (T) selParts.push(eT ? 'inset 0 2px 0 0 #FFC83D' : '0 -2px 0 0 #FFC83D');
            if (B) selParts.push(eB ? 'inset 0 -2px 0 0 #FFC83D' : '0 2px 0 0 #FFC83D');
            // the outline replaces this square's own month / season / year / edge line on that side, so only one line shows
            for (let k = parts.length - 1; k >= 0; k--) {
              const m = parts[k].match(/^inset (-?[0-9.]+)(?:px)? (-?[0-9.]+)(?:px)?/);
              if (!m) continue;
              const x = parseFloat(m[1]), y = parseFloat(m[2]);
              if ((L && x > 0) || (R && x < 0) || (T && y > 0) || (B && y < 0)) parts.splice(k, 1);
            }
            if (L && T && !eL && !eT) selParts.push('-2px -2px 0 0 #FFC83D');
            if (R && T && !eR && !eT) selParts.push('2px -2px 0 0 #FFC83D');
            if (L && B && !eL && !eB) selParts.push('-2px 2px 0 0 #FFC83D');
            if (R && B && !eR && !eB) selParts.push('2px 2px 0 0 #FFC83D');
          }
          const big = isToday || isSel;
          const allParts = selParts.concat(parts);
          const ring = mark ? 'inset 0 0 0 2px #FFD54A' : isSel ? 'inset 0 0 0 1px #FFC83D' : 'inset 0 0 0 1px #FFFFFF';
          const shadow = big ? [ring].concat(selParts).join(', ') : mark ? [ring].concat(selParts).concat(parts).join(', ') : (allParts.length ? allParts.join(', ') : 'none');
          bands[band].push({ bg: bg, shadow: shadow, tf: big ? 'scale(1.5)' : 'none', z: big ? 3 : selParts.length ? 2 : 0 });
          const cellObj = {
            label: dowShort[date.getDay()] + ', ' + date.getDate() + ' ' + monthsFull[date.getMonth()] + ' ' + date.getFullYear() + (mark ? ' · ' + mark : ''),
            idx: i,
            h: hmm(h),
            eff: hmm(eff),
            bg: bg,
            tasks: tl.slice(0, 4),
            more: Math.max(0, tl.length - 4),
            count: tl.length
          };
          info.push(cellObj);
          byIdx[i] = cellObj;
          pos[i] = { band: band, c: c, d: d, bg: bg };
        }
      }
    }
    this.cellInfo = info;
    this.cellPos = pos;

    // ---------- Entries tab ----------
    const wk = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const labelOf = (n) => { const dt = shift(start, n); return wk[dt.getDay()] + ', ' + dt.getDate() + ' ' + monthsFull[dt.getMonth()] + ' ' + dt.getFullYear(); };
    const isoOf = (n) => { const dt = shift(start, n); return dt.getFullYear() + '-' + two(dt.getMonth() + 1) + '-' + two(dt.getDate()); };
    // whatever the minimap shows, plus the search box, decides what the lists show
    const vis = (raw) => seen(mine(raw));
    const rowOf = (x, withName) => ({
      range: rangeOf(x),
      dur: x.run ? runDur(x) : hm(x.dur),
      note: noteOf(x),
      who: withName ? taskMeta[x.id].name : '',
      durColor: x.run ? '#F0B429' : mix(taskMeta[x.id].color, '#FFFFFF', 0.6),
      canEdit: !!x.canEdit,
      edit: () => this.editEntry(x.mk, x.eid),
      del: () => this.deleteEntry(x.eid)
    });
    const rawSel = vis(dayRaw[dayIdx] || []);
    const entries = rawSel.map((x) => {
      const tm = taskMeta[x.id];
      return Object.assign({}, cardFx(tm, !!x.run), rowOf(x, false), {
        name: tm.name, group: tm.group,
        total: fmtDur(totMin(x.id)) + (x.run ? runSec : '') + ' total ·',
        eff: effTxt(tm.e) + ' ·',
        open: () => this.setState({ task: x.id, group: null, focus: { kind: 'task', id: x.id } }),
        label: 'Open the history of ' + tm.name
      });
    });
    const blocks = rawSel.map((x) => ({
      left: (x.start / 14.4) + '%', w: (Math.min(x.dur, Math.max(1, 1440 - x.start)) / 14.4) + '%',
      bg: x.run ? '#F0B429' : mix(taskMeta[x.id].color, '#FFFFFF', 0.3)
    }));
    const tickLabel = (h) => (h === 24 && SH === 0 ? '24:00' : two((h + SH) % 24) + ':00');
    const dayTicks = [0, 6, 12, 18, 24].map((h) => ({ label: tickLabel(h) }));
    // ---------- the Entries tab over a longer period: one timeline of every entry ----------
    const pblocks = [], pticks = [], pseps = [], plist = [];
    this.pcols = null;
    const hgrid = [0, 6, 12, 18, 24].map((h) => ({ top: (h / 24 * 100) + '%', label: tickLabel(h) }));
    let pHours = 0, pEff = 0, pDays = 0;
    if (per !== 'day') {
      // one column per day, each a 24 hour line from top to bottom, side by side with no gaps.
      // When a day column would be narrower than 1px, a column holds a whole week instead
      // (the days of the week drawn over each other, so busier hours look denser).
      const pw = st.pw || 700;
      const weekly = pw / pSpan < 1;
      const w0 = pFrom - m7(pFrom);
      const nCols = weekly ? Math.floor((pTo - w0) / 7) + 1 : pSpan;
      const colOf = (n) => (weekly ? Math.floor((n - w0) / 7) : n - pFrom);
      for (let n = pFrom; n <= pTo; n++) {
        const raw = vis(dayRaw[n] || []);
        if (raw.length) pDays++;
        raw.forEach((x) => {
          pblocks.push({
            left: colOf(n) / nCols * 100 + '%',
            w: 100 / nCols + '%',
            top: x.start / 14.4 + '%',
            h: Math.min(x.dur, Math.max(1, 1440 - x.start)) / 14.4 + '%',
            op: weekly ? 0.5 : 1,
            bg: x.run ? '#F0B429' : mix(taskMeta[x.id].color, '#FFFFFF', 0.3)
          });
          pHours += x.dur / 60;
          pEff += x.dur / 60 * taskMeta[x.id].e / 100;
        });
      }
      // what the tooltip shows for each column: that day, or that week
      const colInfos = [], starts = [];
      for (let c = 0; c < nCols; c++) {
        const f = Math.max(weekly ? w0 + c * 7 : pFrom + c, pFrom);
        const t = Math.min(weekly ? w0 + c * 7 + 6 : pFrom + c, pTo);
        let raw = [];
        for (let n = f; n <= t; n++) raw = raw.concat(vis(dayRaw[n] || []));
        const tl = sumDay(raw).map((o) => (weekly ? Object.assign({}, o, { span: '' }) : o));
        starts.push(f);
        colInfos.push({
          label: weekly ? dshort(f) + ' – ' + dfull(t) : dowShort[dOf(f).getDay()] + ', ' + dfull(f),
          h: hmm(raw.reduce((a, x) => a + x.dur, 0) / 60),
          eff: hmm(raw.reduce((a, x) => a + x.dur / 60 * taskMeta[x.id].e / 100, 0)),
          tasks: tl.slice(0, 4), more: Math.max(0, tl.length - 4), count: tl.length
        });
      }
      this.pcols = { n: nCols, infos: colInfos, starts: starts, weekly: weekly };
      const monthMarks = () => {
        let dt = new Date(dOf(pFrom).getFullYear(), dOf(pFrom).getMonth(), 1);
        const ms = [];
        while (idxOf(dt) <= pTo) { if (idxOf(dt) >= pFrom) ms.push(new Date(dt)); dt = new Date(dt.getFullYear(), dt.getMonth() + 1, 1); }
        const stp = Math.ceil(ms.length / 12);
        ms.forEach((m, k) => {
          const left = colOf(idxOf(m)) / nCols * 100 + '%';
          pseps.push({ left: left });
          if (k % stp === 0) pticks.push({ left: left, tx: '0%', label: mon[m.getMonth()] + (pSpan > 366 ? " '" + String(m.getFullYear()).slice(2) : '') });
        });
      };
      if (!weekly && nCols <= 8) {
        for (let n = pFrom; n <= pTo; n++) pticks.push({ left: (colOf(n) + 0.5) / nCols * 100 + '%', tx: '-50%', label: dowShort[dOf(n).getDay()] + ' ' + dOf(n).getDate() });
        for (let n = pFrom + 1; n <= pTo; n++) pseps.push({ left: colOf(n) / nCols * 100 + '%' });
      } else if (!weekly && pSpan <= 62) {
        const stp = Math.ceil(pSpan / 14);
        for (let n = pFrom; n <= pTo; n++) {
          if ((n - pFrom) % stp === 0) pticks.push({ left: (colOf(n) + 0.5) / nCols * 100 + '%', tx: '-50%', label: String(dOf(n).getDate()) });
          if (n > pFrom && (n - pFrom) % 7 === (7 - m7(pFrom)) % 7) pseps.push({ left: colOf(n) / nCols * 100 + '%' });
        }
      } else monthMarks();
      for (let n = pTo; n >= pFrom; n--) {
        const raw = vis(dayRaw[n] || []);
        if (!raw.length) continue;
        plist.push({ isHead: true, isRow: false, label: labelOf(n), total: fmtDur(raw.reduce((a, x) => a + x.dur, 0)), open: () => this.setState({ day: n, per: 'day' }), range: '', dur: '', who: '', note: '', durColor: '#FFFFFF', canEdit: false, edit: null, del: null });
        raw.forEach((x) => plist.push(Object.assign({ isHead: false, isRow: true, label: '', total: '', open: null }, rowOf(x, true))));
      }
    }
    const moveP = (dir) => {
      const dt = dOf(dayIdx);
      let n = dayIdx;
      if (per === 'day') n = dayIdx + dir;
      else if (per === 'week') n = dayIdx + 7 * dir;
      else if (per === 'month') n = idxOf(new Date(dt.getFullYear(), dt.getMonth() + dir, 1));
      else if (per === 'year') n = idxOf(new Date(dt.getFullYear() + dir, 0, 1));
      this.setState({ day: clampI(n) });
    };
    const parseDay = (v) => {
      const p = v.split('-');
      return Math.round((new Date(+p[0], +p[1] - 1, +p[2]).getTime() - start.getTime()) / 86400000);
    };
    const perKinds = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['custom', 'Custom']].map((p) => ({
      label: p[1],
      bg: per === p[0] ? '#5B34B8' : '#15101F',
      color: per === p[0] ? '#FFFFFF' : '#CFC6E8',
      pick: () => this.setState(p[0] === 'custom' ? { per: 'custom', pFrom: pFrom, pTo: pTo } : { per: p[0] })
    }));
    const dayInfo = byIdx[dayIdx] || { h: '00:00', eff: '00:00' };

    let hist = [], taskCard = null, taskH = '00:00', taskE = '00:00', taskCount = '', histKind = 'Task history';
    if (taskSel || grpSel) {
      const ids = taskSel ? [taskSel] : groupMeta[grpSel].names;
      const list = [];
      ids.forEach((n) => { (entriesOf[n] || []).forEach((x) => list.push(x)); });
      list.sort((a, b) => b.i - a.i || b.start - a.start);
      const offs = [];
      ids.forEach((n) => { offOf(n).list.forEach((o) => offs.push({ id: n, m: +o.m || 0, em: +o.em || 0, note: o.note || '' })); });
      const mins = list.reduce((a, x) => a + x.dur, 0) + offs.reduce((a, o) => a + o.m, 0);
      const effH = list.reduce((a, x) => a + x.dur / 60 * taskMeta[x.id].e / 100, 0) + offs.reduce((a, o) => a + o.em / 60, 0);
      if (taskSel) {
        const tm = taskMeta[taskSel];
        const run = tm.s === 'run';
        taskCard = Object.assign({}, cardFx(tm, run), {
          name: tm.name, group: tm.group,
          time: hm(mins) + (run ? runSec : '') + ' ·',
          date: fmtTs(tm.task.ts) + ' ·',
          eff: effTxt(tm.e) + ' ·',
          noop: () => {},
          canPlay: tm.s !== 'done' || run,
          play: () => (run ? this.stopTimer(false) : this.startTimer(taskSel)),
          playPath: run ? 'M4 4h8v8H4z' : 'M5 3l8 5-8 5z',
          playLabel: (run ? 'Stop tracking ' : 'Start tracking ') + tm.name,
          playColor: run ? '#F0B429' : '#EAE4F7',
          edit: () => this.editTask(taskSel),
          editLabel: 'Edit ' + tm.name,
          label: tm.name
        });
      } else {
        const gm = groupMeta[grpSel];
        histKind = 'Group history';
        taskCard = Object.assign({}, cardFx({ key: gm.key, s: 'todo', e: 100 }, false), {
          name: gm.name, group: '',
          time: hm(mins) + ' ·',
          date: ids.length + (ids.length === 1 ? ' task' : ' tasks') + ' ·',
          eff: hmm(effH) + ' effective',
          noop: () => {},
          canPlay: false,
          play: () => {},
          playPath: 'M5 3l8 5-8 5z',
          playLabel: '',
          playColor: '#EAE4F7',
          edit: () => this.editGroup(grpSel),
          editLabel: 'Edit ' + gm.name,
          label: gm.name
        });
      }
      taskH = hm(mins);
      taskE = hmm(effH);
      const dayTot = {};
      list.forEach((x) => { dayTot[x.i] = (dayTot[x.i] || 0) + x.dur; });
      let cur = -1, days = 0;
      list.forEach((x) => {
        if (x.i !== cur) {
          cur = x.i; days++;
          hist.push({ isHead: true, isRow: false, label: labelOf(x.i), total: hm(dayTot[x.i]), open: () => this.setState({ day: x.i, per: 'day', task: null, group: null }), range: '', dur: '', who: '', note: '', durColor: '#FFFFFF', canEdit: false, edit: null, del: null });
        }
        hist.push(Object.assign({ isHead: false, isRow: true, label: '', total: '', open: null }, rowOf(x, !taskSel)));
      });
      if (offs.length) {
        hist.push({ isHead: true, isRow: false, label: 'Not on the timeline', total: hm(offs.reduce((a, o) => a + o.m, 0)), open: null, range: '', dur: '', who: '', note: '', durColor: '#FFFFFF', canEdit: false, edit: null, del: null });
        offs.forEach((o) => hist.push({ isHead: false, isRow: true, label: '', total: '', open: null, range: 'added', dur: hm(o.m), note: o.note, who: taskSel ? '' : taskMeta[o.id].name, durColor: mix(taskMeta[o.id].color, '#FFFFFF', 0.6), canEdit: false, edit: null, del: null }));
      }
      taskCount = list.length + (list.length === 1 ? ' entry on ' : ' entries on ') + days + (days === 1 ? ' day' : ' days');
    }
    const histMode = !!(taskSel || grpSel);
    const noTask = { baseW: '0%', overW: '0%', overBg: 'transparent', overEdge: 'none', fill: 'transparent', glow: 'none', bg: 'transparent', border: 'none', metaColor: '#FFFFFF', effColor: '#FFFFFF', effWeight: 400, name: '', group: '', time: '', date: '', eff: '', noop: () => {}, canPlay: false, play: () => {}, playPath: '', playLabel: '', playColor: '#fff', edit: () => {}, editLabel: '', label: '' };
    this.dims = { w: maxR + 40, h: maxB + 40 };
    const vw = this.getView();

    // ---------- dialogs ----------
    const dlg = st.dlg || null;
    const dTask = !!dlg && dlg.k === 'task', dGroup = !!dlg && dlg.k === 'group', dEntry = !!dlg && dlg.k === 'entry';
    const editing = !!(dlg && dlg.id);
    let groupOpts = [], parentOpts = [], taskOpts = [], tzOpts = [];
    if (dlg) {
      const byLabel = (a, b) => (a.l < b.l ? -1 : a.l > b.l ? 1 : 0);
      const gids = Object.keys(GR);
      if (dTask) groupOpts = gids.filter((id) => !(kidsOf[id] || []).length).map((id) => ({ v: id, l: this.groupPath(id) })).sort(byLabel);
      if (dGroup) {
        const ex = dlg.id ? this.descendants(dlg.id) : [];
        parentOpts = [{ v: '', l: '(top level)' }].concat(gids.filter((id) => ex.indexOf(id) < 0 && (!(tasksIn[id] || []).length || (dlg.id && GR[dlg.id] && GR[dlg.id].parent === id))).map((id) => ({ v: id, l: this.groupPath(id) })).sort(byLabel));
      }
      if (dEntry) {
        taskOpts = Object.keys(TKS).filter((id) => GR[TKS[id].group]).map((id) => ({ v: id, l: this.groupPath(TKS[id].group) + ' › ' + TKS[id].name })).sort(byLabel);
        const zs = this.tzList().slice();
        [this.browserTz(), homeTz].forEach((z) => { if (zs.indexOf(z) < 0) zs.unshift(z); });
        tzOpts = zs.map((z) => ({ v: z, l: this.tzLabel(z) }));
      }
    }
    const treeRows = [];
    if (dTask || dGroup) {
      const ex = dGroup && dlg.id ? this.descendants(dlg.id) : [];
      const po = st.pickOpen || {};
      const pv = st.pv || '';
      if (dGroup) treeRows.push({ id: '', label: '(top level)', pad: 0, hasKids: false, noKids: true, selectable: true, sel: pv === '', bg: pv === '' ? '#2A1F4D' : 'transparent', toggle: () => {}, pick: () => this.setState({ pv: '' }), arrow: 'none', icon: 'M2 8l6-5 6 5M4 7v6h8V7' });
      const walk = (pid, depth) => {
        (kidsOf[pid] || []).slice().sort(ordG).forEach((id) => {
          if (ex.indexOf(id) >= 0) return;
          const hasKids = (kidsOf[id] || []).some((k) => ex.indexOf(k) < 0);
          const selectable = dTask ? !(kidsOf[id] || []).length : !(tasksIn[id] || []).length;
          const open = !!po[id];
          treeRows.push({
            id: id, label: GR[id].name, pad: 8 + depth * 18, hasKids: hasKids, selectable: selectable, sel: pv === id,
            bg: pv === id ? '#2A1F4D' : 'transparent', color: selectable ? '#EAE4F7' : '#8C82AA',
            arrow: open ? 'none' : 'rotate(-90deg)', noKids: !hasKids,
            icon: open ? 'M1.5 4.5h4.5l1.5 1.5h7v6.5h-13z' : 'M1.5 3.5h4.5l1.5 1.5h7v7.5h-13z',
            toggle: () => this.setState({ pickOpen: Object.assign({}, po, { [id]: !open }) }),
            pick: () => { if (selectable) this.setState({ pv: id }); else this.setState({ pickOpen: Object.assign({}, po, { [id]: !open }) }); }
          });
          if (open && hasKids) walk(id, depth + 1);
        });
      };
      walk('', 0);
      treeRows.forEach((r) => { if (r.color === undefined) r.color = '#EAE4F7'; });
    }
    let armNote = '';
    if (st.arm && dlg && dlg.id) {
      if (dTask) armNote = 'This deletes the task and its ' + this.allEntries().filter((x) => x.t === dlg.id).length + ' time entries.';
      if (dGroup) {
        const gs = this.descendants(dlg.id);
        const ts = Object.keys(TKS).filter((k) => gs.indexOf(TKS[k].group) >= 0);
        armNote = 'This deletes ' + gs.length + (gs.length === 1 ? ' group' : ' groups') + ', ' + ts.length + (ts.length === 1 ? ' task' : ' tasks') + ' and their time entries.';
      }
    }
    const dlgTitle = dTask ? (editing ? 'Edit task' : 'New task') : dGroup ? (editing ? 'Edit group' : 'New group') : (editing ? 'Edit time entry' : 'New time entry');

    // ---------- settings ----------
    const DEFAULTS = this.cfgDefaults();
    const fv = { 's-from': RG.minIso, 's-to': RG.maxIso, 's-home': homeTz, 's-start': String(SH), 's-metric': cfg.metric, 's-fxover': !!cfg.fxOver, 's-fxtoday': !!cfg.fxToday };
    const stopRows = tab !== 'settings' ? [] : stopList.map((x) => {
      const k = 's-st-' + x.id + '-';
      fv[k + 'v'] = String(x.v); fv[k + 'k'] = x.g ? 'grad' : 'solid'; fv[k + 'a'] = x.g ? x.a : x.c; fv[k + 'b'] = x.b; fv[k + 'd'] = String(x.d);
      const val = (e) => (e && e.target ? e.target.value : '');
      return {
        idV: k + 'v', idK: k + 'k', idA: k + 'a', idB: k + 'b', idD: k + 'd',
        g: x.g, css: cssOf(paintOf(x)),
        onV: (e) => { const v = parseFloat(val(e)); if (v >= 0) this.editStop(x.id, { v: v }); },
        onK: (e) => { const g = val(e) === 'grad'; this.editStop(x.id, g ? { g: true, a: x.c, b: x.b === x.c ? mix(x.c, '#FFFFFF', 0.4) : x.b } : { g: false, c: x.a }); this.flushStops(); },
        onA: (e) => { const v = val(e); if (v) this.editStop(x.id, x.g ? { a: v } : { c: v }); },
        onB: (e) => { const v = val(e); if (v) this.editStop(x.id, { b: v }); },
        onD: (e) => { const v = parseFloat(val(e)); if (isFinite(v)) { this.editStop(x.id, { d: v }); this.flushStops(); } },
        del: () => this.delStop(x.id),
        delLabel: 'Delete the threshold at ' + x.v + ' hours'
      };
    });
    this.fieldVals = tab === 'settings' ? fv : {};
    const maxV = stopList.length ? Math.max(1, stopList[stopList.length - 1].v * 1.15) : 1;
    const stopPreview = tab !== 'settings' ? [] : Array.from({ length: 60 }, (u, i) => ({ bg: colorAt(maxV * i / 59, stopList) }));
    const stopTicks = tab !== 'settings' ? [] : stopList.map((x) => ({ left: (x.v / maxV * 100) + '%', label: (Math.round(x.v * 100) / 100) + 'h' }));
    const homeOpts = (() => {
      if (tab !== 'settings') return [];
      const zs = this.tzList().slice();
      [this.browserTz(), homeTz].forEach((z) => { if (zs.indexOf(z) < 0) zs.unshift(z); });
      return zs.map((z) => ({ v: z, l: this.tzLabel(z) }));
    })();
    const nTasks = Object.keys(TKS).length, nEntries = this.allEntries().length;
    const viewerLock = !this.offline && window.__TT_SYNC === 'viewer';
    const viewerWarn = () => this.showToast('This board belongs to ' + (window.__TT_VIEW_EMAIL || 'another user') + ' — sign in to get your own board first', true);
    const loading = !this.ready;
    const toast = st.toast || null;
    const dayMin = rawSel.reduce((a, x) => a + x.dur, 0);
    const dayEff = rawSel.reduce((a, x) => a + x.dur / 60 * taskMeta[x.id].e / 100, 0);
    const tm0 = timer && taskMeta[timer.t] ? taskMeta[timer.t] : null;
    const tabBg = (t) => (tab === t ? '#5B34B8' : '#15101F');
    const tabFg = (t) => (tab === t ? '#FFFFFF' : '#CFC6E8');
    const stopEv = (e) => { if (e && e.stopPropagation) e.stopPropagation(); };

    return {
      loading: loading,
      offline: !!this.offline,
      errOn: !!st.err,
      err: st.err || '',
      dismissErr: () => this.setState({ err: '' }),
      toastOn: !!toast,
      toastLabel: toast ? toast.label : '',
      toastUndo: !!(toast && toast.undo),
      undoToast: () => { this.undo(); },
      hideToast: () => this.setState({ toast: null }),
      canUndo: !!(this.undoStack && this.undoStack.length),
      undoOp: this.undoStack && this.undoStack.length ? 1 : 0.4,
      doUndo: () => this.undo(),
      onSearch: (e) => {
        const v = e && e.target ? e.target.value : '';
        clearTimeout(this.qT);
        this.qT = setTimeout(() => this.setState({ q: v }), 220);
      },
      newTaskBtn: () => this.newTask(''),
      newGroupBtn: () => this.newGroup(''),
      timerOn: !!tm0,
      timerName: tm0 ? tm0.name : '',
      timerGroup: tm0 ? tm0.group : '',
      timerClock: timer ? this.hms((nowMs - timer.s) / 1000) : '',
      timerStop: () => this.stopTimer(false),
      timerFinish: () => this.stopTimer(true),
      timerOpen: () => { if (tm0) this.setState({ task: tm0.id, group: null, focus: { kind: 'task', id: tm0.id }, tab: 'days' }); },
      todoEmpty: !loading && todo.length === 0,
      todoEmptyText: q ? 'No tasks match your search.' : nTasks ? 'Nothing left to do: every task is done.' : 'No tasks yet. Add a group on the board, then a task, then press play to track time.',
      boardEmpty: !loading && tops.length === 0,
      hoverA: (e) => this.hover(0, e),
      hoverB: (e) => this.hover(1, e),
      hoverOut: () => this.hoverOut(),
      vpDown: (e) => this.down(e),
      vpEdge: (e) => this.edgeMove(e),
      vpEdgeOut: () => this.edgeStop(),
      vpMove: (e) => this.move(e),
      vpUp: (e) => this.up(e),
      clickGuard: (e) => { if (this.swallow) { e.preventDefault(); e.stopPropagation(); } },
      zoomIn: () => this.zoomBy(1.25),
      zoomOut: () => this.zoomBy(0.8),
      zoomFit: () => this.fit(),
      layerTransform: 'translate(' + vw.x + 'px, ' + vw.y + 'px) scale(' + vw.k + ')',
      tab: tab,
      clickA: (e) => this.openDay(0, e),
      clickB: (e) => this.openDay(1, e),
      showDays: () => this.setState({ tab: 'days' }),
      showSettings: () => this.setState({ tab: 'settings' }),
      swBoardBg: tabBg('board'),
      swBoardColor: tabFg('board'),
      swDaysBg: tabBg('days'),
      swDaysColor: tabFg('days'),
      swSetBg: tabBg('settings'),
      swSetColor: tabFg('settings'),
      tabDaysBg: tabBg('days'),
      tabDaysColor: tabFg('days'),
      tabSetBg: tabBg('settings'),
      tabSetColor: tabFg('settings'),
      dayMode: !histMode,
      taskMode: histMode,
      dayEmpty: !histMode && per === 'day' && entries.length === 0,
      dayEmptyText: focusNames ? 'No time of ' + focusLabel + ' on this day' : q ? 'No entries match your search on this day' : 'No time tracked on this day',
      histEmpty: histMode && hist.length === 0,
      histKind: histKind,
      focusOn: !!focusNames,
      focusLabel: focusLabel,
      focusColor: fpal ? mix(fpal.f, '#FFFFFF', 0.25) : '#FFFFFF',
      focusBorder: fpal ? fpal.todoBorder : '#2A2140',
      dayPrev: () => moveP(-1),
      dayNext: () => moveP(1),
      dayInput: (e) => {
        const v = e && e.target && e.target.value;
        if (!v) return;
        const n = parseDay(v);
        if (n >= firstIdx && n <= lastIdx) this.setState({ day: n });
      },
      addEntry: () => this.newEntry(isoOf(dayIdx)),
      backToDay: () => this.setState({ task: null, group: null }),
      clearFocus: () => this.setState({ focus: null }),
      backLabel: 'day',
      dateValue: isoOf(dayIdx),
      dayLabel: per === 'day' ? labelOf(dayIdx) : '',
      dayH: per === 'day' ? hmm(dayMin / 60) : hmm(pHours),
      dayE: per === 'day' ? hmm(dayEff) : hmm(pEff),
      dayTicks: dayTicks,
      perKinds: perKinds,
      pNav: per !== 'custom',
      isDayP: !histMode && per === 'day',
      isPeriod: !histMode && per !== 'day',
      pLabelOn: per === 'week' || per === 'month' || per === 'year',
      pCustom: per === 'custom',
      pAll: () => this.setState({ per: 'custom', pFrom: startIdx !== null ? Math.min(startIdx, todayIdx) : firstIdx, pTo: todayIdx }),
      pAllLabel: startIdx !== null ? 'From ' + labelOf(startIdx) + ' to today' : 'From the first day to today',
      pLabel: pLabel,
      pDays: String(pDays),
      hgrid: hgrid,
      pHover: (e) => this.pHover(e),
      pOut: () => this.pOut(),
      pClick: (e) => this.pClick(e),
      pblocks: pblocks, pticks: pticks, pseps: pseps, plist: plist,
      periodEmpty: per !== 'day' && plist.length === 0,
      pFromValue: isoOf(pFrom),
      pToValue: isoOf(pTo),
      pFromInput: (e) => { const v = e && e.target && e.target.value; if (!v) return; const n = parseDay(v); if (n >= firstIdx && n <= lastIdx) this.setState({ pFrom: n, pTo: Math.max(n, pTo) }); },
      pToInput: (e) => { const v = e && e.target && e.target.value; if (!v) return; const n = parseDay(v); if (n >= firstIdx && n <= lastIdx) this.setState({ pTo: n, pFrom: Math.min(n, pFrom) }); },
      blocks: blocks,
      entries: entries,
      tc: taskCard || noTask,
      hist: hist,
      taskH: taskH,
      taskE: taskE,
      taskCount: taskCount,
      showTodo: () => this.setState({ tab: 'todo' }),
      showBoard: () => this.setState({ tab: 'board' }),
      tabTodoBg: tabBg('todo'),
      tabTodoColor: tabFg('todo'),
      tabBoardBg: tabBg('board'),
      tabBoardColor: tabFg('board'),
      todoCount: todo.length,
      todo: todo,
      boxes: boxes,
      pickers: pickers,
      swatches: swatches,
      cards: cards,
      boardW: maxR + 40,
      boardH: maxB + 40,
      cellsA: bands[0],
      cellsB: bands[1],

      // dialogs
      dlgOn: !!dlg,
      dTask: dTask, dGroup: dGroup, dEntry: dEntry,
      dlgTitle: dlgTitle,
      dlgErr: st.dlgErr || '',
      dlgErrOn: !!st.dlgErr,
      dlgClose: () => this.closeDlg(),
      dlgStop: stopEv,
      dlgSave: () => (dTask ? this.saveTask() : dGroup ? this.saveGroup() : this.saveEntry()),
      dlgDelete: () => (dTask ? this.deleteTask() : dGroup ? this.deleteGroup() : this.deleteEntry(dlg.id)),
      canDelete: editing,
      delLabel: st.arm && !dEntry ? 'Click again to delete' : 'Delete',
      delBg: st.arm && !dEntry ? '#8A1F2D' : 'transparent',
      armNote: armNote,
      armOn: !!armNote,
      canAddSub: dGroup && editing && !this.hasTasks(dlg.id),
      canAddTask: dGroup && editing && !this.hasKids(dlg.id),
      addSubHere: () => this.newGroup(dlg.id),
      addTaskHere: () => this.newTask(dlg.id),
      groupOpts: groupOpts, parentOpts: parentOpts, taskOpts: taskOpts, tzOpts: tzOpts,
      noGroupsHint: dTask && groupOpts.length === 0,
      treeRows: treeRows,

      // settings
      homeOpts: homeOpts,
      stopRows: stopRows,
      stopPreview: stopPreview,
      stopTicks: stopTicks,
      addStop: () => this.addStop(),
      onFrom: (e) => { const v = e && e.target && e.target.value; if (v) this.setRange('from', v); },
      onTo: (e) => { const v = e && e.target && e.target.value; if (v) this.setRange('to', v); },
      rangeNote: st.rangeErr ? st.rangeErr : 'Any period up to 40 years, set per player. ' + (outside ? outside + (outside === 1 ? ' entry lies' : ' entries lie') + ' outside it and stay hidden (never deleted) until you widen it.' : 'Entries outside it are hidden, never deleted.'),
      rangeNoteColor: st.rangeErr ? '#FF8A8A' : '#7F7499',
      twoRows: !!split, cols: COLS, mapMin: COLS * 6, rangeMin: RG.minIso, rangeMax: RG.maxIso,
      mapLabel: 'Map of every day from ' + RG.minIso + ' to ' + RG.maxIso + ', ' + (split ? 'two rows' : 'one row') + ': one square per day, brighter purple means more effective hours. Thin white lines mark months, thick white lines seasons, red lines years.',
      onHome: (e) => { const v = e && e.target && e.target.value; if (v) this.setCfg({ home: v }, null); },
      onDayStart: (e) => { const v = parseInt(e && e.target && e.target.value, 10); if (v >= 0 && v <= 12) this.setCfg({ dayStart: v }, null); },
      onMetric: (e) => { const v = e && e.target && e.target.value; if (v === 'hours' || v === 'effective') this.setCfg({ metric: v }, null); },
      onFxOver: (e) => this.setCfg({ fxOver: !!(e && e.target && e.target.checked) }, null),
      onFxToday: (e) => this.setCfg({ fxToday: !!(e && e.target && e.target.checked) }, null),
      resetMinimap: () => { this.stopPend = {}; this.setCfg({ stops: DEFAULTS.stops }, null); },
      thisDevice: this.browserTz().replace(/_/g, ' '),
      syncText: this.offline ? 'Not syncing: this view has no database, so your changes are lost when you leave.' : (window.__TT_SYNC === 'cloud' ? 'Synced: your account keeps every device you sign in on up to date.' : window.__TT_SYNC === 'viewer' ? 'You are viewing the progress of ' + (window.__TT_VIEW_EMAIL || 'another user') + '. Everything you see is their tracked time; your own changes stay on this device only. Sign in to get your own synced space.' : 'Saved on this device: your data is kept in this browser between visits.'),
      statsText: nTasks + (nTasks === 1 ? ' task' : ' tasks') + ', ' + nEntries + (nEntries === 1 ? ' time entry' : ' time entries'),
      doExport: () => this.exportCsv(),
      doImport: (e) => { if (viewerLock) { viewerWarn(); return; } this.importCsv(e); },
      doSample: () => { if (viewerLock) { viewerWarn(); return; } this.loadSample(); },
      doErase: () => { if (viewerLock) { viewerWarn(); return; } this.eraseAll(); },
      eraseLabel: st.eraseArm ? 'Click again to erase everything' : 'Erase all data',
      eraseBg: st.eraseArm ? '#8A1F2D' : 'transparent'
    };
  }
}

