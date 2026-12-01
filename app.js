/* TrainigsGumpel – Trainings-App. Reines JavaScript ohne Bibliotheken.
   Läuft als Claude-Artifact (Daten synchron über claude.use('db')) und als Offline-Web-App (Daten im Browser).
   Aufbau: Hilfsfunktionen → Daten und Speicher → Sync (Claude-Artifact) → Statistik → Ansichten → Aktionen → Start. */
(function () {
  'use strict';

  /* ===================== Hilfsfunktionen ===================== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const addMonths = (s, n) => { const d = fromIso(s); d.setMonth(d.getMonth() + n); return iso(d); };
  const wdIdx = s => (fromIso(s).getDay() + 6) % 7;
  const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const WDK = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const MONK = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  const nf = (n, max = 2) => (n == null || isNaN(n)) ? '–' : Number(n).toLocaleString('de-DE', { maximumFractionDigits: max });
  const kgf = n => nf(n, 2);
  const parseNum = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const inputNum = n => n == null ? '' : String(n).replace('.', ',');
  const clock = sec => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${pad(sec % 60)}`; };
  const fmtRest = sec => sec ? clock(sec) : 'keine';
  const fmtLong = s => { const d = fromIso(s); return `${WD[wdIdx(s)]}, ${d.getDate()}. ${MON[d.getMonth()]}`; };
  const fmtShort = s => { const d = fromIso(s); return `${WDK[wdIdx(s)]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`; };
  const fmtMed = s => { const d = fromIso(s); return `${d.getDate()}. ${MONK[d.getMonth()]} ${d.getFullYear()}`; };
  const fmtTick = s => { const d = fromIso(s); return `${d.getDate()}. ${MONK[d.getMonth()]}`; };
  const fmtTime = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const minutes = ms => Math.max(1, Math.round(ms / 60000));
  function isoWeek(s) {
    const d = fromIso(s);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 864e5 + 1) / 7);
  }
  function slug(s) {
    return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'uebung';
  }
  function parseRange(s) {
    if (s == null) return null;
    const m = String(s).match(/(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?))?\s*(s|sek|min)?/i);
    if (!m) return null;
    const lo = parseFloat(m[1].replace(',', '.'));
    const hi = m[2] ? parseFloat(m[2].replace(',', '.')) : lo;
    return { lo, hi, unit: (m[3] || '').toLowerCase() };
  }
  const targetText = (sets, reps, kind) => kind === 'cardio' ? String(reps) : `${sets} × ${reps}`;
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  /* ===================== Symbole ===================== */
  const ICON = {
    today: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M9 3v4M15 3v4"/><rect x="8" y="12.5" width="4" height="4" rx=".5" fill="currentColor" stroke="none"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M9 3v4M15 3v4"/><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01" stroke-width="2.6"/>',
    plan: '<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.8"/>',
    chart: '<path d="M4 19.5h16"/><path d="M5 15.5l4.2-5 3.6 3 6.2-7.5"/>',
    dumbbell: '<path d="M2.5 10v4M6 6.5v11M18 6.5v11M21.5 10v4M6 12h12"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    check: '<path d="M5.5 12.5l4 4 9-9.5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
    note: '<path d="M5 19h4L19.5 8.5a2.1 2.1 0 0 0-3-3L6 16v3z"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.5 1.5M9.5 3h5"/>',
    music: '<path d="M9 17.5V5.5l11-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>',
    prev: '<path d="M6 5.5v13"/><path d="M18.5 6 9.5 12l9 6z" fill="currentColor"/>',
    next: '<path d="M18 5.5v13"/><path d="M5.5 6l9 6-9 6z" fill="currentColor"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>'
  };
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;
  /* Logo von Lucas (logo.webp, daraus icon-192.png usw.) */
  const MARK = '<img class="mark" src="icon-192.png" alt="" width="34" height="34">';
  const APP_VERSION = '1.7';
  const IS_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
  const DEVICES = ['Laufband', 'Fahrrad', 'Crosstrainer', 'Stepper', 'Rudergerät'];

  /* ===================== 1RM-Formeln (wie Blatt „Info“ der Excel) ===================== */
  const FORMELN = {
    epley: { name: 'Epley', calc: '1RM = w × (1 + r / 30)', hint: 'Häufigster Standard, gut für etwa 1 bis 10 Wiederholungen.', f: (w, r) => w * (1 + r / 30) },
    brzycki: { name: 'Brzycki', calc: '1RM = w × 36 / (37 − r)', hint: 'Ähnlich genau wie Epley, bei 10 Wiederholungen identisch.', f: (w, r) => w * 36 / (37 - r) },
    lander: { name: 'Lander', calc: '1RM = 100 × w / (101,3 − 2,67123 × r)', hint: 'Liegt meist nahe bei Brzycki.', f: (w, r) => 100 * w / (101.3 - 2.67123 * r) },
    lombardi: { name: 'Lombardi', calc: '1RM = w × r^0,10', hint: 'Überschätzt eher bei vielen Wiederholungen.', f: (w, r) => w * Math.pow(r, 0.1) },
    oconnor: { name: "O'Connor", calc: '1RM = w × (1 + r / 40)', hint: 'Einfache Näherung, etwas unter Epley.', f: (w, r) => w * (1 + 0.025 * r) },
    mayhew: { name: 'Mayhew', calc: '1RM = 100 × w / (52,2 + 41,9 × e^(−0,055 × r))', hint: 'Exponentielles Modell, auch für höhere Wiederholungszahlen.', f: (w, r) => 100 * w / (52.2 + 41.9 * Math.exp(-0.055 * r)) },
    wathan: { name: 'Wathan', calc: '1RM = 100 × w / (48,8 + 53,8 × e^(−0,075 × r))', hint: 'Exponentielles Modell, auch für höhere Wiederholungszahlen.', f: (w, r) => 100 * w / (48.8 + 53.8 * Math.exp(-0.075 * r)) },
    schnitt: { name: 'Durchschnitt', calc: 'Mittelwert der sieben Formeln', hint: 'Gleicht Ausreißer einzelner Formeln aus.', f: null }
  };
  FORMELN.schnitt.f = (w, r) => ['epley', 'brzycki', 'lander', 'lombardi', 'oconnor', 'mayhew', 'wathan'].reduce((a, k) => a + FORMELN[k].f(w, r), 0) / 7;

  /* ===================== Daten ===================== */
  const DEFAULT_SETTINGS = { formula: 'epley', rir: true, step: 2.5, bar: 20, sound: true, vibrate: true, wake: true, coach: true, warmup: true, hidden: [], spotifyPlaylist: '' };
  const EQUIPMENT = ['Langhantel', 'Kurzhantel', 'Maschine', 'Kabel', 'Körpergewicht', 'beliebig', 'Sonstiges'];
  const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];
  const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

  function defaultRest(ex) {
    if (ex.kind === 'cardio') return 0;
    if (ex.kind === 'zeit') return 60;
    const r = parseRange(ex.reps);
    if (!r) return 90;
    if (r.hi <= 8) return 150;
    if (r.hi <= 12) return 90;
    return 60;
  }
  function buildDefaults() {
    const V = window.TG_VORLAGE;
    const exercises = V.uebungen.map(([name, muscle, equipment, sets, reps]) => {
      const kind = /cardio/i.test(name) ? 'cardio' : (/\d\s*s$/i.test(reps.trim()) ? 'zeit' : 'kraft');
      const ex = { id: slug(name), name, muscle, equipment, sets, reps: reps.replace('-', '–'), kind, bw: equipment === 'Körpergewicht', setup: '', note: '' };
      ex.rest = defaultRest(ex);
      return ex;
    });
    const plan = V.plan.map(day => ({
      focus: day.fokus,
      rest: day.fokus === 'Ruhetag',
      items: day.uebungen.map(n => {
        const ex = exercises.find(e => e.name === n);
        return { id: uid(), exId: ex.id, sets: ex.sets, reps: ex.reps, rest: ex.rest };
      })
    }));
    return { settings: Object.assign({}, DEFAULT_SETTINGS, { hidden: [] }), exercises, plan, body: {}, sessions: {} };
  }

  const LS_KEY = 'trainigsgumpel.v1';
  const LS_OLD = 'satzbuch.v1';
  const STAMM = 'stamm';
  const logDoc = date => 'log-' + date.slice(0, 7);
  let S = null;
  let meta = { stamps: {}, dirty: [] };

  function migrate(s) {
    s.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings || {});
    s.settings.hidden = Array.isArray(s.settings.hidden) ? s.settings.hidden.slice() : [];
    s.body = s.body || {};
    s.sessions = s.sessions || {};
    s.exercises = Array.isArray(s.exercises) ? s.exercises : [];
    if (!Array.isArray(s.plan) || s.plan.length !== 7) s.plan = buildDefaults().plan;
    return s;
  }
  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY) || localStorage.getItem(LS_OLD);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && o.S && Array.isArray(o.S.exercises)) {
          S = migrate(o.S);
          meta = { stamps: o.stamps || {}, dirty: Array.isArray(o.dirty) ? o.dirty : [] };
          return;
        }
      }
    } catch (e) { /* Speicher nicht verfügbar */ }
    S = buildDefaults();
  }
  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ S, stamps: meta.stamps, dirty: meta.dirty })); } catch (e) { /* ignorieren */ }
  }
  function commit(docs) {
    const now = Date.now();
    for (const d of docs) {
      meta.stamps[d] = Math.max(now, (meta.stamps[d] || 0) + 1);
      if (!meta.dirty.includes(d)) meta.dirty.push(d);
    }
    invalidate();
    saveLocal();
    scheduleFlush();
  }
  const exById = id => S.exercises.find(e => e.id === id);
  const monthsInSessions = () => [...new Set(Object.keys(S.sessions).map(logDoc))];

  function buildDoc(id) {
    const t = meta.stamps[id] || Date.now();
    if (id === STAMM) return { v: 1, updatedAt: t, settings: S.settings, exercises: S.exercises, plan: S.plan, body: S.body };
    const ym = id.slice(4);
    const sessions = {};
    for (const [d, s] of Object.entries(S.sessions)) if (d.startsWith(ym)) sessions[d] = s;
    return { v: 1, updatedAt: t, sessions };
  }
  function applyDoc(id, data) {
    if (id === STAMM) {
      if (data.settings) { S.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings); S.settings.hidden = Array.isArray(S.settings.hidden) ? S.settings.hidden.slice() : []; }
      if (Array.isArray(data.exercises)) S.exercises = data.exercises;
      if (Array.isArray(data.plan) && data.plan.length === 7) S.plan = data.plan;
      S.body = data.body || {};
    } else if (id.startsWith('log-')) {
      const ym = id.slice(4);
      for (const d of Object.keys(S.sessions)) if (d.startsWith(ym)) delete S.sessions[d];
      Object.assign(S.sessions, data.sessions || {});
    }
  }

  /* ===================== Sync über das Claude-Artifact (privat pro Nutzer) ===================== */
  const sync = { db: null, uid: null, status: 'lokal', writing: false, timer: null, retry: 0 };
  const SYNC_TEXT = { lokal: 'Lokal', verbinde: 'Verbinde', sync: 'Synchron', speichert: 'Speichert', offline: 'Offline', fehler: 'Fehler', voll: 'Voll' };
  const SYNC_TITLE = { lokal: 'Daten nur in diesem Browser', verbinde: 'Verbindung wird aufgebaut', sync: 'Auf allen Geräten gleich', speichert: 'Änderungen werden gespeichert', offline: 'Keine Verbindung, Daten lokal gesichert', fehler: 'Online-Speichern fehlgeschlagen', voll: 'Online-Speicher voll' };
  function setSync(s) {
    sync.status = s;
    const el = $('#syncChip');
    if (el) { el.dataset.s = s; el.title = SYNC_TITLE[s] || ''; el.lastElementChild.textContent = SYNC_TEXT[s] || s; }
  }
  async function initSync() {
    if (!window.claude || typeof window.claude.use !== 'function') { setSync('lokal'); return; }
    setSync('verbinde');
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) { setSync('lokal'); return; }
      const id = await user.id();
      if (!id) { setSync('lokal'); return; }
      sync.db = db; sync.uid = id;
      const timer = setTimeout(() => { if (sync.status === 'verbinde') setSync('offline'); }, 10000);
      db.collection('data/users/' + id).onSnapshot(snap => {
        let changed = false;
        for (const d of snap.docs) {
          const data = d.data();
          if (!data) continue;
          const ts = data.updatedAt || 0;
          if (ts > (meta.stamps[d.id] || 0) && !meta.dirty.includes(d.id)) {
            applyDoc(d.id, clone(data));
            meta.stamps[d.id] = ts;
            changed = true;
          }
        }
        if (!snap.metadata.fromCache) {
          clearTimeout(timer);
          setSync(meta.dirty.length ? 'speichert' : 'sync');
          scheduleFlush();
        }
        if (changed) { invalidate(); saveLocal(); requestRender(); }
      }, err => {
        clearTimeout(timer);
        setSync(err && err.code === 'revoked' ? 'lokal' : 'fehler');
      });
    } catch (e) { setSync('lokal'); }
  }
  function scheduleFlush() {
    if (!sync.db) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(flush, 1200);
  }
  async function flush() {
    if (!sync.db || sync.writing || !meta.dirty.length) return;
    sync.writing = true;
    setSync('speichert');
    let failed = null;
    for (const id of [...meta.dirty]) {
      const body = buildDoc(id);
      try {
        await sync.db.doc('data/users/' + sync.uid + '/' + id).set(clone(body));
        if (body.updatedAt === meta.stamps[id]) meta.dirty = meta.dirty.filter(x => x !== id);
      } catch (e) { failed = e; break; }
    }
    sync.writing = false;
    saveLocal();
    if (failed) {
      const code = failed && failed.code;
      setSync(code === 'quota_exceeded' ? 'voll' : 'fehler');
      if (code === 'quota_exceeded') toast('Der Online-Speicher ist voll. Exportiere ein Backup unter Einstellungen.');
      if (code === 'unavailable' || code === 'resource_exhausted') {
        sync.retry = Math.min(60000, (sync.retry || 4000) * 2);
        clearTimeout(sync.timer);
        sync.timer = setTimeout(flush, sync.retry);
      }
      return;
    }
    sync.retry = 0;
    if (meta.dirty.length) scheduleFlush(); else setSync('sync');
  }

  /* ===================== Statistik ===================== */
  let cache = null;
  const invalidate = () => { cache = null; };

  function bodyAt(date) {
    let best = null, bestD = null;
    for (const [d, kg] of Object.entries(S.body)) if (d <= date && (bestD == null || d > bestD)) { bestD = d; best = kg; }
    if (best == null) { const ds = Object.keys(S.body).sort(); if (ds.length) best = S.body[ds[0]]; }
    return best;
  }
  function effLoad(ex, kg, date) {
    if (ex && ex.bw) { const bw = bodyAt(date); return bw == null ? null : bw + (kg || 0); }
    return kg || 0;
  }
  function e1rm(w, reps, rir) {
    if (!w || !reps) return null;
    let r = reps + (S.settings.rir ? (rir || 0) : 0);
    r = Math.min(30, r);
    if (r <= 1) return w;
    const F = FORMELN[S.settings.formula] || FORMELN.epley;
    return Math.round(F.f(w, r) * 10) / 10;
  }
  function stats() {
    if (cache) return cache;
    const byEx = {};
    const dates = Object.keys(S.sessions).sort();
    for (const date of dates) {
      const s = S.sessions[date];
      for (const it of s.items) {
        const done = it.sets.filter(x => x.done && !x.w);
        if (!done.length) continue;
        const ex = exById(it.exId);
        const kind = ex ? ex.kind : 'kraft';
        const e = { date, sets: done.map(x => ({ kg: x.kg, reps: x.reps, rir: x.rir, dev: x.dev })), top: null, topReps: null, rm: null, vol: 0, total: 0, kind };
        for (const st of done) {
          const reps = st.reps || 0;
          e.total += reps;
          if (kind === 'kraft') {
            const kg = st.kg || 0;
            if (e.top == null || kg > e.top || (kg === e.top && reps > e.topReps)) { e.top = kg; e.topReps = reps; }
            const load = effLoad(ex, kg, date);
            if (load != null) {
              e.vol += load * reps;
              const rm = e1rm(load, reps, st.rir);
              if (rm != null && (e.rm == null || rm > e.rm)) e.rm = rm;
            }
          } else if (e.top == null || reps > e.top) { e.top = reps; }
        }
        if (kind === 'cardio') e.top = e.total;
        // tatsächliche Pause aus den Abhak-Zeitpunkten (Abstand minus ca. 40 s für den Satz selbst)
        const ats = done.map(x => x.at).filter(Boolean).sort((a, b) => a - b);
        const gaps = [];
        for (let k = 1; k < ats.length; k++) { const g = (ats[k] - ats[k - 1]) / 1000 - 40; if (g > 0 && g < 900) gaps.push(g); }
        if (gaps.length >= 2) e.restAvg = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
        (byEx[it.exId] = byEx[it.exId] || []).push(e);
      }
    }
    const prs = [], prMap = {};
    for (const [exId, list] of Object.entries(byEx)) {
      let bTop = null, bReps = null, bRm = null;
      for (const e of list) {
        if (e.kind === 'cardio') continue;
        let type = null;
        if (bTop != null && e.top != null && e.top > bTop) type = e.kind === 'zeit' ? 'zeit' : 'kg';
        else if (e.kind === 'kraft' && bTop != null && e.top === bTop && e.topReps > bReps) type = 'wdh';
        else if (bRm != null && e.rm != null && e.rm > bRm + 0.05) type = 'rm';
        if (type) { prs.push({ date: e.date, exId, type, top: e.top, topReps: e.topReps, rm: e.rm, kind: e.kind }); prMap[e.date + '|' + exId] = type; }
        if (e.top != null && (bTop == null || e.top > bTop || (e.top === bTop && e.topReps > bReps))) { bTop = e.top; bReps = e.topReps; }
        if (e.rm != null) bRm = bRm == null ? e.rm : Math.max(bRm, e.rm);
      }
    }
    prs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    cache = { byEx, prs, prMap };
    return cache;
  }
  function bestOf(exId, beforeDate) {
    const list = (stats().byEx[exId] || []).filter(e => !beforeDate || e.date < beforeDate);
    let top = null, reps = null, rm = null, topDate = null;
    for (const e of list) {
      if (e.top != null && (top == null || e.top > top || (e.top === top && e.topReps > reps))) { top = e.top; reps = e.topReps; topDate = e.date; }
      if (e.rm != null && (rm == null || e.rm > rm)) rm = e.rm;
    }
    return { top, reps, rm, topDate, n: list.length, last: list[list.length - 1] || null };
  }
  function sessionTotals(s) {
    let sets = 0, vol = 0, exN = 0, planned = 0;
    for (const it of s.items) {
      const ex = exById(it.exId);
      const done = it.sets.filter(x => x.done && !x.w);
      planned += it.sets.filter(x => !x.w).length;
      if (done.length) exN++;
      sets += done.length;
      if (ex && ex.kind === 'kraft') for (const st of done) { const l = effLoad(ex, st.kg, s.date); if (l) vol += l * (st.reps || 0); }
    }
    return { sets, vol, exN, planned };
  }
  function estMinutes(items) {
    let sec = 0;
    for (const p of items) {
      const ex = exById(p.exId);
      if (!ex) continue;
      const r = parseRange(p.reps);
      if (ex.kind === 'cardio') { sec += (r ? (r.lo + r.hi) / 2 : 20) * 60; continue; }
      const work = ex.kind === 'zeit' ? (r ? (r.lo + r.hi) / 2 : 45) : 45;
      sec += p.sets * work + Math.max(0, p.sets - 1) * (p.rest || 0) + 90;
    }
    return Math.max(5, Math.round(sec / 300) * 5);
  }
  function nextTraining(fromDate) {
    for (let i = 1; i <= 7; i++) {
      const d = addDays(fromDate, i);
      const day = S.plan[wdIdx(d)];
      if (!day.rest && day.items.length) return { date: d, day };
    }
    return null;
  }

  /* ===================== Coach: Vorschläge nach festen Regeln ===================== */
  /* Gewicht: doppelte Progression im Wiederholungsbereich des Plans. Pause: Abfall der Wdh. und gemessene Pause.
     Allgemein: Trainingspause, Wochenziel, Verhältnis Druck/Zug/Beine, Rekorde. Regeln stehen auch in den Einstellungen. */
  const MUSCLE_PUSH = /brust|trizeps|^schulter/i;
  const MUSCLE_PULL = /rücken|bizeps|hintere schulter/i;
  const MUSCLE_LEGS = /bein|wade|gesäß|adduktor/i;
  function targetFor(exId) {
    for (const d of S.plan) { if (d.rest) continue; const p = d.items.find(x => x.exId === exId); if (p) return { reps: p.reps, rest: p.rest, sets: p.sets }; }
    const ex = exById(exId);
    return ex ? { reps: ex.reps, rest: ex.rest, sets: ex.sets } : null;
  }
  const roundStep = kg => { const s = S.settings.step || 2.5; return Math.max(0, Math.round(kg / s) * s); };
  function exerciseAdvice(exId, beforeDate) {
    const ex = exById(exId);
    if (!ex || ex.kind === 'cardio') return [];
    const list = (stats().byEx[exId] || []).filter(e => !beforeDate || e.date < beforeDate);
    if (!list.length) return [];
    const L = list[list.length - 1];
    const tg = targetFor(exId);
    const r = parseRange(tg ? tg.reps : ex.reps);
    if (!r) return [];
    const sets = L.sets;
    const out = [];
    if (ex.kind === 'zeit') {
      if (sets.length >= 2 && sets.every(s => (s.reps || 0) >= r.hi)) out.push({ type: 'up-time', ex, text: `Alle Sätze ${nf(r.hi)} s oder länger gehalten.` });
      return out;
    }
    const kg = Math.max(...sets.map(s => s.kg || 0));
    const rirs = sets.map(s => s.rir).filter(v => v != null);
    const minRir = rirs.length ? Math.min(...rirs) : null;
    const allTop = sets.length >= 2 && sets.every(s => (s.reps || 0) >= r.hi);
    const below = sets.filter(s => (s.reps || 0) < r.lo).length;
    const easy = sets.length >= 2 && rirs.length === sets.length && minRir >= 3 && sets.every(s => (s.reps || 0) >= r.lo);
    // Gewicht
    if (ex.bw && !kg) {
      if (allTop) out.push({ type: 'up', ex, text: `Alle Sätze mit ${nf(r.hi)} oder mehr Wdh.`, bwOnly: true });
    } else if ((allTop && (minRir == null || minRir >= 1)) || easy) {
      out.push({ type: 'up', ex, kg: roundStep(kg + S.settings.step), from: kg, text: allTop ? `Letztes Mal alle Sätze mit ${nf(r.hi)} oder mehr Wdh.` : `Letztes Mal in jedem Satz noch ${minRir} oder mehr Wdh. Luft.` });
    } else if (below >= 2 || (below >= 1 && minRir === 0 && (sets[0].reps || 0) < r.lo)) {
      const to = roundStep(kg * 0.95);
      if (to < kg) out.push({ type: 'down', ex, kg: to, from: kg, text: `Letztes Mal ${below} ${below === 1 ? 'Satz' : 'Sätze'} unter ${nf(r.lo)} Wdh.` });
    } else if (list.length >= 3) {
      const l3 = list.slice(-3);
      if (l3.every(e => e.top === l3[0].top) && l3[2].topReps <= l3[0].topReps && l3[2].total <= l3[0].total) {
        out.push({ type: 'stall', ex, kg: roundStep(kg * 0.9), from: kg, text: `Seit 3 Trainings ${kgf(kg)} kg ohne mehr Wdh.` });
      }
    }
    // Pause
    const rest = tg ? tg.rest : ex.rest;
    const first = sets[0], last = sets[sets.length - 1];
    const sameKg = sets.every(s => (s.kg || 0) === (first.kg || 0));
    if (sets.length >= 3 && sameKg && first.reps && (first.reps - (last.reps || 0)) / first.reps >= 0.25 && rest < 300) {
      out.push({ type: 'rest-up', ex, rest: Math.min(300, rest + 30), from: rest, text: `Letztes Mal fielen die Wdh. von ${first.reps} auf ${last.reps}.` });
    } else if (sets.length >= 3 && sameKg && sets.every(s => s.reps === first.reps) && minRir != null && minRir >= 2 && r.hi >= 15 && rest > 60) {
      out.push({ type: 'rest-down', ex, rest: rest - 15, from: rest, text: 'Letztes Mal alle Sätze gleich stark und noch Luft.' });
    }
    if (L.restAvg && rest && L.restAvg > rest + 60) {
      const real = Math.min(300, Math.round(L.restAvg / 15) * 15);
      out.push({ type: 'rest-real', ex, rest: real, from: rest, real: L.restAvg, text: `Gemessen hast du im Schnitt ${clock(L.restAvg)} pausiert, geplant sind ${clock(rest)}.` });
    }
    return out;
  }
  function adviceTip(a) {
    const n = a.ex.name;
    switch (a.type) {
      case 'up': return a.bwOnly
        ? { prio: 2, kind: 'up', title: `${n}: schwerer machen`, text: `${a.text} Nimm ${kgf(S.settings.step)} kg Zusatzgewicht oder eine schwerere Variante.` }
        : { prio: 2, kind: 'up', title: `${n}: ${kgf(a.kg)} kg`, text: `${a.text} Beim nächsten Mal von ${kgf(a.from)} auf ${kgf(a.kg)} kg.` };
      case 'up-time': return { prio: 3, kind: 'up', title: `${n}: länger halten`, text: `${a.text} Versuch 15 s mehr oder eine schwerere Variante.` };
      case 'down': return { prio: 2, kind: 'down', title: `${n}: ${kgf(a.kg)} kg`, text: `${a.text} Bleib bei ${kgf(a.from)} kg oder geh auf ${kgf(a.kg)} kg, bis alle Sätze im Bereich liegen.` };
      case 'stall': return { prio: 3, kind: 'down', title: `${n}: Stillstand`, text: `${a.text} Mach eine leichtere Woche mit ${kgf(a.kg)} kg und steigere dann wieder, oder tausch die Übung für 4 Wochen.` };
      case 'rest-up': return { prio: 3, kind: 'rest', title: `${n}: Pause ${clock(a.rest)}`, text: `${a.text} Mit 30 s mehr Pause schaffst du in den letzten Sätzen mehr Wdh.`, act: { ex: a.ex.id, rest: a.rest } };
      case 'rest-down': return { prio: 5, kind: 'rest', title: `${n}: Pause ${clock(a.rest)}`, text: `${a.text} 15 s weniger Pause reichen und sparen Zeit.`, act: { ex: a.ex.id, rest: a.rest } };
      case 'rest-real': return { prio: 4, kind: 'rest', title: `${n}: Pause ${clock(a.rest)}`, text: `${a.text} Stell den Timer auf deine echte Pause oder starte früher in den nächsten Satz.`, act: { ex: a.ex.id, rest: a.rest } };
      default: return null;
    }
  }
  function coachTips() {
    const t = today();
    const tips = [];
    const st = stats();
    const trained = Object.keys(S.sessions).filter(d => sessionTotals(S.sessions[d]).sets).sort();
    // lange Pause
    if (trained.length) {
      const gap = Math.round((fromIso(t) - fromIso(trained[trained.length - 1])) / 864e5);
      if (gap >= 10) tips.push({ prio: 1, kind: 'info', title: `${gap} Tage ohne Training`, text: 'Steig mit etwa 10 % weniger Gewicht ein und steigere dich über zwei Trainings wieder.' });
    }
    // Übungen des nächsten Trainings
    const wd = wdIdx(t);
    const todayDay = S.plan[wd];
    const next = S.sessions[t] ? nextTraining(t) : (!todayDay.rest && todayDay.items.length ? { date: t, day: todayDay } : nextTraining(t));
    const exIds = next ? [...new Set(next.day.items.map(p => p.exId))] : Object.keys(st.byEx);
    for (const id of exIds) for (const a of exerciseAdvice(id, next ? next.date : null)) { const tip = adviceTip(a); if (tip) tips.push(tip); }
    // Wochenziel
    const mon = addDays(t, -wd);
    let plannedPast = 0, plannedAll = 0, done = 0;
    const open = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      const planned = !S.plan[i].rest && S.plan[i].items.length > 0;
      const did = !!(S.sessions[d] && sessionTotals(S.sessions[d]).sets);
      if (planned) plannedAll++;
      if (planned && i < wd) plannedPast++;
      if (did) done++;
      if (planned && !did && i >= wd) open.push(`${WDK[i]} ${S.plan[i].focus}`);
    }
    if (plannedAll && done >= plannedAll) tips.push({ prio: 6, kind: 'good', title: 'Wochenziel geschafft', text: `${done} von ${plannedAll} Einheiten in KW ${isoWeek(t)}.` });
    else if (plannedPast > done) tips.push({ prio: 4, kind: 'info', title: `Diese Woche ${done} von ${plannedAll}`, text: open.length ? `Noch offen: ${open.join(', ')}. Ein verpasstes Training kannst du am nächsten Ruhetag nachholen.` : 'Die geplanten Tage sind vorbei. Nächste Woche neu angreifen.' });
    // Verhältnis Druck, Zug, Beine (letzte 4 Wochen, Sätze)
    const from = addDays(t, -28);
    let push = 0, pull = 0, legs = 0;
    for (const [d, s] of Object.entries(S.sessions)) {
      if (d < from) continue;
      for (const it of s.items) {
        const ex = exById(it.exId); if (!ex || ex.kind !== 'kraft') continue;
        const n = it.sets.filter(x => x.done).length;
        if (MUSCLE_PULL.test(ex.muscle)) pull += n; else if (MUSCLE_PUSH.test(ex.muscle)) push += n; else if (MUSCLE_LEGS.test(ex.muscle)) legs += n;
      }
    }
    if (push + pull >= 20 && pull < push * 0.7) tips.push({ prio: 4, kind: 'info', title: 'Mehr Zug-Übungen', text: `In 4 Wochen ${push} Sätze Brust, Schulter, Trizeps, aber nur ${pull} Sätze Rücken und Bizeps. Ein Satz mehr Latzug oder Rudern gleicht das aus.` });
    else if (push + pull >= 20 && push < pull * 0.7) tips.push({ prio: 4, kind: 'info', title: 'Mehr Druck-Übungen', text: `In 4 Wochen ${pull} Sätze Rücken und Bizeps, aber nur ${push} Sätze Brust, Schulter, Trizeps.` });
    if (push + pull + legs >= 30 && legs < (push + pull) * 0.4) tips.push({ prio: 4, kind: 'info', title: 'Beine kommen zu kurz', text: `In 4 Wochen ${legs} Sätze Beine gegen ${push + pull} Sätze Oberkörper.` });
    // Körpergewicht fehlt
    if (!Object.keys(S.body).length && Object.keys(st.byEx).some(id => { const e = exById(id); return e && e.bw && e.kind === 'kraft'; })) {
      tips.push({ prio: 5, kind: 'info', title: 'Körpergewicht fehlt', text: 'Trag es im Kalender ein, dann rechnet die App bei Körpergewichtsübungen 1RM und Volumen richtig.' });
    }
    // Rekorde dieser Woche
    const prW = st.prs.filter(p => p.date >= mon);
    if (prW.length) tips.push({ prio: 6, kind: 'good', title: `${prW.length} ${prW.length === 1 ? 'neuer Rekord' : 'neue Rekorde'} diese Woche`, text: [...new Set(prW.map(p => (exById(p.exId) || {}).name).filter(Boolean))].join(', ') + '.' });
    return tips.sort((a, b) => a.prio - b.prio);
  }
  const TIP_ICON = { up: 'up', down: 'down', rest: 'timer', info: 'info', good: 'check' };
  function tipRow(tip) {
    return `<div class="tip"><span class="tip-ic k-${tip.kind}">${ic(TIP_ICON[tip.kind] || 'info', 's')}</span>
      <div class="tip-body"><b>${esc(tip.title)}</b><p>${esc(tip.text)}</p>
      ${tip.act ? `<button class="tip-btn" type="button" data-act="coachRest" data-ex="${esc(tip.act.ex)}" data-rest="${tip.act.rest}">Pause im Plan auf ${clock(tip.act.rest)}</button>` : ''}</div></div>`;
  }
  function coachSection() {
    if (!S.settings.coach) return '';
    const tips = coachTips();
    const shown = ui.coachAll ? tips : tips.slice(0, 3);
    return `<section class="section"><div class="sec-head"><p class="eyebrow">Coach</p>${tips.length > 3 ? `<button class="link-btn" type="button" data-act="coachMore">${ui.coachAll ? 'Weniger' : `Alle ${tips.length}`}</button>` : ''}</div>
      ${tips.length ? `<div class="tips">${shown.map(tipRow).join('')}</div>` : Object.keys(S.sessions).length ? '<p class="hint">Gerade nichts zu verbessern. Weiter so.</p>' : hintBox('coach', 'Nach den ersten Trainings kommen hier Vorschläge zu Gewicht, Pausen und deiner Trainingswoche.')}
    </section>`;
  }

  /* ===================== Spotify: Playlist-Knopf und Steuerung (Web API, PKCE ohne Client-Secret) ===================== */
  const SPV = () => (window.TG_VORLAGE && window.TG_VORLAGE.spotify) || {};
  const SP = { tok: null, state: null, timer: null };
  const SP_SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  const spClientId = () => SPV().clientId || '';
  const spRedirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const spAvailable = () => !IS_CLAUDE && !!spClientId() && !!(window.crypto && crypto.subtle);
  const spConnected = () => spAvailable() && !!(SP.tok && SP.tok.refresh);
  const playlistUrl = () => S.settings.spotifyPlaylist || SPV().playlist || '';
  const playlistName = () => S.settings.spotifyPlaylist ? 'Deine Gym-Playlist' : (SPV().playlistName || 'Gym-Playlist');
  function playlistUri() {
    const u = playlistUrl();
    if (/^spotify:playlist:/.test(u)) return u.split('?')[0];
    const m = u.match(/playlist[/:]([A-Za-z0-9]+)/);
    return m ? 'spotify:playlist:' + m[1] : null;
  }
  function spLoad() { try { SP.tok = JSON.parse(localStorage.getItem('tg.spotify') || 'null'); } catch (e) { SP.tok = null; } }
  function spSave() { try { if (SP.tok) localStorage.setItem('tg.spotify', JSON.stringify(SP.tok)); else localStorage.removeItem('tg.spotify'); } catch (e) { /* egal */ } }
  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  async function spConnect() {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    // Der Prüfschlüssel reist im state mit: Auf dem iPhone landet die Rückleitung oft in einem anderen Fenster als die App.
    const state = `tg.${b64url(crypto.getRandomValues(new Uint8Array(9)))}.${isStandalone() ? 's' : 'b'}.${verifier}`;
    try { localStorage.setItem('tg.spotify.state', state); if (isStandalone()) localStorage.setItem('tg.spotify.pending', '1'); } catch (e) { /* egal */ }
    const p = new URLSearchParams({ client_id: spClientId(), response_type: 'code', redirect_uri: spRedirect(), code_challenge_method: 'S256', code_challenge: challenge, scope: SP_SCOPES, state });
    location.href = 'https://accounts.spotify.com/authorize?' + p.toString();
  }
  async function spToken(params) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(Object.assign({ client_id: spClientId() }, params)).toString()
    });
    if (!r.ok) { const e = new Error('token'); e.status = r.status; throw e; }
    return r.json();
  }
  function spStore(j) {
    SP.tok = { access: j.access_token, refresh: j.refresh_token || (SP.tok && SP.tok.refresh), exp: Date.now() + (j.expires_in || 3600) * 1000 };
    spSave();
    try { localStorage.removeItem('tg.spotify.state'); localStorage.removeItem('tg.spotify.pending'); } catch (e) { /* egal */ }
  }
  async function spRefresh() {
    try { spStore(await spToken({ grant_type: 'refresh_token', refresh_token: SP.tok.refresh })); }
    catch (e) {
      if (e.status === 400 || e.status === 401) { SP.tok = null; spSave(); toast('Spotify-Verbindung abgelaufen. Bitte neu verbinden.'); }
      throw e;
    }
  }
  async function spFetch(path, opts = {}) {
    if (!SP.tok) { const e = new Error('nicht verbunden'); e.status = 0; throw e; }
    if (!SP.tok.access || Date.now() > SP.tok.exp - 60000) await spRefresh();
    const go = () => fetch('https://api.spotify.com/v1' + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + SP.tok.access }, opts.body ? { 'Content-Type': 'application/json' } : {}) }));
    let r = await go();
    if (r.status === 401) { await spRefresh(); r = await go(); }
    return r;
  }
  async function spHandleCallback() {
    const q = new URLSearchParams(location.search);
    const state = q.get('state') || '';
    if (!state.startsWith('tg.')) return;
    history.replaceState(null, '', location.pathname + '#einstellungen');
    ui.animate = true; render();
    if (q.get('error') || !q.get('code')) { toast('Spotify-Verbindung abgebrochen.'); return; }
    const parts = state.split('.');
    const verifier = parts.slice(3).join('.');
    let mine = false;
    try { mine = localStorage.getItem('tg.spotify.state') === state; } catch (e) { /* egal */ }
    try {
      const j = await spToken({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: spRedirect(), code_verifier: verifier });
      if (!mine && parts[2] === 's' && !isStandalone()) { transferSheet(j.refresh_token); return; }
      spStore(j);
      toast('Spotify verbunden');
      render();
    } catch (e) { toast('Spotify-Verbindung hat nicht geklappt. Versuch es noch einmal.'); }
  }
  function transferSheet(code) {
    ui.transferCode = code;
    openSheet(`<div class="sheet-head"><h2 class="display m">Fast fertig</h2></div>
      <p class="hint">Spotify ist verbunden, aber dieses Fenster gehört nicht zur installierten App. So kommt die Verbindung rüber:</p>
      <ol class="hint steps"><li>Tippe auf „Code kopieren“.</li><li>Schließ dieses Fenster oben mit „Fertig“.</li><li>In TrainigsGumpel erscheint ein Feld, dort einfügen und „Verbinden“ tippen.</li></ol>
      <button class="btn btn-primary btn-block" type="button" data-act="spCopy">Code kopieren</button>`);
  }
  function pasteSheet() {
    if ($('#sheetRoot').firstChild) return;
    openSheet(`<div class="sheet-head"><h2 class="display m">Spotify verbinden</h2><button class="icon-btn" type="button" data-act="spPasteLater" aria-label="Schließen">${ic('close')}</button></div>
      <p class="hint">Füge hier den Code aus dem Spotify-Fenster ein.</p>
      <textarea class="input" id="spCode" placeholder="Code einfügen" autocomplete="off"></textarea>
      <button class="btn btn-primary btn-block" type="button" data-act="spPaste">Verbinden</button>`);
  }
  function maybePaste() {
    let pending = false;
    try { pending = localStorage.getItem('tg.spotify.pending') === '1'; } catch (e) { /* egal */ }
    if (pending && spAvailable() && !spConnected() && isStandalone()) pasteSheet();
  }
  const spErrText = st => st === 403 ? 'Steuerung braucht Spotify Premium' : st === 429 ? 'Kurz warten, zu viele Anfragen' : st === 0 ? 'Keine Verbindung' : 'Spotify antwortet gerade nicht';
  async function spPoll() {
    if (!spConnected() || route() !== 'training' || document.visibilityState !== 'visible') return;
    try {
      const r = await spFetch('/me/player');
      if (r.status === 204) SP.state = { idle: true };
      else if (r.ok) {
        const j = await r.json();
        const it = j.item || {};
        const imgs = (it.album && it.album.images) || [];
        SP.state = { playing: !!j.is_playing, title: it.name || '', artist: (it.artists || []).map(a => a.name).join(', '), art: (imgs[imgs.length - 1] || {}).url || '' };
      } else SP.state = { err: r.status };
    } catch (e) { SP.state = { err: e.status || 0 }; }
    updatePlayer();
  }
  function spStartPoll() { if (!SP.timer) { SP.timer = setInterval(spPoll, 5000); spPoll(); } }
  function spStopPoll() { clearInterval(SP.timer); SP.timer = null; }
  function openExternal(url) {
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function updatePlayer() {
    const el = $('#player');
    if (!el || !S) return;
    const show = route() === 'training' && !!curSession() && !!playlistUrl();
    el.hidden = !show;
    document.body.classList.toggle('has-player', show);
    if (!show) { spStopPoll(); return; }
    const link = playlistUrl();
    if (!spConnected()) {
      spStopPoll();
      el.innerHTML = `<div class="wrap player-in"><span class="pl-ic">${ic('music')}</span>
        <span class="pl-meta"><b>${esc(playlistName())}</b><small>${spAvailable() ? 'Songs steuern: in den Einstellungen verbinden' : 'In Spotify öffnen'}</small></span>
        <a class="pl-btn wide" href="${esc(link)}" target="_blank" rel="noopener">Öffnen</a></div>`;
      return;
    }
    spStartPoll();
    const st = SP.state || {};
    const meta = st.title ? `<b>${esc(st.title)}</b><small>${esc(st.artist)}</small>`
      : st.err != null ? `<b>Spotify</b><small>${esc(spErrText(st.err))}</small>`
      : `<b>Gerade läuft nichts</b><small>${esc(playlistName())}</small>`;
    const art = st.art && /^https:\/\//.test(st.art) ? `<img class="pl-art" src="${esc(st.art)}" alt="">` : `<span class="pl-ic">${ic('music')}</span>`;
    el.innerHTML = `<div class="wrap player-in">${art}<span class="pl-meta">${meta}</span>
      ${st.title ? `<button class="pl-btn" type="button" data-act="spPrev" aria-label="Vorheriger Song">${ic('prev')}</button>
        <button class="pl-btn main" type="button" data-act="spToggle" aria-label="${st.playing ? 'Pause' : 'Abspielen'}">${ic(st.playing ? 'pause' : 'play')}</button>
        <button class="pl-btn" type="button" data-act="spNext" aria-label="Nächster Song">${ic('next')}</button>`
        : `<button class="pl-btn wide" type="button" data-act="spStart">Playlist starten</button>`}</div>`;
  }
  async function spCommand(method, path, body) {
    try {
      const r = await spFetch(path, { method, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 404) { toast('Kein aktives Spotify-Gerät. Ich öffne die Playlist, dann einmal Play tippen.'); openExternal(playlistUrl()); return; }
      if (r.status === 403) { toast('Das geht nur mit Spotify Premium.'); return; }
      if (!r.ok && r.status !== 204) { toast(spErrText(r.status)); return; }
      if (SP.state && path.includes('pause')) SP.state.playing = false;
      if (SP.state && path.endsWith('/play')) SP.state.playing = true;
      updatePlayer();
      setTimeout(spPoll, 450);
    } catch (e) { toast(spErrText(e.status || 0)); }
  }

  /* ===================== Hilfetexte mit X ===================== */
  const hintHidden = id => (S.settings.hidden || []).includes(id);
  function hintBox(id, html, cls = '') {
    if (hintHidden(id)) return '';
    return `<div class="hint-box ${cls}" data-hint="${id}"><div class="hint-text">${html}</div>
      <button class="hint-x" type="button" data-act="hideHint" data-id="${id}" aria-label="Hinweis ausblenden" title="Ausblenden">${ic('close', 's')}</button></div>`;
  }

  /* ===================== Darstellung einzelner Werte ===================== */
  function setText(ex, st) {
    const kind = ex ? ex.kind : 'kraft';
    if (kind === 'cardio') return (st.reps != null ? `${nf(st.reps)} min` : '– min') + (st.dev ? ` · ${st.dev}` : '');
    if (kind === 'zeit') return (st.reps != null ? `${nf(st.reps)} s` : '– s') + (st.kg ? ` · +${kgf(st.kg)} kg` : '');
    const reps = st.reps ?? '–';
    if (ex && ex.bw) return st.kg ? `+${kgf(st.kg)} kg × ${reps}` : `${reps} Wdh.`;
    return `${st.kg == null ? '–' : kgf(st.kg)} kg × ${reps}`;
  }
  function prText(pr) {
    const ex = exById(pr.exId);
    if (pr.type === 'zeit') return `${nf(pr.top)} s`;
    if (pr.type === 'rm') return `1RM ${nf(pr.rm, 1)} kg`;
    if (ex && ex.bw && !pr.top) return `${pr.topReps} Wdh.`;
    return `${kgf(pr.top)} kg × ${pr.topReps}`;
  }
  const PR_LABEL = { kg: 'Gewicht', wdh: 'Wdh.', rm: '1RM', zeit: 'Zeit' };
  function plateMath(kg) {
    const bar = S.settings.bar || 20;
    if (kg == null || kg < bar) return null;
    let side = (kg - bar) / 2;
    const out = [];
    for (const p of PLATES) { while (side >= p - 1e-9) { out.push(p); side = Math.round((side - p) * 1000) / 1000; } }
    return { plates: out, rest: side };
  }

  /* ===================== UI-Zustand ===================== */
  const ui = {
    lastTab: 'heute', trainDate: null, openItem: null, activeSet: {}, noteOpen: {}, bumped: {}, prSeen: {},
    calMonth: today().slice(0, 7), calDay: today(), planOpen: new Set([wdIdx(today())]),
    prog: { exId: null, metric: '1rm', range: 'alle', sortKey: 'last', sortDir: 'desc', muscle: 'alle' },
    ex: { q: '', sort: 'name', muscle: 'alle' },
    psEdit: null, exEdit: null
  };
  const ROUTES = {
    heute: { title: 'Heute', tab: true }, kalender: { title: 'Kalender', tab: true }, plan: { title: 'Wochenplan', tab: true },
    fortschritt: { title: 'Fortschritt', tab: true }, uebungen: { title: 'Übungen', tab: true },
    training: { title: 'Training' }, einstellungen: { title: 'Einstellungen' }
  };
  const TABS = [['heute', 'Heute', 'today'], ['kalender', 'Kalender', 'cal'], ['plan', 'Plan', 'plan'], ['fortschritt', 'Fortschritt', 'chart'], ['uebungen', 'Übungen', 'dumbbell']];
  function route() { const h = (location.hash || '').slice(1); return ROUTES[h] ? h : 'heute'; }
  function go(r) { if (location.hash !== '#' + r) location.hash = r; else render(); }
  function curSession() {
    if (ui.trainDate && S.sessions[ui.trainDate]) return S.sessions[ui.trainDate];
    const live = Object.values(S.sessions).find(s => s.status === 'laufend');
    if (live) { ui.trainDate = live.date; return live; }
    return null;
  }

  /* ===================== Rendern ===================== */
  let pendingRender = false;
  const isEditing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#view, #sheetRoot') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  function requestRender() { if (isEditing() || $('#sheetRoot').firstChild) { pendingRender = true; return; } render(); }
  let laterTimer = null;
  function later() { clearTimeout(laterTimer); laterTimer = setTimeout(() => { if (!isEditing()) render(); else pendingRender = true; }, 180); }

  function render() {
    pendingRender = false;
    let r = route();
    if (r === 'training' && !curSession()) { history.replaceState(null, '', '#heute'); r = 'heute'; }
    document.body.classList.toggle('no-tabs', !ROUTES[r].tab);
    if (ROUTES[r].tab) ui.lastTab = r;
    $('#topIn').innerHTML = headerHtml(r);
    for (const b of $$('.tab')) b.setAttribute('aria-current', b.dataset.r === r ? 'page' : 'false');
    const view = $('#view');
    view.innerHTML = VIEWS[r]();
    ui.justDone = null; ui.justOpened = null;
    if (ui.animate) {
      // Einblenden nur beim Seitenwechsel, nicht bei jedem Antippen
      ui.animate = false;
      view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
      clearTimeout(ui.enterTimer);
      ui.enterTimer = setTimeout(() => view.classList.remove('enter'), 1200);
      const tab = $(`.tab[data-r="${r}"]`);
      if (tab) { tab.classList.remove('bump'); void tab.offsetWidth; tab.classList.add('bump'); }
      countUp(view);
    }
    setSync(sync.status);
    updateWake();
    updatePlayer();
  }
  function countUp(root) {
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = $$('[data-count]', root);
    if (!els.length) return;
    const t0 = performance.now(), dur = 750;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      for (const el of els) el.textContent = nf(Math.round(Number(el.dataset.count) * e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function headerHtml(r) {
    const sync = `<span class="sync num" id="syncChip" data-s="lokal"><i></i><span></span></span>`;
    if (r === 'training') {
      const s = curSession();
      const live = s && s.status === 'laufend' && s.start;
      return `<button class="icon-btn" type="button" data-act="back" aria-label="Zurück">${ic('back')}</button>
        <div class="top-title"><h1>Training</h1><p>${s ? esc(fmtShort(s.date) + ' · ' + s.focus) : ''}</p></div>
        ${live ? `<span class="clock" id="elapsed" title="Trainingsdauer">${clock((Date.now() - s.start) / 1000)}</span>` : sync}`;
    }
    if (r === 'einstellungen') {
      return `<button class="icon-btn" type="button" data-act="back" aria-label="Zurück">${ic('back')}</button>
        <div class="top-title"><h1>Einstellungen</h1><p>TrainigsGumpel</p></div>${sync}`;
    }
    const t = today();
    const sub = r === 'heute' ? `${fmtLong(t)} · KW ${isoWeek(t)}` : 'TrainigsGumpel';
    return `${MARK}<div class="top-title"><h1>${ROUTES[r].title}</h1><p>${esc(sub)}</p></div>${sync}
      <button class="icon-btn" type="button" data-act="go" data-r="einstellungen" aria-label="Einstellungen">${ic('sliders')}</button>`;
  }
  function renderTabs() {
    $('#tabsIn').innerHTML = TABS.map(([r, label, icon]) =>
      `<button class="tab" type="button" data-act="go" data-r="${r}" aria-current="false">${ic(icon)}<span>${label}</span></button>`).join('');
  }

  /* ---------- Heute ---------- */
  function viewHeute() {
    const t = today();
    const wd = wdIdx(t);
    const day = S.plan[wd];
    const sess = S.sessions[t];
    const out = [];
    const stale = Object.values(S.sessions).find(s => s.status === 'laufend' && s.date !== t);
    if (stale) out.push(`<div class="nudge"><span>Das Training vom ${esc(fmtShort(stale.date))} ist noch offen.</span><button type="button" data-act="finishStale" data-date="${stale.date}">Abschließen</button></div>`);
    if (!IS_CLAUDE) {
      const lb = S.settings.lastBackup;
      const ago = lb ? Math.round((fromIso(t) - fromIso(lb)) / 864e5) : null;
      if (Object.keys(S.sessions).length >= 4 && (ago == null || ago >= 21)) {
        out.push(`<div class="nudge"><span>${ago == null ? 'Noch kein Backup gemacht.' : `Letztes Backup vor ${ago} Tagen.`} Deine Trainings liegen nur auf diesem Handy.</span><button type="button" data-act="exportJson">Backup</button></div>`);
      }
    }

    if (sess && sess.status === 'laufend') {
      const tot = sessionTotals(sess);
      out.push(`<section class="card focus-card">
        <p class="eyebrow" style="color:var(--rest)">Läuft${sess.start ? ' seit ' + fmtTime(sess.start) + ' Uhr' : ''}</p>
        <h2 class="display xl">${esc(sess.focus)}</h2>
        <div class="meta num"><span><b>${tot.sets}</b> von ${tot.planned} Sätzen</span><span><b>${sess.items.length}</b> Übungen</span></div>
        <button class="btn btn-primary btn-block" type="button" data-act="openTraining" data-date="${t}">${ic('play')} Weiter trainieren</button>
      </section>`);
    } else if (sess) {
      const tot = sessionTotals(sess);
      const prN = stats().prs.filter(p => p.date === t).length;
      out.push(`<section class="card focus-card">
        <p class="eyebrow" style="color:var(--done)">Heute erledigt</p>
        <h2 class="display xl">${esc(sess.focus)}</h2>
        <div class="meta num">${sess.start && sess.end ? `<span><b>${minutes(sess.end - sess.start)}</b> min</span>` : ''}<span><b>${tot.sets}</b> Sätze</span><span><b>${nf(Math.round(tot.vol))}</b> kg Volumen</span>${prN ? `<span><b>${prN}</b> ${prN === 1 ? 'Rekord' : 'Rekorde'}</span>` : ''}</div>
        <button class="btn btn-block" type="button" data-act="openTraining" data-date="${t}">Training ansehen</button>
      </section>`);
    } else if (!day.rest && day.items.length) {
      const items = day.items.map(p => ({ p, ex: exById(p.exId) })).filter(x => x.ex);
      out.push(`<section class="card focus-card">
        <p class="eyebrow">Heute dran · ${WD[wd]}</p>
        <h2 class="display xl">${esc(day.focus)}</h2>
        <div class="meta num"><span><b>${items.length}</b> Übungen</span><span>ca. <b>${estMinutes(day.items)}</b> min</span></div>
        <div class="ex-mini">${items.map((x, i) => `<span class="idx">${i + 1}</span><span>${esc(x.ex.name)}</span><span>${esc(targetText(x.p.sets, x.p.reps, x.ex.kind))}</span>`).join('')}</div>
        <button class="btn btn-primary btn-block" type="button" data-act="startWith" data-date="${t}" data-day="${wd}">${ic('play')} Training starten</button>
        ${playlistUrl() ? `<a class="link-btn music-link" href="${esc(playlistUrl())}" target="_blank" rel="noopener">${ic('music', 's')} ${esc(playlistName())} in Spotify</a>` : ''}
      </section>`);
    } else {
      const nx = nextTraining(t);
      out.push(`<section class="card focus-card">
        <p class="eyebrow">${WD[wd]}</p>
        <h2 class="display xl" style="color:var(--fg-2)">Ruhetag</h2>
        <p class="hint">${nx ? `Nächstes Training: <b style="color:var(--fg)">${esc(WD[wdIdx(nx.date)])} · ${esc(nx.day.focus)}</b>` : 'Im Plan ist diese Woche kein Training eingetragen.'}</p>
        <button class="btn btn-block" type="button" data-act="startPick" data-date="${t}">Trotzdem trainieren</button>
      </section>`);
    }

    out.push(coachSection());

    // Wochenleiste
    const mon = addDays(t, -wd);
    let doneN = 0, plannedN = 0, setsW = 0, volW = 0;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      const s = S.sessions[d];
      const tot = s ? sessionTotals(s) : null;
      const trained = !!(tot && tot.sets);
      const planned = !S.plan[i].rest && S.plan[i].items.length > 0;
      if (planned) plannedN++;
      if (trained) { doneN++; setsW += tot.sets; volW += tot.vol; }
      days.push(`<button type="button" class="wday ${trained ? 'trained' : ''} ${planned ? 'planned' : ''} ${d === t ? 'is-today' : ''}" data-act="calDay" data-date="${d}" aria-label="${esc(fmtLong(d))}">${WDK[i]}<b>${fromIso(d).getDate()}</b><i></i></button>`);
    }
    out.push(`<section class="section"><div class="sec-head"><p class="eyebrow">Diese Woche · KW ${isoWeek(t)}</p><button class="link-btn" type="button" data-act="go" data-r="kalender">Kalender</button></div>
      <div class="week">${days.join('')}</div>
      <div class="kpis">
        <div class="kpi"><span>Einheiten</span><b>${doneN}<small style="font-size:16px;color:var(--muted)"> / ${plannedN}</small></b></div>
        <div class="kpi"><span>Sätze</span><b data-count="${setsW}">${setsW}</b></div>
        <div class="kpi"><span>Volumen</span><b data-count="${Math.round(volW)}">${nf(Math.round(volW))}</b><small>kg</small></div>
      </div></section>`);

    out.push(weekChartSection());

    const prs = stats().prs.slice(0, 5);
    if (prs.length) {
      out.push(`<section class="section"><div class="sec-head"><p class="eyebrow">Letzte Rekorde</p><button class="link-btn" type="button" data-act="go" data-r="fortschritt">Fortschritt</button></div>
        <div class="list">${prs.map(prRow).join('')}</div></section>`);
    }
    if (!Object.keys(S.sessions).length) {
      out.push(hintBox('start', `<b>So funktioniert's</b>
        <span>Dein Plan aus der Excel ist geladen: Montag Oberkörper, Dienstag Unterkörper, Freitag Ganzkörper. Starte das Training, trag pro Satz Gewicht, Wiederholungen und RIR ein und hak ihn ab. Danach läuft die Pause automatisch.</span>
        <span>Ab dem zweiten Training einer Übung stehen die Werte vom letzten Mal schon drin, und neue Rekorde werden markiert.</span>`, 'hint-card'));
    }
    return out.join('');
  }
  /* Wochen-Graph auf der Startseite: Volumen, Sätze oder Einheiten je Kalenderwoche */
  function weekSeries(n) {
    const t = today();
    const mon0 = addDays(t, -wdIdx(t));
    const res = [];
    for (let k = n - 1; k >= 0; k--) {
      const mon = addDays(mon0, -7 * k);
      let vol = 0, sets = 0, cnt = 0;
      for (let i = 0; i < 7; i++) {
        const s = S.sessions[addDays(mon, i)];
        if (!s) continue;
        const tot = sessionTotals(s);
        if (tot.sets) { cnt++; sets += tot.sets; vol += tot.vol; }
      }
      res.push({ mon, kw: isoWeek(mon), vol: Math.round(vol), sets, cnt, cur: k === 0 });
    }
    return res;
  }
  function weekBarsSvg(weeks, m, planned, sel) {
    const view = $('#view');
    const cs = view ? getComputedStyle(view) : null;
    const W = Math.round(Math.max(260, Math.min(540, view ? view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 26 : 320)));
    const H = 156, L = 38, R = 8, T = 20, B = 22;
    const tons = m === 'vol' && Math.max(...weeks.map(w => w.vol)) >= 1000;
    const val = w => m === 'vol' ? (tons ? w.vol / 1000 : w.vol) : w[m];
    let max = Math.max(...weeks.map(val), m === 'cnt' ? planned : 0);
    if (!max) max = 1;
    const raw = max / 3;
    const p10 = Math.pow(10, Math.floor(Math.log10(raw)));
    const mm = raw / p10;
    let step = (mm <= 1 ? 1 : mm <= 2 ? 2 : mm <= 2.5 ? 2.5 : mm <= 5 ? 5 : 10) * p10;
    if (m !== 'vol' || !tons) step = Math.max(1, Math.round(step));
    const yMax = Math.ceil(max / step) * step;
    const y = v => T + (1 - v / yMax) * (H - T - B);
    const n = weeks.length, slot = (W - L - R) / n, bw = Math.max(6, Math.min(24, slot - 6));
    const lab = v => `${nf(v, 1)}${tons && v ? ' t' : ''}`;
    const parts = [];
    for (let v = step; v <= yMax + step / 2; v += step) {
      parts.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="tick" x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${esc(lab(v))}</text>`);
    }
    parts.push(`<text class="tick" x="${L - 6}" y="${(y(0) + 4).toFixed(1)}" text-anchor="end">0</text>`);
    if (m === 'cnt' && planned) {
      const yy = y(planned).toFixed(1);
      parts.push(`<line class="wk-target" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="tick" x="${W - R}" y="${(y(planned) - 5).toFixed(1)}" text-anchor="end">Plan ${planned}</text>`);
    }
    weeks.forEach((w, i) => {
      const v = val(w);
      const x = L + slot * i + (slot - bw) / 2;
      const y0 = y(0), yt = y(v), h = y0 - yt;
      const cls = `wk-bar${w.cur ? ' cur' : ''}${i === sel && !w.cur ? ' sel' : ''}`;
      if (v > 0) {
        const r = Math.min(4, h, bw / 2);
        parts.push(`<path class="${cls}" style="--i:${i}" d="M${x.toFixed(1)} ${y0.toFixed(1)}V${(yt + r).toFixed(1)}Q${x.toFixed(1)} ${yt.toFixed(1)} ${(x + r).toFixed(1)} ${yt.toFixed(1)}H${(x + bw - r).toFixed(1)}Q${(x + bw).toFixed(1)} ${yt.toFixed(1)} ${(x + bw).toFixed(1)} ${(yt + r).toFixed(1)}V${y0.toFixed(1)}Z"/>`);
      }
      if (i === sel && v > 0) parts.push(`<text class="wk-val" x="${(x + bw / 2).toFixed(1)}" y="${(yt - 6).toFixed(1)}" text-anchor="middle">${esc(lab(v))}</text>`);
      if ((n - 1 - i) % 2 === 0) parts.push(`<text class="tick${w.cur ? ' tick-cur' : ''}" x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${w.kw}</text>`);
      parts.push(`<rect class="wk-hit" data-act="homeWeek" data-i="${i}" x="${(L + slot * i).toFixed(1)}" y="${T - 14}" width="${slot.toFixed(1)}" height="${(H - T + 14).toFixed(1)}"><title>KW ${w.kw}: ${esc(m === 'vol' ? nf(w.vol) + ' kg' : m === 'sets' ? w.sets + ' Sätze' : w.cnt + ' Einheiten')}</title></rect>`);
    });
    parts.push(`<line class="wk-base" x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>`);
    const curW = weeks[weeks.length - 1];
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`${HOME_METRICS.find(x => x[0] === m)[1]} pro Kalenderwoche, letzte ${n} Wochen. Diese Woche (KW ${curW.kw}): ${lab(val(curW))}`)}">${parts.join('')}</svg>`;
  }
  const HOME_METRICS = [['vol', 'Volumen'], ['sets', 'Sätze'], ['cnt', 'Einheiten']];
  function weekChartSection() {
    const weeks = weekSeries(12);
    const m = ui.homeMetric || 'vol';
    const planned = S.plan.filter(d => !d.rest && d.items.length).length;
    const sel = ui.homeWeek != null && weeks[ui.homeWeek] ? ui.homeWeek : weeks.length - 1;
    const w = weeks[sel];
    const any = weeks.some(x => x.cnt);
    const detail = any
      ? `KW ${w.kw}${w.cur ? ' (diese Woche)' : ''}: <b style="color:var(--fg)">${nf(w.vol)} kg</b> Volumen · ${w.sets} Sätze · ${w.cnt} von ${planned} Einheiten`
      : 'Noch keine Trainings. Mit jedem Training wächst hier der Balken deiner Woche.';
    return `<section class="section"><div class="sec-head"><p class="eyebrow">Letzte 12 Wochen</p></div>
      ${hintBox('graph', 'Tipp: Einen Balken antippen zeigt die Zahlen dieser Kalenderwoche.', 'hint-mini')}
      <div class="seg" role="group" aria-label="Kennzahl">${HOME_METRICS.map(([k, l]) => `<button type="button" data-act="homeMetric" data-v="${k}" aria-pressed="${m === k}">${l}</button>`).join('')}</div>
      <div class="card" style="padding:14px 12px 12px;gap:8px">${weekBarsSvg(weeks, m, planned, sel)}
        <p class="hint small num">${detail}</p></div></section>`;
  }

  function prRow(pr) {
    const ex = exById(pr.exId);
    return `<button type="button" class="list-row" data-act="progShow" data-id="${esc(pr.exId)}">
      <span class="grow"><span class="name">${esc(ex ? ex.name : 'Übung')}</span><span class="sub">${esc(fmtShort(pr.date))}</span></span>
      <span class="end"><b>${esc(prText(pr))}</b><span class="badge badge-pr">${PR_LABEL[pr.type]}</span></span></button>`;
  }

  /* ---------- Training ---------- */
  function activeIdx(it) {
    const a = ui.activeSet[it.id];
    if (a != null && a < it.sets.length) return a;
    const i = it.sets.findIndex(s => !s.done);
    return i === -1 ? it.sets.length - 1 : i;
  }
  function viewTraining() {
    const s = curSession();
    const live = s.status === 'laufend';
    const tot = sessionTotals(s);
    if (ui.openItem !== '__none' && (!ui.openItem || !s.items.some(i => i.id === ui.openItem))) {
      const nx = s.items.find(i => i.sets.some(x => !x.done));
      ui.openItem = nx ? nx.id : null;
    }
    const pct = tot.planned ? Math.round(tot.sets / tot.planned * 100) : 0;
    const out = [];
    out.push(`<div class="progress"><div class="sec-head"><p class="eyebrow">${esc(s.focus)}${live ? '' : ' · ' + esc(fmtMed(s.date))}</p><span class="small muted num">${tot.sets} / ${tot.planned} Sätze · ${nf(Math.round(tot.vol))} kg</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>`);
    if (!s.items.length) out.push('<div class="empty">Noch keine Übung im Training. Füge unten die erste hinzu.</div>');
    s.items.forEach((it, idx) => out.push(itemCard(s, it, idx)));
    out.push(`<button class="btn btn-block" type="button" data-act="addItem">${ic('plus')} Übung hinzufügen</button>`);
    out.push(`<label class="field"><span>Notiz zum Training</span><textarea class="input" id="sessNote" data-chg="sessNote" placeholder="z. B. Schlaf schlecht, Studio voll, Schulter gezwickt">${esc(s.note || '')}</textarea></label>`);
    out.push(live
      ? `<button class="btn btn-primary btn-block" type="button" data-act="finish">Training beenden</button>`
      : `<button class="btn btn-primary btn-block" type="button" data-act="back">Fertig</button>`);
    out.push(`<button class="btn btn-danger btn-block" type="button" data-act="delSession" data-date="${s.date}">${ic('trash', 's')} Training löschen</button>`);
    return out.join('');
  }
  /* Aufwärmsätze: vor der ersten Übung einer Muskelgruppe mit 20 kg oder mehr und bis zu 12 Wdh. */
  function warmupFor(it, s) {
    const ex = exById(it.exId);
    if (!S.settings.warmup || !ex || ex.kind !== 'kraft' || ex.bw) return null;
    if (it.sets.some(x => x.w || x.done)) return null;
    const work = it.sets.find(x => !x.w);
    const kg = work && work.kg;
    const r = parseRange(it.target.reps);
    if (!kg || kg < 20 || !r || r.lo > 12) return null;
    const grp = m => String(m || '').toLowerCase().split(/[\s/]/)[0];
    const idx = s.items.indexOf(it);
    if (s.items.slice(0, idx).some(o => { const e = exById(o.exId); return e && e.kind === 'kraft' && grp(e.muscle) === grp(ex.muscle); })) return null;
    const step = S.settings.step || 2.5;
    const rnd = v => Math.max(step, Math.round(v / step) * step);
    const out = [{ kg: rnd(kg * 0.5), reps: 10 }];
    const b = rnd(kg * 0.75);
    if (kg >= 40 && b > out[0].kg && b < kg) out.push({ kg: b, reps: 5 });
    return out;
  }
  const setLabel = (it, i) => it.sets[i] && it.sets[i].w ? 'Aufwärmsatz' : `Satz ${it.sets.slice(0, i + 1).filter(x => !x.w).length}`;

  function itemCard(s, it, idx) {
    const ex = exById(it.exId) || { name: it.name || 'Übung', kind: 'kraft', muscle: '', equipment: '', bw: false };
    const open = ui.openItem === it.id;
    const workSets = it.sets.filter(x => !x.w);
    const doneN = workSets.filter(x => x.done).length;
    const complete = doneN === workSets.length && workSets.length > 0;
    const ai = activeIdx(it);
    const pb = bestOf(it.exId, s.date);
    const head = `<button class="ex-head" type="button" data-act="toggleItem" data-item="${it.id}" aria-expanded="${open}">
        <span class="grow"><span class="ex-name">${esc(ex.name)}</span>
        <span class="ex-sub">${esc(targetText(it.target.sets, it.target.reps, ex.kind))}${it.rest ? ' · Pause ' + clock(it.rest) : ''}${ex.muscle ? ' · ' + esc(ex.muscle) : ''}</span></span>
        <span class="ex-count ${complete ? 'full' : ''}">${doneN}/${workSets.length}</span></button>`;
    if (!open) return `<article class="ex-card ${complete ? 'is-complete' : ''}">${head}</article>`;

    const info = [];
    if (pb.last) info.push(`<span>Letztes Mal (${esc(fmtShort(pb.last.date))}): <b>${pb.last.sets.map(x => esc(setText(ex, x))).join(' · ')}</b></span>`);
    if (pb.top != null && ex.kind === 'kraft') info.push(`<span>Bestwert: <b>${esc(ex.bw && !pb.top ? pb.reps + ' Wdh.' : kgf(pb.top) + ' kg × ' + pb.reps)}</b>${pb.rm ? ` · 1RM <b>${nf(pb.rm, 1)} kg</b>` : ''}</span>`);
    if (ex.setup) info.push(`<span>Einstellung: <b>${esc(ex.setup)}</b></span>`);
    if (ex.note) info.push(`<span>${esc(ex.note)}</span>`);

    // Coach-Hinweise zu dieser Übung (Gewicht nur vor dem ersten Satz, Pause solange sie noch nicht passt)
    const nudges = [];
    if (S.settings.coach) {
      const planKg = workSets[0] ? workSets[0].kg : null;
      for (const a of exerciseAdvice(it.exId, s.date)) {
        if (nudges.length >= 2) break;
        if ((a.type === 'up' || a.type === 'down' || a.type === 'stall') && !doneN && !ui.bumped[it.id]) {
          if (a.kg == null) { nudges.push(`<div class="nudge"><span>${esc(adviceTip(a).text)}</span></div>`); continue; }
          if (planKg === a.kg) continue;
          const label = a.type === 'up' ? `${a.text} Zeit für mehr Gewicht.` : a.type === 'down' ? `${a.text} Etwas leichter, damit alle Sätze im Bereich liegen.` : `${a.text} Eine leichtere Woche bringt dich wieder in Gang.`;
          nudges.push(`<div class="nudge"><span>${esc(label)}</span><button type="button" data-act="coachKg" data-item="${it.id}" data-kg="${a.kg}">${kgf(a.kg)} kg</button></div>`);
        } else if (a.type === 'up-time' && !doneN) {
          nudges.push(`<div class="nudge"><span>${esc(adviceTip(a).text)}</span></div>`);
        } else if (a.type.startsWith('rest') && it.rest !== a.rest) {
          nudges.push(`<div class="nudge nudge-rest"><span>${esc(adviceTip(a).text)}</span><button type="button" data-act="coachRestItem" data-item="${it.id}" data-rest="${a.rest}">Pause ${clock(a.rest)}</button></div>`);
        }
      }
    }
    const wu = warmupFor(it, s);
    if (wu) nudges.unshift(`<div class="nudge nudge-warm"><span>Aufwärmen empfohlen: ${wu.map(w => `${kgf(w.kg)} kg × ${w.reps}`).join(' · ')}</span><button type="button" data-act="addWarmup" data-item="${it.id}">Einfügen</button></div>`);
    const nudge = nudges.join('');

    let workNo = 0;
    const rows = it.sets.map((st, i) => {
      const cls = (st.done ? 'is-done' : 'is-todo') + (st.w ? ' is-warm' : '');
      if (!st.w) workNo++;
      const pr = !st.w && st.done && pb.n && ex.kind === 'kraft' && st.kg != null && pb.top != null && (st.kg > pb.top || (st.kg === pb.top && (st.reps || 0) > pb.reps));
      const rir = st.w ? 'Aufwärmen' : ex.kind === 'kraft' && st.rir != null ? `RIR ${st.rir}` : '';
      return `<li class="set ${cls} ${i === ai ? 'is-active' : ''} ${ui.justDone === it.id + '-' + i ? 'just-done' : ''}" data-act="pickSet" data-item="${it.id}" data-i="${i}" data-row="${it.id}-${i}">
        <span class="set-n">${st.w ? 'A' : workNo}</span><span class="set-v">${esc(setText(ex, st))}${pr ? ' <span class="badge badge-pr">PR</span>' : ''}</span>
        <span class="set-r">${rir}</span><span class="set-c">${ic('check', 's')}</span></li>`;
    }).join('');

    const st = it.sets[ai];
    let editor = '';
    if (st) {
      const isK = ex.kind === 'kraft';
      const repLabel = ex.kind === 'cardio' ? 'Minuten' : ex.kind === 'zeit' ? 'Sekunden' : 'Wdh.';
      const kgLabel = ex.bw ? 'Zusatz-kg' : 'kg';
      const kgStepper = isK ? `<div class="stepper"><button type="button" data-act="step" data-item="${it.id}" data-f="kg" data-d="-1" aria-label="Gewicht verringern">−</button>
          <label><input id="ed-kg-${it.id}" inputmode="decimal" autocomplete="off" enterkeyhint="done" data-chg="edVal" data-item="${it.id}" data-f="kg" value="${inputNum(st.kg)}" placeholder="0" aria-label="Gewicht in kg"><span>${kgLabel}</span></label>
          <button type="button" data-act="step" data-item="${it.id}" data-f="kg" data-d="1" aria-label="Gewicht erhöhen">+</button></div>` : '';
      const repStepper = `<div class="stepper"><button type="button" data-act="step" data-item="${it.id}" data-f="reps" data-d="-1" aria-label="${repLabel} verringern">−</button>
          <label><input id="ed-reps-${it.id}" inputmode="numeric" autocomplete="off" enterkeyhint="done" data-chg="edVal" data-item="${it.id}" data-f="reps" value="${inputNum(st.reps)}" placeholder="0" aria-label="${repLabel}"><span>${repLabel}</span></label>
          <button type="button" data-act="step" data-item="${it.id}" data-f="reps" data-d="1" aria-label="${repLabel} erhöhen">+</button></div>`;
      const devices = ex.kind === 'cardio' ? `<div class="field"><span>Gerät</span><div class="device-row" role="group" aria-label="Cardio-Gerät">${DEVICES.map(v => `<button type="button" class="chip" data-act="device" data-item="${it.id}" data-v="${esc(v)}" aria-pressed="${st.dev === v}">${esc(v)}</button>`).join('')}</div></div>` : '';
      const rir = isK ? `<div class="rir"><span>RIR</span>${[0, 1, 2, 3, 4].map(v => `<button type="button" data-act="rir" data-item="${it.id}" data-v="${v}" aria-pressed="${st.rir === v}">${v === 4 ? '4+' : v}</button>`).join('')}</div>
          ${hintBox('rir', 'RIR: Wie viele Wdh. wären noch gegangen? 0 = nichts mehr.', 'hint-mini')}` : '';
      let plates = '';
      if (isK && ex.equipment === 'Langhantel') {
        const pm = plateMath(st.kg);
        if (pm) {
          const vis = pm.plates.map(p => `<i class="plate p${String(p).replace('.', '-')}"></i>`).join('');
          plates = `<div class="plates"><span class="plate-row"><i class="bar-end"></i>${vis || ''}</span><span>${pm.plates.length ? 'pro Seite: ' + pm.plates.map(kgf).join(' + ') + ' kg' : 'nur Stange'}${pm.rest > 0 ? ' · nicht genau steckbar' : ''} · Stange ${kgf(S.settings.bar)} kg</span></div>`;
        }
      }
      editor = `<div class="editor">
        <div class="steppers" style="${isK ? '' : 'grid-template-columns:1fr'}">${kgStepper}${repStepper}</div>
        ${devices}${rir}${plates}
        <button class="btn btn-primary btn-block" type="button" data-act="doneSet" data-item="${it.id}">${esc(setLabel(it, ai))} ${st.done ? 'speichern' : 'abhaken'}</button>
      </div>`;
    }
    const note = (ui.noteOpen[it.id] || it.note) ? `<label class="field"><span>Notiz zur Übung</span><textarea class="input" id="note-${it.id}" data-chg="itemNote" data-item="${it.id}" placeholder="z. B. Griff eng, Sitz 4">${esc(it.note || '')}</textarea></label>` : '';
    const n = s.items.length;
    return `<article class="ex-card is-open ${complete ? 'is-complete' : ''}">${head}
      <div class="ex-body ${ui.justOpened === it.id ? 'opening' : ''}">
        ${info.length ? `<div class="ex-info">${info.join('')}</div>` : ''}
        ${nudge}
        <ol class="sets">${rows}</ol>
        ${editor}
        ${note}
        <div class="tools">
          <button class="tool" type="button" data-act="addSet" data-item="${it.id}">${ic('plus', 's')} Satz</button>
          <button class="tool" type="button" data-act="delSet" data-item="${it.id}" ${it.sets.length <= 1 ? 'disabled' : ''}>${ic('minus', 's')} Satz</button>
          <button class="tool" type="button" data-act="noteItem" data-item="${it.id}">${ic('note', 's')} Notiz</button>
          <button class="tool" type="button" data-act="swapItem" data-item="${it.id}">${ic('swap', 's')} Tauschen</button>
          <button class="tool" type="button" data-act="moveItem" data-item="${it.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Übung nach oben" title="Nach oben">${ic('up', 's')}</button>
          <button class="tool" type="button" data-act="moveItem" data-item="${it.id}" data-dir="1" ${idx === n - 1 ? 'disabled' : ''} aria-label="Übung nach unten" title="Nach unten">${ic('down', 's')}</button>
          <button class="tool danger" type="button" data-act="delItem" data-item="${it.id}" aria-label="Übung aus dem Training entfernen" title="Entfernen">${ic('trash', 's')}</button>
        </div>
      </div></article>`;
  }
  function makeItem(ex, sets, reps, rest, date) {
    const last = bestOf(ex.id, date).last;
    const r = parseRange(reps || ex.reps);
    const out = [];
    for (let i = 0; i < sets; i++) {
      const ls = last ? (last.sets[i] || last.sets[last.sets.length - 1]) : null;
      out.push({
        kg: ls ? ls.kg : (ex.bw || ex.kind !== 'kraft' ? 0 : null),
        reps: ls && ls.reps != null ? ls.reps : (r ? r.lo : null),
        rir: ex.kind === 'kraft' ? (ls && ls.rir != null ? ls.rir : 2) : null,
        done: false
      });
      if (ex.kind === 'cardio' && ls && ls.dev) out[i].dev = ls.dev;
    }
    return { id: uid(), exId: ex.id, name: ex.name, target: { sets, reps: reps || ex.reps }, rest: rest ?? ex.rest, sets: out, note: '' };
  }
  function createSession(date, dayIdx) {
    const day = dayIdx != null && dayIdx >= 0 ? S.plan[dayIdx] : null;
    const s = {
      date, focus: day ? day.focus : 'Freies Training', planDay: day ? dayIdx : null,
      status: date === today() ? 'laufend' : 'fertig', start: date === today() ? Date.now() : null, end: null, note: '', items: []
    };
    if (day) for (const p of day.items) { const ex = exById(p.exId); if (ex) s.items.push(makeItem(ex, p.sets, p.reps, p.rest, date)); }
    S.sessions[date] = s;
    commit([logDoc(date)]);
    return s;
  }
  function openTraining(date) {
    ui.trainDate = date;
    ui.openItem = null;
    ui.activeSet = {};
    go('training');
  }
  function findItem(id) { const s = curSession(); return s ? s.items.find(i => i.id === id) : null; }
  function readEditor(it) {
    const i = activeIdx(it);
    const st = it.sets[i];
    const kgEl = document.getElementById('ed-kg-' + it.id);
    const repEl = document.getElementById('ed-reps-' + it.id);
    if (kgEl) st.kg = parseNum(kgEl.value);
    if (repEl) st.reps = parseNum(repEl.value);
    return { i, st };
  }
  function nextWorkLabel(s, it, i) {
    let target = null;
    if (it.sets[i + 1] && !it.sets[i + 1].done) target = { it, i: i + 1 };
    else {
      const start = s.items.indexOf(it);
      for (let k = 1; k <= s.items.length && !target; k++) {
        const cand = s.items[(start + k) % s.items.length];
        const j = cand.sets.findIndex(x => !x.done);
        if (j !== -1) target = { it: cand, i: j };
      }
    }
    if (!target) return null;
    const ex = exById(target.it.exId);
    return { name: ex ? ex.name : target.it.name, label: setLabel(target.it, target.i), val: setText(ex, target.it.sets[target.i]), itemId: target.it.id };
  }

  /* ---------- Pausen-Overlay ---------- */
  const rest = { endAt: 0, total: 0, timer: null, min: false, over: false, next: null };
  const RING = 2 * Math.PI * 54;
  function initRestDom() {
    $('#rest').innerHTML = `<div class="rest-card" role="dialog" aria-label="Satzpause">
      <div class="rest-top"><p class="eyebrow">Satzpause</p><button class="link-btn" type="button" data-act="restMin" style="color:var(--fg-2)">Minimieren</button></div>
      <div class="rest-dial"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="54"/><circle class="prog" id="restProg" cx="60" cy="60" r="54" stroke-dasharray="${RING}" stroke-dashoffset="0"/></svg><div class="rest-time" id="restTime">0:00</div></div>
      <p class="rest-next" id="restNext"></p>
      <div class="rest-actions"><button class="btn" type="button" data-act="restAdd" data-d="-15">−15 s</button><button class="btn btn-primary" type="button" data-act="restSkip" id="restSkip">Weiter</button><button class="btn" type="button" data-act="restAdd" data-d="15">+15 s</button></div>
    </div>`;
    $('#rest').addEventListener('click', e => { if (e.target.id === 'rest') A.restMin(); });
  }
  function startRest(sec, next, note) {
    rest.total = sec; rest.endAt = Date.now() + sec * 1000; rest.min = false; rest.over = false; rest.next = next;
    $('#restNext').innerHTML = (next ? `Als Nächstes: <b>${esc(next.name)} · ${esc(next.label)}</b><br>${esc(next.val)}` : 'Letzter Satz geschafft.')
      + (note ? `<br><span style="color:var(--rest)">${esc(note)}</span>` : '');
    showRest();
    clearInterval(rest.timer);
    rest.timer = setInterval(tickRest, 250);
    tickRest();
  }
  function showRest() { $('#rest').hidden = rest.min; $('#restPill').hidden = !rest.min; }
  function stopRest() { clearInterval(rest.timer); rest.timer = null; rest.endAt = 0; $('#rest').hidden = true; $('#restPill').hidden = true; $('#rest').classList.remove('is-over'); }
  function tickRest() {
    if (!rest.endAt) return;
    const left = (rest.endAt - Date.now()) / 1000;
    const frac = rest.total ? Math.max(0, Math.min(1, left / rest.total)) : 0;
    $('#restTime').textContent = clock(Math.max(0, left));
    $('#restProg').setAttribute('stroke-dashoffset', String(RING * (1 - frac)));
    $('#restPill').innerHTML = `<i></i>${left > 0 ? 'Pause ' + clock(left) : 'Weiter!'}`;
    if (left <= 0 && !rest.over) {
      rest.over = true;
      $('#rest').classList.add('is-over');
      $('#restTime').textContent = 'Los';
      alarm();
      setTimeout(() => { if (rest.over) stopRest(); }, 6000);
    }
  }
  let actx = null;
  function primeAudio() {
    try {
      if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); }
      if (actx && actx.state === 'suspended') actx.resume();
    } catch (e) { actx = null; }
  }
  function alarm() {
    if (S.settings.vibrate && navigator.vibrate) { try { navigator.vibrate([220, 110, 220, 110, 400]); } catch (e) { /* nicht unterstützt */ } }
    if (!S.settings.sound || !actx) return;
    try {
      const t0 = actx.currentTime;
      [0, 0.24, 0.48].forEach((dt, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'triangle';
        o.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, t0 + dt);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + dt + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + (i === 2 ? 0.34 : 0.16));
        o.connect(g); g.connect(actx.destination);
        o.start(t0 + dt); o.stop(t0 + dt + 0.4);
      });
    } catch (e) { /* kein Ton */ }
  }

  /* ---------- Bildschirm wach halten ---------- */
  let wakeLock = null;
  async function updateWake() {
    const s = route() === 'training' ? curSession() : null;
    const want = !!(s && s.status === 'laufend' && S.settings.wake && document.visibilityState === 'visible');
    if (want && !wakeLock && navigator.wakeLock) {
      try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch (e) { wakeLock = null; }
    } else if (!want && wakeLock) {
      try { await wakeLock.release(); } catch (e) { /* schon frei */ }
      wakeLock = null;
    }
  }

  /* ---------- Kalender ---------- */
  function viewKalender() {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysIn = new Date(y, m, 0).getDate();
    const t = today();
    const cells = WDK.map(w => `<div class="cal-wd">${w}</div>`);
    const total = Math.ceil((offset + daysIn) / 7) * 7;
    let mSess = 0, mSets = 0, mVol = 0;
    for (let k = 0; k < total; k++) {
      const d = iso(new Date(y, m - 1, 1 - offset + k));
      const inMonth = d.slice(0, 7) === ui.calMonth;
      const s = S.sessions[d];
      const tot = s ? sessionTotals(s) : null;
      const trained = !!(s && (tot.sets || s.status === 'laufend'));
      const planned = !trained && d >= t && !S.plan[wdIdx(d)].rest && S.plan[wdIdx(d)].items.length > 0;
      if (inMonth && tot && tot.sets) { mSess++; mSets += tot.sets; mVol += tot.vol; }
      const marks = `${trained ? '<i class="t"></i>' : ''}${planned ? '<i class="p"></i>' : ''}${S.body[d] != null ? '<i class="w"></i>' : ''}`;
      cells.push(`<button type="button" class="cal-d ${inMonth ? '' : 'out'} ${d === t ? 'is-today' : ''} ${d === ui.calDay ? 'is-sel' : ''}" data-act="calDay" data-date="${d}" aria-label="${esc(fmtLong(d))}${trained ? ', trainiert' : ''}"><b>${fromIso(d).getDate()}</b><span class="mk">${marks}</span></button>`);
    }
    return `<section class="section">
      <div class="cal-head"><h2 class="display l">${MON[m - 1]} <span style="color:var(--muted)">${y}</span></h2>
        <button class="icon-btn" type="button" data-act="calMove" data-d="-1" aria-label="Vorheriger Monat">${ic('left')}</button>
        <button class="icon-btn" type="button" data-act="calMove" data-d="1" aria-label="Nächster Monat">${ic('right')}</button></div>
      <div class="meta num"><span><b>${mSess}</b> Einheiten</span><span><b>${mSets}</b> Sätze</span><span><b>${nf(Math.round(mVol))}</b> kg Volumen</span>${ui.calMonth !== t.slice(0, 7) ? '<button class="link-btn" type="button" data-act="calToday">Zu heute</button>' : ''}</div>
      <div class="cal">${cells.join('')}</div>
      <div class="legend"><span><i class="t"></i>trainiert</span><span><i class="p"></i>geplant</span><span><i class="w"></i>Körpergewicht</span></div>
    </section>${dayPanel(ui.calDay)}`;
  }
  function dayPanel(date) {
    const s = S.sessions[date];
    const day = S.plan[wdIdx(date)];
    const t = today();
    const out = [`<section class="section"><div class="sec-head"><p class="eyebrow">${esc(fmtLong(date))} ${fromIso(date).getFullYear()}</p></div>`];
    out.push(`<p class="hint">Laut Plan: <b style="color:var(--fg)">${day.rest ? 'Ruhetag' : esc(day.focus)}</b>${day.rest ? '' : ` · ${day.items.length} Übungen`}</p>`);
    if (s) {
      const tot = sessionTotals(s);
      const pm = stats().prMap;
      const items = s.items.filter(it => it.sets.some(x => x.done && !x.w));
      out.push(`<div class="card">
        <div class="sec-head"><h3 class="display m" style="flex:1">${esc(s.focus)}</h3>${s.status === 'laufend' ? '<span class="badge badge-live">läuft</span>' : '<span class="badge badge-done">erledigt</span>'}</div>
        <div class="meta num">${s.start && s.end ? `<span><b>${minutes(s.end - s.start)}</b> min</span>` : ''}<span><b>${tot.sets}</b> Sätze</span><span><b>${nf(Math.round(tot.vol))}</b> kg Volumen</span></div>
        ${items.length ? `<div class="list">${items.map(it => {
          const ex = exById(it.exId);
          const pr = pm[date + '|' + it.exId];
          return `<div class="day-ex"><span class="name">${esc(ex ? ex.name : it.name)}${pr ? ` <span class="badge badge-pr">${PR_LABEL[pr]}</span>` : ''}</span><span class="vals">${it.sets.filter(x => x.done && !x.w).map(x => esc(setText(ex, x))).join(' · ')}</span></div>`;
        }).join('')}</div>` : '<p class="hint">Noch kein Satz abgehakt.</p>'}
        ${s.note ? `<p class="hint">${esc(s.note)}</p>` : ''}
        <div class="btn-row"><button class="btn" type="button" data-act="openTraining" data-date="${date}">${s.status === 'laufend' ? 'Weiter trainieren' : 'Bearbeiten'}</button>
        <button class="btn btn-danger" type="button" data-act="delSession" data-date="${date}">${ic('trash', 's')} Löschen</button></div>
      </div>`);
    } else if (date <= t) {
      out.push(`<div class="empty"><span>${date === t ? 'Heute ist noch nichts eingetragen.' : 'An diesem Tag ist kein Training eingetragen.'}</span>
        <button class="btn" type="button" data-act="startPick" data-date="${date}">${ic('plus', 's')} Training eintragen</button></div>`);
    } else {
      out.push('<p class="hint">Dieser Tag liegt in der Zukunft. Trainings trägst du am Tag selbst oder danach ein.</p>');
    }
    out.push(`<div class="inline-field"><label class="field" style="flex:1"><span>Körpergewicht an diesem Tag</span>
      <input class="input num" id="body-${date}" inputmode="decimal" autocomplete="off" data-chg="body" data-date="${date}" value="${inputNum(S.body[date])}" placeholder="kg, z. B. 78,5"></label></div>`);
    out.push('</section>');
    return out.join('');
  }

  /* ---------- Plan ---------- */
  function viewPlan() {
    const wdT = wdIdx(today());
    const days = S.plan.map((day, i) => {
      const open = ui.planOpen.has(i);
      const items = day.items.filter(p => exById(p.exId));
      let body = '';
      if (open) {
        body = `<div class="plan-body">
          <div class="grid-2"><label class="field"><span>Fokus</span><input class="input" id="focus-${i}" data-chg="planFocus" data-i="${i}" value="${esc(day.rest ? '' : day.focus)}" placeholder="z. B. Oberkörper" list="focusList" ${day.rest ? 'disabled' : ''}></label>
          <label class="toggle"><span class="toggle-text">Ruhetag<small>kein Training</small></span><input type="checkbox" id="rest-${i}" data-chg="planRest" data-i="${i}" ${day.rest ? 'checked' : ''}></label></div>
          ${day.rest ? '' : `<div>${items.map((p, j) => {
            const ex = exById(p.exId);
            return `<div class="plan-item"><span class="idx">${j + 1}</span>
              <button class="grow" type="button" data-act="planEdit" data-day="${i}" data-id="${p.id}"><span class="name" style="display:block;font-weight:600">${esc(ex.name)}</span><span class="sub" style="display:block;color:var(--muted);font-size:14px">${esc(targetText(p.sets, p.reps, ex.kind))} · Pause ${fmtRest(p.rest)}</span></button>
              <span class="mv"><button class="mini-btn" type="button" data-act="planMove" data-day="${i}" data-id="${p.id}" data-dir="-1" ${j === 0 ? 'disabled' : ''} aria-label="Nach oben">${ic('up', 's')}</button>
              <button class="mini-btn" type="button" data-act="planMove" data-day="${i}" data-id="${p.id}" data-dir="1" ${j === items.length - 1 ? 'disabled' : ''} aria-label="Nach unten">${ic('down', 's')}</button></span></div>`;
          }).join('')}</div>
          <button class="btn" type="button" data-act="planAdd" data-day="${i}">${ic('plus', 's')} Übung hinzufügen</button>`}
        </div>`;
      }
      return `<div class="plan-day ${day.rest ? 'is-rest' : ''} ${i === wdT ? 'is-today' : ''} ${open ? 'is-open' : ''}">
        <button class="plan-head" type="button" data-act="planToggle" data-i="${i}" aria-expanded="${open}"><span class="plan-wd">${WDK[i]}</span>
        <span class="grow"><span class="name">${day.rest ? 'Ruhetag' : esc(day.focus || 'Training')}</span><span class="sub">${day.rest ? WD[i] : `${items.length} Übungen · ca. ${estMinutes(items)} min`}</span></span>${ic('chev', 'chev')}</button>${body}</div>`;
    }).join('');
    const n = S.plan.filter(d => !d.rest && d.items.length).length;
    return `${hintBox('plan', `${n} Trainingstage pro Woche. Tag antippen zum Bearbeiten, Übung antippen für Sätze, Wiederholungen und Pause. Änderungen gelten für neue Trainings.`)}
      <div class="section">${days}</div>
      <datalist id="focusList"><option value="Oberkörper"><option value="Unterkörper"><option value="Ganzkörper"><option value="Push"><option value="Pull"><option value="Beine"><option value="Cardio"></datalist>`;
  }
  function planItemSheet(dayIdx, itemId) {
    const p = S.plan[dayIdx].items.find(x => x.id === itemId);
    const ex = exById(p.exId);
    ui.psEdit = { dayIdx, itemId, sets: p.sets };
    openSheet(`<div class="sheet-head"><h2 class="display m">${esc(ex.name)}</h2><button class="icon-btn" type="button" data-act="sheetClose" aria-label="Schließen">${ic('close')}</button></div>
      <p class="hint">${esc(WD[dayIdx])} · ${esc(ex.muscle)} · ${esc(ex.equipment)}</p>
      <div class="grid-2">
        <div class="field"><span>Sätze</span><div class="stepper"><button type="button" data-act="psStep" data-d="-1" aria-label="Weniger Sätze">−</button><label><input id="psSets" inputmode="numeric" value="${p.sets}" aria-label="Sätze"><span>Sätze</span></label><button type="button" data-act="psStep" data-d="1" aria-label="Mehr Sätze">+</button></div></div>
        <label class="field"><span>${ex.kind === 'cardio' ? 'Dauer' : ex.kind === 'zeit' ? 'Zeit' : 'Wiederholungen'}</span><input class="input" id="psReps" value="${esc(p.reps)}" placeholder="z. B. 8–12"></label>
      </div>
      <label class="field"><span>Pause nach jedem Satz</span><select class="input" id="psRest">${REST_OPTIONS.map(v => `<option value="${v}" ${v === p.rest ? 'selected' : ''}>${v ? clock(v) + ' min' : 'keine Pause'}</option>`).join('')}${REST_OPTIONS.includes(p.rest) ? '' : `<option value="${p.rest}" selected>${clock(p.rest)} min</option>`}</select></label>
      <div class="btn-row"><button class="btn" type="button" data-act="psSwap">${ic('swap', 's')} Übung tauschen</button><button class="btn btn-danger" type="button" data-act="psDel">${ic('trash', 's')} Entfernen</button></div>
      <button class="btn btn-primary btn-block" type="button" data-act="psSave">Übernehmen</button>`);
  }

  /* ---------- Fortschritt ---------- */
  function chartSvg(points, { unit = 'kg', alt = false, id = 'c' } = {}) {
    const view = $('#view');
    const cs = view ? getComputedStyle(view) : null;
    const W = Math.round(Math.max(260, Math.min(540, view ? view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 26 : 330)));
    const H = 200, L = 38, R = 58, T = 14, B = 26;
    const vals = points.map(p => p.v);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lo === hi) { const padv = Math.max(1, Math.abs(lo) * 0.05); lo -= padv; hi += padv; }
    const raw = (hi - lo) / 4;
    const p10 = Math.pow(10, Math.floor(Math.log10(raw)));
    const mm = raw / p10;
    const step = (mm <= 1 ? 1 : mm <= 2 ? 2 : mm <= 2.5 ? 2.5 : mm <= 5 ? 5 : 10) * p10;
    const yMin = Math.floor(lo / step) * step, yMax = Math.ceil(hi / step) * step;
    const t0 = fromIso(points[0].d).getTime(), t1 = fromIso(points[points.length - 1].d).getTime();
    const x = d => points.length === 1 || t1 === t0 ? L + (W - L - R) / 2 : L + (fromIso(d).getTime() - t0) / (t1 - t0) * (W - L - R);
    const y = v => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
    const grid = [];
    for (let v = yMin; v <= yMax + step / 2; v += step) grid.push(`<line class="grid" x1="${L}" x2="${W - R + 8}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="tick" x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${nf(v, 1)}</text>`);
    const xt = [];
    const span = (t1 - t0) / 864e5;
    const fracs = points.length === 1 || span < 2 ? [0] : span < 20 ? [0, 1] : [0, 1 / 3, 2 / 3, 1];
    for (const f of fracs) {
      const tt = t0 + (t1 - t0) * f;
      const d = iso(new Date(tt));
      const xx = points.length === 1 ? x(points[0].d) : L + f * (W - L - R);
      xt.push(`<text class="tick" x="${xx.toFixed(1)}" y="${H - 6}" text-anchor="${f === 0 && points.length > 1 ? 'start' : f === 1 ? 'end' : 'middle'}">${esc(fmtTick(d))}</text>`);
    }
    const pts = points.map(p => [x(p.d), y(p.v)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    const area = points.length > 1 ? `${line}L${pts[pts.length - 1][0].toFixed(1)},${(H - B).toFixed(1)}L${pts[0][0].toFixed(1)},${(H - B).toFixed(1)}Z` : '';
    const last = pts[pts.length - 1];
    const a = alt ? ' alt' : '';
    const dots = points.length <= 40 ? pts.slice(0, -1).map(p => `<circle class="dot${a}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"/>`).join('') : '';
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Verlauf, letzter Wert ${esc(nf(points[points.length - 1].v, 1))} ${unit}">
      <defs><linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="${alt ? 'stop-b' : 'stop-a'}" stop-opacity=".26"/><stop offset="1" class="${alt ? 'stop-b' : 'stop-a'}" stop-opacity="0"/></linearGradient></defs>
      ${grid.join('')}${xt.join('')}
      ${area ? `<path d="${area}" fill="url(#g-${id})" stroke="none"/>` : ''}
      ${points.length > 1 ? `<path class="line${a}" pathLength="1" d="${line}"/>` : ''}${dots}
      <circle class="end${a}" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="5"/>
      <text class="end-label" x="${(last[0] + 9).toFixed(1)}" y="${(last[1] + 4.5).toFixed(1)}">${esc(nf(points[points.length - 1].v, 1))}</text>
    </svg>`;
  }
  function viewFortschritt() {
    const st = stats();
    const ids = Object.keys(st.byEx).filter(id => exById(id));
    const out = [];
    if (!ids.length) {
      out.push(`<div class="empty"><b>Noch keine Trainingsdaten</b><span>Nach dem ersten abgehakten Satz erscheinen hier je Übung dein Höchstgewicht, das geschätzte 1RM (Formel ${esc(FORMELN[S.settings.formula].name)}) und das Volumen als Verlauf.</span>
        <button class="btn" type="button" data-act="go" data-r="heute">Zum heutigen Training</button></div>`);
      out.push(bodySection());
      return out.join('');
    }
    ids.sort((a, b) => { const la = st.byEx[a][st.byEx[a].length - 1].date, lb = st.byEx[b][st.byEx[b].length - 1].date; return la < lb ? 1 : la > lb ? -1 : exById(a).name.localeCompare(exById(b).name, 'de'); });
    if (!ui.prog.exId || !ids.includes(ui.prog.exId)) ui.prog.exId = ids[0];
    const ex = exById(ui.prog.exId);
    const list = st.byEx[ex.id];
    const kraft = ex.kind === 'kraft';
    const metrics = kraft ? [['1rm', '1RM'], ['top', 'Max kg'], ['vol', 'Volumen']] : [['top', ex.kind === 'zeit' ? 'Längste Zeit' : 'Minuten']];
    if (!metrics.some(m => m[0] === ui.prog.metric)) ui.prog.metric = metrics[0][0];
    const from = ui.prog.range === '3m' ? addMonths(today(), -3) : ui.prog.range === '6m' ? addMonths(today(), -6) : ui.prog.range === '1j' ? addMonths(today(), -12) : null;
    const inRange = list.filter(e => !from || e.date >= from);
    const pts = inRange.map(e => ({ d: e.date, v: ui.prog.metric === '1rm' ? e.rm : ui.prog.metric === 'vol' ? Math.round(e.vol) : e.top })).filter(p => p.v != null && !isNaN(p.v));
    const unit = !kraft ? (ex.kind === 'zeit' ? 's' : 'min') : 'kg';
    const b = bestOf(ex.id);
    const firstRm = list.find(e => e.rm != null), lastRm = [...list].reverse().find(e => e.rm != null);
    const delta = firstRm && lastRm && firstRm !== lastRm ? (lastRm.rm - firstRm.rm) / firstRm.rm * 100 : null;

    out.push(`<section class="section">
      <label class="field"><span>Übung</span><select class="input" id="progEx" data-chg="progEx">${ids.map(id => `<option value="${esc(id)}" ${id === ex.id ? 'selected' : ''}>${esc(exById(id).name)}</option>`).join('')}</select></label>
      <div class="kpis">
        <div class="kpi"><span>${kraft ? 'Höchstgewicht' : ex.kind === 'zeit' ? 'Längste Zeit' : 'Bestwert'}</span><b>${kraft ? (ex.bw && !b.top ? esc(b.reps) : kgf(b.top)) : nf(b.top)}</b><small>${kraft ? (ex.bw && !b.top ? 'Wdh. ohne Zusatz' : `kg × ${b.reps}`) : unit}${b.topDate ? ' · ' + esc(fmtShort(b.topDate)) : ''}</small></div>
        <div class="kpi"><span>Bestes 1RM</span><b>${kraft && b.rm ? nf(b.rm, 1) : '–'}</b><small>${kraft ? (ex.bw && !Object.keys(S.body).length ? 'Körpergewicht fehlt' : 'kg geschätzt') : 'nur bei Kraft'}</small></div>
        <div class="kpi"><span>Seit Start</span><b class="${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}">${delta == null ? '–' : (delta > 0 ? '+' : '') + nf(delta, 1) + ' %'}</b><small>${list.length} Trainingstage</small></div>
      </div>
      ${S.settings.coach ? (() => { const tl = exerciseAdvice(ex.id).map(adviceTip).filter(Boolean); return tl.length ? `<div class="tips">${tl.map(tipRow).join('')}</div>` : ''; })() : ''}
      ${metrics.length > 1 ? `<div class="seg" role="group" aria-label="Kennzahl">${metrics.map(([k, l]) => `<button type="button" data-act="progMetric" data-v="${k}" aria-pressed="${ui.prog.metric === k}">${l}</button>`).join('')}</div>` : ''}
      <div class="card" style="padding:14px 12px 10px">${pts.length ? chartSvg(pts, { unit, id: 'ex' }) : '<p class="hint">Im gewählten Zeitraum gibt es keine Werte.</p>'}</div>
      <div class="seg" role="group" aria-label="Zeitraum">${[['3m', '3 Monate'], ['6m', '6 Monate'], ['1j', '1 Jahr'], ['alle', 'Alles']].map(([k, l]) => `<button type="button" data-act="progRange" data-v="${k}" aria-pressed="${ui.prog.range === k}">${l}</button>`).join('')}</div>
    </section>`);

    out.push(`<section class="section"><p class="eyebrow">Verlauf ${esc(ex.name)}</p><div class="list">${[...list].reverse().slice(0, 12).map(e => {
      const pr = st.prMap[e.date + '|' + ex.id];
      return `<div class="list-row"><span class="grow"><span class="name">${esc(fmtShort(e.date))} ${fromIso(e.date).getFullYear()}${pr ? ` <span class="badge badge-pr">${PR_LABEL[pr]}</span>` : ''}</span><span class="sub num">${e.sets.map(x => esc(setText(ex, x))).join(' · ')}</span></span>
        <span class="end">${kraft ? `<b>${e.rm ? nf(e.rm, 1) : '–'}</b><small>1RM kg</small>` : `<b>${nf(e.top)}</b><small>${unit}</small>`}</span></div>`;
    }).join('')}</div></section>`);

    // Tabelle aller Übungen
    const muscles = [...new Set(ids.map(id => exById(id).muscle))].sort((a, c) => a.localeCompare(c, 'de'));
    if (ui.prog.muscle !== 'alle' && !muscles.includes(ui.prog.muscle)) ui.prog.muscle = 'alle';
    const rows = ids.filter(id => ui.prog.muscle === 'alle' || exById(id).muscle === ui.prog.muscle).map(id => {
      const e = exById(id), l = st.byEx[id], bb = bestOf(id);
      const f = l.find(z => z.rm != null), la = [...l].reverse().find(z => z.rm != null);
      const d = f && la && f !== la ? (la.rm - f.rm) / f.rm * 100 : null;
      return { id, name: e.name, kind: e.kind, top: e.kind === 'kraft' ? bb.top : null, rm: bb.rm, delta: d, last: l[l.length - 1].date };
    });
    const k = ui.prog.sortKey, dir = ui.prog.sortDir === 'asc' ? 1 : -1;
    rows.sort((a, c) => {
      const va = a[k], vc = c[k];
      if (k === 'name') return a.name.localeCompare(c.name, 'de') * dir;
      if (va == null && vc == null) return 0;
      if (va == null) return 1;
      if (vc == null) return -1;
      return (va < vc ? -1 : va > vc ? 1 : 0) * dir;
    });
    const th = (key, label) => `<th ${ui.prog.sortKey === key ? `aria-sort="${ui.prog.sortDir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" data-act="progSort" data-k="${key}">${label}${ui.prog.sortKey === key ? (ui.prog.sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</button></th>`;
    out.push(`<section class="section"><p class="eyebrow">Alle Übungen</p>
      <div class="chips" role="group" aria-label="Muskelgruppe">${['alle', ...muscles].map(mu => `<button type="button" class="chip" data-act="progMuscle" data-v="${esc(mu)}" aria-pressed="${ui.prog.muscle === mu}">${mu === 'alle' ? 'Alle' : esc(mu)}</button>`).join('')}</div>
      <div class="table-wrap"><table class="tbl"><thead><tr>${th('name', 'Übung')}${th('top', 'Max kg')}${th('rm', '1RM')}${th('delta', 'Δ')}${th('last', 'Zuletzt')}</tr></thead>
      <tbody>${rows.map(r => `<tr class="clickable" data-act="progShow" data-id="${esc(r.id)}"><td><b>${esc(r.name)}</b></td><td>${r.top != null ? kgf(r.top) : '–'}</td><td>${r.rm != null ? nf(r.rm, 1) : '–'}</td><td class="${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : ''}">${r.delta == null ? '–' : (r.delta > 0 ? '+' : '') + nf(r.delta, 0) + ' %'}</td><td>${esc(fmtTick(r.last))}</td></tr>`).join('')}</tbody></table></div>
    </section>`);
    out.push(bodySection());
    return out.join('');
  }
  function bodySection() {
    const ds = Object.keys(S.body).sort();
    const pts = ds.map(d => ({ d, v: S.body[d] }));
    const lastV = ds.length ? S.body[ds[ds.length - 1]] : null;
    return `<section class="section"><div class="sec-head"><p class="eyebrow">Körpergewicht</p>${lastV != null ? `<span class="small muted num">zuletzt ${kgf(lastV)} kg · ${esc(fmtShort(ds[ds.length - 1]))}</span>` : ''}</div>
      ${pts.length >= 2 ? `<div class="card" style="padding:14px 12px 10px">${chartSvg(pts, { unit: 'kg', alt: true, id: 'body' })}</div>` : hintBox('koerper', 'Trag dein Körpergewicht im Kalender oder in den Einstellungen ein. Ab zwei Werten erscheint hier der Verlauf. Für Klimmzüge und Dips wird es auch fürs 1RM gebraucht.')}
    </section>`;
  }

  /* ---------- Übungen ---------- */
  function viewUebungen() {
    const muscles = [...new Set(S.exercises.map(e => e.muscle))].sort((a, b) => a.localeCompare(b, 'de'));
    if (ui.ex.muscle !== 'alle' && !muscles.includes(ui.ex.muscle)) ui.ex.muscle = 'alle';
    const st = stats();
    let list = S.exercises.filter(e => ui.ex.muscle === 'alle' || e.muscle === ui.ex.muscle);
    const lastDate = id => { const l = st.byEx[id]; return l ? l[l.length - 1].date : ''; };
    const by = ui.ex.sort;
    list = list.slice().sort((a, b) => {
      if (by === 'muskel') return a.muscle.localeCompare(b.muscle, 'de') || a.name.localeCompare(b.name, 'de');
      if (by === 'equipment') return a.equipment.localeCompare(b.equipment, 'de') || a.name.localeCompare(b.name, 'de');
      if (by === 'zuletzt') return (lastDate(b.id) || '').localeCompare(lastDate(a.id) || '') || a.name.localeCompare(b.name, 'de');
      if (by === 'best') return ((bestOf(b.id).top ?? -1) - (bestOf(a.id).top ?? -1)) || a.name.localeCompare(b.name, 'de');
      return a.name.localeCompare(b.name, 'de');
    });
    const groupKey = by === 'muskel' ? 'muscle' : by === 'equipment' ? 'equipment' : null;
    const q = ui.ex.q.trim().toLowerCase();
    const row = e => {
      const b = bestOf(e.id);
      const usedIn = S.plan.map((d, i) => (!d.rest && d.items.some(p => p.exId === e.id)) ? WDK[i] : null).filter(Boolean);
      return `<button type="button" class="list-row" data-act="exEdit" data-id="${esc(e.id)}" data-name="${esc(e.name.toLowerCase() + ' ' + e.muscle.toLowerCase() + ' ' + e.equipment.toLowerCase())}" ${q && !(e.name + ' ' + e.muscle + ' ' + e.equipment).toLowerCase().includes(q) ? 'hidden' : ''}>
        <span class="grow"><span class="name">${esc(e.name)}${usedIn.length ? ` <span class="muted small" style="font-weight:500">· ${usedIn.join(', ')}</span>` : ''}</span>
        <span class="sub">${esc(e.muscle)} · ${esc(e.equipment)} · ${esc(targetText(e.sets, e.reps, e.kind))}${e.rest ? ' · ' + clock(e.rest) : ''}</span></span>
        <span class="end">${e.kind === 'kraft' && b.top != null ? `<b>${e.bw && !b.top ? b.reps : kgf(b.top)}</b><small>${e.bw && !b.top ? 'Wdh.' : 'kg max'}</small>` : b.top != null ? `<b>${nf(b.top)}</b><small>${e.kind === 'zeit' ? 's' : 'min'}</small>` : '<small>noch offen</small>'}</span></button>`;
    };
    let listHtml = '';
    if (groupKey) {
      const groups = {};
      for (const e of list) (groups[e[groupKey]] = groups[e[groupKey]] || []).push(e);
      listHtml = Object.entries(groups).map(([g, es]) => `<div data-group><p class="pick-group">${esc(g)}</p><div class="list">${es.map(row).join('')}</div></div>`).join('');
    } else listHtml = `<div class="list">${list.map(row).join('')}</div>`;
    return `<section class="section">
      <div class="grid-2" style="grid-template-columns:1fr auto">
        <input class="input" id="exSearch" type="search" data-inp="exSearch" value="${esc(ui.ex.q)}" placeholder="Übung suchen" aria-label="Übung suchen" autocomplete="off">
        <button class="btn" type="button" data-act="exNew">${ic('plus', 's')} Neu</button>
      </div>
      <div class="chips" role="group" aria-label="Muskelgruppe">${['alle', ...muscles].map(mu => `<button type="button" class="chip" data-act="exMuscle" data-v="${esc(mu)}" aria-pressed="${ui.ex.muscle === mu}">${mu === 'alle' ? `Alle (${S.exercises.length})` : esc(mu)}</button>`).join('')}</div>
      <label class="field" style="flex-direction:row;align-items:center;gap:10px"><span style="flex:none">Sortieren</span>
        <select class="input" id="exSort" data-chg="exSort" style="min-height:38px;padding:6px 10px">${[['name', 'Name'], ['muskel', 'Muskelgruppe'], ['equipment', 'Equipment'], ['zuletzt', 'Zuletzt trainiert'], ['best', 'Höchstgewicht']].map(([k, l]) => `<option value="${k}" ${by === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${listHtml}
      <p class="hint small">${list.length} Übungen</p>
      ${hintBox('uebungen', 'Die Kürzel hinter dem Namen (z. B. Mo, Fr) zeigen, an welchen Tagen die Übung im Wochenplan steht.', 'hint-mini')}
    </section>`;
  }
  function exerciseSheet(id) {
    const e = id ? exById(id) : { id: null, name: '', muscle: '', equipment: 'Maschine', sets: 3, reps: '8–12', kind: 'kraft', bw: false, rest: 90, setup: '', note: '' };
    ui.exEdit = { id: e.id };
    const muscles = [...new Set(S.exercises.map(x => x.muscle))].sort((a, b) => a.localeCompare(b, 'de'));
    const b = id ? bestOf(id) : null;
    openSheet(`<div class="sheet-head"><h2 class="display m">${id ? esc(e.name) : 'Neue Übung'}</h2><button class="icon-btn" type="button" data-act="sheetClose" aria-label="Schließen">${ic('close')}</button></div>
      ${b && b.n ? `<p class="hint">${b.n} Trainingstage${b.top != null && e.kind === 'kraft' ? ` · Höchstgewicht ${esc(kgf(b.top))} kg × ${b.reps}` : ''}${b.rm ? ` · 1RM ${nf(b.rm, 1)} kg` : ''}</p>` : ''}
      <label class="field"><span>Name</span><input class="input" id="exName" value="${esc(e.name)}" placeholder="z. B. Hammercurls" autocomplete="off"></label>
      <div class="grid-2">
        <label class="field"><span>Muskelgruppe</span><input class="input" id="exMuscle" value="${esc(e.muscle)}" list="muscleList" placeholder="z. B. Bizeps"></label>
        <label class="field"><span>Equipment</span><select class="input" id="exEquip">${EQUIPMENT.map(q => `<option ${q === e.equipment ? 'selected' : ''}>${q}</option>`).join('')}${EQUIPMENT.includes(e.equipment) ? '' : `<option selected>${esc(e.equipment)}</option>`}</select></label>
      </div>
      <datalist id="muscleList">${muscles.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
      <div class="grid-2">
        <label class="field"><span>Art</span><select class="input" id="exKind"><option value="kraft" ${e.kind === 'kraft' ? 'selected' : ''}>Kraft (kg × Wdh.)</option><option value="zeit" ${e.kind === 'zeit' ? 'selected' : ''}>Halten (Sekunden)</option><option value="cardio" ${e.kind === 'cardio' ? 'selected' : ''}>Ausdauer (Minuten)</option></select></label>
        <label class="field"><span>Pause</span><select class="input" id="exRest">${REST_OPTIONS.map(v => `<option value="${v}" ${v === e.rest ? 'selected' : ''}>${v ? clock(v) + ' min' : 'keine'}</option>`).join('')}</select></label>
      </div>
      <div class="grid-2">
        <label class="field"><span>Standard-Sätze</span><input class="input num" id="exSets" inputmode="numeric" value="${e.sets}"></label>
        <label class="field"><span>Wdh. bzw. Dauer</span><input class="input" id="exReps" value="${esc(e.reps)}" placeholder="8–12, 30–60 s, 20 min"></label>
      </div>
      <label class="toggle"><span class="toggle-text">Mit Körpergewicht<small>Gewicht im Training = Zusatzgewicht</small></span><input type="checkbox" id="exBw" ${e.bw ? 'checked' : ''}></label>
      <label class="field"><span>Geräte-Einstellung</span><input class="input" id="exSetup" value="${esc(e.setup || '')}" placeholder="z. B. Sitz 4, Polster 2. Loch"></label>
      <label class="field"><span>Technik-Notiz</span><textarea class="input" id="exNote" placeholder="z. B. Schulterblätter zusammen, langsam ablassen">${esc(e.note || '')}</textarea></label>
      <div class="btn-row">${id ? `<button class="btn btn-danger" type="button" data-act="exDelete">${ic('trash', 's')} Löschen</button>` : ''}<button class="btn btn-primary" type="button" data-act="exSave" style="flex:2">Speichern</button></div>`);
  }

  /* ---------- Einstellungen ---------- */
  function viewEinstellungen() {
    const s = S.settings;
    const F = FORMELN[s.formula] || FORMELN.epley;
    const ds = Object.keys(S.body).sort();
    const t = today();
    const nSess = Object.keys(S.sessions).length;
    const syncText = {
      lokal: `Die Daten liegen nur auf diesem Gerät. Speichere regelmäßig ein Backup, zum Beispiel in iCloud Drive oder OneDrive. ${s.lastBackup ? 'Letztes Backup: ' + fmtShort(s.lastBackup) + '.' : 'Noch kein Backup gemacht.'}`,
      verbinde: 'Verbindung zum Online-Speicher wird aufgebaut.',
      sync: 'Deine Daten liegen privat in deinem Claude-Konto und sind auf Handy und PC gleich. Nur du siehst sie.',
      speichert: 'Änderungen werden gerade gespeichert.',
      offline: 'Keine Verbindung. Änderungen bleiben auf diesem Gerät und werden später übertragen.',
      fehler: 'Speichern online hat nicht geklappt. Die Daten sind lokal gesichert; lade die Seite neu, um es erneut zu versuchen.',
      voll: 'Der Online-Speicher ist voll. Exportiere ein Backup.'
    }[sync.status];
    return `<section class="section"><p class="eyebrow">Training</p>
      <div class="grid-2">
        <label class="field"><span>Gewichtsschritt bei + und −</span><select class="input" id="setStep" data-chg="setting" data-k="step">${[0.5, 1, 1.25, 2.5, 5].map(v => `<option value="${v}" ${v === s.step ? 'selected' : ''}>${kgf(v)} kg</option>`).join('')}</select></label>
        <label class="field"><span>Langhantel-Stange</span><select class="input" id="setBar" data-chg="setting" data-k="bar">${[10, 15, 20].map(v => `<option value="${v}" ${v === s.bar ? 'selected' : ''}>${v} kg</option>`).join('')}</select></label>
      </div>
      <div class="list" style="border-top:0">
        <label class="toggle"><span class="toggle-text">Ton am Pausenende<small>drei kurze Töne</small></span><input type="checkbox" id="setSound" data-chg="settingBool" data-k="sound" ${s.sound ? 'checked' : ''}></label>
        <label class="toggle"><span class="toggle-text">Vibration am Pausenende<small>nur auf Geräten, die das können</small></span><input type="checkbox" id="setVib" data-chg="settingBool" data-k="vibrate" ${s.vibrate ? 'checked' : ''}></label>
        <label class="toggle"><span class="toggle-text">Bildschirm anlassen<small>während ein Training läuft</small></span><input type="checkbox" id="setWake" data-chg="settingBool" data-k="wake" ${s.wake ? 'checked' : ''}></label>
        <label class="toggle"><span class="toggle-text">Aufwärmsätze vorschlagen<small>vor der ersten Übung einer Muskelgruppe ab 20 kg: 50 % × 10, ab 40 kg dazu 75 % × 5</small></span><input type="checkbox" id="setWarm" data-chg="settingBool" data-k="warmup" ${s.warmup ? 'checked' : ''}></label>
      </div></section>
    <section class="section"><p class="eyebrow">Spotify</p>
      <label class="field"><span>Gym-Playlist (in Spotify: Teilen → Link kopieren; leer = ${esc(SPV().playlistName || 'Standard')})</span>
        <input class="input" id="spPl" data-chg="spPlaylist" value="${esc(s.spotifyPlaylist || '')}" placeholder="https://open.spotify.com/playlist/…" autocomplete="off"></label>
      <a class="btn" href="${esc(playlistUrl())}" target="_blank" rel="noopener">${ic('music', 's')} Playlist in Spotify öffnen</a>
      ${IS_CLAUDE ? '<p class="hint small">Songs steuern geht nur in der installierten App auf dem iPhone.</p>'
        : !spAvailable() ? '<p class="hint small">Die Song-Steuerung ist noch nicht freigeschaltet.</p>'
        : spConnected() ? `<p class="hint">Verbunden. Im Training siehst du unten den aktuellen Song und kannst pausieren und weiterschalten.</p>
            <button class="btn btn-ghost" type="button" data-act="spDisconnect">Spotify trennen</button>`
        : `<p class="hint">Verbinde Spotify, dann steuerst du im Training die Musik direkt in der App (Spotify Premium nötig).</p>
            <button class="btn btn-primary" type="button" data-act="spConnect">Mit Spotify verbinden</button>
            <details class="small muted"><summary>Verbindungscode einfügen</summary>
              <div class="field" style="margin-top:8px"><textarea class="input" id="spCode" placeholder="Code aus dem Spotify-Fenster" autocomplete="off"></textarea>
              <button class="btn" type="button" data-act="spPaste">Verbinden</button></div></details>`}
    </section>
    <section class="section"><p class="eyebrow">Coach</p>
      <label class="toggle"><span class="toggle-text">Coach-Vorschläge zeigen<small>auf der Startseite, im Training und im Fortschritt</small></span><input type="checkbox" id="setCoach" data-chg="settingBool" data-k="coach" ${s.coach ? 'checked' : ''}></label>
      <div class="hint small rules">
        <p><b>Gewicht:</b> Schaffst du in allen Sätzen das obere Ende deines Wiederholungsbereichs (bei RIR 1 oder mehr) oder hast überall noch 3+ Wdh. Luft, schlägt der Coach +${kgf(s.step)} kg vor. Liegen 2 Sätze unter dem Bereich, rät er zu etwa 5 % weniger. Drei Trainings mit gleichem Gewicht und ohne mehr Wdh. gelten als Stillstand, dann schlägt er eine leichtere Woche mit etwa 10 % weniger vor.</p>
        <p><b>Pause:</b> Fallen die Wdh. vom ersten zum letzten Satz um ein Viertel oder mehr, schlägt er 30 s mehr vor; im Training gibt der Timer dann direkt 30 s dazu. Sind bei 15+ Wdh. alle Sätze gleich stark mit Luft, reichen 15 s weniger. Pausierst du im Schnitt über eine Minute länger als geplant (gemessen an den Abhak-Zeiten), schlägt er deine echte Pause vor.</p>
        <p><b>Allgemein:</b> Hinweis nach 10 Tagen ohne Training, Stand beim Wochenziel, Verhältnis der Sätze für Brust/Schulter/Trizeps zu Rücken/Bizeps und Oberkörper zu Beinen in den letzten 4 Wochen, neue Rekorde.</p>
      </div></section>
    <section class="section"><p class="eyebrow">1RM-Schätzung</p>
      <label class="field"><span>Formel</span><select class="input" id="setFormula" data-chg="settingStr" data-k="formula">${Object.entries(FORMELN).map(([k, f]) => `<option value="${k}" ${k === s.formula ? 'selected' : ''}>${f.name}</option>`).join('')}</select></label>
      <p class="hint"><b style="color:var(--fg)">${esc(F.calc)}</b><br>${esc(F.hint)} w = Gewicht, r = Wiederholungen bis zum Versagen.</p>
      <label class="toggle"><span class="toggle-text">RIR einrechnen<small>8 Wdh. mit RIR 2 zählen wie 10 Wdh. bis zum Versagen</small></span><input type="checkbox" id="setRir" data-chg="settingBool" data-k="rir" ${s.rir ? 'checked' : ''}></label>
      <p class="hint small">Am genauesten bei 1 bis 10 Wiederholungen. Gerechnet wird mit höchstens 30.</p></section>
    <section class="section"><p class="eyebrow">Körpergewicht</p>
      <div class="inline-field"><label class="field" style="flex:1"><span>Heute (${esc(fmtShort(t))})</span><input class="input num" id="bodyToday" inputmode="decimal" data-chg="body" data-date="${t}" value="${inputNum(S.body[t])}" placeholder="kg, z. B. 78,5"></label></div>
      <p class="hint small">${ds.length ? `${ds.length} Einträge, zuletzt ${kgf(S.body[ds[ds.length - 1]])} kg am ${esc(fmtShort(ds[ds.length - 1]))}.` : 'Noch kein Eintrag.'} Wird für Klimmzüge, Dips und andere Körpergewichtsübungen ins 1RM und Volumen eingerechnet.</p></section>
    <section class="section"><p class="eyebrow">Daten</p>
      <p class="hint"><span class="sync" data-s="${sync.status}" style="vertical-align:1px"><i></i></span> ${esc(syncText)}</p>
      <p class="hint small">${nSess} Trainings · ${S.exercises.length} Übungen</p>
      <div class="btn-row"><button class="btn" type="button" data-act="exportJson">Backup speichern (JSON)</button><button class="btn" type="button" data-act="exportCsv">Log für Excel (CSV)</button></div>
      <button class="btn" type="button" data-act="importJson">Backup laden</button>
      ${(s.hidden || []).length ? `<button class="btn btn-ghost" type="button" data-act="showHints">Ausgeblendete Hinweise wieder zeigen (${s.hidden.length})</button>` : ''}
      <div class="btn-row"><button class="btn btn-ghost" type="button" data-act="resetPlan">Plan auf Excel-Vorlage zurücksetzen</button><button class="btn btn-danger" type="button" data-act="resetAll">Alle Daten löschen</button></div></section>
    <p class="hint small">TrainigsGumpel ${APP_VERSION} · ${IS_CLAUDE ? 'Claude-Version' : 'Offline-Version'} · Vorlage: ${esc(window.TG_VORLAGE.quelle)} · Pausenzeiten nach Wiederholungsbereich angenommen (5–8 Wdh. 2:30, 8–12 Wdh. 1:30, ab 15 Wdh. 1:00).</p>`;
  }

  const VIEWS = { heute: viewHeute, training: viewTraining, kalender: viewKalender, plan: viewPlan, fortschritt: viewFortschritt, uebungen: viewUebungen, einstellungen: viewEinstellungen };

  /* ===================== Sheets, Toast ===================== */
  let sheetOk = null, pickCb = null;
  function openSheet(html) {
    $('#sheetRoot').innerHTML = `<div class="sheet-back" id="sheetBack"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div></div>`;
    const f = $('#sheetRoot [autofocus]');
    if (f) f.focus();
  }
  function closeSheet() {
    $('#sheetRoot').innerHTML = '';
    sheetOk = null; pickCb = null;
    if (pendingRender) render();
  }
  function confirmSheet(title, text, okLabel, onOk, danger = true) {
    openSheet(`<div class="sheet-head"><h2 class="display m">${esc(title)}</h2></div><p class="hint">${esc(text)}</p>
      <div class="btn-row"><button class="btn" type="button" data-act="sheetClose">Abbrechen</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-act="sheetOk">${esc(okLabel)}</button></div>`);
    sheetOk = onOk;
  }
  function pickExercise(title, cb) {
    const groups = {};
    for (const e of S.exercises.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'))) (groups[e.muscle] = groups[e.muscle] || []).push(e);
    openSheet(`<div class="sheet-head"><h2 class="display m">${esc(title)}</h2><button class="icon-btn" type="button" data-act="sheetClose" aria-label="Schließen">${ic('close')}</button></div>
      <input class="input" id="pickSearch" type="search" data-inp="pickSearch" placeholder="Übung suchen" aria-label="Übung suchen" autocomplete="off">
      <div class="pick-list">${Object.keys(groups).sort((a, b) => a.localeCompare(b, 'de')).map(g => `<div data-group><p class="pick-group">${esc(g)}</p><div class="list">${groups[g].map(e =>
        `<button type="button" class="list-row" data-act="pickEx" data-id="${esc(e.id)}" data-name="${esc((e.name + ' ' + e.muscle + ' ' + e.equipment).toLowerCase())}"><span class="grow"><span class="name">${esc(e.name)}</span><span class="sub">${esc(e.equipment)} · ${esc(targetText(e.sets, e.reps, e.kind))}</span></span></button>`).join('')}</div></div>`).join('')}</div>`);
    pickCb = cb;
  }
  function filterRows(scope, q) {
    q = q.trim().toLowerCase();
    for (const r of $$('[data-name]', scope)) r.hidden = !!q && !r.dataset.name.includes(q);
    for (const g of $$('[data-group]', scope)) g.hidden = !$$('[data-name]', g).some(r => !r.hidden);
  }
  let toastTimer = null;
  function toast(msg, kind = '') {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast ' + kind;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'pr' ? 3600 : 2600);
  }
  async function saveFile(filename, data, mime) {
    if (!IS_CLAUDE) {
      // Auf dem iPhone: Teilen-Menü („In Dateien sichern“, OneDrive, AirDrop)
      try {
        const file = new File([data], filename, { type: mime });
        if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
          await navigator.share({ files: [file], title: filename });
          return;
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try {
      if (IS_CLAUDE) {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({ filename, data }); toast('Datei gespeichert'); return; }
      }
    } catch (e) {
      if (e && e.code === 'declined') return;
      if (e && e.code === 'host_unavailable') { toast('Speichern geht in dieser App nicht. Öffne TrainigsGumpel im Browser oder am PC.'); return; }
    }
    try {
      const url = URL.createObjectURL(new Blob([data], { type: mime }));
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { toast('Speichern hat nicht geklappt.'); }
  }
  function buildCsv() {
    const dec = n => n == null || n === '' ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
    const q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Datum', 'Fokus', 'Übung', 'Satz', 'Gewicht (kg)', 'Wdh. / Dauer', 'Einheit', 'RIR', '1RM geschätzt (kg)', 'Volumen (kg)', 'Gerät', 'Notiz']];
    for (const date of Object.keys(S.sessions).sort()) {
      const s = S.sessions[date];
      const d = fromIso(date);
      const de = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
      for (const it of s.items) {
        const ex = exById(it.exId);
        const kind = ex ? ex.kind : 'kraft';
        let n = 0;
        it.sets.forEach((st, i) => {
          if (!st.w) n++;
          if (!st.done) return;
          const load = kind === 'kraft' && !st.w ? effLoad(ex, st.kg, date) : null;
          rows.push([de, s.focus, ex ? ex.name : it.name, st.w ? 'Aufwärmen' : n, kind === 'kraft' ? dec(st.kg) : '', dec(st.reps), kind === 'kraft' ? 'Wdh.' : kind === 'zeit' ? 's' : 'min',
            kind === 'kraft' && st.rir != null ? st.rir : '', load ? dec(e1rm(load, st.reps, st.rir)) : '', load ? dec(load * (st.reps || 0)) : '', st.dev || '', i === 0 ? it.note || '' : '']);
        });
      }
    }
    return '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n');
  }

  /* ===================== Aktionen ===================== */
  const A = {
    go: d => go(d.r),
    back: () => go(ui.lastTab || 'heute'),
    openTraining: d => openTraining(d.date),
    startWith: d => {
      primeAudio();
      if (!S.sessions[d.date]) createSession(d.date, Number(d.day));
      closeSheet();
      openTraining(d.date);
    },
    startPick: d => {
      const wd = wdIdx(d.date);
      const opts = S.plan.map((day, i) => ({ day, i })).filter(x => !x.day.rest && x.day.items.length);
      opts.sort((a, b) => (a.i === wd ? -1 : b.i === wd ? 1 : a.i - b.i));
      openSheet(`<div class="sheet-head"><h2 class="display m">Training ${d.date === today() ? 'starten' : 'eintragen'}</h2><button class="icon-btn" type="button" data-act="sheetClose" aria-label="Schließen">${ic('close')}</button></div>
        <p class="hint">${esc(fmtLong(d.date))}. Welche Vorlage aus dem Plan?</p>
        <div class="list">${opts.map(x => `<button type="button" class="list-row" data-act="startWith" data-date="${d.date}" data-day="${x.i}"><span class="grow"><span class="name">${esc(x.day.focus)}</span><span class="sub">${WD[x.i]} · ${x.day.items.length} Übungen</span></span>${ic('right', 's')}</button>`).join('')}
        <button type="button" class="list-row" data-act="startWith" data-date="${d.date}" data-day="-1"><span class="grow"><span class="name">Freies Training</span><span class="sub">ohne Vorlage, Übungen selbst wählen</span></span>${ic('right', 's')}</button></div>`);
    },
    toggleItem: d => { ui.openItem = ui.openItem === d.item ? '__none' : d.item; ui.justOpened = ui.openItem; render(); },
    pickSet: d => { ui.activeSet[d.item] = Number(d.i); ui.openItem = d.item; render(); },
    step: d => {
      const it = findItem(d.item); if (!it) return;
      const { st } = readEditor(it);
      const ex = exById(it.exId) || { kind: 'kraft' };
      const dir = Number(d.d);
      st.t = 1;
      if (d.f === 'kg') st.kg = Math.max(0, Math.round(((st.kg || 0) + dir * S.settings.step) * 100) / 100);
      else {
        const stepR = ex.kind === 'zeit' ? 5 : 1;
        st.reps = Math.max(0, (st.reps || 0) + dir * stepR);
      }
      commit([logDoc(curSession().date)]);
      render();
    },
    rir: d => { const it = findItem(d.item); if (!it) return; const { st } = readEditor(it); st.rir = Number(d.v); commit([logDoc(curSession().date)]); render(); },
    device: d => {
      const it = findItem(d.item); if (!it) return;
      const { i } = readEditor(it);
      const cur = it.sets[i];
      const v = cur.dev === d.v ? null : d.v;
      for (const st of it.sets) if (!st.done || st === cur) { if (v) st.dev = v; else delete st.dev; }
      commit([logDoc(curSession().date)]); render();
    },
    doneSet: d => {
      primeAudio();
      const s = curSession();
      const it = findItem(d.item); if (!it) return;
      const ex = exById(it.exId) || { kind: 'kraft', name: it.name };
      const { i, st } = readEditor(it);
      if (st.reps == null || st.reps <= 0) { toast(ex.kind === 'kraft' ? 'Trag erst die Wiederholungen ein.' : 'Trag erst die Dauer ein.'); return; }
      if (ex.kind === 'kraft' && !ex.bw && st.kg == null) st.kg = 0;
      const pb = bestOf(it.exId, s.date);
      const was = st.done;
      st.done = true;
      if (!was && s.status === 'laufend') st.at = Date.now();
      ui.justDone = it.id + '-' + i;
      // Gewicht auf die folgenden, noch nicht angefassten Sätze übernehmen
      if (!st.w) for (let k = i + 1; k < it.sets.length; k++) { const nx = it.sets[k]; if (!nx.done && !nx.t && !nx.w) nx.kg = st.kg; }
      delete ui.activeSet[it.id];
      if (!it.sets.some(x => !x.done)) {
        const nx = s.items.find(x => x.sets.some(y => !y.done));
        ui.openItem = nx ? nx.id : '__none';
      }
      if (s.status === 'laufend' && !s.start) s.start = Date.now();
      commit([logDoc(s.date)]);
      if (!st.w && pb.n && ex.kind === 'kraft' && st.kg != null && pb.top != null) {
        if (st.kg > pb.top && !ui.prSeen[it.id + 'kg' + st.kg]) { ui.prSeen[it.id + 'kg' + st.kg] = 1; toast(`Neues Höchstgewicht: ${ex.name} ${kgf(st.kg)} kg`, 'pr'); }
        else if (st.kg === pb.top && (st.reps || 0) > pb.reps && !ui.prSeen[it.id + 'w' + st.reps]) { ui.prSeen[it.id + 'w' + st.reps] = 1; toast(`Wdh.-Rekord: ${ex.name} ${kgf(st.kg)} kg × ${st.reps}`, 'pr'); }
      }
      render();
      const next = nextWorkLabel(s, it, i);
      // Coach im Satz: fallen die Wdh. gegenüber Satz 1 um 30 % oder mehr, gibt es 30 s mehr Pause
      let restSec = it.rest, note = '';
      const s1 = it.sets.find(x => !x.w);
      if (st.w) { restSec = Math.min(it.rest, 45); note = 'Kurze Pause nach dem Aufwärmen'; }
      else if (S.settings.coach && ex.kind === 'kraft' && s1 && st !== s1 && s1.done && s1.reps && (st.kg || 0) === (s1.kg || 0) && (s1.reps - st.reps) / s1.reps >= 0.3 && next && next.itemId === it.id) {
        restSec = it.rest + 30;
        note = `+30 s, weil die Wdh. von ${s1.reps} auf ${st.reps} gefallen sind`;
      }
      if (!was && s.status === 'laufend' && it.rest > 0 && next) startRest(restSec, next, note);
      else if (!next && !was) toast('Alle Sätze geschafft. Training beenden nicht vergessen.');
    },
    bump: d => {
      const it = findItem(d.item); if (!it) return;
      for (const st of it.sets) if (!st.done && !st.w) st.kg = Math.round(((st.kg || 0) + S.settings.step) * 100) / 100;
      ui.bumped[it.id] = true;
      commit([logDoc(curSession().date)]); render();
    },
    addSet: d => {
      const it = findItem(d.item); if (!it) return;
      const last = it.sets[it.sets.length - 1] || { kg: null, reps: null, rir: 2 };
      it.sets.push({ kg: last.kg, reps: last.reps, rir: last.rir, done: false });
      ui.activeSet[it.id] = it.sets.length - 1;
      commit([logDoc(curSession().date)]); render();
    },
    delSet: d => {
      const it = findItem(d.item); if (!it || it.sets.length <= 1) return;
      const i = activeIdx(it);
      it.sets.splice(it.sets[i] && !it.sets[i].done ? i : it.sets.length - 1, 1);
      delete ui.activeSet[it.id];
      commit([logDoc(curSession().date)]); render();
    },
    moveItem: d => {
      const s = curSession(); const i = s.items.findIndex(x => x.id === d.item); const j = i + Number(d.dir);
      if (i < 0 || j < 0 || j >= s.items.length) return;
      [s.items[i], s.items[j]] = [s.items[j], s.items[i]];
      commit([logDoc(s.date)]); render();
    },
    noteItem: d => { ui.noteOpen[d.item] = !ui.noteOpen[d.item]; render(); const n = document.getElementById('note-' + d.item); if (n) n.focus(); },
    swapItem: d => {
      pickExercise('Übung tauschen', id => {
        const s = curSession(); const k = s.items.findIndex(x => x.id === d.item); const ex = exById(id);
        if (k < 0 || !ex) return;
        const fresh = makeItem(ex, ex.sets, ex.reps, ex.rest, s.date);
        fresh.id = s.items[k].id;
        s.items[k] = fresh;
        commit([logDoc(s.date)]); closeSheet(); render();
      });
    },
    delItem: d => {
      const s = curSession(); const it = findItem(d.item); if (!it) return;
      const ex = exById(it.exId);
      confirmSheet('Übung entfernen?', `${ex ? ex.name : it.name} wird mit ${it.sets.filter(x => x.done).length} abgehakten Sätzen aus diesem Training entfernt. Der Wochenplan bleibt gleich.`, 'Entfernen', () => {
        s.items = s.items.filter(x => x.id !== d.item);
        commit([logDoc(s.date)]); closeSheet(); render();
      });
    },
    addItem: () => {
      pickExercise('Übung hinzufügen', id => {
        const s = curSession(); const ex = exById(id); if (!ex) return;
        const it = makeItem(ex, ex.sets, ex.reps, ex.rest, s.date);
        s.items.push(it);
        ui.openItem = it.id;
        commit([logDoc(s.date)]); closeSheet(); render();
      });
    },
    finish: () => {
      const s = curSession(); if (!s) return;
      stopRest();
      s.status = 'fertig';
      if (s.start && !s.end) s.end = Date.now();
      commit([logDoc(s.date)]);
      const tot = sessionTotals(s);
      const prs = stats().prs.filter(p => p.date === s.date);
      openSheet(`<div class="sheet-head"><h2 class="display l">Training gespeichert</h2></div>
        <div class="kpis"><div class="kpi"><span>Dauer</span>${s.start ? `<b data-count="${minutes(s.end - s.start)}">0</b>` : '<b>–</b>'}<small>min</small></div><div class="kpi"><span>Sätze</span><b data-count="${tot.sets}">0</b><small>von ${tot.planned}</small></div><div class="kpi"><span>Volumen</span><b data-count="${Math.round(tot.vol)}">0</b><small>kg</small></div></div>
        ${prs.length ? `<div class="section"><p class="eyebrow">Neue Rekorde</p><div class="list">${prs.map(prRow).join('')}</div></div>` : '<p class="hint">Heute keine neuen Rekorde. Die zählen ab dem zweiten Training einer Übung.</p>'}
        ${IS_CLAUDE ? '' : `<button class="btn btn-block" type="button" data-act="exportJson">${ic('check', 's')} Backup sichern (z. B. in iCloud Drive)</button>
          <p class="hint small" style="margin-top:-8px">Deine Trainings liegen nur auf diesem iPhone. Ein Tipp sichert alles als Datei.</p>`}
        <button class="btn btn-primary btn-block" type="button" data-act="finishDone">Fertig</button>`);
      $('#sheetRoot .sheet').classList.add('celebrate');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) for (const el of $$('#sheetRoot [data-count]')) el.textContent = nf(Number(el.dataset.count));
      else countUp($('#sheetRoot'));
    },
    finishDone: () => { closeSheet(); ui.trainDate = null; go('heute'); },
    finishStale: d => {
      const s = S.sessions[d.date]; if (!s) return;
      s.status = 'fertig';
      if (s.start && !s.end) {
        const last = s.start + 90 * 60000;
        s.end = Math.min(last, new Date(fromIso(d.date).getTime() + 86399000).getTime());
      }
      commit([logDoc(d.date)]); render();
    },
    delSession: d => {
      confirmSheet('Training löschen?', `Das Training vom ${fmtLong(d.date)} mit allen Sätzen wird gelöscht. Das lässt sich nicht rückgängig machen.`, 'Löschen', () => {
        delete S.sessions[d.date];
        if (ui.trainDate === d.date) { ui.trainDate = null; stopRest(); }
        commit([logDoc(d.date)]); closeSheet();
        if (route() === 'training') go(ui.lastTab || 'heute'); else render();
      });
    },
    restOpen: () => { rest.min = false; showRest(); },
    restMin: () => { if (!rest.endAt) return; rest.min = true; showRest(); },
    restAdd: d => { if (!rest.endAt) return; rest.endAt += Number(d.d) * 1000; rest.total = Math.max(rest.total + Number(d.d), 1); if (rest.over && rest.endAt > Date.now()) { rest.over = false; $('#rest').classList.remove('is-over'); } tickRest(); },
    restSkip: () => stopRest(),
    calMove: d => { const [y, m] = ui.calMonth.split('-').map(Number); const n = new Date(y, m - 1 + Number(d.d), 1); ui.calMonth = iso(n).slice(0, 7); render(); },
    calToday: () => { ui.calMonth = today().slice(0, 7); ui.calDay = today(); render(); },
    calDay: d => { ui.calDay = d.date; ui.calMonth = d.date.slice(0, 7); if (route() !== 'kalender') go('kalender'); else render(); },
    planToggle: d => { const i = Number(d.i); if (ui.planOpen.has(i)) ui.planOpen.delete(i); else ui.planOpen.add(i); render(); },
    planMove: d => {
      const items = S.plan[Number(d.day)].items; const i = items.findIndex(p => p.id === d.id); const j = i + Number(d.dir);
      if (i < 0 || j < 0 || j >= items.length) return;
      [items[i], items[j]] = [items[j], items[i]];
      commit([STAMM]); render();
    },
    planEdit: d => planItemSheet(Number(d.day), d.id),
    planAdd: d => {
      const di = Number(d.day);
      pickExercise(`${WD[di]}: Übung hinzufügen`, id => {
        const ex = exById(id); if (!ex) return;
        S.plan[di].items.push({ id: uid(), exId: ex.id, sets: ex.sets, reps: ex.reps, rest: ex.rest });
        commit([STAMM]); closeSheet(); render();
      });
    },
    psStep: d => { const el = $('#psSets'); const v = Math.min(10, Math.max(1, (parseInt(el.value, 10) || 1) + Number(d.d))); el.value = v; },
    psSave: () => {
      const e = ui.psEdit; if (!e) return;
      const p = S.plan[e.dayIdx].items.find(x => x.id === e.itemId); if (!p) return;
      p.sets = Math.min(10, Math.max(1, parseInt($('#psSets').value, 10) || p.sets));
      p.reps = ($('#psReps').value || '').trim().replace(/(\d)\s*-\s*(\d)/, '$1–$2') || p.reps;
      p.rest = Number($('#psRest').value);
      commit([STAMM]); closeSheet(); render();
    },
    psDel: () => {
      const e = ui.psEdit; if (!e) return;
      S.plan[e.dayIdx].items = S.plan[e.dayIdx].items.filter(x => x.id !== e.itemId);
      commit([STAMM]); closeSheet(); render();
    },
    psSwap: () => {
      const e = ui.psEdit; if (!e) return;
      pickExercise('Übung tauschen', id => {
        const p = S.plan[e.dayIdx].items.find(x => x.id === e.itemId); const ex = exById(id);
        if (!p || !ex) return;
        Object.assign(p, { exId: ex.id, sets: ex.sets, reps: ex.reps, rest: ex.rest });
        commit([STAMM]); closeSheet(); render();
      });
    },
    spConnect: () => { spConnect().catch(() => toast('Verbinden geht in diesem Browser nicht.')); },
    spDisconnect: () => { SP.tok = null; SP.state = null; spSave(); spStopPoll(); render(); toast('Spotify getrennt'); },
    spToggle: () => spCommand('PUT', SP.state && SP.state.playing ? '/me/player/pause' : '/me/player/play'),
    spNext: () => spCommand('POST', '/me/player/next'),
    spPrev: () => spCommand('POST', '/me/player/previous'),
    spStart: () => { const uri = playlistUri(); if (uri) spCommand('PUT', '/me/player/play', { context_uri: uri }); else openExternal(playlistUrl()); },
    spCopy: () => {
      const code = ui.transferCode || '';
      const ok = () => toast('Code kopiert. Jetzt oben „Fertig“ tippen.');
      try { navigator.clipboard.writeText(code).then(ok, () => toast('Kopieren ging nicht. Halte den Finger auf den Code.')); } catch (e) { toast('Kopieren ging nicht.'); }
    },
    spPaste: async () => {
      const el = $('#spCode');
      const code = el ? el.value.trim() : '';
      if (!code) { toast('Erst den Code einfügen.'); return; }
      try { spStore(await spToken({ grant_type: 'refresh_token', refresh_token: code })); closeSheet(); render(); toast('Spotify verbunden'); }
      catch (e) { toast('Der Code passt nicht. Verbinde Spotify noch einmal.'); }
    },
    spPasteLater: () => { try { localStorage.removeItem('tg.spotify.pending'); } catch (e) { /* egal */ } closeSheet(); },
    hideHint: (d, el) => {
      const box = el.closest('.hint-box');
      const done = () => { if (!hintHidden(d.id)) { S.settings.hidden = [...(S.settings.hidden || []), d.id]; commit([STAMM]); } render(); };
      if (box && !matchMedia('(prefers-reduced-motion: reduce)').matches) { box.classList.add('leaving'); setTimeout(done, 220); } else done();
    },
    showHints: () => { S.settings.hidden = []; commit([STAMM]); render(); toast('Hinweise werden wieder angezeigt'); },
    coachMore: () => { ui.coachAll = !ui.coachAll; render(); },
    coachRest: d => {
      const rs = Number(d.rest);
      const ex = exById(d.ex); if (!ex) return;
      let n = 0;
      for (const day of S.plan) for (const p of day.items) if (p.exId === ex.id) { p.rest = rs; n++; }
      if (!n) ex.rest = rs;
      commit([STAMM]); render(); toast(`Pause für ${ex.name} auf ${clock(rs)} gesetzt`);
    },
    addWarmup: d => {
      const s = curSession(); const it = findItem(d.item); if (!it) return;
      const wu = warmupFor(it, s); if (!wu) return;
      it.sets.unshift(...wu.map(w => ({ kg: w.kg, reps: w.reps, rir: null, done: false, w: 1, t: 1 })));
      ui.activeSet[it.id] = 0;
      commit([logDoc(s.date)]); render();
    },
    coachKg: d => {
      const it = findItem(d.item); if (!it) return;
      const kg = Number(d.kg);
      for (const st of it.sets) if (!st.done && !st.w) st.kg = kg;
      ui.bumped[it.id] = true;
      commit([logDoc(curSession().date)]); render();
    },
    coachRestItem: d => {
      const it = findItem(d.item); if (!it) return;
      const rs = Number(d.rest);
      it.rest = rs;
      for (const day of S.plan) for (const p of day.items) if (p.exId === it.exId) p.rest = rs;
      commit([logDoc(curSession().date), STAMM]); render(); toast(`Pause auf ${clock(rs)} gesetzt, auch im Plan`);
    },
    homeMetric: d => { ui.homeMetric = d.v; render(); },
    homeWeek: d => { ui.homeWeek = Number(d.i); render(); },
    progShow: d => { ui.prog.exId = d.id; if (route() !== 'fortschritt') go('fortschritt'); else { render(); window.scrollTo({ top: 0 }); } },
    progMetric: d => { ui.prog.metric = d.v; render(); },
    progRange: d => { ui.prog.range = d.v; render(); },
    progMuscle: d => { ui.prog.muscle = d.v; render(); },
    progSort: d => {
      if (ui.prog.sortKey === d.k) ui.prog.sortDir = ui.prog.sortDir === 'asc' ? 'desc' : 'asc';
      else { ui.prog.sortKey = d.k; ui.prog.sortDir = d.k === 'name' ? 'asc' : 'desc'; }
      render();
    },
    exMuscle: d => { ui.ex.muscle = d.v; render(); },
    exEdit: d => exerciseSheet(d.id),
    exNew: () => exerciseSheet(null),
    exSave: () => {
      const id = ui.exEdit && ui.exEdit.id;
      const name = $('#exName').value.trim();
      if (!name) { toast('Gib der Übung einen Namen.'); return; }
      if (S.exercises.some(e => e.id !== id && e.name.toLowerCase() === name.toLowerCase())) { toast('Diese Übung gibt es schon.'); return; }
      const kind = $('#exKind').value;
      const data = {
        name, muscle: $('#exMuscle').value.trim() || 'Sonstige', equipment: $('#exEquip').value, kind,
        sets: Math.min(10, Math.max(1, parseInt($('#exSets').value, 10) || 3)),
        reps: ($('#exReps').value.trim() || (kind === 'cardio' ? '20 min' : kind === 'zeit' ? '30–60 s' : '8–12')).replace(/(\d)\s*-\s*(\d)/, '$1–$2'),
        rest: Number($('#exRest').value), bw: $('#exBw').checked, setup: $('#exSetup').value.trim(), note: $('#exNote').value.trim()
      };
      if (id) {
        const e = exById(id);
        for (const day of S.plan) for (const p of day.items) if (p.exId === id) {
          if (p.sets === e.sets) p.sets = data.sets;
          if (p.reps === e.reps) p.reps = data.reps;
          if (p.rest === e.rest) p.rest = data.rest;
        }
        Object.assign(e, data);
      } else {
        let nid = slug(name), k = 2;
        while (exById(nid)) nid = slug(name) + '-' + k++;
        S.exercises.push(Object.assign({ id: nid }, data));
      }
      commit([STAMM]); closeSheet(); render(); toast('Übung gespeichert');
    },
    exDelete: () => {
      const id = ui.exEdit && ui.exEdit.id; const e = exById(id); if (!e) return;
      const inPlan = S.plan.some(d => d.items.some(p => p.exId === id));
      confirmSheet(`${e.name} löschen?`, `Die Übung verschwindet aus der Bibliothek${inPlan ? ' und aus dem Wochenplan' : ''}. Bereits eingetragene Trainings behalten ihre Sätze.`, 'Löschen', () => {
        S.exercises = S.exercises.filter(x => x.id !== id);
        for (const d of S.plan) d.items = d.items.filter(p => p.exId !== id);
        commit([STAMM]); closeSheet(); render();
      });
    },
    exportJson: () => {
      const data = JSON.stringify({ app: 'TrainigsGumpel', version: 1, exportiert: new Date().toISOString(), daten: S }, null, 1);
      // Teilen-Menü zuerst öffnen (braucht den Tipp als Auslöser), danach speichern
      saveFile(`trainigsgumpel-backup-${today()}.json`, data, 'application/json');
      S.settings.lastBackup = today();
      commit([STAMM]);
      later();
    },
    exportCsv: () => saveFile(`trainigsgumpel-log-${today()}.csv`, buildCsv(), 'text/csv'),
    importJson: () => $('#importFile').click(),
    resetPlan: () => confirmSheet('Plan zurücksetzen?', 'Der Wochenplan wird wieder so wie in der Excel-Datei. Fehlende Übungen aus der Vorlage kommen zurück. Deine Trainings bleiben erhalten.', 'Zurücksetzen', () => {
      const D = buildDefaults();
      for (const e of D.exercises) if (!exById(e.id)) S.exercises.push(e);
      S.plan = D.plan;
      commit([STAMM]); closeSheet(); render(); toast('Plan zurückgesetzt');
    }),
    resetAll: () => confirmSheet('Alle Daten löschen?', 'Alle Trainings, Körpergewichte, eigenen Übungen und Planänderungen werden gelöscht, auch online. Mach vorher ein Backup, wenn du sie behalten willst.', 'Alles löschen', () => {
      const months = monthsInSessions();
      S = buildDefaults();
      commit([STAMM, ...months]); closeSheet(); stopRest(); ui.trainDate = null; go('heute'); toast('Alle Daten gelöscht');
    }),
    sheetClose: () => closeSheet(),
    sheetOk: () => { if (sheetOk) sheetOk(); },
    pickEx: d => { if (pickCb) pickCb(d.id); }
  };

  const C = {
    edVal: el => {
      const it = findItem(el.dataset.item); if (!it) return;
      const i = activeIdx(it);
      const v = parseNum(el.value);
      it.sets[i][el.dataset.f] = v == null ? null : Math.max(0, v);
      it.sets[i].t = 1;
      commit([logDoc(curSession().date)]);
      const row = document.querySelector(`[data-row="${it.id}-${i}"] .set-v`);
      if (row) row.textContent = setText(exById(it.exId), it.sets[i]);
    },
    itemNote: el => { const it = findItem(el.dataset.item); if (!it) return; it.note = el.value.trim(); commit([logDoc(curSession().date)]); },
    sessNote: el => { const s = curSession(); if (!s) return; s.note = el.value.trim(); commit([logDoc(s.date)]); },
    body: el => {
      const v = parseNum(el.value);
      if (v == null) delete S.body[el.dataset.date];
      else if (v < 25 || v > 300) { toast('Das Körpergewicht sieht nicht plausibel aus.'); return; }
      else S.body[el.dataset.date] = Math.round(v * 10) / 10;
      commit([STAMM]); toast(v == null ? 'Eintrag entfernt' : `Körpergewicht ${kgf(S.body[el.dataset.date])} kg gespeichert`); later();
    },
    planFocus: el => { const day = S.plan[Number(el.dataset.i)]; day.focus = el.value.trim() || 'Training'; commit([STAMM]); later(); },
    planRest: el => {
      const day = S.plan[Number(el.dataset.i)];
      day.rest = el.checked;
      if (!day.rest && (!day.focus || day.focus === 'Ruhetag')) day.focus = 'Training';
      if (day.rest && !day.items.length) day.focus = 'Ruhetag';
      commit([STAMM]); render();
    },
    progEx: el => { ui.prog.exId = el.value; render(); },
    exSort: el => { ui.ex.sort = el.value; render(); },
    setting: el => { S.settings[el.dataset.k] = Number(el.value); commit([STAMM]); later(); },
    settingStr: el => { S.settings[el.dataset.k] = el.value; commit([STAMM]); render(); },
    spPlaylist: el => {
      const v = el.value.trim();
      if (v && !/^(https:\/\/open\.spotify\.com\/|spotify:)/.test(v)) { toast('Das ist kein Spotify-Link. In Spotify: Teilen → Link kopieren.'); return; }
      S.settings.spotifyPlaylist = v.split('?')[0];
      commit([STAMM]); later(); toast(v ? 'Playlist gespeichert' : 'Standard-Playlist aktiv');
    },
    settingBool: el => { S.settings[el.dataset.k] = el.checked; commit([STAMM]); if (el.dataset.k === 'rir' || el.dataset.k === 'coach') render(); }
  };
  const I = {
    exSearch: el => { ui.ex.q = el.value; filterRows($('#view'), el.value); },
    pickSearch: el => filterRows($('#sheetRoot'), el.value)
  };

  /* ===================== Ereignisse ===================== */
  document.addEventListener('click', e => {
    if (e.target.id === 'sheetBack') { closeSheet(); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = A[el.dataset.act];
    if (fn) fn(el.dataset, el, e);
  });
  document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && C[el.dataset.chg]) C[el.dataset.chg](el, e); });
  document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && I[el.dataset.inp]) I[el.dataset.inp](el, e); });
  document.addEventListener('focusout', () => { if (pendingRender) setTimeout(() => { if (pendingRender && !isEditing() && !$('#sheetRoot').firstChild) render(); }, 200); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if ($('#sheetRoot').firstChild) closeSheet(); else if (!$('#rest').hidden) A.restMin(); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-chg]')) e.target.blur();
  });
  $('#importFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      let o = null;
      try { o = JSON.parse(rd.result); } catch (err) { toast('Die Datei ist kein gültiges Backup.'); return; }
      const data = o && (o.daten || o);
      if (!data || !Array.isArray(data.exercises) || !Array.isArray(data.plan) || data.plan.length !== 7) { toast('In der Datei steht kein TrainigsGumpel-Backup.'); return; }
      const n = Object.keys(data.sessions || {}).length;
      confirmSheet('Backup laden?', `Im Backup stehen ${n} Trainings und ${data.exercises.length} Übungen. Alles, was gerade in der App steht, wird dadurch ersetzt.`, 'Backup laden', () => {
        const months = new Set([...monthsInSessions(), ...Object.keys(data.sessions || {}).map(logDoc)]);
        S = migrate(clone(data));
        commit([STAMM, ...months]); closeSheet(); stopRest(); ui.trainDate = null; go('heute'); toast('Backup geladen');
      }, false);
    };
    rd.readAsText(f);
  });
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); ui.animate = true; render(); });
  window.addEventListener('focus', () => maybePaste());
  window.addEventListener('resize', debounce(() => { if (route() === 'fortschritt' && !isEditing()) render(); }, 250));
  document.addEventListener('visibilitychange', () => { updateWake(); if (document.visibilityState === 'visible') { tickRest(); flush(); maybePaste(); spPoll(); } });
  setInterval(() => {
    const el = $('#elapsed');
    if (el) { const s = curSession(); if (s && s.start) el.textContent = clock((Date.now() - s.start) / 1000); }
  }, 1000);

  /* Kein Zoomen mit zwei Fingern (iPhone ignoriert user-scalable=no teilweise, deshalb die Gesten abfangen) */
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

  /* ===================== Start ===================== */
  if (!IS_CLAUDE) {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* egal */ }
    // Offline-Modus nur in der gebauten Web-App (die hat ein Manifest), nicht in der Vorschau
    if ('serviceWorker' in navigator && document.querySelector('link[rel="manifest"]') &&
      (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Cache weiter */ });
      // Neue Version installiert: einmal neu laden, aber nie mitten im Training
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        if (route() === 'training') toast('Update geladen. Es ist nach dem Training aktiv.');
        else location.reload();
      });
    }
  }
  loadLocal();
  spLoad();
  initRestDom();
  renderTabs();
  ui.animate = true;
  render();
  initSync();
  if (spAvailable()) spHandleCallback().then(maybePaste);
})();
