// Provides the artifact-host APIs (claude.use('db'), claude.use('downloads'))
// that this app expects, backed by plain browser features so the app works
// unchanged on GitHub Pages: db -> localStorage, downloads -> <a download>.
(function () {
  'use strict';

  var PREFIX = 'timetree/';
  var listeners = [];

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

  function emit(col) {
    var snap = snapOf(readCol(col));
    listeners.forEach(function (l) {
      if (l.col !== col) return;
      try { l.cb(snap); } catch (e) { if (l.errCb) l.errCb(e); }
    });
  }

  // live sync between tabs of the same browser
  window.addEventListener('storage', function (ev) {
    if (!ev.key || ev.key.indexOf(PREFIX) !== 0) return;
    emit(ev.key.slice(PREFIX.length).split('/')[0]);
  });

  var db = {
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
          setTimeout(function () { emit(key.split('/')[0]); }, 0);
          return Promise.resolve();
        },
        'delete': function () {
          try { localStorage.removeItem(PREFIX + key); } catch (e) { return Promise.reject(e); }
          setTimeout(function () { emit(key.split('/')[0]); }, 0);
          return Promise.resolve();
        }
      };
    }
  };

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
        if (name === 'db') return Promise.resolve(db);
        if (name === 'downloads') return Promise.resolve(downloads);
        return Promise.reject(new Error('service not available: ' + name));
      }
    };
  }
})();
