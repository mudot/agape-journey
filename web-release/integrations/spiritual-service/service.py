"""Private semantic retrieval with Sentence Transformers or FlagEmbedding/BGE-M3.
Only licensed public Bible content is indexed; queries & candidate reflections are ephemeral.
"""
import hashlib,hmac,json,os
from pathlib import Path
from functools import lru_cache
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app=FastAPI(title="Ágape Journey Semantic Service",docs_url=None,redoc_url=None,openapi_url=None)
TOKEN=os.environ.get("SPIRITUAL_SERVICE_TOKEN","")
DATABASE_URL=os.environ.get("SEMANTIC_DATABASE_URL")
MODEL=os.environ.get("EMBEDDING_MODEL","BAAI/bge-m3")
BACKEND=os.environ.get("EMBEDDING_BACKEND","flag")
DIM=int(os.environ.get("EMBEDDING_DIM","1024"))
BATCH=max(1,min(16,int(os.environ.get("EMBEDDING_BATCH_SIZE","8"))))
CORPUS=Path(os.environ.get("BIBLE_CORPUS","../../lib/spiritual/bible-blivre.json"))

def authorize(authorization):
    if not TOKEN or not hmac.compare_digest(authorization or "", "Bearer "+TOKEN):
        raise HTTPException(401,"Unauthorized")

@lru_cache(maxsize=1)
def encoder():
    if BACKEND=="flag":
        from FlagEmbedding import BGEM3FlagModel
        m=BGEM3FlagModel(MODEL,use_fp16=False)
        return lambda texts:m.encode(texts,batch_size=BATCH,max_length=512)["dense_vecs"]
    if BACKEND=="sentence":
        from sentence_transformers import SentenceTransformer
        m=SentenceTransformer(MODEL)
        return lambda texts:m.encode(texts,normalize_embeddings=True,batch_size=BATCH)
    raise RuntimeError("Unknown embedding backend")

def vectorize(texts):
    a=np.asarray(encoder()(texts),dtype=np.float32)
    if a.ndim!=2 or a.shape[1]!=DIM:raise ValueError("Embedding dimension mismatch")
    return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-12)

@lru_cache(maxsize=1)
def passages():
    out=[]
    for chapter,verses in json.loads(CORPUS.read_text(encoding="utf8")).items():
        nums=sorted(map(int,verses))
        for i in range(0,len(nums),8):
            block=nums[i:i+12]
            if not block or any(v!=block[0]+j for j,v in enumerate(block)):continue
            out.append({"chapter":chapter,"start":block[0],"end":block[-1],
                "text":" ".join(verses[str(v)] for v in block)})
    return out

@lru_cache(maxsize=1)
def key():
    return hashlib.sha256(CORPUS.read_bytes()+f"{BACKEND}:{MODEL}:{DIM}:window-v2".encode()).hexdigest()

def connection():
    import psycopg
    from pgvector.psycopg import register_vector
    conn=psycopg.connect(DATABASE_URL,connect_timeout=10)
    conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
    register_vector(conn)
    return conn

@lru_cache(maxsize=1)
def index():
    rows=passages()
    if DATABASE_URL:
        if DIM<1 or DIM>2000:raise ValueError("Invalid pgvector embedding dimension")
        with connection() as conn:
            conn.execute(f"""CREATE TABLE IF NOT EXISTS public.bible_passages_v2
              (index_key text NOT NULL,chapter text NOT NULL,start_verse int NOT NULL,end_verse int NOT NULL,
               embedding vector({DIM}) NOT NULL,PRIMARY KEY(index_key,chapter,start_verse,end_verse))""")
            count=conn.execute("SELECT count(*) FROM public.bible_passages_v2 WHERE index_key=%s",(key(),)).fetchone()[0]
            if count!=len(rows):
                conn.execute("DELETE FROM public.bible_passages_v2 WHERE index_key=%s",(key(),))
                for i in range(0,len(rows),64):
                    chunk=rows[i:i+64]
                    vectors=vectorize([r["text"] for r in chunk])
                    with conn.cursor() as cur:
                        cur.executemany("""INSERT INTO public.bible_passages_v2 VALUES (%s,%s,%s,%s,%s)
                            ON CONFLICT(index_key,chapter,start_verse,end_verse) DO UPDATE SET embedding=excluded.embedding""",
                            [(key(),r["chapter"],r["start"],r["end"],vec) for r,vec in zip(chunk,vectors)])
            conn.execute("CREATE INDEX IF NOT EXISTS bible_passages_v2_cosine ON public.bible_passages_v2 USING hnsw(embedding vector_cosine_ops)")
            conn.commit()
        return rows,None
    return rows,np.concatenate([vectorize([r["text"] for r in rows[i:i+64]]) for i in range(0,len(rows),64)])

class Retrieval(BaseModel):
    query:str=Field(min_length=1,max_length=4000)
class Similarity(BaseModel):
    candidate:str=Field(min_length=1,max_length=18000)
    history:list[str]=Field(max_length=20)

@app.post("/retrieve")
def retrieve(payload:Retrieval,authorization:str|None=Header(default=None)):
    authorize(authorization);rows,vectors=index()
    q=vectorize([payload.query])[0]
    if DATABASE_URL:
        with connection() as conn:
            ranked=conn.execute("""SELECT chapter,start_verse,end_verse FROM public.bible_passages_v2
             WHERE index_key=%s ORDER BY embedding <=> %s LIMIT 24""",(key(),q)).fetchall()
        candidates=[{"chapter":c,"start":s,"end":e} for c,s,e in ranked]
    else:
        top=np.argsort(vectors@q)[::-1][:24]
        candidates=[{k:rows[i][k] for k in ("chapter","start","end")} for i in top]
    out=[]
    for a in candidates:
        if not any(a["chapter"]==b["chapter"] and a["start"]<=b["end"] and a["end"]>=b["start"] for b in out):
            out.append(a)
        if len(out)>=12:break
    return {"passages":out}

@app.post("/similarity")
def similarity(payload:Similarity,authorization:str|None=Header(default=None)):
    authorize(authorization)
    if not payload.history:return {"score":0.0}
    if any(len(t)>18000 for t in payload.history):raise HTTPException(400,"History too long")
    v=vectorize([payload.candidate,*payload.history]);return {"score":float(np.max(v[1:]@v[0]))}

@app.get("/health")
def health():
    return {"status":"ok","indexReady":index.cache_info().currsize>0,"backend":BACKEND,"pgvector":bool(DATABASE_URL) and index.cache_info().currsize>0,"edition":"BLIVRE"}

if __name__=="__main__":
    if not TOKEN: raise RuntimeError("SPIRITUAL_SERVICE_TOKEN is required")
    index()  # prewarm before serving; first user never pays model cold-start/indexing.
    import uvicorn
    uvicorn.run(app,host="0.0.0.0",port=8080,access_log=False)
