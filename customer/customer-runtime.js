(function (root) {
  'use strict';
  const config = root.DUTT_CUSTOMER_CONFIG || {};
  const pending = new Map(), cache = new Map();
  const MAX_CACHE = 80, CACHE_MS = 3 * 60 * 1000;
  let mapsPromise, checkoutWindow;
  let checkoutOpened = false, notificationClickCallback, watchingNotificationClicks = false;
  let googlePayScript;
  let googlePayActive = false;
  let workerRegistration;
  const base = () => new URL('./', document.baseURI);
  function registerCustomerWorker() {
    return workerRegistration ??= navigator.serviceWorker.register(new URL('customer-sw.js', base()), { scope: base().pathname, updateViaCache: 'none' });
  }
  async function prepareOfflineAssets() {
    if (!navigator.serviceWorker || !root.isSecureContext) return;
    // Let the first engine/font requests pass through our worker. A bounded
    // wait keeps an unavailable browser cache from blocking online startup.
    await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        navigator.serviceWorker.removeEventListener('controllerchange', check);
        resolve();
      };
      const check = () => {
        if (navigator.serviceWorker.controller?.scriptURL === new URL('customer-sw.js', base()).href) finish();
      };
      const timer = setTimeout(finish, 8000);
      navigator.serviceWorker.addEventListener('controllerchange', check);
      check();
      if (!settled) registerCustomerWorker().then(check, finish);
    });
  }
  const component = (result, type) => result.address_components?.find(x => x.types.includes(type))?.long_name || '';
  const place = result => ({
    latitude: result.geometry.location.lat(), longitude: result.geometry.location.lng(),
    placemark: { name: result.formatted_address || '', street: [component(result, 'route'), component(result, 'street_number')].filter(Boolean).join(' '),
      thoroughfare: component(result, 'route'), subThoroughfare: component(result, 'street_number'),
      locality: component(result, 'locality') || component(result, 'postal_town'), subLocality: component(result, 'sublocality'),
      administrativeArea: component(result, 'administrative_area_level_1'), subAdministrativeArea: component(result, 'administrative_area_level_2'),
      postalCode: component(result, 'postal_code'), country: component(result, 'country'),
      isoCountryCode: result.address_components?.find(x => x.types.includes('country'))?.short_name || '' }
  });
  function remember(key, value) {
    cache.delete(key); cache.set(key, { value, at: Date.now() });
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return value;
  }
  function cached(key) {
    const entry = cache.get(key);
    if (entry && Date.now() - entry.at < CACHE_MS) return entry.value;
    cache.delete(key); return null;
  }
  function loadMaps() {
    if (root.google?.maps?.Geocoder) return Promise.resolve();
    if (mapsPromise) return mapsPromise;
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(config.mapsApiKey || '')) return Promise.reject(new Error('web_maps_configuration_required'));
    mapsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => { mapsPromise = null; script.remove(); reject(new Error('web_maps_timeout')); }, 15000);
      root.duttMapsReady = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); mapsPromise = null; script.remove(); reject(new Error('web_maps_unavailable')); };
      const url = new URL('https://maps.googleapis.com/maps/api/js');
      url.search = new URLSearchParams({ key: config.mapsApiKey, callback: 'duttMapsReady', loading: 'async', language: 'el', region: 'GR', v: 'quarterly' });
      script.src = url.href; script.async = true; document.head.append(script);
    });
    return mapsPromise;
  }
  async function geocode(raw) {
    const request = JSON.parse(raw);
    const reverse = typeof request.latitude === 'number' && typeof request.longitude === 'number';
    if (reverse && (!Number.isFinite(request.latitude) || !Number.isFinite(request.longitude) || Math.abs(request.latitude) > 90 || Math.abs(request.longitude) > 180)) throw new Error('invalid_coordinates');
    const address = String(request.address || '').trim().replace(/\s+/g, ' ');
    if (!reverse && (!address || address.length > 500)) throw new Error('invalid_address');
    const key = reverse ? `r:${request.latitude.toFixed(5)},${request.longitude.toFixed(5)}` : `a:${address.toLowerCase()}`;
    const old = cached(key); if (old) return JSON.stringify(old);
    if (pending.has(key)) return pending.get(key);
    const task = (async () => {
      await loadMaps();
      const input = reverse ? { location: { lat: request.latitude, lng: request.longitude } } : { address, componentRestrictions: { country: 'GR' } };
      let timeout;
      const response = await Promise.race([
        new root.google.maps.Geocoder().geocode(input),
        new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('web_geocode_timeout')), 12000); })
      ]).finally(() => clearTimeout(timeout));
      const values = (response.results || []).slice(0, 8).map(place);
      remember(key, values);
      // Forward results carry address components; avoid another paid reverse
      // lookup for every candidate in the shared mobile address ranker.
      if (!reverse) for (const value of values) remember(`r:${value.latitude.toFixed(5)},${value.longitude.toFixed(5)}`, [value]);
      return JSON.stringify(values);
    })().finally(() => pending.delete(key));
    pending.set(key, task); return task;
  }
  async function install() {
    return root.DuttInstall ? root.DuttInstall.install() : false;
  }
  function reserveCheckout() {
    if (checkoutWindow && !checkoutWindow.closed) return;
    checkoutWindow = root.open('about:blank', 'dutt-customer-checkout', 'popup,width=600,height=800');
    checkoutOpened = false;
    if (checkoutWindow) { checkoutWindow.document.title = 'Viva'; checkoutWindow.opener = null; }
  }
  async function openCheckout(url) {
    const uri = new URL(url);
    if (uri.protocol !== 'https:' || !['vivapayments.com', 'www.vivapayments.com', 'demo.vivapayments.com'].includes(uri.hostname)) throw new Error('invalid_checkout_host');
    if (!checkoutWindow || checkoutWindow.closed) reserveCheckout();
    if (!checkoutWindow) throw new Error('checkout_popup_blocked');
    checkoutWindow.location.replace(uri.href); checkoutOpened = true; checkoutWindow.focus(); return true;
  }
  function closeCheckout() { if (checkoutWindow && !checkoutWindow.closed) checkoutWindow.close(); checkoutWindow = null; checkoutOpened = false; }
  function closeUnusedCheckout() { if (!checkoutOpened) closeCheckout(); }
  async function customerRegistration() {
    const registration = await navigator.serviceWorker?.getRegistration(base());
    return registration?.scope === base().href ? registration : undefined;
  }
  async function showNotification(raw) {
    if (!('Notification' in root) || Notification.permission !== 'granted') return;
    if (!(await pushSession())) return;
    const message = JSON.parse(raw);
    const registration = await customerRegistration();
    if (registration) await registration.showNotification(message.title || 'DUTT', { body: message.body || '', icon: new URL('icons/Icon-192.png', base()).href,
      tag: message.messageId || undefined, data: { ...message.data, duttCustomer: true } });
  }
  function watchNotificationClicks(callback) {
    notificationClickCallback = callback;
    if (watchingNotificationClicks || !navigator.serviceWorker) return;
    watchingNotificationClicks = true;
    navigator.serviceWorker?.addEventListener('message', event => {
      if (event.data?.type === 'dutt-customer-notification') notificationClickCallback(JSON.stringify(event.data.payload));
    });
  }
  async function pushSession(enabled) {
    return new Promise((resolve, reject) => {
      let db, settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true; clearTimeout(timer); db?.close();
        error ? reject(error) : resolve(value);
      };
      const timer = setTimeout(() => finish(new Error('web_push_storage_timeout')), 4000);
      const request = indexedDB.open('dutt-customer-push-session', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('session');
      request.onerror = () => finish(request.error || new Error('web_push_storage_failed'));
      request.onsuccess = () => {
        db = request.result;
        if (settled) { db.close(); return; }
        try {
          const tx = db.transaction('session', enabled === undefined ? 'readonly' : 'readwrite');
          const operation = enabled === undefined ? tx.objectStore('session').get('enabled') : tx.objectStore('session').put(enabled === true, 'enabled');
          tx.oncomplete = () => finish(null, operation.result === true);
          tx.onerror = tx.onabort = () => finish(tx.error || new Error('web_push_storage_aborted'));
        } catch (error) { finish(error); }
      };
    });
  }
  async function setPushSession(enabled) {
    const registration = enabled === false ? await customerRegistration() : null;
    if (enabled === false) for (const notification of await registration?.getNotifications() || []) notification.close();
    try { await pushSession(enabled === true); }
    catch (error) {
      if (enabled === false) {
        await registration?.unregister();
      }
      throw error;
    }
  }
  function googlePayEnabled() {
    return root.isSecureContext === true && root.location?.origin === 'https://dutt.gr' &&
      config.googlePayApprovedOrigin === root.location.origin && config.vivaGooglePayWebVerified === true;
  }
  async function authorizeGooglePay(raw) {
    const request = JSON.parse(raw);
    const data = request?.config;
    if (!data || !Number.isFinite(request.amount) || request.amount <= 0 ||
        !Number.isSafeInteger(Math.round(request.amount * 100)) ||
        Number(request.amount.toFixed(2)) !== request.amount) throw new Error('invalid_google_pay_request');
    const production = data.environment === 'PRODUCTION';
    if (production && !googlePayEnabled()) throw new Error('google_pay_web_approval_required');
    const card = data.allowedPaymentMethods?.[0];
    const gateway = card?.tokenizationSpecification;
    const matches = (actual, expected) => Array.isArray(actual) &&
      actual.length === expected.length && expected.every(value => actual.includes(value));
    if ((!production && (data.environment !== 'TEST' || ['dutt.gr', 'www.dutt.gr'].includes(root.location?.hostname))) ||
        data.apiVersion !== 2 || data.apiVersionMinor !== 0 ||
        data.transactionInfo?.currencyCode !== 'EUR' || data.transactionInfo?.countryCode !== 'GR' ||
        (production && data.merchantInfo?.merchantId !== 'BCR2DN6DTK4PVODO') ||
        !Array.isArray(data.allowedPaymentMethods) || data.allowedPaymentMethods.length !== 1 ||
        card?.type !== 'CARD' || gateway?.type !== 'PAYMENT_GATEWAY' ||
        !matches(card.parameters?.allowedAuthMethods, ['PAN_ONLY', 'CRYPTOGRAM_3DS']) ||
        !matches(card.parameters?.allowedCardNetworks, ['MASTERCARD', 'VISA']) ||
        gateway.parameters?.gateway !== 'vivawallet' ||
        gateway.parameters.gatewayMerchantId !== 'aca12cfc-c21b-4255-ac71-e0aedbbfc941') {
      throw new Error('invalid_google_pay_configuration');
    }
    if (googlePayActive) throw new Error('google_pay_in_progress');
    googlePayActive = true;
    try {
    if (!root.google?.payments?.api?.PaymentsClient) {
      googlePayScript ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const fail = code => {
          clearTimeout(timer); script.onload = null; script.onerror = null;
          script.remove(); googlePayScript = null; reject(new Error(code));
        };
        const timer = setTimeout(() => fail('google_pay_timeout'), 12000);
        script.src = 'https://pay.google.com/gp/p/js/pay.js'; script.async = true;
        script.onload = () => {
          if (!root.google?.payments?.api?.PaymentsClient) return fail('google_pay_unavailable');
          clearTimeout(timer); resolve();
        };
        script.onerror = () => fail('google_pay_unavailable');
        document.head.append(script);
      });
      await googlePayScript;
    }
    const client = new root.google.payments.api.PaymentsClient({ environment: data.environment });
    let readinessTimer;
    const readiness = await Promise.race([
      client.isReadyToPay({ apiVersion: 2, apiVersionMinor: 0, allowedPaymentMethods: data.allowedPaymentMethods }),
      new Promise((_, reject) => { readinessTimer = setTimeout(() => reject(new Error('google_pay_timeout')), 12000); })
    ]).finally(() => clearTimeout(readinessTimer));
    if (readiness?.result !== true) throw new Error('google_pay_unavailable');
    const paymentRequest = { ...data, transactionInfo: { ...data.transactionInfo,
      totalPriceStatus: 'FINAL', totalPrice: request.amount.toFixed(2), totalPriceLabel: request.label || 'DUTT' } };
    delete paymentRequest.environment;
    const locale = request.languageCode === 'en' ? 'en' : 'el';
    // The browser requires a fresh user gesture after the order/quote awaits.
    // An official Google Pay button provides that gesture without weakening
    // popup protection or starting a charge before the backend verifies it.
    return await new Promise((resolve, reject) => {
      const dialog = document.createElement('dialog'); dialog.className = 'customer-payment-dialog';
      const heading = document.createElement('h2'); heading.textContent = 'Google Pay';
      const amount = document.createElement('p'); amount.textContent = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'el-GR', { style: 'currency', currency: 'EUR' }).format(request.amount);
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = locale === 'en' ? 'Cancel' : '\u0391\u03ba\u03cd\u03c1\u03c9\u03c3\u03b7';
      let completed = false, paymentStarted = false;
      const finish = (error, value) => { if (completed) return; completed = true; clearTimeout(timer); dialog.close(); dialog.remove(); error ? reject(error) : resolve(JSON.stringify(value)); };
      const timer = setTimeout(() => finish(new Error('google_pay_timeout')), 120000);
      try {
        const button = client.createButton({ buttonColor: 'black', buttonType: 'pay', buttonLocale: locale,
          onClick: () => {
            if (completed || paymentStarted) return;
            paymentStarted = true; button.disabled = true;
            try { Promise.resolve(client.loadPaymentData(paymentRequest)).then(value => finish(null, value), error => finish(error)); }
            catch (error) { finish(error); }
          } });
        cancel.addEventListener('click', () => finish(new Error('google_pay_cancelled')));
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish(new Error('google_pay_cancelled')); });
        dialog.append(heading, amount, button, cancel); document.body.append(dialog); dialog.showModal();
      } catch (error) { finish(error); }
    });
    } finally { googlePayActive = false; }
  }
  const api = { loadMaps, geocode, install, prepareOfflineAssets, reserveCheckout, openCheckout, closeCheckout, closeUnusedCheckout, showNotification, watchNotificationClicks, setPushSession, authorizeGooglePay,
    googlePayEnabled,
    notificationPermission: () => 'Notification' in root ? Notification.permission : 'unsupported',
    vapidKey: () => config.vapidKey || '', serviceWorkerPath: () => new URL('customer-sw.js', base()).pathname,
    _test: { cache, pending, place, remember, cached } };
  root.DuttCustomerWeb = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;
  function connection() { document.getElementById('connection-status').hidden = navigator.onLine; }
  root.addEventListener('online', connection); root.addEventListener('offline', connection);
  root.addEventListener('DOMContentLoaded', async () => {
    connection();
    if (!('serviceWorker' in navigator) || !root.isSecureContext) return;
    try {
      const registration = await registerCustomerWorker();
      const update = document.getElementById('update-app');
      const offerUpdate = () => { if (registration.waiting && navigator.serviceWorker.controller) update.hidden = false; };
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', offerUpdate)); offerUpdate();
      update.addEventListener('click', () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        registration.waiting?.postMessage({ type: 'activate-customer-update' });
      });
    } catch (error) { console.warn('DUTT install registration unavailable', error.name); }
  });
})(globalThis);
