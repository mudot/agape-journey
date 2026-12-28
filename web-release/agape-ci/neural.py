"""Cloud-runner verification of the two actual BGE-M3 Python encoders.
Only synthetic text and short licensed BLIVRE verses, not app accounts or data.
"""
import gc
import json
import os
import numpy as np
import torch

torch.set_num_threads(2)
model_id = "BAAI/bge-m3"
texts = [
    "Oração e paz na ansiedade diante de um problema.",
    "Não estejais ansiosos por coisa alguma; mas em tudo, por meio de orações e súplicas com ações de gratidão, sejam os vossos pedidos conhecidos por Deus; e a paz de Deus, que excede todo entendimento, guardará os vossos corações e as vossas mentes em Cristo Jesus.",
    "No princípio criou Deus os céus e a terra. E a terra estava desordenada e vazia.",
    "Quero perdoar e buscar paz sem aceitar injustiça.",
    "A ninguém pagueis o mal com o mal; buscai fazer o que é certo diante de todos. No que for possível de vossa parte, tende paz com todos.",
]
def check(name, vectors):
    v = np.asarray(vectors, dtype=np.float32)
    assert v.shape == (len(texts), 1024), (name, v.shape)
    assert np.isfinite(v).all()
    norm = np.linalg.norm(v, axis=1, keepdims=True)
    assert np.all(norm > 0)
    v = v / norm
    a, b = float(v[0] @ v[1]), float(v[0] @ v[2])
    c, d = float(v[3] @ v[4]), float(v[3] @ v[2])
    assert a > b and c > d, (name, a, b, c, d)
    result = {"encoder": name, "dimensions": 1024, "ranking": "passed", "pairs": 2}
    print(json.dumps(result), flush=True)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(f"- {name}: 1.024 dimensões, dois rankings semânticos corretos.\n")

from sentence_transformers import SentenceTransformer
sentence = SentenceTransformer(model_id, device="cpu", trust_remote_code=False)
sentence.max_seq_length = 256
check("Sentence Transformers / BGE-M3", sentence.encode(texts, batch_size=2, normalize_embeddings=True, show_progress_bar=False))
del sentence
gc.collect()

from FlagEmbedding import BGEM3FlagModel
flag = BGEM3FlagModel(model_id, use_fp16=False, devices=["cpu"])
check("FlagEmbedding / BGE-M3", flag.encode(texts, batch_size=2, max_length=256, return_dense=True, return_sparse=False, return_colbert_vecs=False)["dense_vecs"])
del flag
