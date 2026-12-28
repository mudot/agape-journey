"""Offline LSA (TF-IDF + truncated SVD), fitted only on licensed BLIVRE.
The compact quantized term projection and passage matrix run in TypeScript on
the Worker. This is a corpus-specific latent semantic index, not BGE-M3 or a
replacement for pretrained contextual encoders.
"""
from pathlib import Path
import base64,json
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
ROOT=Path(__file__).resolve().parents[1]
bible=json.loads((ROOT/"lib/spiritual/bible-blivre.json").read_text())
chapters=list(bible)
stop="a ao aos as o os um uma uns umas de do da dos das e em na no nas nos para por pelo pela pelos pelas com que se sua seu suas seus lhe lhes esse essa esses essas este esta estes estas aquele aquela aqueles aquelas ele ela eles elas eu tu voce voces me te mim meu minha meus minhas nosso nossa nossos nossas vos vosso vossa vossos vossas isso isto aquilo qual quais quem cujo cuja cujos cujas onde quando como pois assim tambem muito muitos muita muitas mais".split()
anchors=[];texts=[]
for ci,(chapter,verses) in enumerate(bible.items()):
    nums=sorted(map(int,verses))
    for i in range(0,len(nums),6):
        n=nums[i:i+10]
        if not n:continue
        # Never form a passage across a missing verse.
        end=n[0]
        for v in n[1:]:
            if v!=end+1:break
            end=v
        anchors.append([ci,n[0],end])
        texts.append(" ".join(verses[str(j)] for j in range(n[0],end+1)))
        if i+10>=len(nums):break
vectorizer=TfidfVectorizer(strip_accents="unicode",lowercase=True,token_pattern=r"(?u)\b[a-z]{2,}\b",stop_words=stop,max_features=8500,min_df=2,sublinear_tf=True,norm="l2")
matrix=vectorizer.fit_transform(texts)
svd=TruncatedSVD(n_components=96,n_iter=7,random_state=42)
docs=normalize(svd.fit_transform(matrix))
terms=svd.components_.T
scale=np.maximum(np.max(np.abs(terms),axis=1)/127,1e-12)
quant_terms=np.clip(np.rint(terms/scale[:,None]),-127,127).astype(np.int8)
quant_docs=np.clip(np.rint(docs*127),-127,127).astype(np.int8)
enc=lambda a:base64.b64encode(a.tobytes()).decode("ascii")
target={"version":1,"method":"LSA-96","edition":"BLIVRE","dims":96,"chapters":chapters,"anchors":anchors,"terms":vectorizer.get_feature_names_out().tolist(),"idf":np.round(vectorizer.idf_,5).tolist(),"scale":np.round(scale,9).tolist(),"termMatrix":enc(quant_terms),"passageMatrix":enc(quant_docs)}
out=ROOT/"lib/spiritual/semantic-index.json"
out.write_text(json.dumps(target,ensure_ascii=False,separators=(",",":"))+"\n")
print(f"{len(texts)} passages, {len(target['terms'])} terms, 96 dimensions, {out.stat().st_size} bytes")
