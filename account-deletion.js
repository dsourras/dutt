(() => {
  "use strict";
  const form = document.querySelector("form");
  const feedback = document.getElementById("result");
  const fields = Array.from(form.elements);
  const buttons = document.querySelectorAll("[data-lang]");
  const text = Array.from(document.querySelectorAll("[data-el]"), node => [node, node.textContent]);
  const messages = {
    en: {
      sending: "Submitting your request…",
      received: "We received your request. Your account has not been deleted. Keep this reference for follow-up:",
      invalid: "Check the email and form fields. Remove any unusual control characters.",
      limited: "Too many attempts. Try later or contact info@dutt.gr.",
      uncertain: "Receipt could not be confirmed. Retry with the same details or email info@dutt.gr.",
    },
    el: {
      sending: "Υποβολή αιτήματος…",
      received: "Λάβαμε το αίτημά σου. Ο λογαριασμός σου δεν έχει διαγραφεί. Κράτησε τον αριθμό αναφοράς:",
      invalid: "Έλεγξε το email και τα στοιχεία της φόρμας. Αφαίρεσε τυχόν μη έγκυρους χαρακτήρες.",
      limited: "Πολλές προσπάθειες. Δοκίμασε αργότερα ή γράψε στο info@dutt.gr.",
      uncertain: "Δεν επιβεβαιώθηκε η παραλαβή. Δοκίμασε ξανά με τα ίδια στοιχεία ή γράψε στο info@dutt.gr.",
    },
  };
  let language = navigator.language.startsWith("el") ? "el" : "en";
  try {
    const saved = localStorage.getItem("dutt_lang");
    if (saved === "el" || saved === "en") language = saved;
  } catch { /* Browser storage is optional. */ }
  let state = "";
  let reference = "";
  function render() {
    feedback.dataset.state = state;
    feedback.textContent = messages[language][state] || "";
    if (reference) {
      const code = document.createElement("strong");
      code.textContent = reference;
      feedback.append(code);
    }
  }
  function translate(lang) {
    language = lang;
    document.documentElement.lang = lang;
    for (const [node, english] of text) node.textContent = lang === "el" ? node.dataset.el : english;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
    document.title = "DUTT | " + document.querySelector("h1").textContent;
    render();
  }
  for (const button of buttons) button.addEventListener("click", () => translate(button.dataset.lang));
  document.querySelector(".languages").hidden = false;
  translate(language);
  if (!window.crypto?.getRandomValues || !window.fetch || !window.AbortController) return;

  // One random nonce in memory for retries, never derived from contact details.
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (state === "sending" || state === "received" || !form.reportValidity()) return;
    const body = { ...Object.fromEntries(new FormData(form)), nonce };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 32000);
    state = "sending";
    form.setAttribute("aria-busy", "true");
    for (const field of fields) field.disabled = true;
    render();
    try {
      const response = await fetch(form.action, {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "strict-origin",
        signal: controller.signal, body: JSON.stringify(body),
      });
      if (response.status === 400) state = "invalid";
      else if (response.status === 429) state = "limited";
      else {
        if (response.status !== 202) throw new Error();
        const result = await response.json();
        if (result?.ok !== true || typeof result.reference !== "string" ||
            !/^DEL-[A-F0-9]{24}$/.test(result.reference)) throw new Error();
        reference = result.reference;
        state = "received";
        form.reset();
        form.hidden = true;
      }
    } catch {
      state = "uncertain";
    } finally {
      clearTimeout(timeout);
      for (const field of fields) field.disabled = false;
      form.removeAttribute("aria-busy");
      render();
      feedback.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: "center", behavior: "instant" });
    }
  });
  document.getElementById("fallback").hidden = true;
  form.hidden = false;
})();
