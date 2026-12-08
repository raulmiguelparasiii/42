import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { commentsAPI } from '../comments-api.mjs';

const raw=new DatabaseSync(':memory:');
raw.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
class Query {
 constructor(sql,args=[]){this.sql=sql;this.args=args}
 bind(...args){return new Query(this.sql,args)}
 async first(){return raw.prepare(this.sql).get(...this.args)||null}
 async all(){return {results:raw.prepare(this.sql).all(...this.args)}}
 async run(){return raw.prepare(this.sql).run(...this.args)}
}
const db={prepare:sql=>new Query(sql),async batch(queries){raw.exec('BEGIN');try{const res=[];for(const q of queries){if(q.sql.includes('RETURNING'))res.push(await q.all());else res.push(await q.run())}raw.exec('COMMIT');return res}catch(e){raw.exec('ROLLBACK');throw e}}};
const env={COMMENTS_DB:db,COMMENTS_RATE_SECRET:'test-secret-only'};
const origin='https://structureofjudgement.com';
const A='a'.repeat(64),B='b'.repeat(64),C='c'.repeat(64),D='d'.repeat(64),E='e'.repeat(64);
async function call(path,{token=A,data,expected=200,accepted=true,environment=env}={}){
 const headers={'X-Discourse-Accepted':accepted?'1':'0','CF-Connecting-IP':'192.0.2.1'};
 if(data!==undefined){headers.Origin=origin;headers['Content-Type']='application/json';headers.Authorization='Bearer '+token}
 const r=await commentsAPI(new Request(origin+'/api/comments'+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data)}),environment);
 const j=await r.json();assert.equal(r.status,expected,JSON.stringify(j));assert.match(r.headers.get('Cache-Control'),/no-store/);return j;
}
assert.deepEqual(await call('/status',{environment:{}}),{enabled:false,configured:false});
assert.deepEqual(await call('/status'),{enabled:false,configured:true});
await call('/history',{expected:503});
raw.exec("UPDATE settings SET value='1' WHERE key='enabled'");
assert.deepEqual(await call('/status'),{enabled:true,configured:true});
await call('/history',{expected:403,accepted:false});
const post=(token,body,tags=['Maturity'],parent=null,nickname='Anonymous',nonce=crypto.randomUUID())=>call('/post',{token,data:{body,tags,parent,nickname,nonce},expected:201});
await call('/post',{token:A,data:{body:Array(101).fill('line').join('\n'),tags:[],nonce:crypto.randomUUID()},expected:400});
await call('/post',{token:A,data:{body:'x'.repeat(10001),tags:[],nonce:crypto.randomUUID()},expected:400});
for(const tag of ['abcdefghijkl','🙂🙂','word🙂','(-9, 9, 9)'])await call('/post',{token:A,data:{body:'Invalid tag',tags:[tag],nonce:crypto.randomUUID()},expected:400});
const allowedTags=['Maturity','maturity','(0, 1, 0)','abcdefghijk','👍🏽','👨‍👩‍👧‍👦','🇨🇦','1️⃣','(0.125, -0.25, 0.625)','e\u0301'.repeat(11)];
const a=await post(A,'First original argument',allowedTags);
assert.deepEqual((await call('/message?id='+a.id)).message.tags.map(t=>t.tag),allowedTags);
const b=await post(B,'Distinct text with evidence and considerations about practical constraint',['Maturity'],a.id,'Same name');
const c=await post(A,'A second argument by the first author',['Maturity'],b.id,'Another nickname');
const d=await post(C,'Distinct text with evidence and considerations about practical constraint',['Maturity'],null,'Same name');
const e=await post(D,'Practical constraint considerations about evidence with distinct text',['Maturity']);
const f=await post(E,'Independent objection',['Maturity']);
const rows=(await call('/history')).messages;
assert.equal(rows.length,6);
assert.equal(rows[0].author,rows[2].author);
assert.notEqual(rows[1].author,rows[3].author);
assert.equal(rows[0].replies,1);
assert.equal(rows[1].reply_preview,'First original argument');
assert.equal(rows[2].depth,2);
assert.equal((await call('/history?mode=author&value='+rows[0].author)).messages.length,2);
assert.equal((await call('/history?mode=tree&value='+a.id)).messages.length,3);
assert.equal((await call('/history?mode=tag&value=maturity')).messages.length,1);
const tags=(await call('/tags?q=maturity')).tags;
assert.deepEqual(tags.map(t=>[t.tag,t.count]),[['Maturity',6],['maturity',1]]);
const groups=await call('/distribution?tag=Maturity');
assert.equal(groups.total,6);
assert.deepEqual(groups.groups.map(g=>g.count).sort((x,y)=>x-y),[1,2,3]);
const g=groups.groups.find(x=>x.count===3);
const p=await call('/pattern?tag=Maturity&cluster='+g.cluster);
assert.equal(p.authors,3);assert.equal(p.exact,1);assert.equal(p.word,1);
assert.equal((await call('/history?mode=cluster&value=Maturity&cluster='+g.cluster)).messages.length,3);
await call('/edit',{token:B,data:{id:a.id,revision:0,strikes:[[0,0,5]],addition:'Correction'},expected:403});
await call('/edit',{token:A,data:{id:a.id,revision:0,strikes:[],addition:Array(101).fill('line').join('\n')},expected:400});
await call('/edit',{token:A,data:{id:a.id,revision:0,strikes:[[0,0,5]],addition:'Correction'}});
const edited=(await call('/message?id='+a.id)).message;
assert.equal(edited.body,'First original argument');assert.equal(edited.revision,1);assert.equal(edited.edits[0].addition,'Correction');assert.deepEqual(edited.edits[0].strikes,[[0,0,5]]);
await call('/edit',{token:A,data:{id:a.id,revision:0,strikes:[[0,0,5]],addition:'Stale'},expected:409});
assert.equal((await call('/poll?after='+a.id+'&mode=tag&value=Maturity')).count,5);
// A replied-to post and any earlier post remain locked even after a withdrawal.
await call('/delete',{token:B,data:{id:a.id},expected:403});
await call('/delete',{token:A,data:{id:a.id},expected:409});
raw.exec('DELETE FROM limits');
await call('/delete',{token:A,data:{id:c.id}});
await call('/message?id='+c.id,{expected:404});
await call('/delete',{token:B,data:{id:b.id},expected:409});
await call('/post',{token:E,data:{body:'Cannot reply to withdrawn comment',tags:[],parent:c.id,nonce:crypto.randomUUID()},expected:400});
assert.equal((await call('/poll?watch='+c.id+'&since=0')).deleted[0],c.id);
assert.equal((await call('/message?id='+b.id)).message.replies,0);
assert.equal((await call('/distribution?tag=Maturity')).total,5);
assert.equal(raw.prepare('SELECT body,nickname,tags FROM comments WHERE id=?').get(c.id).body,'');
const G='1'.repeat(64),H='2'.repeat(64);
const first=await post(G,'A separate statement',['Bridge']);
const other=await post(H,'The second text connects separate author groups',['Bridge']);
const bridge=await post(G,'The second text connects separate author groups',['Bridge']);
assert.equal((await call('/distribution?tag=Bridge')).groups.length,1);
assert.equal((await call('/message?id='+first.id)).message.can_delete,0);
assert.equal((await call('/message?id='+bridge.id)).message.can_delete,1);
await call('/delete',{token:G,data:{id:bridge.id}});
await call('/delete',{token:G,data:{id:first.id},expected:409});
const split=await call('/distribution?tag=Bridge');
assert.equal(split.total,2);
assert.deepEqual(split.groups.map(g=>g.count),[1,1]);
assert.deepEqual(split.groups.map(g=>g.cluster).sort((x,y)=>x-y),[first.id,other.id]);
assert.equal((await call('/history?mode=tag&value=Bridge')).messages.length,2);
raw.exec("UPDATE settings SET value='0' WHERE key='enabled'");
await call('/message?id='+a.id,{expected:503});
assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM comments WHERE withdrawn=0').get().n,7);
console.log('Comments schema/API checks passed.');
