import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const config = JSON.parse(readFileSync('release-control/allowlist.json','utf8'));
const allowed = new Set(config.allowed_paths.map(p => 'web-release/' + p));
const [base, head] = process.argv.slice(2);
const violations = [];
if (base && head && !/^0+$/.test(base)) {
  const changes = execFileSync('git',['diff','--name-status','--no-renames',base,head],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
  for (const change of changes) {
    const [status, file] = change.split('\t');
    if (file?.startsWith('web-release/') && (!allowed.has(file) || (status !== 'M' && !(status === 'A' && process.env.GITHUB_EVENT_NAME === 'push')))) violations.push('Only modifications of existing allowlisted web files: '+change);
    if (process.env.GITHUB_EVENT_NAME === 'pull_request' && !allowed.has(file)) violations.push('Automatic release may not mix infrastructure, database, CI, docs or Android changes: '+file);
    if (allowed.has(file) && status === 'M') {
      const patch=execFileSync('git',['diff','--unified=0',base,head,'--',file],{encoding:'utf8'}).split('\n').filter(l=>l.startsWith('+')&&!l.startsWith('+++')).join('\n');
      if (/\b(?:DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM|ALTER\s+TABLE)\b|(?:localStorage|sessionStorage)\s*\.\s*clear\s*\(|indexedDB\s*\.\s*deleteDatabase\s*\(/i.test(patch)) violations.push('Potential data destruction: '+file);
      if (/AIza[0-9A-Za-z_-]{35}|github_pat_[A-Za-z0-9_]{50,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-lf-[A-Za-z0-9_-]{15,}|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/.test(patch)) violations.push('Possible embedded credential: '+file);
    }
  }
}
for (const file of allowed) {
  if (!existsSync(file)) { violations.push('Missing '+file); continue; }
  if (path.extname(file)==='.js') {
    try { execFileSync(process.execPath,['--check',file],{stdio:'pipe'}); }
    catch { violations.push('Invalid JavaScript: '+file); }
  }
}
if (violations.length) { console.error(violations.join('\n')); process.exit(1); }
console.log('Release safety gate passed: '+allowed.size+' tracked presentation files; storage and server changes require separate review.');
