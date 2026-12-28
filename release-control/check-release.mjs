import { execFileSync } from 'node:child_process';
const [base, head] = process.argv.slice(2);
if (base && head && !/^0+$/.test(base)) {
  const changed=execFileSync('git',['diff','--name-only',base,head],{encoding:'utf8'}).trim().split('\n');
  const mirrorChange=changed.some(f=>f.startsWith('web-release/')||f.startsWith('release-control/payloads/'));
  if(mirrorChange && !changed.includes('release-control/site-sync.json')) throw Error('Site mirror changed without updating the published commit/version manifest.');
}
execFileSync(process.execPath,['release-control/verify-sync.mjs'],{stdio:'inherit'});
