// The dc-runtime reads the app code from the textContent of the
// script[data-dc-script] element (it has no src= support), so this tiny
// bootstrap fetches js/app.js and inlines it before the runtime boots
// (synchronous XHR: this runs during page parse, before DOMContentLoaded,
// and must complete before dc-runtime.js executes).
(function () {
  'use strict';
  var el = document.querySelector('script[data-dc-script]');
  if (!el) { console.error('[loader] no script[data-dc-script] found'); return; }
  var src = el.getAttribute('src') || 'js/app.js';
  var xhr = new XMLHttpRequest();
  try {
    xhr.open('GET', src, false);
    xhr.send(null);
  } catch (e) {
    console.error('[loader] could not load ' + src + ' — if you opened index.html directly from disk, serve the folder instead (e.g. python -m http.server)', e);
    return;
  }
  var text = xhr.responseText || '';
  if ((xhr.status !== 0 && (xhr.status < 200 || xhr.status >= 300)) || !text) {
    console.error('[loader] could not load ' + src + ' (HTTP ' + xhr.status + ') — serve this folder over http and reload');
    return;
  }
  el.textContent = text;
})();
