// Provides the artifact-host APIs (claude.use('db'), claude.use('downloads'))
// this app expects.
// db: when signed in, Firestore in the shared firebase-library project, nested
//     under users/<uid>/tt-* so each account only reaches its own data and the
//     Anime Sentence Library's collections are never touched. Without sign-in,
//     localStorage on this device only.
// downloads: <a download> CSV save.
(function () {
  'use strict';

  var PREFIX = 'timetree/';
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
    '.syncbadge.off{color:#9E93BD;pointer-events:auto;cursor:pointer;text-decoration:underline dotted}';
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
    if (!ev.key || ev.key.indexOf(PREFIX) !== 0) return;
    emitLocal(ev.key.slice(PREFIX.length).split('/')[0]);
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

  function fsStore(fs, uid) {
    return {
      collection: function (n) { return fs.collection('users/' + uid + '/tt-' + n); },
      doc: function (p) { return fs.doc('users/' + uid + '/tt-' + p); }
    };
  }

  function migrateLocalToCloud(fs, uid) {
    var cloudDb = fsStore(fs, uid);
    return Promise.all(COLLECTIONS.map(function (col) {
      return Promise.all(readCol(col).map(function (d) {
        return cloudDb.collection(col).doc(d.id).get().then(function (snap) {
          if (snap.exists) return;
          return cloudDb.collection(col).doc(d.id).set(d.data);
        }).catch(function () {});
      }));
    }));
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
  function badge(text, clickable, onClick) {
    var el = document.querySelector('.syncbadge');
    if (!el) {
      el = document.createElement('div');
      el.className = 'syncbadge';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.toggle('off', !!clickable);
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

  /* ---------- boot: restore a saved session, else offer the card ---------- */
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
          showSignedIn();
          return u;
        }
        // no saved session: offer the sign-in card once, like the Japanese app
        askSignIn();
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
          // this device's data while the sign-in card is up
          return Promise.race([
            cloudWait.then(function (u) {
              if (u) { window.__TT_SYNC = 'cloud'; return fsStore(cloud.fs, cloud.uid); }
              window.__TT_SYNC = 'local'; return localDb;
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
