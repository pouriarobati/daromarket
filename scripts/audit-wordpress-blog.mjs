import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root=path.resolve(process.argv[2] || '.local/migration/wordpress-blog/2026-10-11');
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=async name=>(await fs.readFile(path.join(root,name),'utf8')).trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
const manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
const issues=[];
const check=(ok,type,detail)=>{if(!ok)issues.push({type,detail});};
for(const file of manifest.files){
  const bytes=await fs.readFile(path.join(root,file.name));
  check(sha(bytes)===file.sha256,'checksum',file.name);
  check(bytes.toString('utf8').trim().split(/\r?\n/).length===file.rows,'row_count',file.name);
}
const [posts,seo,urls,assets,errors,categories,tags,users]=await Promise.all(['posts','seo','media-urls','media-index','media-errors','categories','tags','users'].map(x=>read(x+'.jsonl')));
const unique=(rows,key)=>new Set(rows.map(key));
check(unique(posts,p=>p.id).size===posts.length,'duplicate_post_id','posts');
check(unique(posts,p=>decodeURIComponent(p.slug)).size===posts.length,'duplicate_post_slug','posts');
const postIds=unique(posts,p=>p.id);
const seoIds=unique(seo,s=>s.id);
for(const id of postIds)check(seoIds.has(id),'missing_post_seo',id);
for(const s of seo)check(postIds.has(s.id),'orphan_seo',s.id);
const mediaUrls=unique(urls,x=>x.url);
const covered=unique([...assets,...errors],x=>x.url);
for(const u of mediaUrls)check(covered.has(u),'media_unaccounted',u);
for(const e of errors)issues.push({type:'media_failed',detail:e.url});
for(const a of assets) {
  if(!a.file && !a.path && !a.localPath && !a.sha256) continue;
  const file=a.path||a.localPath||a.file;
  if(file){const abs=path.resolve(root,file);try{const data=await fs.readFile(abs);if(a.sha256)check(sha(data)===a.sha256,'media_checksum',a.url);}catch{issues.push({type:'media_file_missing',detail:a.url});}}
}
let live={checked:false};
try {
 const res=await fetch('https://daromarket.com/wp-json/wp/v2/posts?per_page=1',{signal:AbortSignal.timeout(18000)});
 live={checked:true,status:res.status,publishedTotal:Number(res.headers.get('x-wp-total'))};
 check(res.ok,'live_wp_http',res.status);
 if(res.ok)check(live.publishedTotal===posts.length,'live_published_count_difference',{snapshot:posts.length,live:live.publishedTotal});
}catch(e){issues.push({type:'live_wp_unreachable',detail:e.message});}
const report={snapshotAt:manifest.capturedAt,verifiedAt:new Date().toISOString(),counts:{posts:posts.length,seo:seo.length,categories:categories.length,tags:tags.length,users:users.length,mediaUrls:urls.length,downloadedAssets:assets.length,failedAssets:errors.length},live,issues,readyForCutover:issues.length===0};
const output=path.join(root,'reconciliation-report.json');
await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,counts:report.counts,live,issueCount:issues.length,issues:issues.slice(0,20),readyForCutover:report.readyForCutover},null,2));
process.exitCode=issues.length?2:0;
