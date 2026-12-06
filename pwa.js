/* TCKR — PWA: реєстрація service worker, оновлення, встановлення застосунку. */
(function () {
  const TK = window.TCKR = window.TCKR || {}, A = TK.app;
  let deferred = null;
  TK.pwa = {
    canInstall: () => !!deferred,
    install: async () => { if (!deferred) return; deferred.prompt(); const r = await deferred.userChoice.catch(() => null); A && A.track('pwa_install', { outcome: r && r.outcome || 'unknown' }); deferred = null; },
    standalone: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', () => { deferred = null; A && A.track('pwa_installed', {}); });
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  const t = k => (A ? A.t(k) : k);
  function bar(reg) {
    if (document.getElementById('pwaBar')) return;
    const d = document.createElement('div'); d.id = 'pwaBar'; d.setAttribute('role', 'status');
    d.innerHTML = `<span></span><button type="button"></button>`; d.querySelector('span').textContent = t('pwa_update'); d.querySelector('button').textContent = t('pwa_reload');
    d.querySelector('button').onclick = () => { reg.waiting && reg.waiting.postMessage('skipWaiting'); };
    document.body.appendChild(d);
  }
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      if (reg.waiting && navigator.serviceWorker.controller) bar(reg);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) bar(reg); });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
      setInterval(() => reg.update().catch(() => {}), 60 * 60000);
    } catch (e) {}
  });
  addEventListener('offline', () => A && A.toast(t('pwa_offline')));
})();
