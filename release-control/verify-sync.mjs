import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile, stat, readdir, chmod } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(path.join(root, 'release-control/site-sync.json'), 'utf8'));
const outputArg = process.argv.indexOf('--materialize');
const output = outputArg === -1 ? null : path.resolve(process.argv[outputArg + 1] || '');
if (outputArg !== -1 && !process.argv[outputArg + 1]) throw Error('Specify an empty output directory');
const digest = buf => createHash('sha256').update(buf).digest('hex');
const safe = p => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.includes('\\') && !p.split('/').some(x=>!x || x==='..' || x==='.');
const matches = (buf, item) => buf.length === item.bytes && digest(buf) === item.sha256;
const seen = new Set(), expectedFiles = new Set(), expectedParts = new Set();
if (manifest.schema !== 1 || !Number.isInteger(manifest.siteVersion) || !/^[0-9a-f]{40}$/.test(manifest.siteCommit) || !/^https:\/\/[a-zA-Z0-9.-]+\.chatgpt\.site$/.test(manifest.origin)) throw Error('Invalid published source metadata');
if (output) {
  if (output===root || output.startsWith(path.join(root,'web-release')+path.sep) || output===path.join(root,'web-release')) throw Error('Use a separate output directory');
  await mkdir(output, {recursive:true});
  if ((await readdir(output)).length) throw Error('Materialization requires an empty directory');
}
let direct=0, packed=0, external=0;
for (const item of manifest.files) {
  if (!safe(item.path) || seen.has(item.path) || !/^[0-9a-f]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.bytes) || item.bytes<0 || !['100644','100755'].includes(item.mode)) throw Error('Invalid manifest entry');
  seen.add(item.path); let buf;
  if (item.storage==='file') {
    expectedFiles.add(item.path);
    const local=path.join(root,'web-release',item.path);
    buf=await readFile(local);
    if (((await stat(local)).mode & 0o111)!== (item.mode==='100755'?0o111:0)) throw Error('Executable mode mismatch: '+item.path);
    direct++;
  } else if (item.storage==='packed') {
    if (!Array.isArray(item.parts)||!item.parts.length) throw Error('Missing packed parts: '+item.path);
    const parts=[];
    for (const p of item.parts) {
      if (!safe(p)||!p.startsWith('release-control/payloads/')||expectedParts.has(p)) throw Error('Unsafe packed part');
      expectedParts.add(p);const bytes=await readFile(path.join(root,p),'utf8');
      if(!/^[A-Za-z0-9+/=]+$/.test(bytes)) throw Error('Invalid packed part '+p);
      parts.push(bytes);
    }
    buf=gunzipSync(Buffer.from(parts.join(''),'base64'),{maxOutputLength:item.bytes+1});packed++;
  } else if (item.storage==='public-asset') {
    external++;
    const u=new URL(item.url);
    if (!item.path.startsWith('public/')||u.origin!==manifest.origin||decodeURIComponent(u.pathname)!=='/'+item.path.slice(7)||u.search||u.hash||u.username||u.password) throw Error('Invalid external asset URL: '+item.path);
    if(output){
      const r=await fetch(item.url,{redirect:'error',signal:AbortSignal.timeout(180000)});
      if(!r.ok)throw Error('Unavailable public asset '+item.path+': '+r.status);
      buf=Buffer.from(await r.arrayBuffer());
    }
  } else throw Error('Unrecognized storage: '+item.path);
  if(buf&&!matches(buf,item)) throw Error('Source hash/size mismatch: '+item.path);
  if(output&&buf){
    const target=path.join(output,item.path);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,buf);await chmod(target,item.mode==='100755'?0o755:0o644);
  }
}
async function list(dir, prefix='') {
  const names=await readdir(dir,{withFileTypes:true});const result=[];
  for(const n of names){const rel=prefix+n.name;if(n.isDirectory())result.push(...await list(path.join(dir,n.name),rel+'/'));else if(n.isFile())result.push(rel);else throw Error('Unexpected filesystem entry: '+rel);}
  return result;
}
for (const f of await list(path.join(root,'web-release'))) if (!expectedFiles.has(f)) throw Error('Unmanifested web source: '+f);
for(const f of await list(path.join(root,'release-control/payloads')))if(!expectedParts.has('release-control/payloads/'+f))throw Error('Unmanifested packed asset: '+f);
console.log('Site v'+manifest.siteVersion+' | '+manifest.siteCommit);
console.log(direct+' direct files and '+packed+' packed files verified; '+external+' public assets '+(output?'downloaded and verified':'pinned (not downloaded during routine CI)')+'.');
console.log('Private hosting configuration excluded: '+manifest.excluded.length+' file(s).');
if(output)console.log('Materialized source in '+output+' (configure your own authorized local hosting environment; no production DB or credentials included).');
