#!/usr/bin/env python3
"""Export the exact committed Site source, never working-tree data or local secrets."""
import argparse, base64, gzip, hashlib, json, pathlib, re, subprocess, urllib.parse
p=argparse.ArgumentParser()
p.add_argument('checkout', type=pathlib.Path)
p.add_argument('output', type=pathlib.Path)
p.add_argument('--version', required=True, type=int)
p.add_argument('--commit', required=True)
p.add_argument('--url', required=True)
a=p.parse_args()
checkout=a.checkout.resolve(); out=a.output.resolve()
if not re.fullmatch(r'https://[a-zA-Z0-9.-]+\.chatgpt\.site', a.url): raise SystemExit('Expected public Sites origin')
def git(*args): return subprocess.check_output(['git','-C',str(checkout),*args])
commit=git('rev-parse',a.commit).decode().strip()
if commit != a.commit or not re.fullmatch(r'[0-9a-f]{40}',commit): raise SystemExit('Use full verified published SHA')
if (out/'web-release').exists() or (out/'release-control/payloads').exists(): raise SystemExit('Use a new staging directory')
out.mkdir(parents=True,exist_ok=True)
secret=re.compile(rb'AIza[0-9A-Za-z_-]{35}|github_pat_[A-Za-z0-9_]{50,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-(?:proj-|lf-|svcacct-)?[A-Za-z0-9_-]{35,}|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{30,}')
private=re.compile(r'(^|/)(?:\.env(?!\.example$)[^/]*|\.dev\.vars[^/]*|\.wrangler|node_modules|\.sites-runtime|\.git|\.codex|\.agents)(?:/|$)|\.(?:pem|p12|pfx|jks|keystore|sqlite3?|db|log|dump)$',re.I)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def write(path,data,mode=0o644):
    dest=out/path;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data);dest.chmod(mode)
records=[]; excluded=[]
binary={'.png','.jpg','.jpeg','.webp','.mp3','.wav','.wasm','.bin','.onnx','.gz','.data','.ico','.woff2'}
for item in git('ls-tree','-r','-z',commit).split(b'\0'):
    if not item: continue
    desc, name=item.split(b'\t',1);mode, typ, obj=desc.decode().split(); name=name.decode()
    path=pathlib.PurePosixPath(name)
    if typ!='blob' or mode not in ('100644','100755') or path.is_absolute() or '..' in path.parts: raise SystemExit('Unsafe tree entry: '+name)
    if name.startswith('.openai/'):
        excluded.append({'path':name,'reason':'Private managed Site deployment configuration; recreate locally if authorized.'});continue
    if private.search(name): raise SystemExit('Sensitive or generated tracked file: '+name)
    raw=git('cat-file','blob',obj)
    rec={'path':name,'sha256':sha(raw),'bytes':len(raw),'mode':mode}
    # Public model weights, music, images, third-party WASM, and translation data are already
    # served by the published app. Pin their exact bytes without duplicating heavy binaries.
    is_public_asset=name.startswith('public/') and (path.suffix.lower() in binary or (name.startswith('public/bible/') and path.suffix=='.json') or (name.startswith('public/voice/ort/') and len(raw)>150000))
    if is_public_asset:
        rec.update(storage='public-asset',url=a.url+'/'+urllib.parse.quote(name.removeprefix('public/'),safe='/'))
    else:
        if secret.search(raw): raise SystemExit('Possible embedded credential: '+name)
        try: raw.decode('utf-8'); is_text=b'\x00' not in raw
        except UnicodeDecodeError: is_text=False
        if is_text and len(raw)<=150000:
            rec['storage']='file';write('web-release/'+name,raw,int(mode,8)&0o777)
        else:
            # Store exact recoverable bytes, chunked to remain within connector/file limits.
            encoded=base64.b64encode(gzip.compress(raw,compresslevel=9,mtime=0))
            parts=[]
            for n,i in enumerate(range(0,len(encoded),80000)):
                rel=f'release-control/payloads/{rec["sha256"][:24]}-{n:03}.b64'
                write(rel,encoded[i:i+80000]);parts.append(rel)
            rec.update(storage='packed',parts=parts)
    records.append(rec)
manifest={'schema':1,'siteVersion':a.version,'siteCommit':commit,'origin':a.url,'source':'Verified managed Site published commit; GitHub mirror, not a production deployment target.','files':records,'excluded':excluded}
write('release-control/site-sync.json',(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode())
print('Version',a.version,commit,'file counts:',{s:sum(r['storage']==s for r in records) for s in ('file','packed','public-asset')},'excluded',len(excluded))
