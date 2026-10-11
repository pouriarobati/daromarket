import fs from 'node:fs/promises';
import path from 'node:path';
const snapshot = path.resolve(process.argv[2] || '.local/migration/wordpress-blog/2026-10-11');
const local = (await fs.readFile(path.join(snapshot,'posts.jsonl'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
const source = new Map();
const base = 'https://daromarket.com/wp-json/wp/v2/posts?status=publish&per_page=100&_fields=id,modified_gmt,slug,link';
for(let page=1;page<=20;page++){
 const res=await fetch(base+'&page='+page,{headers:{accept:'application/json'},signal:AbortSignal.timeout(25000)});
 if(res.status===400 && page>1)break;
 if(!res.ok)throw new Error('WordPress read-only inventory HTTP '+res.status+' on page '+page);
 const data=await res.json(); if(!Array.isArray(data))throw new Error('Invalid WordPress response');
 for(const post of data){if(source.has(post.id))throw new Error('Duplicate remote post '+post.id); source.set(post.id,post);}
 if(page===1)console.log('Live published count header:',res.headers.get('x-wp-total'));
 if(data.length<100)break;
}
const original=new Map(local.map(p=>[p.id,p]));
const normalize=x=>decodeURIComponent(x).normalize('NFC').toLowerCase();
const added=[...source.values()].filter(p=>!original.has(p.id)).map(p=>p.id);
const deleted=[...original.values()].filter(p=>!source.has(p.id)).map(p=>p.id);
const modified=[...source.values()].filter(p=>{
 const old=original.get(p.id);
 return old && (p.modified_gmt!==old.modified_gmt || normalize(p.slug)!==normalize(old.slug));
}).map(p=>({id:p.id,snapshotModified:original.get(p.id).modified_gmt,liveModified:p.modified_gmt}));
const report={checkedAt:new Date().toISOString(),snapshotPosts:local.length,livePosts:source.size,added,deleted,modified,readOnly:true,passed:added.length===0&&deleted.length===0&&modified.length===0};
await fs.writeFile(path.join(snapshot,'source-delta-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=2;
