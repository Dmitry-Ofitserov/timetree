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

- **Signed out (spectator):** the page opens straight onto the published board (see below) — no sign-in card. Spectators see everything in real time (Firestore pushes updates, a started timer appears on their screen within a second or two). Their own edits are kept in that browser's localStorage only, merged privately with the shared board; the amber badge at the bottom-left reopens the sign-in card.
- **Signed in (email + password, same account as the Anime Sentence Library):** data syncs through Firebase Firestore (free Spark plan, no card) and follows you to every device you sign in on. Each account can only write its own data (`users/<uid>/tt-…`, enforced by the project's Firestore security rules).
- **Publishing:** every account that signs in writes one `public/<uid>` document, which the Firestore rules turn into "anyone may read this account's board". That is the whole opt-in — sign in once and your board is watchable.
- `js/00-config.js` → `TIMETREE_PUBLIC_EMAIL` decides which published account signed-out visitors see (currently `oficerov58@gmail.com`). Leave `''` to show the first published board instead.
- On first sign-in, whatever was already tracked on that device is uploaded to your account automatically (entries already belonging to the watched account are not copied).
- Double-clicking the badge while signed in signs you out; after sign-out the page returns to the spectator view.
- Back up / move without an account using **Settings → Export CSV** (`timetree-entries.csv`) and **Settings → Import CSV**. While spectating, Import / Load sample / Erase are blocked so nothing mixes into the shared board.
- Free-tier limits of the shared Firebase project (1 GiB stored, generous daily reads/writes) cover both apps for years of personal use.

## Firestore rules for the public board

In the Firebase console (console.firebase.google.com → **japanese-library** → Firestore Database → Rules), these two blocks sit inside `match /databases/{database}/documents { … }` next to the existing `users/{uid}` rule. They are additive — remove the `public/` block to stop all spectating.

```
match /public/{pubId} {
  allow read: if true;
  allow write: if request.auth != null && request.auth.uid == pubId;
}
match /users/{uid}/tt-{col}/{document=**} {
  allow read: if exists(/databases/$(database)/documents/public/$(uid));
  allow write: if request.auth != null && request.auth.uid == uid;
}
```

The first block holds the publish markers (anyone may read them; an account may only write its own). The second opens read-only access to a `tt-` subtree exactly when its marker exists — only Timetree data, never the Anime Sentence Library's. Writes always stay owner-only. If the rules are not published yet, the site quietly falls back to "saving on this device only" for signed-out visitors, so deploying the app first is safe.
