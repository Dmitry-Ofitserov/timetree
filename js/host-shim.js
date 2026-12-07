// Provides the artifact-host APIs (claude.use('db'), claude.use('downloads'))
// this app expects.
// db: when signed in, Firestore in the shared firebase-library project, nested
//     under users/<uid>/tt-* so each account only reaches its own data and the
//     Anime Sentence Library's collections are never touched. Signing in also
//     writes public/<uid>, which the Firestore rules turn into "anyone may read
//     this account's tt- data".
//     Signed out, the page opens on the published boards: the account named in
//     TIMETREE_PUBLIC_EMAIL (js/00-config.js) is watched read-only and merged
//     with a private overlay in localStorage, so a visitor's own edits stay on
//     their device. If nothing is published yet, it falls back to this-device
//     only, exactly like the old behaviour.
// downloads: <a download> CSV save.
(function () {
  'use strict';

  var PREFIX = 'timetree/'; // visitor overlay / plain local storage
  var DEL_PREFIX = 'timetree-del/'; // visitor: a whole doc hidden from the shared board
  var ENT_DEL_PREFIX = 'timetree-ent-del/'; // visitor: one entry hidden inside a month doc
  var listeners = [];

  /* ---------- styles for the sign-in card and the sync badge ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.authov{position:fixed;inset:0;background:rgba(5,3,10,.55);display:flex;align-items:center;justify-content:center;z-index:99;padding:16px}' +
    '.authbox{background:#15101F;color:#EAE4F7;border:1.5px solid #5B4A9A;border-radius:14px;padding:20px;width:min(340px,100%);box-shadow:0 10px 40px rgba(0,0,0,.5);font-family:\'IBM Plex Sans\',system-ui,sans-serif}' +
    '.authbox h2{margin:0 0 4px;font-size:17px;color:#EAE4F7}' +
    '.authbox .authhint{margin:0 0 14px;color:#9E93BD;font-size:12.5px}' +
    '.authbox label{display:block;margin:0 0 10px;font-size:12.5px;color:#9E93BD}' +
    '.authbox input{display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:8px 10px;border:1px solid #3A2D5E;border-radius:8px;font:inherit;background:#0D0A14;color:#EAE4F7}' +
    '.autherr{color:#FF8A8A;font-size:12.5px;margin:2px 0 8px}' +
    '.authbtns{display:flex;gap:8px;margin-top:4px}' +
    '.authbtns .btn{flex:1;padding:8px 0;border:1px solid #3A2D5E;border-radius:8px;background:#1D1730;color:#EAE4F7;cursor:pointer;font:inherit}' +
    '.authbtns .btn:hover{border-color:#8F8DC4}' +
    '.authbtns .btn:disabled{opacity:.55;cursor:default}' +
    '.authskip{margin-top:12px;background:none;border:none;color:#9E93BD;text-decoration:underline;cursor:pointer;font:inherit;font-size:12.5px;padding:0}' +
    '.syncbadge{position:fixed;bottom:8px;left:10px;z-index:98;font:500 11px \'IBM Plex Sans\',system-ui,sans-serif;color:#8FD694;opacity:.85;pointer-events:none;white-space:nowrap}' +
    '.syncbadge.off{color:#9E93BD;pointer-events:auto;cursor:pointer;text-decoration:underline dotted}' +
    '.syncbadge.view{color:#FFC83D}';
  document.head.appendChild(css);

  /* ---------- device-local store (localStorage) ---------- */
  function readCol(col) {
    var out = [];
    var pre = PREFIX + col + '/';
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(pre) === 0) {
          var v = null;
          try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { v = null; }
          if (v !== null && typeof v === 'object') out.push({ id: k.slice(pre.length), data: v });
        }
      }
    } catch (e) {}
    return out;
  }

  function snapOf(docs) {
    return {
      docs: docs.map(function (d) {
        return { id: d.id, data: function () { return d.data; } };
      }),
      metadata: { fromCache: false }
    };
  }

  function emitLocal(col) {
    var snap = snapOf(readCol(col));
    listeners.forEach(function (l) {
      if (l.col !== col) return;
      try { l.cb(snap); } catch (e) { if (l.errCb) l.errCb(e); }
    });
  }

  window.addEventListener('storage', function (ev) {
    if (!ev.key) return;
    if (viewerStore && (ev.key.indexOf(PREFIX) === 0 || ev.key.indexOf(DEL_PREFIX) === 0)) {
      viewerStore.emit(ev.key.slice(PREFIX.length).split('/')[0]);
    } else if (viewerStore && ev.key.indexOf(ENT_DEL_PREFIX) === 0) {
      viewerStore.emit('months');
    } else if (ev.key.indexOf(PREFIX) === 0) {
      emitLocal(ev.key.slice(PREFIX.length).split('/')[0]);
    }
  });

  var localDb = {
    collection: function (col) {
      return {
        onSnapshot: function (cb, errCb) {
          var l = { col: col, cb: cb, errCb: errCb };
          listeners.push(l);
          setTimeout(function () {
            if (listeners.indexOf(l) === -1) return;
            try { cb(snapOf(readCol(col))); } catch (e) { if (errCb) errCb(e); }
          }, 0);
          return function () {
            var i = listeners.indexOf(l);
            if (i !== -1) listeners.splice(i, 1);
          };
        }
      };
    },
    doc: function (key) {
      return {
        set: function (data) {
          try { localStorage.setItem(PREFIX + key, JSON.stringify(data)); } catch (e) { return Promise.reject(e); }
          setTimeout(function () { emitLocal(key.split('/')[0]); }, 0);
          return Promise.resolve();
        },
        'delete': function () {
          try { localStorage.removeItem(PREFIX + key); } catch (e) { return Promise.reject(e); }
          setTimeout(function () { emitLocal(key.split('/')[0]); }, 0);
          return Promise.resolve();
        }
      };
    }
  };

  /* ---------- cloud store: Firestore under users/<uid>/tt-* ---------- */
  var COLLECTIONS = ['groups', 'tasks', 'months', 'settings', 'timer'];
  var cloud = null; // { fs, auth, uid, email }
  var viewerStore = null; // signed-out watcher of the published boards

  function fsStore(fs, uid) {
    return {
      collection: function (n) { return fs.collection('users/' + uid + '/tt-' + n); },
      doc: function (p) { return fs.doc('users/' + uid + '/tt-' + p); }
    };
  }

  function sameDoc(a, b) {
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(function (k) { return JSON.stringify(a[k]) === JSON.stringify(b[k]); });
  }

  function migrateLocalToCloud(fs, uid) {
    var cloudDb = fsStore(fs, uid);
    // when the visitor was watching a published board, upload only what is
    // really theirs: entries that came from the watched account are left out
    var seen = (viewerStore && viewerStore.liveCloud()) || null;
    return Promise.all(COLLECTIONS.map(function (col) {
      return Promise.all(readCol(col).map(function (d) {
        var data = d.data;
        var cd = seen && seen[col] && seen[col][d.id];
        if (cd) {
          if (col === 'months') {
            var owned = {};
            ((cd && cd.l) || []).forEach(function (e) { owned[e.id] = true; });
            var mine = ((data && data.l) || []).filter(function (e) { return !owned[e.id]; });
            if (!mine.length) return;
            data = { l: mine };
          } else if (sameDoc(cd, data)) return;
        }
        return cloudDb.collection(col).doc(d.id).get().then(function (snap) {
          if (snap.exists) return;
          return cloudDb.collection(col).doc(d.id).set(data);
        }).catch(function () {});
      }));
    }));
  }

  // every signed-in account is published once: public/<uid> = { email, updated },
  // which the rules turn into "the whole world may read users/<uid>/tt-*"
  function publish(fs, u) {
    try {
      fs.collection('public').doc(u.uid).set({ email: u.email || '', updated: Date.now() }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- signed-out visitor: watch the published boards ---------- */
  // The published account is read straight from Firestore (real-time), and a
  // visitor's own writes go to a private localStorage overlay. Months docs are
  // merged entry-by-entry so both sides of one month show up; hiding a shared
  // entry or doc is remembered with tombstone keys so it stays hidden.
  var VIEW_EMAIL = (window.FIREBASE_CONFIG && window.TIMETREE_PUBLIC_EMAIL) || '';
  var VIEWER_PROBE_MS = 6000;

  function makeViewer(fs) {
    var live = false; // cloud listeners attached
    var dead = false; // gave up: this device only
    var cloudDocs = {}; // col -> { id: data }
    var vlisteners = [];

    function forEachKey(pre, fn) {
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(pre) === 0) fn(k);
        }
      } catch (e) {}
    }
    function docTombs(col) {
      var out = {}, pre = DEL_PREFIX + col + '/';
      forEachKey(pre, function (k) { out[k.slice(pre.length)] = true; });
      return out;
    }
    function entTombs() {
      var out = {};
      forEachKey(ENT_DEL_PREFIX, function (k) { out[k.slice(ENT_DEL_PREFIX.length)] = true; });
      return out;
    }
    function tombEnt(id) { try { localStorage.setItem(ENT_DEL_PREFIX + id, '1'); } catch (e) {} }
    function untombEnt(id) { try { localStorage.removeItem(ENT_DEL_PREFIX + id); } catch (e) {} }
    function tombDoc(col, id) { try { localStorage.setItem(DEL_PREFIX + col + '/' + id, '1'); } catch (e) {} }
    function untombDoc(col, id) { try { localStorage.removeItem(DEL_PREFIX + col + '/' + id); } catch (e) {} }

    function mergedCol(col) {
      var cd = cloudDocs[col] || {};
      var tombs = docTombs(col);
      var over = {};
      readCol(col).forEach(function (d) { over[d.id] = d.data; });
      var ids = {};
      Object.keys(cd).forEach(function (id) { if (!tombs[id]) ids[id] = 1; });
      Object.keys(over).forEach(function (id) { ids[id] = 1; });
      var et = col === 'months' ? entTombs() : null;
      return Object.keys(ids).map(function (id) {
        var data;
        if (col === 'months') {
          var by = {};
          ((cd[id] && cd[id].l) || []).forEach(function (e) { by[e.id] = e; });
          ((over[id] && over[id].l) || []).forEach(function (e) { by[e.id] = e; });
          data = { l: Object.keys(by).map(function (k) { return by[k]; }).filter(function (e) { return !et[e.id]; }) };
        } else {
          data = over[id] !== undefined ? over[id] : cd[id];
        }
        return { id: id, data: data };
      });
    }

    // a saved month doc replaces what was visible there; whatever disappeared
    // was deleted on purpose and stays hidden, whatever came back is restored
    function noteDeletions(col, id, nextData) {
      if (col !== 'months') return;
      var prev = mergedCol(col).filter(function (d) { return d.id === id; })[0];
      var now = {};
      ((nextData && nextData.l) || []).forEach(function (e) { now[e.id] = true; });
      (((prev && prev.data) && prev.data.l) || []).forEach(function (e) { if (!now[e.id]) tombEnt(e.id); });
      Object.keys(now).forEach(untombEnt);
    }

    function deliver(col) {
      var snap = snapOf(mergedCol(col));
      vlisteners.forEach(function (l) {
        if (l.col !== col) return;
        try { l.cb(snap); } catch (e) { if (l.errCb) l.errCb(e); }
      });
    }
    function deliverAll() { COLLECTIONS.forEach(deliver); }

    function degrade() {
      if (dead || live) return;
      dead = true;
      if (!window.__TT_SYNC || window.__TT_SYNC === 'viewer') window.__TT_SYNC = 'local';
      badge('saving on this device only — click to sign in', true, function () { askSignIn(); });
      deliverAll();
    }

    function go(doc) {
      if (dead) return;
      live = true;
      window.__TT_SYNC = 'viewer';
      window.__TT_VIEW_EMAIL = doc.email || '';
      badge('viewing ' + (doc.email || 'a published board') + ' — your edits stay on this device · click to sign in', true, function () { askSignIn(); }, 'view');
      COLLECTIONS.forEach(function (col) {
        try {
          fs.collection('users/' + doc.uid + '/tt-' + col).onSnapshot(function (snap) {
            if (!live) return;
            var m = {};
            snap.docs.forEach(function (d) { m[d.id] = d.data(); });
            cloudDocs[col] = m;
            deliver(col);
          }, function () {
            // lost the cloud mid-session: keep the last loaded data, stop updating
            if (live) { live = false; badge('sync problem — showing the last loaded data', false, null, 'view'); }
          });
        } catch (e) { degrade(); }
      });
    }

    var store = {
      emit: function (col) { if (live || dead) deliver(col); },
      liveCloud: function () { return live ? cloudDocs : null; },
      collection: function (col) {
        return {
          onSnapshot: function (cb, errCb) {
            var l = { col: col, cb: cb, errCb: errCb };
            vlisteners.push(l);
            if (live || dead) setTimeout(function () { if (vlisteners.indexOf(l) !== -1) deliver(col); }, 0);
            return function () {
              var i = vlisteners.indexOf(l);
              if (i !== -1) vlisteners.splice(i, 1);
            };
          }
        };
      },
      doc: function (key) {
        return {
          set: function (data) {
            var i = key.indexOf('/');
            var col = key.slice(0, i), id = key.slice(i + 1);
            try {
              noteDeletions(col, id, data);
              untombDoc(col, id);
              localStorage.setItem(PREFIX + key, JSON.stringify(data));
            } catch (e) { return Promise.reject(e); }
            setTimeout(function () { deliver(col); }, 0);
            return Promise.resolve();
          },
          'delete': function () {
            var i = key.indexOf('/');
            var col = key.slice(0, i), id = key.slice(i + 1);
            try {
              if (col === 'months') {
                var over = readCol(col).filter(function (d) { return d.id === id; })[0];
                ((over && over.data && over.data.l) || []).forEach(function (e) { tombEnt(e.id); });
              }
              tombDoc(col, id);
              localStorage.removeItem(PREFIX + key);
            } catch (e) { return Promise.reject(e); }
            setTimeout(function () { deliver(col); }, 0);
            return Promise.resolve();
          }
        };
      }
    };

    var probeT = setTimeout(degrade, VIEWER_PROBE_MS);
    try {
      fs.collection('public').get().then(function (qs) {
        clearTimeout(probeT);
        if (dead) return;
        var docs = [];
        qs.forEach(function (d) { var x = d.data() || {}; docs.push({ uid: d.id, email: x.email || '' }); });
        if (!docs.length) { degrade(); return; }
        var pick = (VIEW_EMAIL && docs.filter(function (d) { return d.email === VIEW_EMAIL; })[0]) ||
          docs.sort(function (a, b) { return a.uid < b.uid ? -1 : 1; })[0];
        go(pick);
      }).catch(function () { clearTimeout(probeT); degrade(); });
    } catch (e) { clearTimeout(probeT); degrade(); }
    return store;
  }

  /* ---------- sign-in card (same mechanic as the Anime Sentence Library) ---------- */
  var AUTH_MSG = {
    'auth/invalid-email': 'That email address does not look right.',
    'auth/missing-password': 'Type a password.',
    'auth/weak-password': 'The password needs at least 6 characters.',
    'auth/email-already-in-use': 'That account already exists — use Sign in.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many tries — wait a minute and try again.',
    'auth/network-request-failed': 'No connection to the sign-in service.',
    'auth/unauthorized-domain': 'This website is not yet allowed to sign in to the Firebase project — add dmitry-ofitserov.github.io under Authentication → Settings → Authorized domains.'
  };
  var authErr = function (e) { return AUTH_MSG[e && e.code] || (e && e.message) || 'Sign-in failed.'; };

  function authOverlay(onDone, auth) {
    var ov = document.createElement('div'); ov.className = 'authov';
    ov.innerHTML = '<div class="authbox"><h2>Sign in to sync</h2>' +
      '<p class="authhint">One account keeps your tasks and tracked time on every device — the same account as in the Anime Sentence Library.</p>' +
      '<label>Email <input id="auEm" type="email" autocomplete="email"></label>' +
      '<label>Password <input id="auPw" type="password" autocomplete="current-password"></label>' +
      '<div class="autherr" hidden></div>' +
      '<div class="authbtns"><button class="btn" id="auIn">Sign in</button><button class="btn" id="auUp">Create account</button></div>' +
      '<button class="authskip" id="auSkip">Continue on this device only</button></div>';
    document.body.appendChild(ov);
    var err = function (m) { var e = ov.querySelector('.autherr'); e.textContent = m; e.hidden = !m; };
    var go = function (mode) {
      var em = ov.querySelector('#auEm').value.trim(), pw = ov.querySelector('#auPw').value;
      if (!em || !pw) { err('Fill in both email and password.'); return; }
      err(''); ov.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      auth.signInWithEmailAndPassword(em, pw).catch(function (e) {
        if (mode === 'in') throw e;
        // the card offers both buttons; a create with an existing account falls back to nothing
        return auth.createUserWithEmailAndPassword(em, pw);
      }).then(function (u) {
        ov.remove(); onDone(u.user);
      }).catch(function (e) {
        err(authErr(e)); ov.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
      });
    };
    ov.querySelector('#auIn').addEventListener('click', function () { go('in'); });
    ov.querySelector('#auUp').addEventListener('click', function () { go('up'); });
    ov.querySelector('#auSkip').addEventListener('click', function () { ov.remove(); onDone(null); });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go('in'); } });
    ov.querySelector('#auEm').focus();
  }

  /* ---------- sync badge ---------- */
  function badge(text, clickable, onClick, cls) {
    var el = document.querySelector('.syncbadge');
    if (!el) {
      el = document.createElement('div');
      el.className = 'syncbadge';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.toggle('off', !!clickable);
    el.classList.toggle('view', cls === 'view');
    el.onclick = clickable ? onClick : null;
    return el;
  }

  function showSignedIn() {
    badge('sync on — ' + (cloud.email || 'signed in'), false, null);
  }
  function showSignedOut() {
    badge('saving on this device only — click to sign in', true, function () { askSignIn(); });
  }

  function askSignIn() {
    if (!fb) { showSignedOut(); return; }
    authOverlay(function (u) {
      if (!u) { showSignedOut(); return; }
      badge('syncing your data…', false, null);
      migrateLocalToCloud(fb.fs, u.uid).catch(function () {}).then(function () {
        location.reload();
      });
    }, fb.auth);
  }

  function signOut() {
    if (!fb || !window.confirm('Sign out on this browser? Data already saved to your account stays there; this device keeps its local copy.')) return;
    fb.auth.signOut().then(function () { location.reload(); });
  }

  /* ---------- boot: restore a saved session, else watch the published boards ---------- */
  function firstAuthState(auth) {
    return new Promise(function (res) {
      var un = auth.onAuthStateChanged(function (u) { un(); res(u); });
    });
  }

  var cloudWait = Promise.resolve(null);
  var fb = null; // { fs, auth } once the SDK initializes
  if (window.firebase && window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) {
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      var auth = firebase.auth();
      var fs = firebase.firestore();
      fb = { fs: fs, auth: auth };
      cloudWait = firstAuthState(auth).then(function (u) {
        if (u) {
          cloud = { fs: fs, auth: auth, uid: u.uid, email: u.email };
          publish(fs, u);
          showSignedIn();
          return u;
        }
        // no saved session: no card is pushed — the page opens on the
        // published boards; the badge reopens the sign-in card
        viewerStore = makeViewer(fs);
        return null;
      }).catch(function () {
        showSignedOut();
        return null;
      });
    } catch (e) {
      fb = null;
      cloudWait = Promise.resolve(null);
    }
  } else {
    badge('sync off: no Firebase config', false, null);
  }

  /* downloads: standard browser file save */
  var downloads = {
    save: function (opts) {
      var blob = new Blob([opts.data], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = opts.filename || 'download.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      return Promise.resolve();
    }
  };

  if (!window.claude) {
    window.claude = {
      use: function (name) {
        if (name === 'db') {
          // a restored session is awaited briefly; otherwise the app starts on
          // the published boards (or this device when nothing is published)
          return Promise.race([
            cloudWait.then(function (u) {
              if (u) { window.__TT_SYNC = 'cloud'; return fsStore(cloud.fs, cloud.uid); }
              window.__TT_SYNC = window.__TT_SYNC || (viewerStore ? 'viewer' : 'local');
              return viewerStore || localDb;
            }),
            new Promise(function (res) { setTimeout(function () { window.__TT_SYNC = window.__TT_SYNC || 'local'; res(localDb); }, 10000); })
          ]);
        }
        if (name === 'downloads') return Promise.resolve(downloads);
        return Promise.reject(new Error('service not available: ' + name));
      }
    };
  }

  // sign-out click target: the badge is rebuilt signed-in as non-clickable text,
  // so attach sign-out via double-click on it
  document.addEventListener('dblclick', function (ev) {
    var el = ev.target;
    if (el && el.classList && el.classList.contains('syncbadge') && cloud) signOut();
  });
})();
