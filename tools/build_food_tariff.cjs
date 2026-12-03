"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const backend = path.resolve(process.argv[2] || "../dutt-backend-aade-registry-dev-20261121");
const { TABLES, merchantFeeCents } = require(path.join(backend, "services/foodTariff.js"));
const root = path.resolve(__dirname, ".."), date = process.env.DUTT_TARIFF_DOCUMENT_DATE || "2026-11-24";
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("Invalid document date");
const displayDate = date.split("-").reverse().join("/");
const data = { schemaVersion: 1, publishedOn: date, currency: "EUR", vatIncluded: false,
  distanceBasis: "road_route_meters", minimumBillableMeters: 1000, maximumMeters: 40000,
  interpolation: "linear_per_meter_rounded_up_to_cent", cities: Object.keys(TABLES),
  rows: Array.from({ length: 40 }, (_, i) => ({ km: i + 1,
    netCents: Object.fromEntries(Object.keys(TABLES).map(city => [city, merchantFeeCents(city, (i + 1) * 1000)])) })) };
const fingerprint = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
const jsonName = `food-tariff-${date}.json`, pdfName = `DUTT-Food-Tariff-${date}.pdf`;
fs.writeFileSync(path.join(root, "documents", jsonName), JSON.stringify(data, null, 2) + "\n");
const text = (el, en) => `<span lang="el">${el}</span><span lang="en">${en}</span>`;
const rows = data.rows.map(row => `<tr><th scope="row">${row.km === 1 ? text("έως 1", "up to 1") : row.km}</th>${data.cities.map(city => `<td data-city="${city}" data-net-cents="${row.netCents[city]}">${(row.netCents[city] / 100).toFixed(2).replace(".", ",")} €<br><small>${(Math.round(row.netCents[city] * 1.24) / 100).toFixed(2).replace(".", ",")} € ${text("με ΦΠΑ", "incl. VAT")}</small></td>`).join("")}</tr>`).join("\n");
const html = `<!doctype html>
<html lang="el" data-language="el">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Τιμοκατάλογος εστίασης | DUTT</title>
<meta name="description" content="Τιμοκατάλογος DUTT για επιχειρήσεις εστίασης σε Λάρισα, Θεσσαλονίκη και Αθήνα. Καθαρές τιμές χωρίς ΦΠΑ.">
<link rel="canonical" href="https://dutt.gr/food-tariff.html"><link rel="icon" href="favicon.png">
<style>
:root{color-scheme:dark;--bg:#070707;--text:#f7f7f5;--muted:#b2b2ad;--line:#2a2a27;--accent:#f3d20a}
*{box-sizing:border-box;letter-spacing:0}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 Arial,sans-serif}
a{color:var(--accent);text-underline-offset:4px}a:hover{color:#fff}a:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
.wrap{width:min(980px,calc(100% - 40px));margin:auto}.nav{border-bottom:1px solid var(--line)}.nav .wrap{display:flex;justify-content:space-between;align-items:center;gap:20px;min-height:88px}
.brand{display:flex;align-items:center;text-decoration:none;color:var(--text)}.brand img{width:150px;height:56px;object-fit:contain}
.languages{display:flex;gap:4px}.languages button{font:inherit;font-size:14px;min-width:40px;min-height:36px;background:transparent;color:var(--muted);border:1px solid var(--line);border-radius:4px;cursor:pointer}
.languages button[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#070707}
main{padding:36px 0 48px}h1{font-size:32px;line-height:1.2;margin:12px 0 16px;overflow-wrap:break-word}h2{font-size:21px;line-height:1.4;margin:30px 0 12px}p{margin:12px 0}.lead{font-size:18px}.muted{color:var(--muted)}.meta{font-size:14px}.links{display:flex;gap:22px;flex-wrap:wrap;margin:20px 0 26px}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:16px;font-variant-numeric:tabular-nums}caption{text-align:left;font-size:18px;font-weight:700;margin-bottom:12px}th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:right}thead th{color:var(--accent);line-height:1.35;overflow-wrap:anywhere;vertical-align:bottom}th:first-child{text-align:left;width:22%}tbody th{font-weight:400}td{white-space:nowrap}tbody tr:nth-child(even){background:#101010}
.notes{max-width:850px}ul{padding-left:22px}li{margin:9px 0}footer{border-top:1px solid var(--line);padding:22px 0 32px;font-size:14px}
html[data-language="el"] [lang="en"],html[data-language="en"] [lang="el"]{display:none}
@media(max-width:480px){.wrap{width:calc(100% - 32px)}main{padding-top:24px}h1{font-size:26px}.lead{font-size:16px}table{font-size:14px}th,td{padding:9px 4px}thead th{font-size:12px}th:first-child{width:14%}thead th:nth-child(3){width:34%}.nav .wrap{min-height:76px}.brand img{width:130px;height:48px}}
@media print{body{background:#fff;color:#000;font-size:10pt}.wrap{width:100%}.nav,.languages,.links,footer{display:none}main{padding:0}h1{font-size:20pt}.muted{color:#333}table{font-size:9pt}th,td{padding:2pt 6pt;border-color:#ccc}thead th{color:#000}tbody tr:nth-child(even){background:#f3f3f3}h2{font-size:12pt;margin:12pt 0 6pt}li{margin:4pt 0}}
</style>
</head>
<body>
<header class="nav"><div class="wrap"><a class="brand" href="/"><img src="logo_white1.png" alt="DUTT" width="150" height="56"></a><div class="languages" aria-label="Language"><button type="button" data-language="el" aria-pressed="true">EL</button><button type="button" data-language="en" aria-pressed="false">EN</button></div></div></header>
<main class="wrap" data-tariff-sha256="${fingerprint}">
<p class="meta muted">${text("Δημοσίευση: " + displayDate, "Published: " + date)}</p>
<h1>${text("Τιμοκατάλογος εστίασης", "Food Business Tariff")}</h1>
<p class="lead">${text("Λάρισα · Θεσσαλονίκη · Αθήνα", "Larisa · Thessaloniki · Athens")}</p>
<p><strong>${text("Καθαρές τιμές, χωρίς ΦΠΑ.", "Net prices, excluding VAT.")}</strong> ${text("Χρέωση καταστήματος ανά διαδρομή με δίκυκλο, εντός της ίδιας πόλης.", "Store charge per two-wheeler delivery route within the same city.")}</p>
<div class="links"><a href="documents/${pdfName}" download>${text("Λήψη τιμοκαταλόγου (PDF)", "Download tariff (PDF)")}</a><a href="/service-terms.html#pricing">${text("Γενικός τιμοκατάλογος", "General tariff")}</a></div>
<table aria-describedby="distance-note"><caption>${text("Χρέωση ανά απόσταση", "Charge by distance")}</caption><thead><tr><th scope="col">km</th><th scope="col">${text("Λάρισα", "Larisa")}</th><th scope="col">${text("Θεσσαλονίκη", "Thessaloniki")}</th><th scope="col">${text("Αθήνα", "Athens")}</th></tr></thead><tbody>
${rows}
</tbody></table>
<div class="notes"><p id="distance-note" class="meta muted">${text("Η απόσταση αφορά την οδική διαδρομή. Ελάχιστη χρέωση έως 1 km. Οι υπόλοιπες γραμμές δείχνουν την τιμή ακριβώς στην αντίστοιχη απόσταση. Στις ενδιάμεσες αποστάσεις ο υπολογισμός γίνεται αναλογικά ανά μέτρο μεταξύ των δύο γειτονικών τιμών, με στρογγυλοποίηση προς τα πάνω στο λεπτό του ευρώ.", "Distance refers to the road route. The minimum charge covers up to 1 km. Other rows show the price at that exact distance. Intermediate distances are calculated proportionally per metre between adjacent prices, rounded up to the next euro cent.")}</p>
<h2>${text("Εφαρμογή τιμοκαταλόγου", "Tariff conditions")}</h2>
<ul><li>${text("Αφορά επαγγελματικούς λογαριασμούς με επιβεβαιωμένη δραστηριότητα εστίασης και ενεργή την αντίστοιχη επιλογή στο προφίλ. Ο έλεγχος βασίζεται στα επίσημα στοιχεία μητρώου της ΑΑΔΕ.", "For professional accounts with verified food-service activity and the corresponding profile setting enabled. Verification uses official AADE business registry data.")}</li>
<li>${text("Αποστολές με δίκυκλο έως 20 kg, εντός της ίδιας πόλης. Η εφαρμογή επιβεβαιώνει την τελική διαδρομή, τη διαθεσιμότητα και τη χρέωση πριν από την ολοκλήρωση της παραγγελίας. Η αναγραφή απόστασης στον πίνακα δεν εγγυάται κάλυψη κάθε διαδρομής.", "Two-wheeler shipments up to 20 kg within the same city. The app confirms the final route, availability and charge before the order is placed. A distance listed in this table does not guarantee coverage of every route.")}</li>
<li>${text("Ο τιμοκατάλογος εστίασης εφαρμόζεται σε παραγγελίες με τιμολόγηση του καταστήματος. Ο αναλογών ΦΠΑ προστίθεται στο παραστατικό.", "The food-business tariff applies to invoiced store orders. Applicable VAT is added on the invoice.")}</li>
<li>${text("Σε αποτυχημένη παράδοση, η επιστροφή γίνεται απευθείας στο αρχικό κατάστημα, χωρίς DUTT Point ή δεύτερη επίδοση. Το κόστος επιστροφής βαρύνει τη DUTT, χωρίς πρόσθετη χρέωση επιστροφής στο κατάστημα. Η αρχική χρέωση αποστολής παραμένει.", "If delivery fails, the shipment returns directly to the original store, without a DUTT Point or a second delivery attempt. DUTT bears the return cost, with no additional return charge to the store. The original delivery charge remains payable.")}</li></ul>
<p class="meta">${text("Οι γενικοί όροι παροχής υπηρεσιών εξακολουθούν να ισχύουν.", "The general service terms continue to apply.")} <a href="/service-terms.html">${text("Όροι παροχής υπηρεσιών", "Service terms")}</a></p></div>
</main><footer><div class="wrap">© 2026 DUTT · <a href="mailto:info@dutt.gr">info@dutt.gr</a></div></footer>
<script>
function setLanguage(lang){if(!["el","en"].includes(lang))lang="el";document.documentElement.lang=lang;document.documentElement.dataset.language=lang;document.title=lang==="el"?"Τιμοκατάλογος εστίασης | DUTT":"Food Business Tariff | DUTT";document.querySelectorAll("button[data-language]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.language===lang)));try{localStorage.setItem("dutt_lang",lang)}catch{}}
document.querySelectorAll("button[data-language]").forEach(b=>b.addEventListener("click",()=>setLanguage(b.dataset.language)));try{setLanguage(localStorage.getItem("dutt_lang")||"el")}catch{setLanguage("el")}
</script>
</body></html>\n`;
const target = date === "2026-12-04" ? `documents/food-tariff-${date}.html` : "food-tariff.html";
fs.writeFileSync(path.join(root, target), html.replace('src="logo_white1.png"', 'src="/logo_white1.png"').replace('href="favicon.png"', 'href="/favicon.png"').replace('href="documents/', 'href="/documents/'));
console.log(JSON.stringify({ rows: data.rows.length, prices: data.rows.length * data.cities.length, fingerprint }));
