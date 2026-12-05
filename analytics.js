/* Аналітика: безпечна відправка подій у dataLayer для Google Tag Manager (GTM-PNNKZ2H4).
   Подія лише додається в масив; GTM обробляє її асинхронно, тож на графіки це не впливає. */
(function () {
  window.trackEvent = function trackEvent(eventName, params) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: eventName }, params || {}));
    } catch (e) {
      /* аналітика ніколи не ламає інтерфейс */
    }
  };
})();
