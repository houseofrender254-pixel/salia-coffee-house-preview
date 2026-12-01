'use strict';
const qrDialog = document.querySelector('#qr-dialog');
const shareDialog = document.querySelector('#share-dialog');
const contactText = 'Eileen Mbugua\nMarketing Director · SALIA COFFEE HOUSE LTD\nPhone: +254 716 689 030\nEmail: eileen@salia.co.ke\nWebsite: https://houseofrender254-pixel.github.io/salia-coffee-house-preview/\nDigital card: https://houseofrender254-pixel.github.io/salia-coffee-house-preview/eileen/card/';
let toastTimer;
function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
}
function setQR(kind) {
  const options = {
    card: {alt:'QR code linking to Eileen’s digital card', description:'Show this QR to your next connection. They can scan it to open your card and save your details.', file:'Eileen-Digital-Card-QR.png', href:'https://houseofrender254-pixel.github.io/salia-coffee-house-preview/eileen/card/', label:'Open Eileen’s digital card ↗'},
    contact: {alt:'QR code containing Eileen Mbugua’s contact details', description:'Scan to save Eileen’s contact. If your camera does not support contact codes, download the contact file below.', file:'Eileen-Mbugua-Contact-QR.png', href:'eileen-mbugua.vcf', label:'Download Eileen’s contact file ↓'},
    website: {alt:'QR code linking to the SALIA website', description:'Scan with your camera to explore SALIA COFFEE HOUSE LTD.', file:'SALIA-Website-QR.png', href:'https://houseofrender254-pixel.github.io/salia-coffee-house-preview/', label:'Open SALIA website ↗'}
  };
  const selected = options[kind];
  if (!selected) return;
  const img = document.querySelector('#dialog-qr');
  img.src = 'assets/qr-' + kind + '.svg'; img.alt = selected.alt;
  document.querySelectorAll('[data-qr]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.qr === kind)));
  document.querySelector('#qr-description').textContent = selected.description;
  const download = document.querySelector('#download-qr');
  download.href = 'assets/qr-' + kind + '.png'; download.download = selected.file;
  const direct = document.querySelector('#qr-direct'); direct.href = selected.href; direct.textContent = selected.label;
  if (kind === 'contact') { direct.setAttribute('download', 'Eileen-Mbugua-SALIA-LTD.vcf'); direct.removeAttribute('target'); }
  else { direct.removeAttribute('download'); direct.setAttribute('target', '_blank'); }
}
document.querySelector('#open-qr').addEventListener('click', () => {setQR('card'); qrDialog.showModal();});
document.querySelector('#preview-qr').addEventListener('click', () => {setQR('card'); qrDialog.showModal();});
document.querySelectorAll('[data-qr]').forEach(button => button.addEventListener('click', () => setQR(button.dataset.qr)));
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});
document.querySelector('#share-card').addEventListener('click', async () => {
  if (navigator.share) {
    try { await navigator.share({title:'Eileen Mbugua · SALIA COFFEE HOUSE LTD', text:contactText}); return; }
    catch(error) { if (error.name === 'AbortError') return; }
  }
  shareDialog.showModal();
});
document.querySelector('#copy-contact').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(contactText);
    document.querySelector('#copy-contact').textContent = 'Card and contact copied ✓';
    toast('Card link and contact details copied');
    setTimeout(() => { document.querySelector('#copy-contact').textContent = 'Copy card & contact'; }, 3000);
  } catch {
    const field = document.querySelector('#manual-copy');
    field.value = contactText; field.hidden = false; field.focus(); field.select();
    document.querySelector('#copy-contact').textContent = 'Select and copy the details below';
  }
});
