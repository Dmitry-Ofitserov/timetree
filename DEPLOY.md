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

`js/loader.js` fetches `js/app.js` and feeds it to the runtime, so edit **`js/app.js`**, never `index.html`'s script block. `js/host-shim.js` replaces the Claude-artifact host services: `claude.use('db')` is Firestore when signed in (config in `js/00-config.js`, same `japanese-library` Firebase project as the Anime Sentence Library) and localStorage otherwise; `claude.use('downloads')` saves CSV files.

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

- **Signed out ("Continue on this device only"):** data is saved in the browser's localStorage on that device+browser only (Chrome ≠ Edge ≠ Firefox). A badge at the bottom-left shows this state.
- **Signed in (email + password, same account as the Anime Sentence Library):** data syncs through Firebase Firestore (free Spark plan, no card) and follows you to every device you sign in on. Each account can only reach its own data (`users/<uid>/tt-…`, enforced by the project's Firestore security rules).
- On first sign-in, whatever was already tracked on that device is uploaded to your account automatically.
- The sign-in card appears once per browser until you sign in or choose "Continue on this device only"; the bottom-left badge reopens it, and double-clicking the badge while signed in signs you out.
- Back up / move without an account using **Settings → Export CSV** (`timetree-entries.csv`) and **Settings → Import CSV**.
- Free-tier limits of the shared Firebase project (1 GiB stored, generous daily reads/writes) cover both apps for years of personal use.
