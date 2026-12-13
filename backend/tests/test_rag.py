from pathlib import Path
from unittest.mock import patch
from uuid import UUID, uuid4

from app.rag.chat import RetrievedChunk, _LLMChatOutput, _LLMNextStep, answer_student_question
from app.rag.chunker import extract_text_and_chunks
from app.schemas.contracts import Category, ChatInput


def test_markdown_chunker_preserves_sections():
    sample = (
        b"# Main Policy\n\nIntro paragraph.\n\n"
        b"## Fee Deferral\n\nStudents get 14 days.\n\n"
        b"## Hardship Grant\n\nUp to $500 per semester."
    )
    chunks = extract_text_and_chunks(sample, mime_type="text/markdown")
    assert len(chunks) >= 3
    assert chunks[0].section == "Main Policy"
    assert chunks[1].section == "Fee Deferral"
    assert chunks[2].section == "Hardship Grant"


def test_chat_strips_ungrounded_citations_and_falls_back(monkeypatch):
    class _FakeCursor:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, *args, **kwargs):
            return None

        def fetchall(self):
            return []

    class _FakeConn:
        def cursor(self):
            return _FakeCursor()

        def commit(self):
            return None

    fake_chunk = RetrievedChunk(
        ref="C1",
        chunk_id=uuid4(),
        document_id=uuid4(),
        version_id=uuid4(),
        version_number=1,
        title="Hostel Policy",
        category="finance",
        page=None,
        section="Fee Deferral",
        content="Students can apply for a 14-day extension.",
        rrf_score=0.03,
    )
    fake_llm = _LLMChatOutput(
        outcome="answered",
        answer="You can get a deferral.",
        cited_refs=["C999"],  # Hallucinated ref not in retrieved chunks
        next_steps=[_LLMNextStep(text="Apply now", citation_refs=["C999"])],
        recommended_service_ids=[str(UUID(int=1))],
        topic_label="Hostel Fee Deferral",
        primary_category=Category.FINANCE,
        needs_human_support=True,
    )

    with (
        patch("app.rag.chat.hybrid_retrieve", return_value=[fake_chunk]),
        patch("app.rag.chat._load_services_and_reps", return_value=[]),
        patch("app.rag.chat.generate_structured", return_value=fake_llm),
    ):
        resp = answer_student_question(_FakeConn(), ChatInput(question="Hostel fee help?"))

    assert resp.chat.outcome == "insufficient_evidence"
    assert resp.chat.citations == []
    assert resp.chat.next_steps == []


def test_sample_documents_exist_and_chunk_cleanly():
    docs = list(Path(__file__).resolve().parents[2].glob("data/sample_documents/*.md"))
    assert len(docs) == 6
    for doc in docs:
        chunks = extract_text_and_chunks(doc.read_bytes(), mime_type="text/markdown")
        assert len(chunks) >= 2
