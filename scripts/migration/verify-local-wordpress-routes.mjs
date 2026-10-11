import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const snapshot=path.resolve('.local/migration/wordpress-blog/2026-10-11');
const base=process.argv.find(a=>a.startsWith('--base='))?.slice(7) || 'http://127.0.0.1:3202';
const all=process.argv.includes('--all');
const origin=new URL(base);
if(origin.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(origin.hostname))
  throw new Error('Safety: this HTTP audit must target only a local renderer');
const posts=(await fs.readFile(path.join(snapshot,'posts.jsonl'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
const selected=all?posts:[posts[0],posts[8],posts[50],posts[100],posts[200],posts.at(-1)];
const results=[];
let cursor=0;
async function check(post){
 const slug=encodeURIComponent(decodeURIComponent(post.slug));
 const pair=[];
 for(const [kind,pathname] of [['article','/blog/'+slug+'/'],['legacy','/'+slug+'/']]){
  try{
   const response=await fetch(base+pathname,{redirect:'manual',signal:AbortSignal.timeout(20000)});
   const html=await response.text();
   const canonical=html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/)?.[1] ?? null;
   const title=html.match(/<title>([^<]*)<\/title>/)?.[1]??null;
   const location=response.headers.get('location');
   const schema=html.includes('application/ld+json');
   const safeIndex=html.includes('noindex');
   const result={id:post.id,kind,status:response.status,location,canonical,title,schema,noindex:safeIndex};
   if(kind==='article'){
    assert.equal(response.status,200,'Article did not render');
    assert.ok(canonical?.includes('/blog/'),'Missing blog canonical');
    assert.ok(title,'Missing SEO title');
    assert.ok(schema,'Missing JSON-LD');
    assert.ok(safeIndex,'Local article must be noindex');
   }else{
    assert.equal(response.status,308,'Legacy URL did not return permanent redirect');
    assert.ok(location?.startsWith('/blog/'),'Missing redirect target');
   }
   pair.push(result);
  }catch(error){pair.push({id:post.id,kind,failed:true,error:String(error)});}
 }
 return pair;
}
async function worker(){
 while(cursor<selected.length){
  const current=cursor++;
  const pair=await check(selected[current]);
  results.push(...pair);
  if(all && (current+1)%50===0)console.log('Checked '+(current+1)+'/'+selected.length);
 }
}
await Promise.all(Array.from({length:all?5:2},worker));
const failed=results.filter(r=>r.failed);
const report={checkedAt:new Date().toISOString(),base,all,articles:selected.length,checks:results.length,passed:results.length===selected.length*2 && failed.length===0,failures:failed,successes:results.length-failed.length};
await fs.writeFile(path.join(snapshot,all?'all-article-http-audit.json':'sample-article-http-audit.json'),JSON.stringify({...report,results},null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=2;
