import fs from 'node:fs/promises';
import path from 'node:path';

const origin='http://127.0.0.1:3100';
const allowed=new Set(['127.0.0.1','localhost','[::1]']);
const posts=(await fs.readFile('.local/migration/wordpress-blog/2026-10-11/posts.jsonl','utf8'))
  .trim().split(/\r?\n/).map(JSON.parse);
const sampled=new Map([posts[0],...Array.from({length:25},(_,i)=>posts[Math.floor(i*(posts.length-1)/24)])].map(p=>[p.id,p]));
const visited=new Set(),failures=[];
let articleOk=0,mediaOk=0,inlineCount=0;
for(const post of sampled.values()){
  const endpoint=origin+'/api/v1/storefront/content/articles/'+encodeURIComponent(decodeURIComponent(post.slug));
  const article=await fetch(endpoint,{signal:AbortSignal.timeout(12000)});
  if(!article.ok){failures.push({article:post.id,status:article.status});continue;}
  const body=await article.json();
  articleOk++;
  const html=body.legacyHtml??'';
  const srcs=[...html.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(x=>x[1]);
  inlineCount+=srcs.length;
  const urls=[
    ...srcs,
    ...(body.article?.featuredImage?.derivatives??[]).map(x=>x.url),
    ...(body.ogImage?.derivatives??[]).map(x=>x.url),
  ];
  for(const raw of urls){
    const uri=new URL(raw,origin);
    if(!allowed.has(uri.hostname)||!uri.pathname.startsWith('/api/v1/media/')){
      failures.push({article:post.id,url:uri.origin+uri.pathname,problem:'non-local image URL'});
      continue;
    }
    if(visited.has(uri.href))continue;
    visited.add(uri.href);
    try{
      const response=await fetch(uri,{signal:AbortSignal.timeout(12000)});
      const type=response.headers.get('content-type')??'';
      const bytes=(await response.arrayBuffer()).byteLength;
      if(response.ok&&type.startsWith('image/')&&bytes>0)mediaOk++;
      else failures.push({article:post.id,url:uri.pathname,status:response.status,contentType:type,bytes});
    }catch(e){failures.push({article:post.id,url:uri.pathname,error:e.message});}
  }
}
const report={environment:'loopback only',at:new Date().toISOString(),articlesSampled:sampled.size,
 articleOk,inlineImageTags:inlineCount,uniqueMediaUrls:visited.size,mediaOk,failures,
 passed:failures.length===0&&articleOk===sampled.size};
await fs.writeFile(path.resolve('.local/migration/wordpress-blog/2026-10-11/media-http-smoke.json'),
 JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,failures:failures.slice(0,20)},null,2));
if(!report.passed)process.exitCode=2;
