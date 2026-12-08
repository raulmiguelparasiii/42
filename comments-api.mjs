// Same-origin anonymous discussion API. No application-level IP logs.
// D1 is authoritative; the status switch is checked on every request.
const MAX_BODY=10000, MAX_LINES=100, PAGE=40;
const withinTextLimit=s=>s.length<=MAX_BODY&&(s.match(/\r\n?|\n/g)||[]).length<MAX_LINES;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(message,status=400)=>json({error:message},status);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const authorFor=async token=>(await hash('atlas-comments:'+token)).slice(0,24);
const validID=s=>typeof s==='string'&&/^[a-f0-9]{24}$/.test(s);
const num=s=>/^\d{1,15}$/.test(String(s??''))?Number(s):0;
const TAG_LIMIT_MESSAGE='Use up to 11 characters or one emoji per tag.';
const tagSegments=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const validTag=t=>{
 if(typeof t!=='string'||!t||t.length>100||/[\p{Cc}\p{Zl}\p{Zp}]/u.test(t))return false;
 // Coordinate tags preserve the Atlas's three rounded coordinates.
 if(/^\(-?\d(?:\.\d{1,3})?, -?\d(?:\.\d{1,3})?, -?\d(?:\.\d{1,3})?\)$/.test(t))return t.slice(1,-1).split(', ').map(Number).reduce((sum,n)=>sum+Math.abs(n),0)<=1.027;
 const units=tagSegments?Array.from(tagSegments.segment(t),x=>x.segment):Array.from(t);
 const emoji=units.some(x=>/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\p{Emoji_Modifier}]/u.test(x));
 return emoji?units.length===1:units.length<=11;
};
const cleanTag=s=>typeof s==='string'?s.trim():'';
const safeParse=(s,fallback)=>{try{return JSON.parse(s)}catch{return fallback}};
const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const words=s=>[...new Set(normalized(s).match(/[\p{L}\p{N}]+/gu)||[])].filter(w=>w.length>=3&&!['the','and','that','this','with','for','from','are','was','were','has','have','not','but','you','your','they','their','can','could','would','should'].includes(w)).sort();
const fingerprints=async s=>{const w=words(s);return [await hash(normalized(s)),w.length>=6?await hash(w.join(' ')):'']};
const auth=async req=>{const token=(req.headers.get('Authorization')||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];return token?authorFor(token):null};
const list=async (db,sql,params=[])=> (await db.prepare(sql).bind(...params).all()).results||[];
const one=async (db,sql,params=[])=>db.prepare(sql).bind(...params).first();
const select='SELECT c.id,c.author,c.nickname,c.body,c.created_at,c.parent_id,c.path,c.depth,c.tags,c.revision,c.updated_at,(SELECT COUNT(*) FROM comments r WHERE r.parent_id=c.id AND r.withdrawn=0) AS replies,(NOT EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=c.id) AND NOT EXISTS(SELECT 1 FROM comments a WHERE a.author=c.author AND a.id>c.id)) AS can_delete,p.author AS reply_author,p.nickname AS reply_nickname,p.created_at AS reply_date,substr(p.body,1,180) AS reply_preview FROM comments c LEFT JOIN comments p ON p.id=c.parent_id';
async function hydrate(db,rows){
 if(!rows.length)return [];
 const ids=rows.map(r=>r.id), marks=ids.map(()=>'?').join(',');
 const ed=await list(db,'SELECT * FROM edits WHERE comment_id IN ('+marks+') ORDER BY revision',ids);
 const by=new Map();for(const e of ed){if(!by.has(e.comment_id))by.set(e.comment_id,[]);by.get(e.comment_id).push({revision:e.revision,created_at:e.created_at,strikes:safeParse(e.strikes,[]),addition:e.addition})}
 const counts=new Map();
 for(const t of await list(db,'SELECT DISTINCT ct.tag,tc.count FROM comment_tags ct JOIN tag_counts tc ON tc.tag=ct.tag WHERE ct.comment_id IN ('+marks+')',ids))counts.set(t.tag,t.count);
 return rows.map(r=>({...r,tags:safeParse(r.tags,[]).map(tag=>({tag,count:counts.get(tag)||0})),edits:by.get(r.id)||[]}));
}
async function readBody(req){
 const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
 let size=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>48000){await reader.cancel();throw Error('Submission too large')}parts.push(value)}
 const bytes=new Uint8Array(size);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length}return JSON.parse(new TextDecoder().decode(bytes));
}
async function limited(db,req,env,author){
 // A rotating one-minute HMAC of the network address is used solely for anti-flooding.
 // It is not returned or attached to comments. Expired buckets are removed on the next write.
 if(!env.COMMENTS_RATE_SECRET)return false;
 const bucket=Math.floor(Date.now()/60000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.COMMENTS_RATE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const net='net:'+hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(bucket+':'+ip)));
 const identity='id:'+author;
 const inc=(k,max)=>db.prepare('INSERT INTO limits(bucket,key,count) VALUES(?,?,1) ON CONFLICT(bucket,key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count').bind(bucket,k,max);
 const results=await db.batch([db.prepare('DELETE FROM limits WHERE bucket<?').bind(bucket-1),inc(net,12),inc(identity,3)]);
 return !!results[1].results?.length&&!!results[2].results?.length;
}
export async function commentsAPI(req,env){
 const url=new URL(req.url),route=url.pathname.slice('/api/comments'.length).replace(/\/$/,'')||'/status';
 const db=env.COMMENTS_DB;
 try{
  if(!db)return route==='/status'?json({enabled:false,configured:false}):err('Discussion not configured',503);
  const active=(await one(db,"SELECT value FROM settings WHERE key='enabled'"))?.value==='1';
  const configured=!!env.COMMENTS_RATE_SECRET;
  if(route==='/status')return json({enabled:active&&configured,configured});
  if(!active||!configured)return err('Discussion unavailable',503);
  if(req.headers.get('X-Discourse-Accepted')!=='1')return err('Acknowledgment required',403);
  if(req.method==='GET'){
   const q=url.searchParams;
   if(route==='/tags'){
    const search=(q.get('q')||'').slice(0,100),offset=Math.min(num(q.get('offset')),100000);
    return json({tags:await list(db,'SELECT tag,count FROM tag_counts WHERE instr(lower(tag),lower(?))>0 OR ?=\'\' ORDER BY count DESC,tag COLLATE BINARY LIMIT 50 OFFSET ?',[search,search,offset])});
   }
   if(route==='/tag-counts'){
    const tags=safeParse(q.get('tags')||'[]',[]);
    if(!Array.isArray(tags)||tags.length>64||tags.some(t=>typeof t!=='string'||t.length>100))return err('Invalid tags');
    if(!tags.length)return json({tags:[]});
    return json({tags:await list(db,'SELECT tag,count FROM tag_counts WHERE tag IN ('+tags.map(()=>'?').join(',')+')',tags)});
   }
   if(route==='/distribution'){
    const tag=cleanTag(q.get('tag')),offset=Math.min(num(q.get('offset')),100000);
    const total=(await one(db,'SELECT count FROM tag_counts WHERE tag=?',[tag]))?.count||0;
    const groups=await list(db,'SELECT cluster,count FROM tag_clusters WHERE tag=? ORDER BY count DESC,cluster LIMIT 200 OFFSET ?',[tag,offset]);
    const stats=await one(db,'SELECT COUNT(*) AS groups FROM tag_clusters WHERE tag=?',[tag]);
    return json({total,groups,groupCount:stats?.groups||0,offset});
   }
   if(route==='/pattern'){
    const tag=cleanTag(q.get('tag')),cluster=num(q.get('cluster'));
    const stats=await one(db,'SELECT COUNT(*) AS count,COUNT(DISTINCT author) AS authors FROM comment_tags WHERE tag=? AND cluster=?',[tag,cluster]);
    const repeated=await one(db,'SELECT COUNT(*) AS n FROM (SELECT author FROM comment_tags WHERE tag=? AND cluster=? GROUP BY author HAVING COUNT(*)>1)',[tag,cluster]);
    const exact=await one(db,'SELECT COUNT(*) AS n FROM (SELECT exact_key FROM comment_tags WHERE tag=? AND cluster=? GROUP BY exact_key HAVING COUNT(DISTINCT author)>1)',[tag,cluster]);
    const word=await one(db,"SELECT COUNT(*) AS n FROM (SELECT word_key FROM comment_tags WHERE tag=? AND cluster=? AND word_key<>'' GROUP BY word_key HAVING COUNT(DISTINCT author)>1)",[tag,cluster]);
    return json({...stats,repeated:repeated?.n||0,exact:exact?.n||0,word:word?.n||0});
   }
   if(route==='/message'){
    const id=num(q.get('id'));const r=await list(db,select+' WHERE c.id=? AND c.withdrawn=0',[id]);return r.length?json({message:(await hydrate(db,r))[0]}):err('Comment unavailable',404);
   }
   if(route==='/history'){
    const mode=q.get('mode')||'all',value=q.get('value')||'',before=num(q.get('before')),after=num(q.get('after')),around=num(q.get('around'));
    let cond=['c.withdrawn=0'],args=[],join='',root=null;
    if(mode==='author'){if(!validID(value))return err('Invalid ID');cond.push('c.author=?');args.push(value)}
    if(mode==='tag'||mode==='cluster'){join=' JOIN comment_tags t ON t.comment_id=c.id AND t.tag=?';args.push(value);if(mode==='cluster'){cond.push('t.cluster=?');args.push(num(q.get('cluster')))}}
    if(mode==='tree'){
     root=await one(db,'SELECT path,depth FROM comments WHERE id=? AND withdrawn=0',[num(value)]);if(!root)return err('Comment unavailable',404);
     cond.push('c.path>=? AND c.path<?');args.push(root.path,root.path+'~');
     const cursor=q.get('cursor');if(cursor){if(!/^[0-9/]{16,1200}$/.test(cursor))return err('Invalid cursor');cond.push('c.path>?');args.push(cursor)}
    }
    if(!['all','author','tag','cluster','tree'].includes(mode))return err('Invalid view');
    const base=select+join,where=(extra='')=>' WHERE '+([...cond,...(extra?[extra]:[])].join(' AND ')||'1=1');
    let rows,more=false;
    if(mode==='tree'){
     rows=await list(db,base+where()+' ORDER BY c.path LIMIT '+(PAGE+1),args);more=rows.length>PAGE;rows=rows.slice(0,PAGE);
    }else if(around){
     const [lo,hi]=await Promise.all([list(db,base+where('c.id<=?')+' ORDER BY c.id DESC LIMIT 21',[...args,around]),list(db,base+where('c.id>?')+' ORDER BY c.id LIMIT 20',[...args,around])]);rows=[...lo.reverse(),...hi];more=lo.length===21;
    }else if(after){
     rows=await list(db,base+where('c.id>?')+' ORDER BY c.id LIMIT '+(PAGE+1),[...args,after]);more=rows.length>PAGE;rows=rows.slice(0,PAGE);
    }else{
     rows=await list(db,base+where(before?'c.id<?':'')+' ORDER BY c.id DESC LIMIT '+(PAGE+1),before?[...args,before]:args);more=rows.length>PAGE;rows=rows.slice(0,PAGE).reverse();
    }
    return json({messages:await hydrate(db,rows),more,rootDepth:root?.depth||0,cursor:mode==='tree'?rows.at(-1)?.path:null,time:Date.now()});
   }
   if(route==='/poll'){
    const after=num(q.get('after')),mode=q.get('mode')||'all',value=q.get('value')||'',group=num(q.get('cluster'));
    let join='',condition='c.withdrawn=0 AND c.id>?',args=[];
    if(mode==='tag'||mode==='cluster'){join=' JOIN comment_tags t ON t.comment_id=c.id AND t.tag=?';args.push(value);if(mode==='cluster'){condition+=' AND t.cluster=?';}}
    args.push(after);if(mode==='cluster')args.push(group);if(mode==='author'){condition+=' AND c.author=?';args.push(value)}
    if(!['all','tag','cluster','author','tree'].includes(mode))return err('Invalid view');
    const stats=mode==='tree'?null:await one(db,'SELECT COUNT(*) AS count,MAX(c.id) AS latest FROM comments c'+join+' WHERE '+condition,args);
    const watch=[...new Set((q.get('watch')||'').split(',').map(num).filter(Boolean))].slice(0,160),since=num(q.get('since'));
    const changed=[],deleted=[];
    for(let i=0;i<watch.length;i+=80){
     const part=watch.slice(i,i+80),marks=part.map(()=>'?').join(',');
     const gone=await list(db,'SELECT id FROM comments WHERE withdrawn=1 AND id IN ('+marks+')',part);
     deleted.push(...gone.map(r=>r.id));
     const rows=await list(db,select+' WHERE c.withdrawn=0 AND c.id IN ('+marks+') AND (c.updated_at>=? OR EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=c.id AND r.created_at>=?) OR EXISTS(SELECT 1 FROM comments a WHERE a.author=c.author AND a.id>c.id AND a.created_at>=?))',[...part,since,since,since]);
     changed.push(...await hydrate(db,rows));
    }
    return json({count:stats?.count||0,latest:stats?.latest||after,changed,deleted,time:Date.now()});
   }
   return err('Unknown endpoint',404);
  }
  if(req.method!=='POST')return err('Method not allowed',405);
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return err('Invalid origin or format',403);
  const author=await auth(req);if(!author)return err('Invalid identity',401);
  let data;try{data=await readBody(req)}catch{return err('Invalid or oversized submission')}
  if(route==='/post'){
   const body=typeof data.body==='string'?data.body.trim():'',nickname=typeof data.nickname==='string'?data.nickname.trim()||'Anonymous':'Anonymous';
   if(!body||nickname.length>48)return err('Invalid comment or nickname');
   if(!withinTextLimit(body))return err('Limit: 10,000 characters and 100 lines per comment.');
   if(!Array.isArray(data.tags)||data.tags.some(t=>typeof t!=='string'))return err('Invalid tags');
   const tags=[...new Set(data.tags.map(cleanTag).filter(Boolean))];
   if(JSON.stringify(tags).length>2000||tags.length>64)return err('Tags exceed submission limit');
   if(!/^[a-f0-9-]{36}$/.test(data.nonce||''))return err('Invalid submission key');
   const submission=author+':'+data.nonce,prior=await one(db,'SELECT id,withdrawn FROM comments WHERE submission=?',[submission]);
   if(prior)return prior.withdrawn?err('This submission was withdrawn',409):json({id:prior.id});
   if(tags.some(t=>!validTag(t)))return err(TAG_LIMIT_MESSAGE);
   const parent=num(data.parent)||null;
   if(parent){const p=await one(db,'SELECT depth FROM comments WHERE id=? AND withdrawn=0',[parent]);if(!p||p.depth>=64)return err('Reply unavailable or nesting limit reached')}
   if(!await limited(db,req,env,author))return err('Posting limit reached; try again shortly.',429);
   const [exact,word]=await fingerprints(body),now=Date.now();
   let result;try{result=await db.prepare('INSERT INTO comments(author,nickname,body,created_at,parent_id,tags,exact_key,word_key,updated_at,submission) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(submission) DO NOTHING RETURNING id').bind(author,nickname,body,now,parent,JSON.stringify(tags),exact,word,now,submission).first()}catch(e){if(parent&&!(await one(db,'SELECT id FROM comments WHERE id=? AND withdrawn=0',[parent])))return err('Reply unavailable',409);throw e}
   return json({id:result?.id||(await one(db,'SELECT id FROM comments WHERE submission=?',[submission]))?.id},201);
  }
  if(route==='/delete'){
   const id=num(data.id),r=await one(db,'SELECT author,withdrawn FROM comments WHERE id=?',[id]);
   if(!r||r.author!==author)return err('Only the original identity can delete',403);
   if(r.withdrawn)return json({id,deleted:true});
   // The conditional UPDATE and trigger enforce eligibility in the same atomic write.
   const eligible=await one(db,'SELECT id FROM comments c WHERE c.id=? AND c.withdrawn=0 AND NOT EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=c.id) AND NOT EXISTS(SELECT 1 FROM comments a WHERE a.author=c.author AND a.id>c.id)',[id]);
   if(!eligible)return err('A reply or later contribution prevents deletion.',409);
   if(!await limited(db,req,env,author))return err('Posting limit reached; try again shortly.',429);
   const result=await db.prepare('UPDATE comments AS c SET withdrawn=1,updated_at=? WHERE c.id=? AND c.author=? AND c.withdrawn=0 AND NOT EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=c.id) AND NOT EXISTS(SELECT 1 FROM comments a WHERE a.author=c.author AND a.id>c.id) RETURNING id').bind(Date.now(),id,author).first();
   if(!result)return err('A reply or later contribution prevents deletion.',409);
   return json({id,deleted:true});
  }
  if(route==='/edit'){
   const id=num(data.id),r=await one(db,'SELECT author,body,revision FROM comments WHERE id=? AND withdrawn=0',[id]);
   if(!r||r.author!==author)return err('Only the original identity can edit',403);
   if(r.revision!==data.revision)return err('This comment has changed. Reload before editing.',409);
   const addition=typeof data.addition==='string'?data.addition.trim():'',strikes=data.strikes;
   if(!withinTextLimit(addition))return err('Limit: 10,000 characters and 100 lines per addition.');
   if(!Array.isArray(strikes)||strikes.length>100||(!addition&&!strikes.length))return err('Invalid edit');
   const previous=await list(db,'SELECT addition FROM edits WHERE comment_id=? ORDER BY revision',[id]),parts=[r.body,...previous.map(e=>e.addition)];
   for(const s of strikes){if(!Array.isArray(s)||s.length!==3||!s.every(Number.isSafeInteger)||s[0]<0||s[0]>=parts.length||s[1]<0||s[2]<=s[1]||s[2]>parts[s[0]].length)return err('Invalid strike range')}
   if(!await limited(db,req,env,author))return err('Posting limit reached; try again shortly.',429);
   try{await db.prepare('INSERT INTO edits(comment_id,revision,created_at,strikes,addition) VALUES(?,?,?,?,?)').bind(id,r.revision+1,Date.now(),JSON.stringify(strikes),addition).run()}catch{return err('Edit conflict; reload before retrying',409)}
   return json({id,revision:r.revision+1});
  }
  return err('Unknown endpoint',404);
 }catch(e){return err('Discussion temporarily unavailable',503)}
}
