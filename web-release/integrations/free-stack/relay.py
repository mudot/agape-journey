"""Owner-operated outbound inference agent (standard library only).
Never forwards prompts to commercial hosts; no inbound listener, no content logs.
"""
import json,os,sys,time,threading,urllib.request,urllib.error,urllib.parse
SITE=os.getenv("AGAPE_SITE_URL","").rstrip("/")
BRIDGE=os.getenv("AGAPE_BRIDGE_TOKEN","")
SITE_SERVICE=os.getenv("SITES_SERVICE_TOKEN","")
GATEWAY=os.getenv("LOCAL_LITELLM_URL","http://litellm:4000").rstrip("/")
GATEWAY_KEY=os.getenv("LITELLM_MASTER_KEY","")
OLLAMA=os.getenv("LOCAL_OLLAMA_URL","http://ollama:11434").rstrip("/")
MODEL=os.getenv("OLLAMA_MODEL","qwen3:4b")
SEMANTIC=os.getenv("LOCAL_SEMANTIC_URL","http://semantic:8080").rstrip("/")
SEMANTIC_KEY=os.getenv("SPIRITUAL_SERVICE_TOKEN","")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect)
def call(url,body=None,headers=None,timeout=12):
    h=dict(headers or {})
    data=None
    if body is not None:
        data=json.dumps(body,ensure_ascii=False).encode();h["Content-Type"]="application/json"
    req=urllib.request.Request(url,headers=h,data=data)
    with opener.open(req,timeout=timeout) as result:
        return json.loads(result.read(1_500_000))
def check_local_url(url,allowed):
    p=urllib.parse.urlsplit(url)
    if p.scheme!="http" or p.hostname not in allowed or p.username or p.password or p.path not in ("","/") or p.query or p.fragment:
        raise ValueError("Local inference hosts must be loopback or the named Docker service.")
def settings():
    for url,names in [(GATEWAY,{"litellm","localhost","127.0.0.1"}),(OLLAMA,{"ollama","localhost","127.0.0.1"}),(SEMANTIC,{"semantic","localhost","127.0.0.1"})]:
        check_local_url(url,names)
    p=urllib.parse.urlsplit(SITE)
    if p.scheme!="https" or not p.hostname or not p.hostname.endswith(".chatgpt.site") or p.path or p.query or p.fragment or p.username or p.password:
        raise ValueError("Use the HTTPS address of your Ágape Journey Site.")
    if len(BRIDGE)<32 or not SITE_SERVICE or not GATEWAY_KEY:
        raise ValueError("Configure AGAPE_BRIDGE_TOKEN, SITES_SERVICE_TOKEN and LITELLM_MASTER_KEY.")
def site(body):
    return call(SITE+"/api/bridge",body,{"Authorization":"Bearer "+BRIDGE,"OAI-Sites-Authorization":"Bearer "+SITE_SERVICE},20)
def get_features():
    f={"gateway":False,"ollama":False,"neural":False,"pgvector":False,"backend":"none"}
    try:
        models=call(OLLAMA+"/api/tags",timeout=5).get("models",[])
        f["ollama"]=any(m.get("name")==MODEL or m.get("model")==MODEL for m in models)
    except Exception:pass
    try:
        models=call(GATEWAY+"/v1/models",headers={"Authorization":"Bearer "+GATEWAY_KEY},timeout=5).get("data",[])
        f["gateway"]=any(m.get("id")=="journey-private" for m in models)
    except Exception:pass
    try:
        h=call(SEMANTIC+"/health",timeout=4)
        f["neural"]=h.get("indexReady") is True
        f["pgvector"]=f["neural"] and h.get("pgvector") is True
        f["backend"]=h.get("backend") if f["neural"] and h.get("backend") in ("flag","sentence") else "none"
    except Exception:pass
    return f
def json_content(content):
    text=str(content or "").strip()
    if text.startswith("```"):
        text=text.split("\n",1)[-1].rsplit("```",1)[0].strip()
    if "</think>" in text:text=text.split("</think>",1)[1].strip()
    value=json.loads(text)
    if not isinstance(value,dict):raise ValueError("Invalid model result")
    return value
def process(job):
    p=job["payload"]
    if job["stage"]=="plan" and SEMANTIC_KEY:
        try:
            result=call(SEMANTIC+"/retrieve",{"query":p["query"]},{"Authorization":"Bearer "+SEMANTIC_KEY},45)
            anchors=result.get("passages")
            if isinstance(anchors,list) and anchors:
                return {"anchors":anchors[:12],"searchQuery":"","neural":True}
        except Exception:pass # a local model planner still works without the neural sidecar
    prompt=p["prompt"]
    body={"model":"journey-private","messages":[{"role":"system","content":prompt["instructions"]+"\nResponda apenas um objeto JSON com este esquema: "+json.dumps(p["schema"],ensure_ascii=False)+"\n/no_think"},{"role":"user","content":prompt["input"]}],"response_format":{"type":"json_object"},"temperature":0.8,"max_tokens":p["maxTokens"]}
    response=call(GATEWAY+"/v1/chat/completions",body,{"Authorization":"Bearer "+GATEWAY_KEY},320)
    return json_content(response["choices"][0]["message"]["content"])
def beat(stop,features):
    while not stop.wait(24):
        try:site({"action":"heartbeat","features":features})
        except Exception:pass
def main():
    settings()
    if "--check" in sys.argv:
        f=get_features();print(json.dumps(f));print("Site relay:",site({"action":"heartbeat","features":f}).get("status"));return
    print("Ágape relay iniciado. Apenas chamadas locais de inferência; nenhum relato é registrado.",flush=True)
    last=None
    while True:
        try:
            f=get_features()
            marker=tuple(f.items())
            if marker!=last:print("Serviços:",json.dumps(f),flush=True);last=marker
            response=site({"action":"claim","features":f})
            if response.get("status")!="ok":raise RuntimeError("Site bridge unavailable")
            job=response.get("job")
            if not job:time.sleep(12);continue
            stop=threading.Event();thread=threading.Thread(target=beat,args=(stop,f),daemon=True);thread.start()
            try:
                result=process(job);ok=True
            except Exception:
                result=None;ok=False
            try:
                status=site({"action":"finish","id":job["id"],"stage":job["stage"],"lease":job["lease"],"ok":ok,"result":result}).get("status")
                print("Etapa",job["stage"],"concluída" if ok and status=="ok" else "indisponível",flush=True)
            finally:stop.set();thread.join(timeout=0.5)
            time.sleep(1)
        except (KeyboardInterrupt,SystemExit):raise
        except Exception:
            print("Aguardando conexão autenticada com o Site.",flush=True);time.sleep(20)
if __name__=="__main__":main()
