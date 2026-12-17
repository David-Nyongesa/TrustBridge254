"""Renders an agreement, as stored, to a PDF."""

from fpdf import FPDF

from app.services.rentals import NAIROBI

ROYAL = (11, 30, 91)
BODY = (30, 36, 56)


def _text(value) -> str:
    # The built-in PDF fonts only cover Latin-1; anything else is replaced, not dropped.
    return str(value).encode("latin-1", "replace").decode("latin-1")


def _signature(label: str, name: str | None, signed_at) -> str:
    if not name:
        return f"{label}: not yet signed"
    stamp = signed_at.astimezone(NAIROBI).strftime("%d %b %Y, %H:%M")
    return f"{label}: {name}, signed {stamp} (Nairobi time)"


def render(agreement, owner_label: str, renter_label: str) -> bytes:
    terms = agreement.terms
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(*ROYAL)
    pdf.multi_cell(0, 9, _text(terms.get("title", "Agreement")), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(*BODY)
    pdf.cell(0, 6, _text(f"Agreement {agreement.number}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    for label, value in terms.get("figures", []):
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(55, 6, _text(label))
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(0, 6, _text(value), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    for number, section in enumerate(terms.get("sections", []), start=1):
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(*ROYAL)
        pdf.cell(0, 9, _text(f"{number}. {section['heading']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(*BODY)
        for position, clause in enumerate(section["clauses"], start=1):
            pdf.multi_cell(
                0, 5.5, _text(f"{number}.{position}  {clause}"), new_x="LMARGIN", new_y="NEXT"
            )
            pdf.ln(1)

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(*ROYAL)
    pdf.cell(0, 9, "Signatures", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(*BODY)
    for label, name, signed_at in (
        (owner_label, agreement.owner_signed_name, agreement.owner_signed_at),
        (renter_label, agreement.renter_signed_name, agreement.renter_signed_at),
    ):
        pdf.multi_cell(
            0, 6, _text(_signature(label, name, signed_at)), new_x="LMARGIN", new_y="NEXT"
        )
    return bytes(pdf.output())
