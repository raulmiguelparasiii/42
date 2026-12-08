// Exercise the real compressed Atlas, its wrapper, and the discussion API.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { commentsAPI } from '../comments-api.mjs';

const raw=new DatabaseSync(':memory:');
raw.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
raw.exec("UPDATE settings SET value='1' WHERE key='enabled'");
class Query {
 constructor(sql,args=[]){this.sql=sql;this.args=args}
 bind(...args){return new Query(this.sql,args)}
 async first(){return raw.prepare(this.sql).get(...this.args)||null}
 async all(){return {results:raw.prepare(this.sql).all(...this.args)}}
 async run(){return raw.prepare(this.sql).run(...this.args)}
}
const db={prepare:sql=>new Query(sql),async batch(queries){raw.exec('BEGIN');try{const out=[];for(const q of queries){out.push(q.sql.includes('RETURNING')?await q.all():await q.run())}raw.exec('COMMIT');return out}catch(e){raw.exec('ROLLBACK');throw e}}};
const env={COMMENTS_DB:db,COMMENTS_RATE_SECRET:'test-only'};
const dist=resolve('dist'),mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.b64':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json','.jpg':'image/jpeg','.pdf':'application/pdf','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const origin='http://127.0.0.1:'+server.address().port,url=new URL(req.url,origin);
  if(url.pathname.startsWith('/api/comments/')){
   const chunks=[];for await(const c of req)chunks.push(c);
   const headers=new Headers(req.headers);headers.set('CF-Connecting-IP','192.0.2.1');
   const request=new Request(url,{method:req.method,headers,body:req.method==='GET'||req.method==='HEAD'?undefined:Buffer.concat(chunks)});
   const r=await commentsAPI(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  let path=resolve(dist,'.'+decodeURIComponent(url.pathname));
  if(path!==dist&&!path.startsWith(dist+sep)){res.writeHead(403).end();return}
  if(statSync(path).isDirectory())path=resolve(path,'index.html');
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});createReadStream(path).pipe(res)
 }catch(e){res.writeHead(404).end(String(e))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const visible=async locator=>locator.waitFor({state:'visible',timeout:20000});
const hidden=async locator=>locator.waitFor({state:'hidden',timeout:10000});
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'}:{viewport:{width:1280,height:900},serviceWorkers:'block'});
  const page=await context.newPage();let apiCalls=0;const errors=[];
  page.on('request',r=>{if(r.url().includes('/api/comments/'))apiCalls++});
  page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.goto(base+'/atlas/');
   const frame=page.frameLocator('#appFrame'),plot=frame.locator('#plotPanel'),referent=frame.locator('#rotateModeBtn'),semantics=frame.locator('#stoneSemanticsTab'),comments=frame.locator('#stoneCommentsTab'),panel=frame.locator('#stoneCommentsPanel');
   await visible(comments);await visible(plot);
   assert.equal(await frame.locator('.mode-toggle button').count(),4);
   assert.equal(apiCalls,0,'No API work while Plot is active');
   await referent.click();await visible(frame.locator('.stone-ref-selector'));
   await semantics.click();await visible(frame.locator('#stoneSemanticsPanel'));await hidden(plot);
   const nativePanel=frame.locator('#ui>.panel.section'),reset=frame.locator('#resetBtn');
   await visible(reset);
   const initialHeight=await nativePanel.evaluate(el=>el.getBoundingClientRect().height);
   await comments.click();await visible(panel);await hidden(frame.locator('#stoneSemanticsPanel'));
   if(mobile){
    await page.waitForTimeout(350);const large=await nativePanel.evaluate(el=>el.getBoundingClientRect().height);
    assert.ok(large>initialHeight+100,'Mobile comments panel expands');await hidden(reset);
    await comments.click();await page.waitForTimeout(350);
    assert.ok(Math.abs(await nativePanel.evaluate(el=>el.getBoundingClientRect().height)-initialHeight)<5,'Second click restores compact panel');await visible(reset);
    await comments.click();await page.waitForTimeout(350);
    assert.ok(await nativePanel.evaluate(el=>el.getBoundingClientRect().height)>initialHeight+100);await hidden(reset);
   }else{assert.equal(await comments.getAttribute('aria-expanded'),'false');assert.equal(await nativePanel.evaluate(el=>el.ownerDocument.body.classList.contains('stone-comments-expanded')),false);await visible(reset)}
   await panel.getByRole('button',{name:'Proceed',exact:true}).click();
   const input=panel.locator('.sc-input'),tag=panel.locator('.sc-tag-input');
   await visible(input);
   assert.ok(await panel.locator('.sc-compose-line').evaluate(el=>el.getBoundingClientRect().top>el.parentElement.querySelector('.sc-message-field').getBoundingClientRect().bottom),'Tags are below message field');
   const send=panel.getByRole('button',{name:'Send',exact:true});
   if(mobile){await visible(send);assert.equal(await send.isDisabled(),true);const inside=await panel.locator('.sc-message-field').evaluate(el=>{const a=el.querySelector('textarea').getBoundingClientRect(),b=el.querySelector('.sc-send').getBoundingClientRect();return b.right<=a.right&&b.bottom<=a.bottom&&b.left>a.left&&b.width>=44});assert.equal(inside,true)}else await hidden(send);
   await panel.locator('.sc-identity [data-act="rename"]').click();
   await panel.locator('.sc-nickname-input').fill(mobile?'Mobile':'Desktop');
   await panel.locator('.sc-nickname-input').press('Enter');
   await tag.fill('Maturity');await tag.press('Enter');assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),0);
   await tag.fill('Maturity,');await visible(panel.locator('.sc-draft-tags .sc-tag').filter({hasText:'Maturity'}));
   await tag.fill('abcdefghijkl,');assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),1);assert.match(await panel.locator('.sc-status').innerText(),/11 characters/);
   await tag.fill('🙂🙂,');assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),1);
   await tag.fill('👍🏽,');assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),2);
   await tag.fill('abcdefghijk,');assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),3);
   await panel.locator('[data-act="coordinate"]').click();
   assert.equal(await panel.locator('.sc-draft-tags .sc-tag').count(),4);
   const phrase=(mobile?'Mobile':'Desktop')+' test argument';
   await input.fill(phrase);await input.press(mobile?'Enter':'Shift+Enter');await input.pressSequentially('Second line');
   assert.equal(await input.inputValue(),phrase+'\nSecond line');
   await input.fill(phrase+'\n'+Array.from({length:14},(_,i)=>'Additional line '+i).join('\n'));
   if(mobile){assert.equal(await panel.locator('article.sc-message').filter({hasText:phrase}).count(),0);assert.equal(await send.isEnabled(),true);await send.tap()}else await input.press('Enter');
   const original=panel.locator('article.sc-message').filter({hasText:phrase}).first();
   await visible(original);assert.equal(await input.inputValue(),'');
   assert.equal(await original.locator('[data-act="tree"]').count(),0);
   assert.equal(await original.locator('.sc-id').innerText().then(t=>t.length),9);
   assert.ok(await original.evaluate(el=>parseFloat(getComputedStyle(el).borderLeftWidth)>=2));
   const readMore=original.locator('[data-act="long"]');await visible(readMore);await readMore.click();assert.equal(await readMore.getAttribute('aria-expanded'),'true');await readMore.click();assert.equal(await readMore.getAttribute('aria-expanded'),'false');
   await original.locator('.sc-body').click({position:{x:12,y:8}});await visible(panel.locator('.sc-pending'));
   await tag.fill('Maturity,');await input.fill(phrase+' reply');if(mobile)await send.tap();else await input.press('Enter');
   const response=panel.locator('article.sc-message').filter({hasText:phrase+' reply'}).first();await visible(response);
   await visible(original.locator('[data-act="tree"]'));assert.equal(await response.locator('[data-act="tree"]').count(),0);
   await response.locator('[data-act="preview"]').click();
   await visible(response.locator('.sc-reply-full'));
   await response.locator('[data-act="preview"]').click();await visible(panel.locator('.sc-highlight'));
   await panel.locator('[data-act="back"]').click();
   await original.locator('[data-act="tree"]').click();await visible(panel.locator('.sc-heading'));
   assert.equal(await panel.locator('article.sc-message').count(),2);
   await panel.locator('[data-act="back"]').click();
   await original.locator('[data-act="author"]').click();
   assert.equal(await panel.locator('article.sc-message').count(),2);
   await panel.locator('[data-act="back"]').click();
   await original.locator('[data-act="tag"]').filter({hasText:'Maturity'}).last().click();
   await visible(panel.locator('.sc-distribution button').first());
   await panel.locator('.sc-distribution button').first().click();await visible(panel.locator('.sc-pattern-note'));
   assert.match(await panel.locator('.sc-pattern-note').innerText(),/Recurring anonymous ID/);
   await panel.locator('[data-act="back"]').click();await panel.locator('[data-act="back"]').click();
   await original.locator('[data-act="edit"]').click();
   const part=panel.locator('.sc-edit-part').first();await part.evaluate(el=>{el.focus();el.setSelectionRange(0,4)});
   await panel.locator('[data-act="strike"]').first().click();
   await panel.locator('.sc-edit-add').fill('Correction retained.');
   await panel.locator('[data-act="save-edit"]').click();
   await visible(original.locator('del'));assert.equal(await original.locator('del').innerText(),phrase.slice(0,4));
   assert.match(await original.innerText(),/Edited \(1\)/);
   assert.equal(await original.locator('[data-act="delete"]').count(),0);
   raw.exec('DELETE FROM limits');
   page.once('dialog',d=>d.accept());
   await response.locator('[data-act="delete"]').click();
   await hidden(response);
   assert.equal(await original.locator('[data-act="delete"]').count(),0);
   await context.setOffline(true);
   await visible(panel.locator('.sc-legal'));
   assert.match(await panel.locator('.sc-legal').innerText(),/internet connection/);
   await hidden(panel.locator('.sc-live'));
   await context.setOffline(false);
   await visible(input);
   await input.fill('Unfinished draft');
   await frame.locator('#plotModeBtn').click();await visible(plot);await hidden(panel);
   if(mobile){await page.waitForTimeout(350);assert.ok(Math.abs(await nativePanel.evaluate(el=>el.getBoundingClientRect().height)-initialHeight)<5);await visible(reset)}
   const n=apiCalls;await page.waitForTimeout(350);assert.equal(apiCalls,n);
   await comments.click();await visible(input);assert.equal(await input.inputValue(),'Unfinished draft');
   assert.equal(await panel.locator('.sc-identity .sc-name').innerText(),mobile?'Mobile':'Desktop');
   const overflow=await panel.evaluate(el=>el.scrollWidth>el.clientWidth+2);
   assert.equal(overflow,false,'Comments panel must not overflow horizontally');
   if(mobile){
    raw.exec("UPDATE settings SET value='0' WHERE key='enabled'");
    await frame.locator('#plotModeBtn').click();await comments.click();
    await visible(panel.locator('.sc-legal'));
    assert.match(await panel.locator('.sc-legal').innerText(),/legal liabilities/);
    assert.equal(await panel.locator('.sc-proceed').isDisabled(),true);
    await hidden(panel.locator('.sc-live'));
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM comments WHERE withdrawn=0').get().n,2);
   }
   console.log((mobile?'Mobile':'Desktop')+' actual Atlas browser checks passed.');
  }catch(e){console.error('Browser errors:',errors);throw e}finally{await context.close()}
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
