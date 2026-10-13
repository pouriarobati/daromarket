import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const snapshot=path.resolve('.local/migration/wordpress-blog/2026-10-11');
const base=process.argv.find(x=>x.startsWith('--base='))?.slice(7)||'http://127.0.0.1:3202';
const all=process.argv.includes('--all');
const origin=new URL(base);
if(origin.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(origin.hostname))
 throw Error('Safety: HTTP audit must target a loopback renderer');
const posts=(await fs.readFile(path.join(snapshot,'posts.jsonl'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
const selected=all?posts:[posts[0],posts[8],posts[50],posts[100],posts[200],posts.at(-1)];
const results=[];let cursor=0;
async function worker(){
 while(cursor<selected.length){
  const post=selected[cursor++];
  const slug=encodeURIComponent(decodeURIComponent(post.slug));
  for(const [kind,path] of [['article','/blog/'+slug+'/'],['legacy','/'+slug+'/']]){
   try{
    const response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(20000)});
    const html=await response.text();
    const canonical=html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/)?.[1];
    const title=html.match(/<title>([^<]*)<\/title>/)?.[1];
    if(kind==='article'){
     assert.equal(response.status,200);
     assert.ok(canonical?.includes('/blog/'));
     assert.ok(title);
     assert.ok(html.includes('application/ld+json'));
     assert.ok(html.includes('noindex'));
    }else{
     assert.equal(response.status,308);
     assert.ok(response.headers.get('location')?.startsWith('/blog/'));
    }
    results.push({id:post.id,kind,status:response.status,ok:true});
   }catch(e){results.push({id:post.id,kind,ok:false,error:String(e)});}
  }
 }
}
await Promise.all(Array.from({length:all?5:2},worker));
const failures=results.filter(x=>!x.ok);
const report={checkedAt:new Date().toISOString(),base,all,posts:selected.length,checks:results.length,passed:failures.length===0,failures};
await fs.writeFile(path.join(snapshot,all?'all-article-http-audit.json':'sample-article-http-audit.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,failures:failures.slice(0,15)},null,2));
if(!report.passed)process.exitCode=2;
