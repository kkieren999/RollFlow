"""Generate fictional XLSX fixtures using only the standard library."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import escape
import sys

root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
rels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
data = [
    (4, ["Enrolment Status: Active"]),
    (5, ["Student Name", "EQ ID", "Roll Class", "Year"]),
    (6, ["Example, Fictional Alex", "DEMO-S001", "DEMO-7A", "7"]),
    (7, ["Example, Fictional Casey", "DEMO-S002", "DEMO-7A", "7"]),
    (8, ["Example, Fictional Riley", "DEMO-S003", "DEMO-8A", "8"]),
]
for filename, invalid in [("fictional-sm110.xlsx", False), ("invalid-sm110.xlsx", True)]:
    with ZipFile(root / filename, "w", ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml", f'<workbook xmlns="{ns}" xmlns:r="{rels}"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rels}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        rows = []
        for r, vals in data:
            cells = []
            for col, val in zip("ABCD", vals):
                if invalid and r == 4:
                    val = "Enrolment Status: All"
                cells.append(f'<c r="{col}{r}" t="inlineStr"><is><t>{escape(val)}</t></is></c>')
            rows.append(f'<row r="{r}">{"".join(cells)}</row>')
        z.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{ns}"><sheetData>{"".join(rows)}</sheetData></worksheet>')
