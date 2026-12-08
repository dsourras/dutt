(() => {
  "use strict";
  const form = document.querySelector(".driver-form");
  if (!form) return;
  const feedback = document.querySelector(".driver-feedback");
  const controls = Array.from(form.elements);
  const el = {
    sending: "Η αίτησή σου αποστέλλεται…",
    success: "Λάβαμε την αίτησή σου. Κράτησε τον αριθμό αναφοράς: ",
    busy: "Πολλές προσπάθειες. Δοκίμασε αργότερα ή επικοινώνησε στο info@dutt.gr.",
    invalid: "Έλεγξε το ονοματεπώνυμο, την πόλη, το τηλέφωνο και το email σου.",
    phone: "Συμπλήρωσε έγκυρο τηλέφωνο με 8 έως 15 ψηφία.",
    offline: "Δεν επιβεβαιώθηκε η παραλαβή. Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά με τα ίδια στοιχεία ή γράψε στο info@dutt.gr.",
  };
  const en = {
    sending: "Sending your application…",
    success: "We received your application. Keep this reference: ",
    busy: "Too many attempts. Please try later or contact info@dutt.gr.",
    invalid: "Check your full name, city, phone number and email address.",
    phone: "Enter a valid phone number with 8 to 15 digits.",
    offline: "Receipt could not be confirmed. Check your connection and retry with the same details or email info@dutt.gr.",
  };
  let state = "";
  let reference = "";
  function render() {
    const copy = document.documentElement.lang === "el" ? el : en;
    feedback.dataset.state = state;
    feedback.textContent = state ? copy[state] : "";
    if (reference) {
      const code = document.createElement("strong");
      code.textContent = reference;
      feedback.append(code);
    }
  }
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true, attributeFilter: ["lang"],
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (state === "sending" || state === "success" || !form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const phone = data.phone.replace(/[ ().-]/g, "").replace(/^00/, "+");
    if (!/^\+?[1-9]\d{7,14}$/.test(phone)) {
      state = "phone";
      render();
      form.elements.phone.focus();
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 32000);
    state = "sending";
    render();
    controls.forEach(control => { control.disabled = true; });
    form.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(form.action, {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "omit", redirect: "error", cache: "no-store",
        referrerPolicy: "strict-origin", signal: controller.signal, body: JSON.stringify(data),
      });
      if (response.status === 429) state = "busy";
      else if (response.status === 400) state = "invalid";
      else {
        if (response.status !== 200) throw new Error();
        const result = await response.json();
        if (result?.ok !== true || typeof result.reference !== "string" ||
            !/^DR-[0-9A-F]{16}$/.test(result.reference)) throw new Error();
        reference = result.reference;
        state = "success";
        form.reset();
        form.hidden = true;
        form.previousElementSibling.hidden = true;
      }
    } catch {
      state = "offline";
    } finally {
      clearTimeout(timeout);
      form.removeAttribute("aria-busy");
      controls.forEach(control => { control.disabled = false; });
      render();
      feedback.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: "center", behavior: "instant" });
    }
  });
  form.hidden = false;
})();
