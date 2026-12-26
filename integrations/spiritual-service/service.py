"""Optional private semantic service. Only Bible passages are persisted in pgvector."""
import hmac
import json
import os
from pathlib import Path
from functools import lru_cache

import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Ágape Journey Semantic Service", docs_url=None, redoc_url=None, openapi_url=None)
TOKEN = os.environ.get("SPIRITUAL_SERVICE_TOKEN", "")
DATABASE_URL = os.environ.get("SEMANTIC_DATABASE_URL")
MODEL = os.environ.get("EMBEDDING_MODEL", "BAAI/bge-m3")
BACKEND = os.environ.get("EMBEDDING_BACKEND", "flag")
CORPUS = Path(os.environ.get("BIBLE_CORPUS", "../../lib/spiritual/bible-arc1911.json"))

def authorize(authorization):
    if not TOKEN or not hmac.compare_digest(authorization or "", "Bearer " + TOKEN):
        raise HTTPException(401, "Unauthorized")

@lru_cache(maxsize=1)
def encoder():
    if BACKEND == "flag":
        from FlagEmbedding import BGEM3FlagModel
        model = BGEM3FlagModel(MODEL, use_fp16=False)
        return lambda texts: model.encode(texts, batch_size=8, max_length=2048)["dense_vecs"]
    from sentence_transformers import SentenceTransformer
    model = SentenceTransformer(MODEL)
    return lambda texts: model.encode(texts, normalize_embeddings=True, batch_size=8)

def vectorize(texts):
    array = np.asarray(encoder()(texts), dtype=np.float32)
    return array / np.maximum(np.linalg.norm(array, axis=1, keepdims=True), 1e-12)

def passages():
    data = json.loads(CORPUS.read_text(encoding="utf8"))
    out = []
    for chapter, verses in data.items():
        nums = sorted(map(int, verses))
        for i in range(0, len(nums), 8):
            block = nums[i:i+12]
            if any(v != block[0]+j for j, v in enumerate(block)):
                continue
            out.append({"chapter": chapter, "start": block[0], "end": block[-1],
                        "text": " ".join(f"{v} {verses[str(v)]}" for v in block)})
    return out

@lru_cache(maxsize=1)
def index():
    rows = passages()
    vectors = vectorize([row["text"] for row in rows])
    if DATABASE_URL:
        import psycopg
        from pgvector.psycopg import register_vector
        with psycopg.connect(DATABASE_URL) as conn:
            conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
            register_vector(conn)
            conn.execute(f"""CREATE TABLE IF NOT EXISTS public.bible_passages
                (chapter text, start_verse int, end_verse int, embedding vector({vectors.shape[1]}),
                PRIMARY KEY(chapter,start_verse,end_verse))""")
            for row, vec in zip(rows, vectors):
                conn.execute("""INSERT INTO public.bible_passages VALUES (%s,%s,%s,%s)
                  ON CONFLICT(chapter,start_verse,end_verse) DO UPDATE SET embedding=excluded.embedding""",
                  (row["chapter"], row["start"], row["end"], vec))
    return rows, vectors

class Retrieval(BaseModel):
    query: str = Field(min_length=1, max_length=4000)

class Similarity(BaseModel):
    candidate: str = Field(min_length=1, max_length=18000)
    history: list[str] = Field(max_length=20)

@app.post("/retrieve")
def retrieve(payload: Retrieval, authorization: str | None = Header(default=None)):
    authorize(authorization)
    rows, vectors = index()
    q = vectorize([payload.query])[0]
    if DATABASE_URL:
        import psycopg
        from pgvector.psycopg import register_vector
        with psycopg.connect(DATABASE_URL) as conn:
            register_vector(conn)
            ranked = conn.execute("""SELECT chapter,start_verse,end_verse FROM public.bible_passages
                ORDER BY embedding <=> %s LIMIT 12""", (q,)).fetchall()
        return {"passages":[{"chapter":r[0],"start":r[1],"end":r[2]} for r in ranked]}
    top = np.argsort(vectors @ q)[::-1][:12]
    return {"passages":[{k:rows[i][k] for k in ("chapter","start","end")} for i in top]}

@app.post("/similarity")
def similarity(payload: Similarity, authorization: str | None = Header(default=None)):
    authorize(authorization)
    if not payload.history:
        return {"score":0.0}
    if any(len(text)>18000 for text in payload.history):
        raise HTTPException(400,"History too long")
    vectors=vectorize([payload.candidate,*payload.history])
    return {"score":float(np.max(vectors[1:] @ vectors[0]))}

@app.get("/health")
def health():
    return {"status":"ok"}
