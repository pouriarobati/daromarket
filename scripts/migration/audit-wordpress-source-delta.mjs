import fs from 'node:fs/promises';
import path from 'node:path';
const snapshot=path.resolve(process.argv[2]||'.local/migration/wordpress-blog/2026-10-11');
const local=(await fs.readFile(path.join(snapshot,'posts.jsonl'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
const remote=new Map();
const base='https://daromarket.com/wp-json/wp/v2/posts?status=publish&per_page=100&_fields=id,modified_gmt,slug,link';
for(let page=1;page<=20;page++){
  const response=await fetch(base+'&page='+page,{headers:{accept:'application/json'},signal:AbortSignal.timeout(25000)});
  if(response.status===400 && page>1)break;
  if(!response.ok)throw Error('WordPress read-only list HTTP '+response.status);
  const posts=await response.json();
  if(!Array.isArray(posts))throw Error('Unexpected WordPress response');
  for(const post of posts){if(remote.has(post.id))throw Error('Duplicate source post '+post.id);remote.set(post.id,post);}
  if(posts.length<100)break;
}
const originals=new Map(local.map(p=>[p.id,p]));
const norm=s=>decodeURIComponent(s).normalize('NFC').toLowerCase();
const added=[...remote.values()].filter(p=>!originals.has(p.id)).map(p=>p.id);
const removed=[...originals.values()].filter(p=>!remote.has(p.id)).map(p=>p.id);
const modified=[...remote.values()].filter(p=>{const original=originals.get(p.id);return original&&(p.modified_gmt!==original.modified_gmt||norm(p.slug)!==norm(original.slug))}).map(p=>p.id);
const report={checkedAt:new Date().toISOString(),readOnly:true,snapshotCount:local.length,liveCount:remote.size,added,removed,modified,passed:!added.length&&!removed.length&&!modified.length};
await fs.writeFile(path.join(snapshot,'source-delta-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=2;
