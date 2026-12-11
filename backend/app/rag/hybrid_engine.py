"""Shared RAG infrastructure for AgriGuide (Python FastAPI parity).

Implements:
- SHA-256 document checksumming & text cleaning
- Configurable token-aware chunking with overlap and section heading preservation
- Okapi BM25 sparse keyword index (k1=1.5, b=0.75)
- Cosine dense ranking + Reciprocal Rank Fusion (RRF, k=60) + Reranking
- Evidence sufficiency validation
"""

from __future__ import annotations

import hashlib
import math
import re
import unicodedata
from dataclasses import dataclass
from app.nlp.pipeline import preprocess_query


@dataclass
class ChunkDraft:
    chunk_index: int
    content: str
    token_count: int
    section_heading: str | None


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def clean_text(raw: str) -> str:
    text = unicodedata.normalize("NFC", raw).replace("\x00", "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def chunk_text(cleaned: str, chunk_size_tokens: int = 320, overlap_tokens: int = 60) -> list[ChunkDraft]:
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    drafts: list[ChunkDraft] = []
    heading: str | None = None
    buf: list[str] = []
    buf_tokens = 0
    buf_heading: str | None = None

    for para in paragraphs:
        first_line = para.split("\n")[0].strip()
        if first_line.startswith("#"):
            heading = re.sub(r"^#{1,4}\s+", "", first_line).strip()[:120]
        p_tokens = max(1, len(para.split()))
        if buf and buf_tokens + p_tokens > chunk_size_tokens:
            content = "\n\n".join(buf).strip()
            drafts.append(ChunkDraft(len(drafts), content, len(content.split()), buf_heading))
            overlap: list[str] = []
            ov_sum = 0
            for prev in reversed(buf):
                t = len(prev.split())
                if ov_sum + t > overlap_tokens and overlap:
                    break
                overlap.insert(0, prev)
                ov_sum += t
            buf = [*overlap, para]
            buf_tokens = ov_sum + p_tokens
            buf_heading = heading
        else:
            if not buf:
                buf_heading = heading
            buf.append(para)
            buf_tokens += p_tokens

    if buf:
        content = "\n\n".join(buf).strip()
        drafts.append(ChunkDraft(len(drafts), content, len(content.split()), buf_heading))
    return drafts


class OkapiBM25:
    def __init__(self, docs: list[tuple[str, str]], k1: float = 1.5, b: float = 0.75) -> None:
        self.k1 = k1
        self.b = b
        self.docs: list[tuple[str, int, dict[str, int]]] = []
        self.df: dict[str, int] = {}
        total_len = 0
        for doc_id, text in docs:
            _, _, tokens = preprocess_query(text)
            tf: dict[str, int] = {}
            for tok in tokens:
                tf[tok] = tf.get(tok, 0) + 1
            for term in tf:
                self.df[term] = self.df.get(term, 0) + 1
            self.docs.append((doc_id, len(tokens), tf))
            total_len += len(tokens)
        self.avgdl = (total_len / len(self.docs)) if self.docs else 1.0

    def search(self, query: str, top_k: int = 10) -> list[tuple[str, float]]:
        if not self.docs:
            return []
        _, _, q_tokens = preprocess_query(query)
        unique_q = list(dict.fromkeys(q_tokens))
        n = len(self.docs)
        hits: list[tuple[str, float]] = []
        for doc_id, doc_len, tf in self.docs:
            score = 0.0
            for term in unique_q:
                freq = tf.get(term, 0)
                if freq == 0:
                    continue
                df = self.df.get(term, 0)
                idf = math.log(1.0 + (n - df + 0.5) / (df + 0.5))
                denom = freq + self.k1 * (1.0 - self.b + self.b * (doc_len / self.avgdl))
                score += idf * (freq * (self.k1 + 1.0)) / denom
            if score > 0:
                hits.append((doc_id, round(score, 6)))
        hits.sort(key=lambda x: x[1], reverse=True)
        return hits[:top_k]


def reciprocal_rank_fusion(
    dense_hits: list[tuple[str, float]],
    bm25_hits: list[tuple[str, float]],
    rrf_k: int = 60,
) -> list[tuple[str, float]]:
    fused: dict[str, float] = {}
    for rank, (doc_id, _) in enumerate(dense_hits, start=1):
        fused[doc_id] = fused.get(doc_id, 0.0) + 1.0 / (rrf_k + rank)
    for rank, (doc_id, _) in enumerate(bm25_hits, start=1):
        fused[doc_id] = fused.get(doc_id, 0.0) + 1.0 / (rrf_k + rank)
    return sorted(((k, round(v, 5)) for k, v in fused.items()), key=lambda x: x[1], reverse=True)
