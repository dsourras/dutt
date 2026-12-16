"""Build and verify the public food-business tariff, without editing filed documents."""
import json
import re
import os
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
date = os.environ.get("DUTT_TARIFF_DOCUMENT_DATE", "2026-11-24")
assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", date)
data = json.loads((root / f"documents/food-tariff-{date}.json").read_text(encoding="utf-8"))
pdfmetrics.registerFont(TTFont("Arial", "C:/Windows/Fonts/arial.ttf"))
pdfmetrics.registerFont(TTFont("ArialBold", "C:/Windows/Fonts/arialbd.ttf"))
pdfmetrics.registerFontFamily("Arial", normal="Arial", bold="ArialBold", italic="Arial", boldItalic="ArialBold")
dest = root / f"documents/DUTT-Food-Tariff-{date}.pdf"
styles = {"title": ParagraphStyle("title", fontName="ArialBold", fontSize=19, leading=23, spaceAfter=7),
          "body": ParagraphStyle("body", fontName="Arial", fontSize=9, leading=12, spaceAfter=5),
          "note": ParagraphStyle("note", fontName="Arial", fontSize=8, leading=10, spaceAfter=5)}
copy = [
    ("Τιμοκατάλογος εστίασης", ["Απόσταση (km)", "Λάρισα", "Θεσσαλονίκη", "Αθήνα"], "έως 1",
     "Καθαρές τιμές σε EUR, χωρίς ΦΠΑ. Δημοσίευση: 24/11/2026.",
     "Η απόσταση αφορά την οδική διαδρομή. Ελάχιστη χρέωση έως 1 km. Οι υπόλοιπες γραμμές δείχνουν την τιμή ακριβώς στην αντίστοιχη απόσταση. Ενδιάμεσα ο υπολογισμός γίνεται αναλογικά ανά μέτρο, με στρογγυλοποίηση προς τα πάνω στο λεπτό του ευρώ.",
     "Για επαγγελματικούς λογαριασμούς με επιβεβαιωμένη δραστηριότητα εστίασης από τα επίσημα στοιχεία ΑΑΔΕ και ενεργή την εστίαση στο προφίλ. Δίκυκλο, έως 20 kg, εντός της ίδιας πόλης, με τιμολόγηση του καταστήματος. Ο ΦΠΑ προστίθεται στο παραστατικό. Η εφαρμογή επιβεβαιώνει διαδρομή, διαθεσιμότητα και τελική χρέωση πριν από την παραγγελία. Ο πίνακας δεν εγγυάται κάλυψη κάθε διαδρομής.",
     "Αποτυχημένη παράδοση: απευθείας επιστροφή στο αρχικό κατάστημα, χωρίς DUTT Point ή δεύτερη επίδοση. Η DUTT καλύπτει το κόστος επιστροφής, χωρίς πρόσθετη χρέωση επιστροφής στο κατάστημα. Η αρχική χρέωση αποστολής παραμένει. Ισχύουν οι γενικοί όροι παροχής υπηρεσιών."),
    ("Food Business Tariff", ["Distance (km)", "Larisa", "Thessaloniki", "Athens"], "up to 1",
     "Net prices in EUR, excluding VAT. Published: 24 November 2026.",
     "Distance refers to the road route. The minimum charge covers up to 1 km. Other rows show the price at that exact distance. Intermediate distances are calculated proportionally per metre, rounded up to the next euro cent.",
     "For professional accounts with food-service activity verified against official AADE registry data and the food setting enabled. Two-wheeler, up to 20 kg, within the same city, invoiced to the store. VAT is added on the invoice. The app confirms route, availability and final charge before the order is placed. This table does not guarantee coverage of every route.",
     "Failed delivery: direct return to the original store, without a DUTT Point or a second delivery attempt. DUTT bears the return cost, with no additional return charge to the store. The original delivery charge remains payable. General service terms apply.")]
story = []
for index, (title, headers, first, subtitle, distance, conditions, returns) in enumerate(copy):
    subtitle = ("Τιμές EUR: χωρίς ΦΠΑ / με ΦΠΑ 24%. Δημοσίευση: " + "/".join(reversed(date.split("-"))) + ".") if index == 0 else ("Prices in EUR: net / total including 24% VAT. Published: " + date + ".")
    if index:
        story.append(PageBreak())
    story.extend([Paragraph("DUTT | " + title, styles["title"]), Paragraph(subtitle, styles["body"]), Spacer(1, 5)])
    labels = ("Χωρίς ΦΠΑ", "Με ΦΠΑ") if index == 0 else ("Net", "VAT incl.")
    head_style = ParagraphStyle("food-header", fontName="ArialBold", fontSize=7.5, leading=9)
    heading = [Paragraph("km", head_style)] + [Paragraph(city + "<br/>" + label, head_style) for city in headers[1:] for label in labels]
    rows = [heading] + [[first if row["km"] == 1 else str(row["km"])] +
                      [f"{amount / 100:.2f}".replace(".", ",") for city in data["cities"]
                       for amount in (row["netCents"][city], (row["netCents"][city] * 124 + 50) // 100)]
                      for row in data["rows"]]
    table = Table(rows, colWidths=[50] + [75] * 6, repeatRows=1, rowHeights=[32] + [12] * 40)
    table.setStyle(TableStyle([("FONTNAME", (0, 0), (-1, -1), "Arial"), ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("FONTNAME", (0, 0), (-1, 0), "ArialBold"), ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f3d20a")),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f4f4")]),
        ("LINEBELOW", (0, 0), (-1, 0), 0.5, colors.black)]))
    story.extend([table, Spacer(1, 10)] + [Paragraph(value, styles["note"]) for value in (distance, conditions, returns)])

def footer(canvas, doc):
    canvas.setFont("Arial", 8)
    canvas.drawString(48, 25, "dutt.gr/food-tariff.html | info@dutt.gr")
    canvas.drawRightString(A4[0] - 48, 25, str(doc.page))

SimpleDocTemplate(str(dest), pagesize=A4, leftMargin=47, rightMargin=47, topMargin=35, bottomMargin=40,
                  title=f"DUTT - Food Business Tariff - {date}", author="DUTT").build(story, onFirstPage=footer, onLaterPages=footer)
pages = PdfReader(dest).pages
assert len(pages) == 2, len(pages)
expected = [amount for row in data["rows"] for city in data["cities"]
            for amount in (row["netCents"][city], (row["netCents"][city] * 124 + 50) // 100)]
for page in pages:
    actual = [int(value.replace(",", "")) for value in re.findall(r"\d+,\d{2}", page.extract_text())]
    assert actual == expected
print("Two PDF pages verified: every net and VAT-inclusive city price matches the public tariff.")
