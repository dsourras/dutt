"""Generate dated legal documents without changing archived agreements."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from lxml.html import Element, fromstring, tostring

ROOT = Path(__file__).resolve().parents[1]
BACKEND = Path(os.environ["DUTT_BACKEND_SOURCE"])
assert os.environ["DUTT_LARISA_TARIFF_EFFECTIVE_AT"] == "2026-12-04T00:00:00+02:00"
DATA = json.loads(subprocess.check_output(["node", str(BACKEND / "tools/exportCityTariff.js")], encoding="utf-8"))
PROPOSAL = json.loads(Path(os.environ["DUTT_LARISA_PROPOSAL"]).read_text(encoding="utf-8-sig"))
assert DATA["rows"][0]["cities"]["larisa"]["standard"]["grossCents"] == 440
for row, expected in zip(DATA["rows"], PROPOSAL["rows"]):
    assert row["km"] == expected["km"]
    assert row["cities"]["larisa"]["standard"]["grossCents"] == round(expected["generalProposedGross"] * 100)

for slug, previous, version in (("service-terms", "1.7", "1.8"), ("consumer-charter", "1.6", "1.7")):
    source = ROOT / "documents" / f"{slug}-v{previous}-2026-11-15.html"
    tree = fromstring(source.read_text(encoding="utf-8"))
    for article in tree.xpath("//article[@data-language]"):
        el = article.get("data-language") == "el"
        status = article.xpath("./header//span[@class='status-value']")
        status[0].text = version
        status[1].text = "04 / 12 / 2026"
        for section in article.xpath("./section[@id='pricing' or @id='pricing-en']"):
            section.set("data-larisa-tariff-version", "larisa_customer_tariff_2026-12-04_v1")
            date_line = section.xpath("./p")[0]
            date_line.text = "Έναρξη ισχύος: 04 / 12 / 2026." if el else "Effective date: 04 / 12 / 2026."
            note = Element("p")
            note.text = ("Μειωμένος τιμοκατάλογος Λάρισας: 0,50 € λιγότερα στην τελική βασική χρέωση δικύκλου. "
                         "Η προσαύξηση αυτοκινήτου/βαν παραμένει 40%. Προσφορές που έχουν ήδη εκδοθεί ισχύουν "
                         "έως τη λήξη τους με τις τιμές που αναγράφουν. Δεν μεταβάλλονται προηγούμενες αποστολές. "
                         "Οι τιμές Θεσσαλονίκης και Αθήνας παραμένουν ίδιες." if el else
                         "Reduced Larisa tariff: EUR 0.50 less on the base two-wheeler total. The car/van surcharge "
                         "remains 40%. Previously issued quotes retain their quoted amounts until expiry. Previous "
                         "shipments are unchanged. Thessaloniki and Athens prices remain unchanged.")
            section.insert(2, note)
    for body in tree.xpath("//tbody[@data-city-tariff]"):
        city = body.get("data-city-tariff")
        rows = body.findall("tr")
        assert len(rows) == 40
        for index, row in enumerate(rows):
            cells = row.findall("td")
            assert len(cells) == 7 and int(cells[0].text) == index + 1
            if city != "larisa":
                continue
            el = body.xpath("ancestor::article")[0].get("data-language") == "el"
            values = DATA["rows"][index]["cities"][city]
            prices = [values[vehicle][key] for vehicle in ("standard", "carOrVan") for key in ("netCents", "vatCents", "grossCents")]
            for cell, cents in zip(cells[1:], prices):
                cell.text = f"{cents // 100}{',' if el else '.'}{cents % 100:02d} €"
    for link in tree.xpath("//a[@href]"):
        href = link.get("href")
        href = href.replace("DUTT-City-Tariff-2026-11-15.pdf", "DUTT-City-Tariff-2026-12-04.pdf")
        href = href.replace(f"v{previous}-2026-11-15.pdf", f"v{version}-2026-12-04.pdf")
        link.set("href", href)
    target = ROOT / "documents" / f"{slug}-v{version}-2026-12-04.html"
    content = tostring(tree, encoding="unicode", doctype="<!doctype html>").encode("utf-8")
    target.write_bytes(content)
    if slug == "service-terms":
        (BACKEND / "legal" / target.name).write_bytes(content)
        manifest = {"version": "dutt-service-terms-v1.8-2026-12-04", "fileName": target.name,
                    "effectiveAt": "2026-12-04T00:00:00+02:00", "sourceRevision": "larisa_customer_tariff_2026-12-04_v1",
                    "contentHash": hashlib.sha256(content).hexdigest(),
                    "changeSummary": "Reduced Larisa customer tariffs; all Rider compensation, other cities and prior shipments unchanged."}
        (BACKEND / "legal/larisa-tariff-terms.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(target.name, hashlib.sha256(content).hexdigest())
(ROOT / "documents/city-tariff-2026-12-04.json").write_text(json.dumps(DATA, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
old_food = subprocess.check_output(["git", "show", "374cccb1a2c1f6959136ce6fe3fb6720a048f21e:food-tariff.html"], cwd=ROOT, encoding="utf-8")
old_food_tree = fromstring(old_food)
cutover = Element("script", src="/city-tariff-cutover.js?rev=20261204")
old_food_tree.find("head").append(cutover)
(ROOT / "food-tariff.html").write_text(tostring(old_food_tree, encoding="unicode", doctype="<!doctype html>"), encoding="utf-8")
archive = fromstring((ROOT / "legal-archive.html").read_text(encoding="utf-8"))
for slug, version in (("service-terms", "1.8"), ("consumer-charter", "1.7")):
    article = archive.xpath(f"//article[.//a[@class='current-link' and @href='/{slug}.html']]")[0]
    listing = article.xpath("./ul[@class='version-list']")[0]
    for existing in listing.xpath("./li[@data-larisa-release-doc]"):
        listing.remove(existing)
    row = Element("li", {"class": "version-row", "data-larisa-release-doc": "2026-12-04"})
    for cls, content in (("version-id", version), ("date", "04 / 12 / 2026"), ("summary", "Μείωση τιμών Λάρισας, χωρίς αλλαγή άλλων πόλεων.")):
        item = Element("span", {"class": cls})
        item.text = content
        if cls == "summary":
            item.set("data-el", content)
            item.set("data-en", "Reduced Larisa prices; other cities unchanged.")
        row.append(item)
    link = Element("a", {"class": "archived-link", "href": f"/documents/{slug}-v{version}-2026-12-04.html", "data-el": "Προβολή", "data-en": "View"})
    link.text = "Προβολή"
    row.append(link)
    listing.insert(0, row)
(ROOT / "legal-archive.html").write_text(tostring(archive, encoding="unicode", doctype="<!doctype html>"), encoding="utf-8")
