"""Generates valid binary .docx and .pdf test fixtures in tests/fixtures/."""

import os
import zipfile
import zlib

FIXTURES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")
os.makedirs(FIXTURES_DIR, exist_ok=True)

CONTENT_TYPES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>"""

ROOT_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""


def write_docx(filename: str, document_xml: str, header_xml: str | None = None, doc_rels_xml: str | None = None) -> None:
    path = os.path.join(FIXTURES_DIR, filename)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        zf.writestr("_rels/.rels", ROOT_RELS_XML)
        zf.writestr("word/document.xml", document_xml)
        if header_xml is not None:
            zf.writestr("word/header1.xml", header_xml)
        if doc_rels_xml is not None:
            zf.writestr("word/_rels/document.xml.rels", doc_rels_xml)


def create_clean_docx() -> None:
    doc_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Jordan Lee</w:t></w:r></w:p>
    <w:p><w:r><w:t>Austin, TX | jordan.lee@example.com | +1 (512) 555-0182 | </w:t></w:r>
      <w:hyperlink r:id="rIdLink1"><w:r><w:t>linkedin.com/in/jordanlee</w:t></w:r></w:hyperlink>
    </w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Summary</w:t></w:r></w:p>
    <w:p><w:r><w:t>Backend Software Engineer specializing in Python, TypeScript, PostgreSQL, and Kubernetes.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Experience</w:t></w:r></w:p>
    <w:p><w:r><w:t>Senior Backend Engineer - Horizon Data (Jan 2021 - Present)</w:t></w:r></w:p>
    <w:p><w:r><w:t>• Architected RESTful APIs in Python and Node.js serving 85,000+ daily requests.</w:t></w:r></w:p>
    <w:p><w:r><w:t>• Reduced PostgreSQL query latency by 47% and automated CI/CD releases with Docker.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Software Engineer - Summit Labs (May 2018 - Dec 2020)</w:t></w:r></w:p>
    <w:p><w:r><w:t>• Built automated Playwright and Pytest suites cutting regression bugs by 35%.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Skills</w:t></w:r></w:p>
    <w:p><w:r><w:t>Python, TypeScript, JavaScript, React, Node.js, PostgreSQL, Docker, Kubernetes, AWS, CI/CD</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Education</w:t></w:r></w:p>
    <w:p><w:r><w:t>B.S. Computer Science - University of Texas (Aug 2014 - May 2018)</w:t></w:r></w:p>
  </w:body>
</w:document>"""
    doc_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLink1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://linkedin.com/in/jordanlee" TargetMode="External"/>
</Relationships>"""
    write_docx("clean_resume.docx", doc_xml, None, doc_rels)


def create_trapped_table_docx() -> None:
    header_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>alex.trapped@example.com | +1 312 555 0199</w:t></w:r></w:p>
</w:hdr>"""
    doc_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
            xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
  <w:body>
    <w:p><w:r><w:t>Alex Rivera</w:t></w:r></w:p>
    <w:p>
      <mc:AlternateContent>
        <mc:Choice Requires="wps">
          <w:drawing>
            <wps:txbx>
              <w:txbxContent>
                <w:p><w:r><w:t>Floating Sidebar Summary: Product Engineer with React and Docker skills.</w:t></w:r></w:p>
              </w:txbxContent>
            </wps:txbx>
          </w:drawing>
        </mc:Choice>
        <mc:Fallback>
          <w:pict><w:textbox><w:txbxContent>
            <w:p><w:r><w:t>Floating Sidebar Summary: Product Engineer with React and Docker skills.</w:t></w:r></w:p>
          </w:txbxContent></w:textbox></w:pict>
        </mc:Fallback>
      </mc:AlternateContent>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Skills</w:t></w:r></w:p><w:p><w:r><w:t>TypeScript, React, AWS</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Experience</w:t></w:r></w:p><w:p><w:r><w:t>Engineer at Acme Corp (01/2020 - Present). Scaled service by 40%.</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Education</w:t></w:r></w:p><w:p><w:r><w:t>B.S. Computer Engineering (09/2015 - 06/2019)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Built distributed pipelines and reduced errors by 20%.</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>"""
    write_docx("trapped_table_resume.docx", doc_xml, header_xml, None)


def build_pdf(filename: str, content_streams: list[str]) -> None:
    """Writes a minimal valid PDF 1.4 file with the given page content streams."""
    objects: list[bytes] = []
    # 1: Catalog, 2: Pages, 3: Font Helvetica
    page_ids = []
    next_id = 4
    page_entries = []
    for stream_text in content_streams:
        page_id = next_id
        content_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)
        page_entries.append((page_id, content_id, stream_text.encode("latin-1")))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [ {kids_str} ] /Count {len(page_ids)} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    for pid, cid, stream_bytes in page_entries:
        objects.append(
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>\nendobj\n".encode("ascii")
        )
        compressed = zlib.compress(stream_bytes)
        header = f"{cid} 0 obj\n<< /Length {len(compressed)} /Filter /FlateDecode >>\nstream\n".encode("ascii")
        objects.append(header + compressed + b"\nendstream\nendobj\n")

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))

    with open(os.path.join(FIXTURES_DIR, filename), "wb") as f:
        f.write(out)


def pdf_text(x: float, y: float, text: str, size: int = 11) -> str:
    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return f"BT /F1 {size} Tf 1 0 0 1 {x} {y} Tm ({escaped}) Tj ET\n"


def create_clean_pdf() -> None:
    lines = [
        pdf_text(54, 730, "Priya Nair", 16),
        pdf_text(54, 710, "Boston, MA | priya.nair@example.com | +1 (617) 555-0140 | github.com/priyanair", 10),
        pdf_text(54, 682, "EXPERIENCE", 12),
        pdf_text(54, 664, "Principal Full-Stack Engineer - Beacon Health", 11),
        pdf_text(455, 664, "Feb 2021 - Present", 10),
        pdf_text(64, 646, "- Built React and TypeScript clinical dashboards used by 50,000+ clinicians.", 10),
        pdf_text(64, 630, "- Optimized PostgreSQL and GraphQL queries, cutting latency by 38%.", 10),
        pdf_text(54, 600, "SKILLS", 12),
        pdf_text(54, 582, "TypeScript, JavaScript, React, Node.js, GraphQL, PostgreSQL, Docker, AWS, CI/CD", 10),
        pdf_text(54, 552, "EDUCATION", 12),
        pdf_text(54, 534, "M.S. Computer Science - Northeastern University", 11),
        pdf_text(455, 534, "Sep 2016 - May 2018", 10),
    ]
    build_pdf("clean_resume.pdf", ["".join(lines)])


def create_interleaved_2col_pdf() -> None:
    lines = [
        pdf_text(180, 765, "header.only@example.com | +1 212 555 0177", 9),
        pdf_text(54, 720, "SAMIR PATEL", 15),
        pdf_text(54, 680, "Contact Details Left", 10),
        pdf_text(270, 680, "MY JOURNEY", 11),
        pdf_text(54, 660, "Core Toolbox Stack", 10),
        pdf_text(270, 660, "Lead Engineer at Vertex (2021 - Present)", 10),
        pdf_text(54, 640, "JavaScript and React", 10),
        pdf_text(270, 640, "Delivered high-volume REST APIs and reduced errors by 30%.", 10),
        pdf_text(54, 620, "Docker and Kubernetes", 10),
        pdf_text(270, 620, "Senior Developer at Atlas Systems (2018 - 2021)", 10),
        pdf_text(54, 600, "EDUCATION", 10),
        pdf_text(270, 600, "B.S. Informatics, NYU (2014 - 2018)", 10),
    ]
    build_pdf("interleaved_2col_resume.pdf", ["".join(lines)])


def create_scanned_empty_pdf() -> None:
    # A page with no BT...ET text operators (simulates scanned image PDF)
    build_pdf("scanned_empty.pdf", ["q 0.9 0.9 0.9 rg 54 100 500 600 re f Q\n"])


if __name__ == "__main__":
    create_clean_docx()
    create_trapped_table_docx()
    create_clean_pdf()
    create_interleaved_2col_pdf()
    create_scanned_empty_pdf()
    print("Generated fixtures in:", FIXTURES_DIR)
