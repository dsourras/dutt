(function (root) {
  'use strict';
  const copy = {
    el: {
      title: 'Εγκατάσταση DUTT', close: 'Συνέχεια στο DUTT',
      prompt: 'Επιβεβαίωσε την εγκατάσταση στο παράθυρο του browser.',
      ios: 'Άνοιξε το μενού κοινοποίησης και επίλεξε «Προσθήκη στην οθόνη Αφετηρίας».',
      safari: 'Από το μενού Κοινοποίηση ή Αρχείο, επίλεξε «Προσθήκη στο Dock».',
      firefox: 'Πάτησε το εικονίδιο εφαρμογής στη γραμμή διευθύνσεων του Firefox για προσθήκη στη γραμμή εργασιών.',
      android: 'Από το μενού του browser, επίλεξε «Εγκατάσταση εφαρμογής» ή «Προσθήκη στην αρχική οθόνη».',
      desktop: 'Στη γραμμή διευθύνσεων ή στο μενού του browser, αναζήτησε «Εγκατάσταση εφαρμογής» ή «Εγκατάσταση αυτής της τοποθεσίας ως εφαρμογής».',
      fallback: 'Αν η επιλογή δεν διατίθεται στην έκδοσή σου, μπορείς να συνεχίσεις στο DUTT από εδώ, χωρίς εγκατάσταση.',
    },
    en: {
      title: 'Install DUTT', close: 'Continue to DUTT',
      prompt: 'Confirm installation in the browser window.',
      ios: 'Open the share menu and choose “Add to Home Screen”.',
      safari: 'From the Share or File menu, choose “Add to Dock”.',
      firefox: 'Select the web apps icon in the Firefox address bar to add DUTT to your taskbar.',
      android: 'From the browser menu, choose “Install app” or “Add to Home screen”.',
      desktop: 'Look for “Install app” or “Install this site as an app” in the address bar or browser menu.',
      fallback: 'If your version does not offer installation, you can continue using DUTT here without installing it.',
    },
  };
  function platform(navigator = {}) {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'ios';
    if (/Android/.test(ua)) return 'android';
    if (/Firefox\//.test(ua) && /Windows/.test(ua)) return 'firefox';
    if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua) && /Mac/.test(ua)) return 'safari';
    return 'desktop';
  }
  let prompt, pending = false, installed = false;
  let button, dialog, confirm, instructions, language = 'el';
  const standalone = () => root.matchMedia?.('(display-mode: standalone)').matches || root.navigator?.standalone === true;
  function sync() {
    if (!button) return;
    button.hidden = installed || standalone();
    button.disabled = pending;
    confirm.hidden = !prompt || installed || standalone();
    confirm.disabled = pending;
    instructions.textContent = copy[language][prompt ? 'prompt' : platform(root.navigator)];
  }
  function help() {
    if (!dialog || installed || standalone()) return;
    sync();
    if (!dialog.open) dialog.showModal();
  }
  async function install() {
    if (pending || installed || standalone()) return false;
    if (!prompt) { help(); return false; }
    const event = prompt; prompt = undefined; pending = true; sync();
    try {
      await event.prompt();
      const accepted = (await event.userChoice).outcome === 'accepted';
      if (accepted) { installed = true; if (dialog?.open) dialog.close(); }
      else help();
      return accepted;
    } catch { help(); return false; }
    finally { pending = false; sync(); }
  }
  const api = { install, platform };
  root.DuttInstall = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;
  // Consume only our installation hint before Flutter handles the initial URL.
  const url = new URL(root.location.href), requested = url.searchParams.get('install') === '1';
  if (requested) { url.searchParams.delete('install'); root.history.replaceState(root.history.state, '', url.href); }
  root.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); event.stopImmediatePropagation();
    prompt = event; sync();
  });
  root.addEventListener('appinstalled', () => { installed = true; prompt = undefined; if (dialog?.open) dialog.close(); sync(); });
  root.addEventListener('DOMContentLoaded', () => {
    let saved;
    try { saved = root.localStorage?.getItem('dutt_lang'); } catch { /* Installation does not require browser storage. */ }
    language = [url.searchParams.get('lang'), saved, root.navigator.language?.slice(0, 2)].find(value => value === 'el' || value === 'en') || 'el';
    button = document.getElementById('install-app'); dialog = document.getElementById('install-dialog');
    confirm = document.getElementById('install-confirm'); instructions = document.getElementById('install-instructions');
    dialog.lang = language;
    for (const id of ['install-label', 'install-title', 'install-confirm']) document.getElementById(id).textContent = copy[language].title;
    document.getElementById('install-note').textContent = copy[language].fallback;
    document.getElementById('install-close').textContent = copy[language].close;
    button.addEventListener('click', () => void install());
    confirm.addEventListener('click', () => void install());
    document.getElementById('install-close').addEventListener('click', () => dialog.close());
    root.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', sync);
    sync();
    if (requested) help();
  });
})(globalThis);
