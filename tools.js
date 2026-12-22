// Viloa extra free tools — config.js me key bharo tabhi chalte hain, khaali = band.
(function(){
  const CFG = window.SAM_CONFIG || {};
  const load = src => { const s=document.createElement('script'); s.src=src; s.async=true; document.head.appendChild(s); };
  // PWA: service worker (phone me app jaisa install)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => { navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister())).catch(()=>{}); if(window.caches) caches.keys().then(ks=>ks.forEach(k=>caches.delete(k))).catch(()=>{}); });
  }
  // Push notification — OneSignal free (onesignal.com par Web app banao, App ID config me)
  if ((CFG.ONESIGNAL_APP_ID||'').trim()) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    load('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js');
    window.OneSignalDeferred.push(async OneSignal => {
      await OneSignal.init({ appId: CFG.ONESIGNAL_APP_ID.trim() });
    });
  }
  // Analytics — Plausible (plausible.io) ya Google Analytics 4, jo bharo wahi
  if ((CFG.PLAUSIBLE_DOMAIN||'').trim()) {
    const s=document.createElement('script'); s.defer=true;
    s.dataset.domain=CFG.PLAUSIBLE_DOMAIN.trim();
    s.src='https://plausible.io/js/script.js'; document.head.appendChild(s);
  } else if ((CFG.GA_MEASUREMENT_ID||'').trim()) {
    const id=CFG.GA_MEASUREMENT_ID.trim();
    load('https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id));
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){dataLayer.push(arguments);};
    gtag('js',new Date()); gtag('config',id);
  }
  // Error tracking — Sentry free (sentry.io project DSN config me)
  if ((CFG.SENTRY_DSN||'').trim()) {
    load('https://browser.sentry-cdn.com/8.0.0/bundle.min.js');
    const t=setInterval(()=>{ if(window.Sentry){ clearInterval(t);
      Sentry.init({ dsn: CFG.SENTRY_DSN.trim(), tracesSampleRate: 0 }); } },300);
    setTimeout(()=>clearInterval(t),10000);
  }
})();
