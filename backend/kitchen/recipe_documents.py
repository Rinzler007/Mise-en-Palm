"""Readable recipe documents with validated, review-only Word import."""

from io import BytesIO
from pathlib import Path
from uuid import uuid4
from zipfile import ZipFile, BadZipFile
from xml.sax.saxutils import escape
import json
from defusedxml.ElementTree import fromstring
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.opc.part import Part
from docx.opc.packuri import PackURI
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from django.http import HttpResponse
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .serializers import RecipeSerializer

MARKER = "Mise en Palm recipe"
IDENTIFIER = "mise-en-palm-recipes-v1"
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class ExportInput(serializers.Serializer):
    recipes = RecipeSerializer(many=True, allow_empty=False, max_length=500)
    format = serializers.ChoiceField(choices=["docx", "pdf"])


def ingredient_from_row(row):
    try:
        return {"amount": float(row[0]), "unit": row[1], "name": row[2]}
    except ValueError:
        return {"amount": 0, "unit": row[1], "name": row[2], "quantityText": row[0]}


def word_document(recipes):
    doc = Document()
    section = doc.sections[0]
    section.top_margin = section.bottom_margin = Inches(0.7)
    section.left_margin = section.right_margin = Inches(0.75)
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)
    doc.styles["Normal"].paragraph_format.space_after = Pt(7)
    for name in ["Title", "Heading 1", "Heading 2"]:
        doc.styles[name].font.color.rgb = RGBColor.from_string("345642")
    doc.core_properties.title = "Mise en Palm recipes"
    doc.core_properties.identifier = IDENTIFIER
    metadata = []
    for index, recipe in enumerate(recipes):
        if index:
            doc.add_page_break()
        doc.add_paragraph(MARKER, style="Subtitle")
        doc.add_heading(recipe["title"], 0)
        doc.add_paragraph(recipe["description"])
        info = doc.add_table(rows=0, cols=2)
        info.style = "Light Shading Accent 1"
        for label, value in [
            ("Category", recipe["category"]),
            ("Servings", recipe["servings"]),
            ("Total time (minutes)", recipe["minutes"]),
        ]:
            cells = info.add_row().cells
            cells[0].text, cells[1].text = label, str(value)
        doc.add_heading("Ingredients", 1)
        table = doc.add_table(rows=1, cols=3)
        table.style = "Light Shading Accent 1"
        for c, text in zip(table.rows[0].cells, ["Amount", "Unit", "Ingredient"]):
            c.text = text
        for ingredient in recipe["ingredients"]:
            cells = table.add_row().cells
            cells[0].text = ingredient.get("quantityText") or (
                ""
                if ingredient["amount"] == 0 and not ingredient["unit"]
                else format(ingredient["amount"], ".15g")
            )
            cells[1].text, cells[2].text = ingredient["unit"], ingredient["name"]
        doc.add_heading("Instructions", 1)
        steps = doc.add_table(rows=1, cols=3)
        steps.style = "Light Shading Accent 1"
        for c, text in zip(
            steps.rows[0].cells, ["Step", "Instruction", "Timer (minutes)"]
        ):
            c.text = text
        for number, step in enumerate(recipe["steps"], 1):
            cells = steps.add_row().cells
            cells[0].text, cells[1].text = str(number), step["text"]
            cells[2].text = str(step.get("minutes", ""))
        metadata.append(
            {
                "image": recipe["image"],
                "photos": recipe.get("photos", []),
                "photoCredits": recipe.get("photoCredits", []),
                "color": recipe["color"],
                "stepSections": [s.get("section", "") for s in recipe["steps"]],
            }
        )
    # Preserve photo and presentation choices outside the readable recipe text.
    xml = (
        '<recipeMetadata xmlns="urn:mise-en-palm:recipes:v1">'
        + escape(json.dumps(metadata))
        + "</recipeMetadata>"
    ).encode()
    part = Part(
        PackURI("/customXml/mise-recipes.xml"), "application/xml", xml, doc.part.package
    )
    doc.part.relate_to(part, RT.CUSTOM_XML)
    section.footer.paragraphs[0].text = (
        "Mise en Palm · Keep this document to read, edit or import your recipes."
    )
    output = BytesIO()
    doc.save(output)
    return output.getvalue()


def pdf_document(recipes):
    import reportlab
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.enums import TA_LEFT
    from reportlab.platypus import (
        SimpleDocTemplate,
        Paragraph,
        Spacer,
        Table,
        TableStyle,
        PageBreak,
    )

    fonts = Path(reportlab.__file__).parent / "fonts"
    if "RecipeVera" not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont("RecipeVera", str(fonts / "Vera.ttf")))
        pdfmetrics.registerFont(TTFont("RecipeVeraBold", str(fonts / "VeraBd.ttf")))
    styles = getSampleStyleSheet()
    body = ParagraphStyle(
        "RecipeBody", fontName="RecipeVera", fontSize=10, leading=15, spaceAfter=7
    )
    title = ParagraphStyle(
        "RecipeTitle",
        parent=body,
        fontName="RecipeVeraBold",
        fontSize=23,
        leading=29,
        textColor=colors.HexColor("#345642"),
        spaceAfter=14,
    )
    heading = ParagraphStyle(
        "RecipeHeading",
        parent=body,
        fontName="RecipeVeraBold",
        fontSize=14,
        leading=19,
        textColor=colors.HexColor("#345642"),
        spaceBefore=15,
        keepWithNext=True,
    )

    ingredient_heading = ParagraphStyle(
        "IngredientHeading", parent=heading, keepWithNext=False
    )

    def paragraph(text, style=body):
        return Paragraph(escape(str(text)).replace("\n", "<br/>"), style)

    output = BytesIO()
    document = SimpleDocTemplate(
        output,
        title="Mise en Palm recipes",
        author="Mise en Palm",
        rightMargin=48,
        leftMargin=48,
        topMargin=44,
        bottomMargin=44,
    )
    flow = []
    for index, recipe in enumerate(recipes):
        if index:
            flow.append(PageBreak())
        flow += [
            paragraph("Mise en Palm"),
            paragraph(recipe["title"], title),
            paragraph(
                f'{recipe["servings"]} servings · {recipe["minutes"]} minutes · {recipe["category"]}'
            ),
            paragraph(recipe["description"]),
            paragraph("Ingredients", ingredient_heading),
        ]
        rows = [[paragraph("Amount"), paragraph("Ingredient")]]
        for ingredient in recipe["ingredients"]:
            rows.append(
                [
                    paragraph(
                        ingredient.get("quantityText")
                        or (
                            ""
                            if ingredient["amount"] == 0 and not ingredient["unit"]
                            else f'{ingredient["amount"]:g} {ingredient["unit"]}'
                        )
                    ),
                    paragraph(ingredient["name"]),
                ]
            )
        table = Table(rows, colWidths=[110, 389], repeatRows=1, hAlign="LEFT")
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E5EBDD")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#D9DDCF")),
                ]
            )
        )
        flow += [table, paragraph("Instructions", heading)]
        for number, step in enumerate(recipe["steps"], 1):
            flow.append(paragraph(f'{number}. {step["text"]}'))
            if step.get("minutes"):
                flow.append(paragraph(f'Timer: {step["minutes"]:g} minutes'))

    def footer(canvas, doc):
        canvas.setFont("RecipeVera", 8)
        canvas.setFillColor(colors.HexColor("#59665B"))
        canvas.drawString(48, 24, "Mise en Palm")
        canvas.drawRightString(547, 24, f"Page {doc.page}")

    document.build(flow, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


def node_text(node):
    parts = []
    for child in node.iter():
        if child.tag == WORD + "t":
            parts.append(child.text or "")
        elif child.tag == WORD + "br":
            parts.append("\n")
    return "".join(parts)


def table_rows(node):
    return [
        [
            "\n".join(node_text(p) for p in cell.findall(WORD + "p"))
            for cell in row.findall(WORD + "tc")
        ]
        for row in node.findall(WORD + "tr")
    ]


def read_word(raw):
    try:
        with ZipFile(BytesIO(raw)) as archive:
            files = archive.infolist()
            if (
                len(files) > 1000
                or sum(f.file_size for f in files) > 20_000_000
                or len({f.filename for f in files}) != len(files)
            ):
                raise ValueError(
                    "This document is too large or contains duplicate parts."
                )
            core = fromstring(archive.read("docProps/core.xml"))
            if (
                core.findtext("{http://purl.org/dc/elements/1.1/}identifier")
                != IDENTIFIER
            ):
                raise ValueError(
                    "Choose a Word recipe document downloaded from Mise en Palm."
                )
            body = fromstring(archive.read("word/document.xml")).find(WORD + "body")
            metadata = json.loads(
                fromstring(archive.read("customXml/mise-recipes.xml")).text or "[]"
            )
            recipes, current, paragraphs, tables = [], None, [], []

            def finish():
                if current is None:
                    return
                if len(paragraphs) < 2 or len(tables) != 3:
                    raise ValueError(
                        "The recipe layout has changed. Keep the title and the three recipe tables when editing the document."
                    )
                details = dict(tables[0])
                if tables[1][0] != ["Amount", "Unit", "Ingredient"] or tables[2][0] != [
                    "Step",
                    "Instruction",
                    "Timer (minutes)",
                ]:
                    raise ValueError(
                        "Keep the Ingredients and Instructions table headings when editing a recipe document."
                    )
                extra = metadata[len(recipes)]
                data = {
                    "id": str(uuid4()),
                    "title": paragraphs[0],
                    "description": paragraphs[1],
                    "category": details["Category"],
                    "servings": int(details["Servings"]),
                    "minutes": int(details["Total time (minutes)"]),
                    "image": extra["image"],
                    "photos": extra.get("photos", []),
                    "photoCredits": extra.get("photoCredits", []),
                    "color": extra["color"],
                    "favorite": False,
                    "ingredients": [ingredient_from_row(r) for r in tables[1][1:]],
                    "steps": [
                        {
                            "text": r[1],
                            **({"minutes": float(r[2])} if r[2].strip() else {}),
                        }
                        for r in tables[2][1:]
                    ],
                }
                for index, step in enumerate(data["steps"]):
                    sections = extra.get("stepSections", [])
                    if index < len(sections) and sections[index]:
                        step["section"] = sections[index]
                validator = RecipeSerializer(data=data)
                validator.is_valid(raise_exception=True)
                recipes.append(data)

            for child in body:
                if child.tag == WORD + "p":
                    text = node_text(child)
                    if (
                        text == MARKER
                        and child.find(WORD + "pPr/" + WORD + "pStyle") is not None
                        and child.find(WORD + "pPr/" + WORD + "pStyle").get(
                            WORD + "val"
                        )
                        == "Subtitle"
                    ):
                        finish()
                        current = True
                        paragraphs = []
                        tables = []
                    elif current and len(tables) == 0:
                        # Ignore page breaks separating recipes, preserve an empty description.
                        if len(paragraphs) < 2 or text.strip():
                            paragraphs.append(text)
                elif child.tag == WORD + "tbl" and current:
                    tables.append(table_rows(child))
            finish()
            if not recipes or len(recipes) > 500 or len(metadata) != len(recipes):
                raise ValueError(
                    "This document must contain between 1 and 500 complete recipes."
                )
            return recipes
    except serializers.ValidationError:
        raise
    except (BadZipFile, KeyError, TypeError, IndexError, ValueError) as error:
        raise serializers.ValidationError(
            {"detail": str(error) or "The Word recipe document could not be read."}
        )
    except Exception:
        raise serializers.ValidationError(
            {
                "detail": "This Word file is damaged or uses an unsupported recipe layout."
            }
        )


@api_view(["POST"])
def export_recipes(request):
    serializer = ExportInput(data=request.data)
    serializer.is_valid(raise_exception=True)
    recipes = RecipeSerializer(serializer.validated_data["recipes"], many=True).data
    extension = serializer.validated_data["format"]
    if extension == "docx":
        output = word_document(recipes)
        content_type = (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
    else:
        output = pdf_document(recipes)
        content_type = "application/pdf"
    response = HttpResponse(output, content_type=content_type)
    response["Content-Disposition"] = (
        f'attachment; filename="mise-en-palm-recipes.{extension}"'
    )
    return response


@api_view(["POST"])
def import_recipes(request):
    file = request.FILES.get("file")
    if not file or not file.name.lower().endswith(".docx") or file.size > 5_000_000:
        return Response(
            {"detail": "Choose a Mise en Palm Word document under 5 MB."}, status=400
        )
    return Response({"recipes": read_word(file.read())})
