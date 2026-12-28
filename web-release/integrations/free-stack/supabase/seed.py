"""Populate the independent, public-scripture-only pgvector index.
Run after applying schema.sql in a confirmed Supabase Free project.
Uses an owner-configured server secret; no user data or paid model calls.
"""
import base64,json,os,struct,urllib.request,urllib.parse
from pathlib import Path
root=Path(__file__).resolve().parents[3]
data=json.loads((root/"lib/spiritual/semantic-index.json").read_text())
url=os.environ["SUPABASE_URL"].rstrip("/")
key=os.environ["SUPABASE_SERVER_KEY"]
p=urllib.parse.urlsplit(url)
if p.scheme!="https" or not p.hostname or not p.hostname.endswith(".supabase.co") or p.path or p.query or p.fragment or p.username or p.password:raise SystemExit("Use only the verified Supabase project HTTPS URL.")
if not key:raise SystemExit("Server key required.")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect)
dims=data["dims"];raw=base64.b64decode(data["passageMatrix"]);rows=[]
headers={"Content-Type":"application/json","apikey":key,"Prefer":"resolution=merge-duplicates,return=minimal"}
if key.startswith("eyJ"):headers["Authorization"]="Bearer "+key
for i,(ci,start,end) in enumerate(data["anchors"]):
    vals=struct.unpack(f"{dims}b",raw[i*dims:(i+1)*dims])
    rows.append({"id":i,"chapter":data["chapters"][ci],"start_verse":start,"end_verse":end,"embedding":[round(v/127,6) for v in vals]})
for i in range(0,len(rows),100):
    req=urllib.request.Request(url+"/rest/v1/agape_scripture_vectors_v1?on_conflict=id",data=json.dumps(rows[i:i+100]).encode(),headers=headers,method="POST")
    with opener.open(req,timeout=30) as response:
        if response.status not in (200,201,204):raise RuntimeError("Seed failed")
    print(f"{min(i+100,len(rows))}/{len(rows)} passagens públicas indexadas")
