(() => {
  "use strict";

  const effectiveAt = Date.parse("2026-11-15T00:00:00+02:00");
  const terms = "/documents/service-terms-v1.7-2026-11-15.html";
  const charter = "/documents/consumer-charter-v1.6-2026-11-15.html";
  const current = Date.now() >= effectiveAt;
  const larisaEffectiveAt = Date.parse("2026-12-04T00:05:00Z");
  const larisaCurrent = Date.now() >= larisaEffectiveAt;
  const addressCurrent = Date.now() >= Date.parse("2026-12-20T17:45:00+02:00");
  const url = new URL(window.location.href);

  if (url.searchParams.has("archive")) {
    const archived = {"/service-terms.html": "/legal/versions/service-terms-v1.6-2026-11-07.html", "/consumer-charter.html": "/legal/versions/consumer-charter-v1.5-2026-11-07.html"}[url.pathname];
    if (archived) { window.location.replace(archived + url.hash); return; }
  }
  if (current && !url.searchParams.has("archive")) {
    const pages = larisaCurrent ? {
      "/service-terms.html": addressCurrent ? "/documents/service-terms-v1.9-2026-12-20.html" : "/documents/service-terms-v1.8-2026-12-04.html",
      "/consumer-charter.html": addressCurrent ? "/documents/consumer-charter-v1.8-2026-12-20.html" : "/documents/consumer-charter-v1.7-2026-12-04.html",
      "/food-tariff.html": "/documents/food-tariff-2026-12-04.html",
    } : { "/service-terms.html": terms, "/consumer-charter.html": charter };
    const next = pages[url.pathname];
    if (next) {
      window.location.replace(next + url.hash);
      return;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!current) return;
    const notice = document.querySelector("[data-city-tariff-notice]");
    if (notice) notice.remove();
  });
})();
