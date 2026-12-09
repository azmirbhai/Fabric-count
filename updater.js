// Live updates for the Android app. Does nothing in a normal browser (the Vercel website).
// Loaded from index.html with <script src="updater.js"></script>
//
// On app start, and when the app comes back to the foreground (at most every 5 min):
//   1. Reads <UPDATE_BASE>/updates/latest.json
//   2. If the installed APK is too old (minNativeBuild in release.json)
//        -> blocking "Update required" screen; the button opens storeUrl (the new APK)
//   3. If there's a new web version -> downloads it in the background, then:
//        mandatory: true  -> blocking dialog, button restarts into the new version
//        mandatory: false -> small "Update ready" bar with Restart / Later
//                            (Later = it applies by itself the next time the app is opened)
//   4. Offline or any error -> the app keeps running the version it has.
// Data in localStorage is untouched by updates; pending edits still sync as usual.

(function () {
  // ===== CHANGE THIS to your Vercel URL (no trailing slash) =====
  const UPDATE_BASE = 'https://YOUR-APP.vercel.app';
  const CHECK_EVERY_MS = 5 * 60 * 1000;

  const cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;

  const plugin = (name) => (cap.Plugins && cap.Plugins[name]) || (cap.registerPlugin && cap.registerPlugin(name));
  const LiveUpdate = plugin('LiveUpdate');
  const App = plugin('App');
  if (!LiveUpdate) return; // APK built before the plugin was added

  let lastCheck = 0;
  let busy = false;

  // Tells the plugin this version started. If a broken update never gets here
  // within readyTimeout (capacitor.config.json), the plugin rolls back by itself.
  LiveUpdate.ready().catch(() => {});

  async function checkForUpdate() {
    if (busy || Date.now() - lastCheck < CHECK_EVERY_MS) return;
    if (navigator.onLine === false) return;
    busy = true;
    lastCheck = Date.now();
    try {
      const res = await fetch(`${UPDATE_BASE}/updates/latest.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const latest = await res.json();

      // A new APK is needed (you added a plugin / changed native code)
      if (App && latest.minNativeBuild) {
        const info = await App.getInfo();
        if (Number(info.build) < latest.minNativeBuild) {
          showModal({
            title: 'Update required',
            text: 'A new version of the app is available. Please install it to continue.',
            button: 'Download update',
            onClick: () => { if (latest.storeUrl) window.location.href = latest.storeUrl; },
            keepOpen: true,
          });
          return;
        }
      }

      const { bundleId } = await LiveUpdate.getCurrentBundle();
      if (bundleId === latest.version) return; // already up to date

      const { bundleIds } = await LiveUpdate.getBundles();
      if (!bundleIds.includes(latest.version)) {
        await LiveUpdate.downloadBundle({
          url: new URL(latest.url, UPDATE_BASE).href,
          bundleId: latest.version,
        });
      }
      await LiveUpdate.setNextBundle({ bundleId: latest.version });

      if (latest.mandatory) {
        showModal({
          title: 'Update required',
          text: latest.notes || 'A new version has been downloaded.',
          button: 'Update now',
          onClick: () => LiveUpdate.reload(),
        });
      } else {
        showBar(latest.notes);
      }
    } catch (err) {
      console.warn('[updater]', err);
    } finally {
      busy = false;
    }
  }

  // ---------- UI ----------
  function injectStyles() {
    if (document.getElementById('upd-style')) return;
    const s = document.createElement('style');
    s.id = 'upd-style';
    s.textContent = `
      .upd-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:2147483647;font-family:system-ui,sans-serif}
      .upd-box{background:#1e1e1e;color:#fff;border-radius:16px;padding:24px;width:min(86vw,360px);box-shadow:0 10px 40px rgba(0,0,0,.5)}
      .upd-box h2{margin:0 0 8px;font-size:20px}
      .upd-box p{margin:0 0 20px;font-size:15px;opacity:.85;line-height:1.4}
      .upd-btn{width:100%;padding:14px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font-size:16px;font-weight:600}
      .upd-bar{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));background:#1e1e1e;color:#fff;border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:center;z-index:2147483646;font-family:system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)}
      .upd-bar span{flex:1;font-size:14px}
      .upd-bar button{border:0;border-radius:8px;padding:8px 12px;font-size:14px;font-weight:600}
      .upd-later{background:transparent;color:#aaa}
      .upd-now{background:#4f46e5;color:#fff}`;
    document.head.appendChild(s);
  }

  function showModal({ title, text, button, onClick, keepOpen }) {
    injectStyles();
    if (document.querySelector('.upd-overlay')) return;
    const o = document.createElement('div');
    o.className = 'upd-overlay';
    o.innerHTML = `<div class="upd-box"><h2></h2><p></p><button class="upd-btn"></button></div>`;
    o.querySelector('h2').textContent = title;
    o.querySelector('p').textContent = text;
    const b = o.querySelector('button');
    b.textContent = button;
    b.onclick = () => { if (!keepOpen) b.disabled = true; onClick(); };
    document.body.appendChild(o);
    // Block the Android back button while a required update is showing
    if (App) App.addListener('backButton', () => {});
  }

  function showBar(notes) {
    injectStyles();
    if (document.querySelector('.upd-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'upd-bar';
    bar.innerHTML = `<span></span><button class="upd-later">Later</button><button class="upd-now">Restart</button>`;
    bar.querySelector('span').textContent = notes ? `Update ready: ${notes}` : 'Update ready';
    bar.querySelector('.upd-later').onclick = () => bar.remove();
    bar.querySelector('.upd-now').onclick = () => LiveUpdate.reload();
    document.body.appendChild(bar);
  }

  // ---------- start ----------
  const start = () => checkForUpdate();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  if (App) App.addListener('resume', checkForUpdate);
  window.addEventListener('online', () => { lastCheck = 0; checkForUpdate(); });
})();
