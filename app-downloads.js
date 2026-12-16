(function (root) {
  'use strict';

  function isMobileDevice(device = {}) {
    return device.userAgentData?.mobile === true ||
      /Android|iPhone|iPad|iPod/i.test(device.userAgent || '') ||
      device.platform === 'MacIntel' && device.maxTouchPoints > 1;
  }

  function configure(document, device, labels) {
    const mobile = isMobileDevice(device);
    const windows = !mobile && (device.userAgentData?.platform === 'Windows' || /\bWindows NT\b/i.test(device.userAgent || ''));
    for (const link of document.querySelectorAll('[data-install-entry]')) {
      link.setAttribute('href', mobile ? '#apps' : 'customer/?install=1');
      const label = link.querySelector('[data-install-label]');
      if (label) label.textContent = mobile ? labels.mobile : labels.desktop;
    }
    for (const card of document.querySelectorAll('[data-computer-download]')) {
      card.hidden = mobile;
    }
    for (const tip of document.querySelectorAll('[data-windows-install-tip]')) {
      tip.hidden = !windows;
    }
    return mobile;
  }

  const api = { isMobileDevice, configure };
  root.DuttDownloads = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
