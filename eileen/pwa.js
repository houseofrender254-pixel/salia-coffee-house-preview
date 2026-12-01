'use strict';
(() => {
  let installPrompt = null;
  let offlineReady = false;
  let waitingWorker = null;
  let refreshRequested = false;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const installed = () => standalone.matches || navigator.standalone === true;
  const installDialog = document.querySelector('#install-dialog');
  const status = document.querySelector('#offline-status');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function updateStatus() {
    if (offlineReady) status.textContent = navigator.onLine ? 'Card ready offline' : 'Offline · saved card available';
    else status.textContent = navigator.onLine ? 'Preparing offline access…' : 'Connect once to save this card offline';
  }
  function updateMode() {
    document.documentElement.classList.toggle('app-mode', installed());
    document.querySelector('#install-strip').hidden = installed();
    document.querySelector('#app-dock').hidden = !installed();
  }
  function showInstructions(platform) {
    document.querySelectorAll('[data-platform]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.platform === platform)));
    document.querySelector('#install-android').hidden = platform !== 'android';
    document.querySelector('#install-ios').hidden = platform !== 'ios';
  }
  document.querySelectorAll('[data-platform]').forEach(button => button.addEventListener('click',() => showInstructions(button.dataset.platform)));
  showInstructions(ios ? 'ios' : 'android');
  updateMode();
  standalone.addEventListener('change',updateMode);
  window.addEventListener('beforeinstallprompt', event => {event.preventDefault(); installPrompt = event;});
  window.addEventListener('appinstalled', () => {installPrompt = null;document.querySelector('#install-strip').hidden = true;toast('Installed — open Eileen · SALIA from your home screen');});
  document.querySelector('#install-app').addEventListener('click',async () => {
    if (installPrompt) {
      const prompt = installPrompt; installPrompt = null;
      try {await prompt.prompt();await prompt.userChoice;return;} catch { /* Fall back to platform instructions. */ }
    }
    installDialog.showModal();
  });
  document.querySelector('#dock-card').addEventListener('click',() => window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  document.querySelector('#dock-qr').addEventListener('click',() => {setQR('card');qrDialog.showModal();});
  document.querySelector('#dock-share').addEventListener('click',() => document.querySelector('#share-card').click());
  window.addEventListener('online',updateStatus);
  window.addEventListener('offline',updateStatus);
  document.querySelector('#refresh-app').addEventListener('click',() => {
    if (!waitingWorker) return;
    refreshRequested = true; waitingWorker.postMessage({type:'ACTIVATE_UPDATE'});
  });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    updateStatus();
    navigator.serviceWorker.addEventListener('message',event => {
      if (event.data?.type === 'OFFLINE_STATUS') {offlineReady = event.data.ready;updateStatus();}
    });
    navigator.serviceWorker.addEventListener('controllerchange',() => {
      if (refreshRequested) window.location.reload();
      else navigator.serviceWorker.controller?.postMessage({type:'CHECK_OFFLINE'});
    });
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async registration => {
      function offerUpdate() {
        waitingWorker = registration.waiting;
        document.querySelector('#app-update').hidden = true;
        waitingWorker?.postMessage({type:'ACTIVATE_UPDATE'});
      }
      if (registration.waiting) offerUpdate();
      registration.addEventListener('updatefound',() => {
        const worker = registration.installing;
        worker?.addEventListener('statechange',() => {if(worker.state==='installed' && navigator.serviceWorker.controller)offerUpdate();});
      });
      const ready = await navigator.serviceWorker.ready;
      ready.active?.postMessage({type:'CHECK_OFFLINE'});
      if (navigator.onLine) registration.update().catch(()=>{});
      document.addEventListener('visibilitychange',() => {if(document.visibilityState==='visible' && navigator.onLine)registration.update().catch(()=>{});});
    }).catch(() => {status.textContent='Offline setup unavailable — reopen in Safari or Chrome';});
  } else status.textContent = 'Open in Safari or Chrome to enable offline access';
})();
