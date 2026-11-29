/* Registro de la PWA: solo en contextos seguros (HTTPS o localhost). */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const local = ['127.0.0.1', 'localhost', '::1'].includes(location.hostname);
  if (location.protocol !== 'https:' && !local) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
})();
