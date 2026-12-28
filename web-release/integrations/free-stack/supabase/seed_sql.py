"""Produce bounded SQL insert batches for the owner-connected DB tool.
No network, API keys, or private data. Int8 vectors are adequate for cosine
ranking (positive scalar normalization does not affect cosine distance).
"""
import argparse,base64,json,struct
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument("--offset",type=int,default=0)
p.add_argument("--limit",type=int,default=400)
p.add_argument("--count",action="store_true")
a=p.parse_args()
root=Path(__file__).resolve().parents[3]
d=json.loads((root/"lib/spiritual/semantic-index.json").read_text())
if a.count: print(len(d["anchors"]));raise SystemExit()
if not 0<=a.offset<len(d["anchors"]) or not 1<=a.limit<=1000:raise SystemExit("Invalid bounds")
raw=base64.b64decode(d["passageMatrix"]);dim=d["dims"]
values=[]
for i,(ci,lo,hi) in enumerate(d["anchors"][a.offset:a.offset+a.limit],a.offset):
    chapter=d["chapters"][ci].replace("'","''")
    v=struct.unpack(f"{dim}b",raw[i*dim:(i+1)*dim])
    values.append(f"({i},'{chapter}',{lo},{hi},'[{','.join(map(str,v))}]'::extensions.vector)")
print("INSERT INTO public.agape_scripture_vectors_v1(id,chapter,start_verse,end_verse,embedding) VALUES\n"+",\n".join(values)+"\nON CONFLICT(id) DO UPDATE SET chapter=EXCLUDED.chapter,start_verse=EXCLUDED.start_verse,end_verse=EXCLUDED.end_verse,embedding=EXCLUDED.embedding;")
