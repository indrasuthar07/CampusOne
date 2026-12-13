"""Document text extraction and section-aware chunking for citations."""

import re
from dataclasses import dataclass
from io import BytesIO

from pypdf import PdfReader


@dataclass(frozen=True)
class TextChunk:
    ordinal: int
    page: int | None
    section: str | None
    content: str


def extract_text_and_chunks(
    raw_bytes: bytes,
    *,
    mime_type: str,
    max_chars: int = 1100,
) -> list[TextChunk]:
    """Extract readable text and split into citation-friendly chunks."""
    if mime_type == "application/pdf":
        reader = PdfReader(BytesIO(raw_bytes))
        pages: list[tuple[int, str]] = []
        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append((idx, text))
        if not pages:
            raise ValueError("No extractable text found in PDF (scanned PDFs are not supported).")
        return _chunk_paged_text(pages, max_chars=max_chars)

    decoded = raw_bytes.decode("utf-8", errors="replace").strip()
    if not decoded:
        raise ValueError("Uploaded document is empty.")
    return _chunk_markdown_text(decoded, max_chars=max_chars)


def _chunk_markdown_text(text: str, *, max_chars: int) -> list[TextChunk]:
    """Split Markdown/plain text by headings while preserving section context."""
    lines = text.splitlines()
    sections: list[tuple[str | None, list[str]]] = []
    current_section: str | None = None
    buffer: list[str] = []

    for line in lines:
        heading_match = re.match(r"^(#{1,3})\s+(.+?)\s*$", line)
        if heading_match:
            if buffer:
                sections.append((current_section, buffer))
                buffer = []
            current_section = heading_match.group(2).strip()[:500]
            buffer.append(line)
        else:
            buffer.append(line)
    if buffer:
        sections.append((current_section, buffer))

    chunks: list[TextChunk] = []
    ordinal = 0
    for section_title, sec_lines in sections:
        body = "\n".join(sec_lines).strip()
        if not body:
            continue
        for piece in _split_paragraphs(body, max_chars=max_chars):
            chunks.append(
                TextChunk(
                    ordinal=ordinal,
                    page=None,
                    section=section_title,
                    content=piece,
                )
            )
            ordinal += 1
    return chunks


def _chunk_paged_text(pages: list[tuple[int, str]], *, max_chars: int) -> list[TextChunk]:
    chunks: list[TextChunk] = []
    ordinal = 0
    for page_num, text in pages:
        for piece in _split_paragraphs(text, max_chars=max_chars):
            chunks.append(
                TextChunk(
                    ordinal=ordinal,
                    page=page_num,
                    section=f"Page {page_num}",
                    content=piece,
                )
            )
            ordinal += 1
    return chunks


def _split_paragraphs(text: str, *, max_chars: int) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    results: list[str] = []
    current = ""
    for para in paragraphs:
        if len(para) > max_chars:
            if current:
                results.append(current)
                current = ""
            for i in range(0, len(para), max_chars):
                part = para[i : i + max_chars].strip()
                if part:
                    results.append(part)
            continue
        candidate = f"{current}\n\n{para}".strip() if current else para
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                results.append(current)
            current = para
    if current:
        results.append(current)
    return results
