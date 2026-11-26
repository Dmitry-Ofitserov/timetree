# Deploying Timetree

Timetree is a fully static client-side app. It is hosted on **GitHub Pages**, free, no payment card involved.

- **Repo:** https://github.com/Dmitry-Ofitserov/timetree
- **Live site:** https://dmitry-ofitserov.github.io/timetree/
- Pages deploys from branch `main`, folder `/ (root)` (set in repo Settings → Pages).

## Project layout

```
index.html          page template (the <x-dc> markup + script/css links)
css/base.css        base/reset styles
css/app.css         app styles
js/app.js           the app (one class: Component extends DCLogic)
js/dc-runtime.js    vendor React + Design-Component runtime (never edit)
js/loader.js        bootstrap: injects js/app.js into the runtime
js/host-shim.js     data storage (localStorage) + CSV download support
```

`js/loader.js` fetches `js/app.js` and feeds it to the runtime, so edit **`js/app.js`**, never `index.html`'s script block. `js/host-shim.js` replaces the Claude-artifact host services: `claude.use('db')` saves to your browser's localStorage, `claude.use('downloads')` saves CSV files.

## Publishing an update

1. Edit the files you want to change.
2. **Bump the cache version** for every changed file in `index.html`: the links look like `js/app.js?v=1` — change to `?v=2`, `?v=3`, ... (GitHub Pages caches hard; without this, visitors may see the old version even after Ctrl+F5).
3. Push:

```
git add -A
git commit -m "describe your change"
git push
```

4. Wait ~1 minute; the site updates automatically. Check the progress at
   https://github.com/Dmitry-Ofitserov/timetree/deployments

## Previewing locally

Opening `index.html` straight from disk does **not** work (the loader needs http). Serve the folder instead:

```
python -m http.server 8631
```

then open http://localhost:8631 . Note: the local preview and the live site keep **separate** data.

## Where your data lives

- Data is saved in the **browser's localStorage** on the device you use, per browser (Chrome ≠ Edge ≠ Firefox). Nothing is sent anywhere; there is no cross-device sync.
- Back up / move your data with **Settings → Export CSV** (writes `timetree-entries.csv`) and **Settings → Import CSV** on the other device/browser.
- Clearing site data in the browser, or using incognito mode, erases what was tracked there.
- If you ever want true cross-device sync, the free (no card) path is Firebase Firestore on the Spark plan: swap the `db` implementation in `js/host-shim.js`.
