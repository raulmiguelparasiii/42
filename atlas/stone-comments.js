(() => {
'use strict';
const DISCLAIMER='Immaturity can manifest wherever judgment is expressed. The judgments published here remain those of their respective contributors, without verification or endorsement. By proceeding, you acknowledge this and accept responsibility for your own contributions and discernment.';
const LEGAL='Open discourse is unavailable due to the legal liabilities associated with hosting independently expressed judgments.';
const API='/api/comments',MAX=160,KEY='stone-discourse-v1:';
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,f){try{const v=localStorage.getItem(KEY+k);return v===null?f:JSON.parse(v)}catch{return f}},set(k,v){try{localStorage.setItem(KEY+k,JSON.stringify(v));return true}catch{return false}}};
const count=n=>{n=Number(n)||0;for(const [unit,suffix] of [[1e12,'t'],[1e9,'b'],[1e6,'m'],[1e3,'k']])if(n>=unit)return (Math.floor(n/unit*10)/10).toString()+suffix;return String(n)};
const pad=n=>String(n).padStart(2,'0');
const date=t=>{const d=new Date(t);return pad(d.getFullYear()%100)+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const fullDate=t=>new Date(t).toLocaleString(undefined,{dateStyle:'full',timeStyle:'long'});
const fullId=id=>id?'#'+btoa(String.fromCharCode(...(id.match(/../g)||[]).map(x=>parseInt(x,16)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):'';
const shortId=id=>fullId(id).slice(0,9);
const idColor=id=>id?'hsl('+(parseInt(id.slice(0,6),16)%360)+' 54% 32%)':'#475d78';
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
const tooManyLines=s=>(String(s).match(/\r\n?|\n/g)||[]).length>=100;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const icon=name=>({cross:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/></svg>',search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg>',back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14"/></svg>',close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>'}[name]||'');
const btn=(action,label,content,extra='',cls='')=>'<button type="button" data-act="'+action+'" class="sc-btn '+cls+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+extra+'>'+content+'</button>';
const CSS="\n#stoneCommentsPanel[hidden],#stoneCommentsPanel [hidden]{display:none!important}\n#stoneCommentsPanel{font:12px/1.4 system-ui,sans-serif;color:var(--text,#0f172a);display:flex;flex-direction:column;min-height:0;flex:1 1 auto;overflow:hidden!important;gap:5px;padding:1px 1px 2px 0!important;position:relative}\n#stoneCommentsPanel *{box-sizing:border-box}\n#stoneCommentsPanel .sc-btn{font:inherit;line-height:1.2;color:inherit;border:0;background:none;box-shadow:none;border-radius:5px;padding:2px 4px;margin:0;min-width:0;white-space:normal;cursor:pointer}\n#stoneCommentsPanel .sc-btn:hover{background:rgba(100,116,139,.09)}\n#stoneCommentsPanel .sc-btn:focus-visible,#stoneCommentsPanel article:focus-visible{outline:2px solid #64748b;outline-offset:1px}\n#stoneCommentsPanel svg{width:15px;height:15px;display:block}\n#stoneCommentsPanel .sc-gate{overflow:auto;min-height:0;padding:9px 3px 14px}\n#stoneCommentsPanel .sc-gate p{margin:0 0 12px;line-height:1.5}\n#stoneCommentsPanel .sc-proceed{display:block;text-align:center;width:100%;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:8px}\n#stoneCommentsPanel .sc-disabled .sc-disclaimer,#stoneCommentsPanel .sc-disabled .sc-proceed{opacity:.38;pointer-events:none}\n#stoneCommentsPanel .sc-legal{margin-top:15px!important;padding-top:12px;border-top:1px solid var(--border,#e2e8f0);text-align:center;color:var(--text,#0f172a)}\n#stoneCommentsPanel .sc-live{display:flex;flex-direction:column;min-height:0;flex:1;gap:5px;overflow:hidden}\n#stoneCommentsPanel .sc-header,#stoneCommentsPanel .sc-compose-line,#stoneCommentsPanel .sc-identity,#stoneCommentsPanel .sc-meta{display:flex;align-items:center;gap:5px;min-width:0}\n#stoneCommentsPanel .sc-header{flex-wrap:wrap;position:relative}\n#stoneCommentsPanel input,#stoneCommentsPanel textarea{min-width:0;width:100%;font:inherit;font-size:16px;line-height:1.35;color:inherit;background:rgba(255,255,255,.55);border:1px solid var(--border,#e2e8f0);border-radius:7px;padding:5px 6px;box-shadow:none;resize:none;outline:none}\n#stoneCommentsPanel input:focus,#stoneCommentsPanel textarea:focus{border-color:#94a3b8}\n#stoneCommentsPanel .sc-search{display:flex;flex:1 1 100%;align-items:center;gap:5px;min-width:0}\n#stoneCommentsPanel .sc-search svg{flex:none;color:var(--muted,#64748b)}\n#stoneCommentsPanel .sc-suggestions{max-height:105px;overflow:auto;border:1px solid var(--border,#e2e8f0);border-radius:7px;background:var(--surface-strong,#fff);flex-shrink:0}\n#stoneCommentsPanel .sc-suggestions button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding:5px 7px}\n#stoneCommentsPanel .sc-muted,#stoneCommentsPanel .sc-count{color:var(--muted,#64748b);font-size:10px;font-weight:400;font-variant-numeric:tabular-nums}\n#stoneCommentsPanel .sc-count{opacity:.7}\n#stoneCommentsPanel .sc-id{font:600 10px/1.4 ui-monospace,monospace;color:#475d78;letter-spacing:-.035em;white-space:nowrap}\n#stoneCommentsPanel .sc-name{font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:34%}\n#stoneCommentsPanel .sc-time{margin-left:auto;font-size:9px;white-space:nowrap}\n#stoneCommentsPanel .sc-list{flex:1;min-height:50px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;-webkit-overflow-scrolling:touch}\n#stoneCommentsPanel article.sc-message{padding:5px 2px 6px;border-bottom:1px solid var(--border,#e2e8f0);cursor:pointer;overflow-wrap:anywhere}\n#stoneCommentsPanel .sc-body,#stoneCommentsPanel .sc-addition{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;cursor:text;font-size:12px;line-height:1.5;margin:3px 0}\n#stoneCommentsPanel .sc-addition{padding-top:4px;border-top:1px solid var(--border,#e2e8f0)}\n#stoneCommentsPanel del{color:var(--muted,#64748b);text-decoration:line-through}\n#stoneCommentsPanel .sc-tags{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px;align-items:center;max-height:64px;overflow:auto}\n#stoneCommentsPanel .sc-tag{display:inline-flex;align-items:center;gap:4px;background:rgba(100,116,139,.085);border-radius:999px;padding:2px 6px;max-width:100%;overflow-wrap:anywhere;font-size:10px}\n#stoneCommentsPanel .sc-tag button{padding:0}\n#stoneCommentsPanel .sc-tag svg{width:11px;height:11px}\n#stoneCommentsPanel .sc-reply-preview{width:100%;display:block;text-align:left!important;white-space:normal!important;background:rgba(100,116,139,.07)!important;border-left:2px solid #94a3b8!important;padding:3px 6px!important;margin:0 0 4px!important;font-size:10px!important;overflow-wrap:anywhere}\n#stoneCommentsPanel .sc-reply-preview small{display:block;color:var(--muted,#64748b)}\n#stoneCommentsPanel .sc-reply-full{white-space:pre-wrap;max-height:130px;overflow:auto}\n#stoneCommentsPanel .sc-reply-count{margin-left:auto;white-space:nowrap}\n#stoneCommentsPanel .sc-jump{align-self:center;border:1px solid var(--border,#e2e8f0);border-radius:99px;background:var(--surface-strong,#fff);padding:4px 9px;font-size:10px}\n#stoneCommentsPanel .sc-composer{border-top:1px solid var(--border,#e2e8f0);padding-top:4px;display:flex;flex-direction:column;gap:3px;flex-shrink:0}\n#stoneCommentsPanel .sc-composer textarea{min-height:35px;max-height:105px}\n#stoneCommentsPanel .sc-name-input{max-width:100%;flex:1}\n#stoneCommentsPanel .sc-coordinate{flex:none;padding:5px!important}\n#stoneCommentsPanel .sc-coordinate svg{width:18px;height:18px}\n#stoneCommentsPanel .sc-pending{display:flex;align-items:center;gap:4px;background:rgba(100,116,139,.07);padding:4px 5px;border-radius:5px;font-size:10px}\n#stoneCommentsPanel .sc-pending span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n#stoneCommentsPanel .sc-distribution{width:100%;display:flex;align-items:center;height:20px;overflow:hidden;padding:0;margin:0;gap:0;flex-shrink:0}\n#stoneCommentsPanel .sc-distribution button{display:flex;align-items:center;height:20px;min-width:0;border:0;padding:0;background:transparent;box-shadow:none;border-radius:0}\n#stoneCommentsPanel .sc-distribution i{height:4px;width:100%;display:block;background:#161616;border-block:1px solid #888}\n#stoneCommentsPanel .sc-distribution button:nth-child(even) i{background:#fff}\n#stoneCommentsPanel .sc-distribution button:hover i,#stoneCommentsPanel .sc-distribution button:focus-visible i{height:6px}\n#stoneCommentsPanel .sc-pattern-note{font-size:10px;color:var(--muted,#64748b);overflow-wrap:anywhere;max-height:70px;overflow:auto}\n#stoneCommentsPanel .sc-status{font-size:10px;color:var(--muted,#64748b);min-height:0;overflow-wrap:anywhere}\n#stoneCommentsPanel .sc-edit{background:var(--surface-strong,#fff);border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:6px;overflow:auto;min-height:0;max-height:65%;flex-shrink:0}\n#stoneCommentsPanel .sc-edit textarea{min-height:40px;max-height:100px}\n#stoneCommentsPanel .sc-edit-actions{display:flex;justify-content:space-between;gap:4px;margin-top:4px}\n#stoneCommentsPanel .sc-edit-preview{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;padding:4px}\n#stoneCommentsPanel .sc-highlight{background:rgba(148,163,184,.20)}\n#stoneCommentsPanel .sc-heading{font-size:11px;overflow-wrap:anywhere;flex:1}\n@media(min-width:760px){#stoneCommentsPanel{height:min(440px,63vh);max-height:63vh;flex:1 1 auto}#stoneCommentsPanel input,#stoneCommentsPanel textarea{font-size:12px}}\n\n#stoneCommentsPanel .sc-message-field{position:relative;min-width:0}\n#stoneCommentsPanel .sc-message-field textarea{display:block}\n#stoneCommentsPanel .sc-send{display:none}\n@media (hover:none) and (pointer:coarse){\n #stoneCommentsPanel .sc-message-field textarea{padding-right:52px;min-height:50px}\n #stoneCommentsPanel .sc-send{display:grid;place-items:center;position:absolute;right:3px;bottom:3px;width:44px;height:44px;padding:0;border-radius:50%;color:var(--text,#0f172a);background:transparent;touch-action:manipulation}\n #stoneCommentsPanel .sc-send svg{width:28px;height:28px}\n #stoneCommentsPanel .sc-send:disabled{opacity:.3;cursor:default}\n}\n\n#stoneCommentsPanel article.sc-message{border-left:2px solid var(--sc-author,#64748b);padding-left:7px;margin-bottom:3px;border-bottom-color:rgba(100,116,139,.16);border-radius:3px 0 0 3px}\n#stoneCommentsPanel .sc-id{font:750 13px/1.4 ui-monospace,monospace;letter-spacing:0;color:var(--sc-author,#475d78);flex-shrink:0}\n#stoneCommentsPanel .sc-identity .sc-id{color:var(--sc-author,#475d78)}\n#stoneCommentsPanel .sc-content{overflow:hidden}\n#stoneCommentsPanel .sc-content[data-collapsed=\"true\"]{max-height:112px}\n#stoneCommentsPanel .sc-more{color:var(--muted,#64748b);font-size:11px;text-decoration:underline;padding:3px 0;margin:0}\n#stoneCommentsPanel .sc-more[hidden]{display:none!important}\n#stoneCommentsPanel .sc-identity{order:1}\n#stoneCommentsPanel .sc-pending{order:0}\n#stoneCommentsPanel .sc-message-field{order:2}\n#stoneCommentsPanel .sc-draft-tags{order:3}\n#stoneCommentsPanel .sc-tag-suggestions{order:4}\n#stoneCommentsPanel .sc-compose-line{order:5}\n";
function mount(root){
 const style=document.createElement('style');style.textContent=CSS;document.head.appendChild(style);
 root.innerHTML='<div class="sc-gate"><p class="sc-disclaimer">'+esc(DISCLAIMER)+'</p><button type="button" class="sc-btn sc-proceed" data-act="proceed" disabled>Proceed</button><p class="sc-legal" hidden></p></div><div class="sc-live" hidden><div class="sc-header"></div><div class="sc-search-results sc-suggestions" hidden></div><div class="sc-distribution" hidden></div><div class="sc-pattern-note" hidden></div><div class="sc-list" role="log" aria-label="Comments" aria-live="off"></div><button type="button" class="sc-btn sc-jump" data-act="live" hidden></button><div class="sc-status" role="status"></div><div class="sc-edit" hidden></div><div class="sc-composer"><div class="sc-pending" hidden></div><div class="sc-identity"></div><div class="sc-draft-tags sc-tags"></div><div class="sc-tag-suggestions sc-suggestions" hidden></div><div class="sc-compose-line"><input class="sc-tag-input" type="text" maxlength="100" autocomplete="off" aria-label="Add tags" placeholder="Add tags…"><button type="button" class="sc-btn sc-coordinate" data-act="coordinate" title="Tag current coordinate" aria-label="Tag current coordinate">'+icon('cross')+'</button></div><div class="sc-message-field"><textarea class="sc-input" aria-label="Write a comment" placeholder="Write a comment…" rows="2" maxlength="10000" enterkeyhint="enter"></textarea><button type="button" class="sc-btn sc-send" data-act="send" aria-label="Send" disabled><svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="currentColor"/><path d="M14 21V8m-5 5 5-5 5 5" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div></div>';
 const $r=s=>$(s,root),gate=$r('.sc-gate'),live=$r('.sc-live'),legal=$r('.sc-legal'),proceed=$r('.sc-proceed'),header=$r('.sc-header'),searchResults=$r('.sc-search-results'),distribution=$r('.sc-distribution'),patternNote=$r('.sc-pattern-note'),list=$r('.sc-list'),jump=$r('.sc-jump'),status=$r('.sc-status'),editBox=$r('.sc-edit'),composer=$r('.sc-composer'),input=$r('.sc-input'),send=$r('.sc-send'),tagInput=$r('.sc-tag-input'),tagSuggest=$r('.sc-tag-suggestions'),tagsEl=$r('.sc-draft-tags'),identity=$r('.sc-identity'),pending=$r('.sc-pending');
 let enabled=false,active=false,accepted=store.get('accepted',false),token=store.get('token',''),author='',nickname=store.get('nickname','Anonymous'),draft=store.get('draft',{text:'',tags:[],pending:null,tagText:'',nonce:''});
 if(!/^[a-f0-9]{64}$/.test(token)){token=random();if(!store.set('token',token))status.textContent='Browser storage is unavailable; identity will not survive a reload.'}
 if(!draft||!Array.isArray(draft.tags))draft={text:'',tags:[],pending:null,tagText:'',nonce:''};
 const authorReady=crypto.subtle.digest('SHA-256',new TextEncoder().encode('atlas-comments:'+token)).then(b=>{author=hex(b).slice(0,24);drawIdentity()});
 const cacheCounts=new Map(),expanded=new Map(),longOpen=new Set(),stack=[];
 let view={mode:'all',value:''},messages=[],more=false,cursor=null,rootDepth=0,busy=false,posting=false,editing=null,timer=0,searchTimer=0,tagTimer=0,version=0,newCount=0,since=Date.now(),follow=true,historyWindow=false,opened=false,polling=false,initialLink=0,patternOffset=0;
 try{initialLink=Number(new URLSearchParams(window.parent.location.search).get('comment'))||0}catch{}
 const save=()=>store.set('draft',{...draft,pending:draft.pending?{id:draft.pending.id,author:draft.pending.author}:null}),setStatus=s=>{status.textContent=s||''},tagCount=t=>cacheCounts.get(t)||0;
 const tagHTML=(tag,remove=false)=>{const n='<span class="sc-count" title="'+tagCount(tag)+'">'+count(tagCount(tag))+'</span>';return remove?'<span class="sc-tag"><span>'+esc(tag)+'</span>'+n+btn('remove-tag','Remove '+tag,icon('close'),'data-tag="'+esc(tag)+'"')+'</span>':'<span class="sc-tag" data-act="tag" data-tag="'+esc(tag)+'" role="presentation">'+btn('tag',tag,esc(tag)+' '+n,'data-tag="'+esc(tag)+'"')+'</span>'};
 const visible=()=>{if(!active||root.hidden||document.visibilityState==='hidden')return false;try{let w=window;while(w!==w.top){const f=w.frameElement;if(f){const s=w.parent.getComputedStyle(f);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<.01)return false}w=w.parent}}catch{}return true};
 async function request(path,params={},data){
  const url=new URL(API+path,document.baseURI);
  for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));
  const opts={cache:'no-store',credentials:'same-origin',headers:{'X-Discourse-Accepted':accepted?'1':'0'}};
  if(data!==undefined){opts.method='POST';opts.headers['Content-Type']='application/json';opts.headers.Authorization='Bearer '+token;opts.body=JSON.stringify(data)}
  let res;try{res=await fetch(url,opts)}catch(e){if(active)gateState(false,false,navigator.onLine?'Comments are temporarily unavailable.':'Comments require an internet connection.');throw e}const body=await res.json().catch(()=>({error:'Discussion unavailable'}));
  if(!res.ok){if(res.status===503&&enabled&&path!=='/status')await checkStatus().catch(()=>{});throw Error(body.error||'Discussion unavailable')}
  return body;
 }
 function gateState(configured,on,note=''){
  enabled=on;
  if(!on||!accepted){
   gate.hidden=false;live.hidden=true;gate.classList.toggle('sc-disabled',!on);proceed.disabled=!on;
   legal.hidden=on;legal.textContent=note||(configured?LEGAL:'Comments are not configured or are temporarily unavailable.');
   if(!on){++version;busy=false;messages=[];stack.length=0;expanded.clear();longOpen.clear();opened=false;view={mode:'all',value:''};closeEdit();list.replaceChildren()}
  }else{gate.hidden=true;live.hidden=false}
  updateSend();
 }
 async function checkStatus(){const s=await request('/status');gateState(s.configured,s.enabled);return s.enabled}
 function drawIdentity(){
  identity.style.setProperty('--sc-author',idColor(author));
  identity.innerHTML=btn('author','View your comments · '+fullId(author),esc(shortId(author)),'data-author="'+esc(author)+'"','sc-id')+btn('rename','Change nickname',esc(nickname),'','sc-name');
 }
 const touchComposer=window.matchMedia('(hover: none) and (pointer: coarse)');
 function updateSend(){send.disabled=posting||!enabled||!accepted||!draft.text.trim();input.setAttribute('enterkeyhint',touchComposer.matches?'enter':'send')}
 touchComposer.addEventListener('change',updateSend);
 function drawDraft(){
  input.value=draft.text||'';tagInput.value=draft.tagText||'';updateSend();
  tagsEl.innerHTML=draft.tags.map(t=>tagHTML(t,true)).join('');
  pending.hidden=!draft.pending;
  pending.innerHTML=draft.pending?'<span>↳ '+esc(shortId(draft.pending.author))+' · '+esc(draft.pending.body)+'</span>'+btn('cancel-reply','Cancel reply',icon('close')):'';
 }
 function markTags(rows){for(const m of rows)for(const t of m.tags||[])cacheCounts.set(t.tag,t.count)}
 function addTag(tag){tag=String(tag||'').trim();if(!tag)return true;if(!validTag(tag)){setStatus(TAG_LIMIT_MESSAGE);return false}const next=[...new Set([...draft.tags,tag])];if(next.length>64||JSON.stringify(next).length>2000){setStatus('Tags exceed submission limit.');return false}draft.tags=next;draft.tagText='';tagInput.value='';tagSuggest.hidden=true;save();drawDraft();if(!cacheCounts.has(tag))refreshCounts([tag]);return true}
 function coordinate(){const R=window.STONE_V2_READINGS,p=R?.point?.();if(!R?.pointValid?.(p)){setStatus('Current coordinate unavailable.');return}const label='('+p.map(x=>String(Math.round(x*1000)/1000)).join(', ')+')';addTag(label)}
 async function refreshCounts(tags){if(!active||!enabled||!tags.length)return;try{const r=await request('/tag-counts',{tags:JSON.stringify(tags.slice(0,64))});for(const v of r.tags)cacheCounts.set(v.tag,v.count)}catch{}tagsEl.innerHTML=draft.tags.map(t=>tagHTML(t,true)).join('')}
 function showPart(text,ranges){
  text=String(text??'');const merged=[];
  for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0]||x[1]-y[1])){const last=merged.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else merged.push([a,b])}
  let at=0,html='';for(const [a,b] of merged){html+=esc(text.slice(at,a))+'<del>'+esc(text.slice(a,b))+'</del>';at=b}return html+esc(text.slice(at))
 }
 function content(m){
  const parts=[m.body,...m.edits.map(e=>e.addition)],strikes=m.edits.flatMap(e=>e.strikes||[]);
  return parts.map((p,i)=>p?'<div class="'+(i?'sc-addition':'sc-body')+'">'+showPart(p,strikes.filter(s=>s[0]===i).map(s=>s.slice(1)))+(i?'<div class="sc-muted" title="'+esc(fullDate(m.edits[i-1].created_at))+'">Added '+esc(date(m.edits[i-1].created_at))+'</div>':'')+'</div>':'').join('')
 }
 function messageHTML(m){
  const ex=expanded.get(m.id);
  const reply=m.parent_id?'<button type="button" class="sc-btn sc-reply-preview" data-act="preview" data-id="'+m.id+'"><small>↳ '+esc(shortId(m.reply_author))+' · '+esc(date(m.reply_date))+'</small>'+(ex?'<div class="sc-reply-full">'+content(ex)+'</div><small>Jump to original comment</small>':esc(m.reply_preview)+(m.reply_preview?.length===180?'…':''))+'</button>':'';
  const depth=view.mode==='tree'?Math.max(0,Math.min(8,m.depth-rootDepth)):0;
  return '<article class="sc-message" tabindex="0" aria-label="Reply to '+esc(shortId(m.author))+'" data-message="'+m.id+'" style="margin-left:'+depth*9+'px;--sc-author:'+idColor(m.author)+'">'+reply+
   '<div class="sc-meta">'+btn('author','View all comments by '+fullId(m.author),esc(shortId(m.author)),'data-author="'+esc(m.author)+'"','sc-id')+'<span class="sc-name">'+esc(m.nickname)+'</span>'+btn('permalink',fullDate(m.created_at)+' · Copy permanent link',esc(date(m.created_at)),'data-id="'+m.id+'"','sc-time')+'</div>'+
   '<div class="sc-content" data-collapsed="'+(!longOpen.has(m.id))+'">'+content(m)+'</div>'+btn('long','Show full comment',longOpen.has(m.id)?'Show less':'Read more','data-id="'+m.id+'" aria-expanded="'+longOpen.has(m.id)+'" hidden','sc-more')+'<div class="sc-tags">'+m.tags.map(t=>tagHTML(t.tag)).join('')+
   (m.revision?'<span class="sc-count" title="'+m.revision+' edits">Edited ('+count(m.revision)+')</span>':'')+
   (m.author===author?btn('edit','Edit by striking text or adding a correction','Edit','data-id="'+m.id+'"')+(m.can_delete?btn('delete','Delete this unreplied latest comment','Delete','data-id="'+m.id+'"'):''):'')+
   (m.replies>0?btn('tree',m.replies+' direct replies',count(m.replies)+' '+(m.replies===1?'reply':'replies'),'data-id="'+m.id+'"','sc-reply-count sc-muted'):'')+'</div></article>'
 }
 const byId=id=>messages.find(m=>m.id===Number(id));
 function nearBottom(){return list.scrollHeight-list.scrollTop-list.clientHeight<24}
 function syncClamps(){
  for(const article of list.querySelectorAll('.sc-message')){
   const body=$('.sc-content',article),button=$('.sc-more',article);
   if(body&&button){const tall=body.scrollHeight>112;button.hidden=!tall;if(!tall&&longOpen.delete(Number(article.dataset.message))){body.dataset.collapsed='true';button.textContent='Read more';button.setAttribute('aria-expanded','false')}}
  }
 }
 function drawList({bottom=false,scroll=null,highlight=0}={}){
  markTags(messages);const old=list.scrollTop;
  const earlier=more?btn('older',view.mode==='tree'?'Load more replies':'Load earlier comments',view.mode==='tree'?'More replies':'Earlier comments'):'';
  list.innerHTML=(view.mode==='tree'?'':earlier)+messages.map(messageHTML).join('')+(view.mode==='tree'?earlier:'')+(!messages.length?'<div class="sc-muted" style="padding:8px">No comments yet.</div>':'');
  syncClamps();if(bottom)list.scrollTop=list.scrollHeight;else list.scrollTop=scroll??old;
  if(highlight){const el=list.querySelector('[data-message="'+highlight+'"]');el?.scrollIntoView({block:'center'});el?.classList.add('sc-highlight')}
  drawJump()
 }
 function drawJump(){jump.hidden=view.mode==='tree'||(!newCount&&!historyWindow&&follow);jump.textContent=newCount?count(newCount)+' new messages':historyWindow?'Jump to latest':'↓ Latest'}
 function heading(){
  searchResults.hidden=true;distribution.hidden=true;patternNote.hidden=true;patternOffset=0;
  let title=view.mode==='author'?fullId(view.value):view.mode==='tag'?view.value:view.mode==='cluster'?view.value+' · Pattern':view.mode==='tree'?'Replies to #'+view.value:'';
  header.innerHTML=(stack.length?btn('back','Back',icon('back')):'')+(title?'<span class="sc-heading">'+esc(title)+'</span>':'')+(view.mode==='all'?'<label class="sc-search">'+icon('search')+'<input class="sc-search-input" type="search" autocomplete="off" maxlength="100" placeholder="Search tags…" aria-label="Search tags"></label>':'');
 }
 async function loadDistribution(v=version){
  if(view.mode!=='tag')return;
  try{const r=await request('/distribution',{tag:view.value});if(v!==version||!enabled)return;
   const shown=r.groups.reduce((a,g)=>a+g.count,0),remaining=r.total-shown;
   distribution.hidden=!r.total;
   distribution.innerHTML=r.groups.map(g=>'<button type="button" data-act="cluster" data-cluster="'+g.cluster+'" style="flex:'+g.count+'" title="'+g.count+' comments" aria-label="Inspect pattern of '+g.count+' comments"><i></i></button>').join('')+(remaining>0?'<button type="button" data-act="more-patterns" style="flex:'+remaining+'" title="'+remaining+' comments in more patterns" aria-label="More patterns"><i></i></button>':'');
   patternNote.hidden=!r.total;patternNote.innerHTML='<span class="sc-count">'+count(r.total)+' comments · '+count(r.groupCount)+' observed clusters</span>'+(remaining>0?' '+btn('more-patterns','Browse more clusters','More patterns'):'');
  }catch{}
 }
 async function patternInfo(v=version){
  if(view.mode!=='cluster')return;
  try{const p=await request('/pattern',{tag:view.value,cluster:view.cluster});if(v!==version||!enabled)return;patternNote.hidden=false;const reasons=[p.repeated?'Recurring anonymous ID(s)':null,p.exact?'Matching normalized wording across IDs':null,p.word?'Matching distinctive-word sets across IDs':null].filter(Boolean);patternNote.textContent=count(p.count)+' comments · '+count(p.authors)+' IDs · '+(reasons.join('; ')||'No matching recurrence')+'. Observed matches do not establish coordination or common authorship.'}catch{}
 }
 function params(extra={}){return {mode:view.mode,value:view.value,cluster:view.cluster||undefined,...extra}}
 async function reload(around=0){
  const v=++version;busy=true;newCount=0;historyWindow=!!around;follow=false;heading();messages=[];list.replaceChildren();setStatus('Loading…');
  try{const r=await request('/history',params({around:around||undefined}));if(v!==version||!enabled)return;messages=r.messages;more=r.more;cursor=r.cursor;rootDepth=r.rootDepth;follow=!around&&view.mode!=='tree';since=r.time||Date.now();drawList({bottom:follow,highlight:around});setStatus('');if(active){loadDistribution(v);patternInfo(v)}}catch(e){if(v===version)setStatus(e.message)}finally{if(v===version)busy=false}
 }
 function removeWithdrawn(ids){
  const gone=new Set(ids);if(!gone.size)return false;for(const id of gone)longOpen.delete(id);
  messages=messages.filter(m=>!gone.has(m.id));for(const p of stack){p.messages=p.messages.filter(m=>!gone.has(m.id));for(const [k,m] of p.expanded)if(gone.has(k)||gone.has(m.id))p.expanded.delete(k)}
  for(const [k,m] of expanded)if(gone.has(k)||gone.has(m.id))expanded.delete(k);
  if(editing&&gone.has(editing.m.id))closeEdit();if(draft.pending&&gone.has(draft.pending.id)){draft.pending=null;save();drawDraft()}
  return true
 }
 function snapshot(){return {view:{...view},messages:[...messages],more,cursor,rootDepth,follow,historyWindow,newCount,since,scroll:list.scrollTop,searchQuery:$('.sc-search-input',header)?.value||'',expanded:new Map(expanded)}}
 function navigate(next,around=0){if(!enabled)return;stack.push(snapshot());if(stack.length>30)stack.shift();view=next;expanded.clear();closeEdit();reload(around)}
 function back(){
  if(!stack.length)return;const p=stack.pop();++version;busy=false;view=p.view;messages=p.messages;more=p.more;cursor=p.cursor;rootDepth=p.rootDepth;follow=p.follow;historyWindow=p.historyWindow;newCount=p.newCount;since=p.since;expanded.clear();for(const [k,v] of p.expanded)expanded.set(k,v);closeEdit();heading();const search=$('.sc-search-input',header);if(search&&p.searchQuery){search.value=p.searchQuery;searchChanged(search)}drawList({scroll:p.scroll});loadDistribution();patternInfo();
 }
 async function older(){
  if(busy||!more||!messages.length)return;
  const v=version;busy=true;const oldHeight=list.scrollHeight,oldScroll=list.scrollTop;
  try{const r=await request('/history',params(view.mode==='tree'?{cursor}:{before:messages[0].id}));if(v!==version||!enabled)return;
   more=r.more;cursor=r.cursor;const seen=new Set(messages.map(m=>m.id)),unique=r.messages.filter(m=>!seen.has(m.id));
   if(view.mode==='tree'){messages.push(...unique);drawList({scroll:oldScroll})}
   else{messages=[...unique,...messages];if(messages.length>MAX){messages=messages.slice(0,MAX);historyWindow=true}follow=false;drawList({scroll:oldScroll});list.scrollTop=Math.max(0,oldScroll+(list.scrollHeight-oldHeight))}
  }catch(e){setStatus(e.message)}finally{if(v===version)busy=false}
 }
 async function poll(){
  if(polling||!visible())return;polling=true;
  try{if(!await checkStatus()||!accepted||!active)return;
   if(!opened){opened=true;await reload(initialLink);initialLink=0;return}
   if(busy)return;
   const v=version,after=messages.at(-1)?.id||0;
   const r=await request('/poll',params({after,watch:[...new Set([...messages.map(m=>m.id),...stack.flatMap(p=>p.messages.filter(m=>m.can_delete).map(m=>m.id))])].slice(0,160).join(','),since}));if(v!==version||!enabled)return;
   const removed=removeWithdrawn(r.deleted||[]),changed=new Map(r.changed.map(m=>[m.id,m]));if(removed||changed.size&&!window.getSelection()?.toString()){messages=messages.map(m=>changed.get(m.id)||m);for(const p of stack)p.messages=p.messages.map(m=>changed.get(m.id)||m);drawList({bottom:follow&&nearBottom()});if(view.mode==='tag')loadDistribution(v);if(view.mode==='cluster')patternInfo(v)}
   if(!window.getSelection()?.toString())since=r.time;
   newCount=r.count;
   if(newCount&&follow&&!historyWindow&&!window.getSelection()?.toString()){const n=await request('/history',params({after}));if(v!==version||!enabled)return;const seen=new Set(messages.map(m=>m.id));messages.push(...n.messages.filter(m=>!seen.has(m.id)));if(messages.length>MAX){messages=messages.slice(-MAX);more=true}newCount=Math.max(0,newCount-n.messages.length);drawList({bottom:true});if(view.mode==='tag')loadDistribution(v)}
   drawJump()
  }catch(e){if(enabled)setStatus(e.message)}finally{polling=false}
 }
 function schedule(){clearTimeout(timer);if(!active)return;timer=setTimeout(async()=>{await poll();schedule()},visible()?(newCount?8000:15000):25000)}
 function selectReply(m){if(!m)return;draft.pending={id:m.id,author:m.author,body:m.body.slice(0,180)};save();drawDraft();input.focus()}
 async function post(){
  if(posting||!enabled||!accepted||!draft.text.trim())return;
  if(draft.text.length>10000||tooManyLines(draft.text)){setStatus('Limit: 10,000 characters and 100 lines per comment.');return}
  if(draft.tags.some(t=>!validTag(t))){setStatus(TAG_LIMIT_MESSAGE+' Remove invalid draft tags.');return}
  if(draft.tagText.trim()&&!addTag(draft.tagText))return;
  posting=true;input.readOnly=true;updateSend();draft.nonce=draft.nonce||crypto.randomUUID();save();
  try{await authorReady;const sent=await request('/post',{}, {body:draft.text,nickname,tags:draft.tags,parent:draft.pending?.id,nonce:draft.nonce});const lock=m=>m.author===author&&m.id<sent.id?{...m,can_delete:0}:m;messages=messages.map(lock);for(const p of stack)p.messages=p.messages.map(lock);drawList({bottom:follow});draft={text:'',tags:[],pending:null,tagText:'',nonce:''};save();drawDraft();setStatus('');if(view.mode==='tree')await reload();else if(!historyWindow&&follow)await poll();else setStatus('Comment published.')}
  catch(e){setStatus(e.message)}finally{posting=false;input.readOnly=false;updateSend()}
 }
 async function deleteComment(m){
  if(posting||m.author!==author||!m.can_delete)return;
  if(!window.confirm('Delete this comment permanently? Its text and corrections will be removed.'))return;
  posting=true;
  try{await request('/delete',{}, {id:m.id});removeWithdrawn([m.id]);drawList({bottom:follow});setStatus('Comment deleted.');if(view.mode==='tag')loadDistribution();if(view.mode==='cluster')patternInfo();await poll()}
  catch(e){setStatus(e.message);await poll()}finally{posting=false}
 }
 function openEdit(m){
  if(m.author!==author)return;editing={m,strikes:[]};editBox.hidden=false;composer.hidden=true;
  editBox.innerHTML='<div class="sc-muted">Select text to strike through. Original text and earlier additions remain in the archive.</div>'+[m.body,...m.edits.map(e=>e.addition)].map((p,i)=>p?'<textarea readonly class="sc-edit-part" aria-label="Text part '+(i+1)+'" data-part="'+i+'">'+esc(p)+'</textarea>'+btn('strike','Strike selected text','Strike selection','data-part="'+i+'"'):'').join('')+'<div class="sc-edit-preview"></div><textarea class="sc-edit-add" placeholder="Append a correction…" aria-label="Append a correction" maxlength="10000"></textarea><div class="sc-edit-actions">'+btn('cancel-edit','Cancel edit','Cancel')+btn('save-edit','Save edit','Save edit')+'</div>';
  drawEditPreview()
 }
 function closeEdit(){editing=null;editBox.hidden=true;composer.hidden=false}
 function drawEditPreview(){if(!editing)return;const parts=[editing.m.body,...editing.m.edits.map(e=>e.addition)],strikes=[...editing.m.edits.flatMap(e=>e.strikes),...editing.strikes];$('.sc-edit-preview',editBox).innerHTML=parts.map((p,i)=>'<div>'+showPart(p,strikes.filter(s=>s[0]===i).map(s=>s.slice(1)))+'</div>').join('')}
 async function saveEdit(){
  if(!editing||posting)return;const e=editing,addition=$('.sc-edit-add',editBox).value;if(addition.length>10000||tooManyLines(addition)){setStatus('Limit: 10,000 characters and 100 lines per addition.');return}posting=true;
  try{await request('/edit',{}, {id:e.m.id,revision:e.m.revision,strikes:e.strikes,addition});const r=await request('/message',{id:e.m.id});messages=messages.map(m=>m.id===r.message.id?r.message:m);closeEdit();drawList();setStatus('')}
  catch(err){setStatus(err.message)}finally{posting=false}
 }
 async function suggestions(which,q){
  const target=which==='search'?searchResults:tagSuggest;try{const r=await request('/tags',{q});if(!active||!enabled)return;
   const current=which==='search'?$('.sc-search-input',header)?.value:tagInput.value;if(current!==q)return;
   for(const t of r.tags)cacheCounts.set(t.tag,t.count);
   const options=r.tags.filter(t=>which==='search'||(validTag(t.tag)&&!draft.tags.includes(t.tag)));
   target.innerHTML=options.map(t=>btn(which==='search'?'tag':'add-tag',t.tag,'<span>'+esc(t.tag)+'</span><span class="sc-count" title="'+t.count+'">'+count(t.count)+'</span>','data-tag="'+esc(t.tag)+'"')).join('');
   if(which==='compose'&&validTag(q.trim())&&!draft.tags.includes(q.trim())&&!options.some(t=>t.tag===q.trim()))target.innerHTML+=btn('add-tag','Create '+q,'<span>'+esc(q.trim())+'</span><span class="sc-count">New tag</span>','data-tag="'+esc(q.trim())+'"');
   target.hidden=!target.innerHTML;
  }catch{target.hidden=true}
 }
 function searchChanged(el){clearTimeout(searchTimer);searchTimer=setTimeout(()=>suggestions('search',el.value),180)}
 root.addEventListener('focusin',e=>{if(e.target.matches('.sc-search-input'))searchChanged(e.target);if(e.target===tagInput&&tagInput.value)suggestions('compose',tagInput.value)});
 root.addEventListener('input',e=>{
  if(e.target===input){draft.text=input.value;draft.nonce='';save();updateSend()}
  if(e.target===tagInput){
   const parts=tagInput.value.split(',');if(parts.length>1){while(parts.length>1){if(!addTag(parts[0]))break;parts.shift()}tagInput.value=parts.join(',')}
   if(tagInput.value.trim()&&!validTag(tagInput.value.trim()))setStatus(TAG_LIMIT_MESSAGE);else if(status.textContent===TAG_LIMIT_MESSAGE)setStatus('');
   draft.tagText=tagInput.value;save();clearTimeout(tagTimer);if(tagInput.value.trim())tagTimer=setTimeout(()=>suggestions('compose',tagInput.value),180);else tagSuggest.hidden=true
  }
  if(e.target.matches('.sc-search-input'))searchChanged(e.target);
 });
 let shiftNewline=false;
 input.addEventListener('beforeinput',e=>{if(!touchComposer.matches&&!e.isComposing&&!shiftNewline&&['insertLineBreak','insertParagraph'].includes(e.inputType)){e.preventDefault();post()}});
 root.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.target===input&&e.key==='Enter'){if(touchComposer.matches)return;if(e.shiftKey){shiftNewline=true;setTimeout(()=>{shiftNewline=false},0);return}e.preventDefault();e.stopPropagation();post();return}
  if(e.target===tagInput&&e.key==='Enter'){e.preventDefault();e.stopPropagation();return}
  if(e.target.matches('.sc-nickname-input')&&e.key==='Enter'){e.preventDefault();commitNickname(e.target);return}
  if(e.target.matches('article.sc-message')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selectReply(byId(e.target.dataset.message))}
 });
 function commitNickname(el){nickname=el.value.trim().slice(0,48)||'Anonymous';store.set('nickname',nickname);drawIdentity()}
 identity.addEventListener('focusout',e=>{if(e.target.matches('.sc-nickname-input'))commitNickname(e.target)});
 root.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]'),action=b?.dataset.act;
  if(b){e.stopPropagation();const id=Number(b.dataset.id),m=byId(id),tag=b.dataset.tag;
   if(action==='proceed'){if(!enabled)return;accepted=true;store.set('accepted',true);gateState(true,true);opened=true;await reload(initialLink);initialLink=0;return}
   if(!enabled)return;
   if(action==='send'){post();return}
   if(action==='back'){back();return}
   if(action==='author'){if(b.dataset.author)navigate({mode:'author',value:b.dataset.author});return}
   if(action==='tag'){navigate({mode:'tag',value:tag});return}
   if(action==='cluster'){navigate({mode:'cluster',value:view.value,cluster:Number(b.dataset.cluster)});return}
   if(action==='more-patterns'){try{patternOffset+=200;const r=await request('/distribution',{tag:view.value,offset:patternOffset});patternNote.hidden=false;patternNote.innerHTML=r.groups.map(g=>btn('cluster',g.count+' comments',count(g.count),'data-cluster="'+g.cluster+'"')).join(' ')+(patternOffset+200<r.groupCount?btn('more-patterns','More clusters','More'):'')+btn('reset-patterns','Return to distribution','Back')}catch{}return}
   if(action==='reset-patterns'){patternOffset=0;loadDistribution();return}
   if(action==='long'&&m){const article=b.closest('.sc-message'),body=$('.sc-content',article);const open=!longOpen.has(id);if(open){longOpen.add(id);if(longOpen.size>500)longOpen.delete(longOpen.values().next().value)}else longOpen.delete(id);body.dataset.collapsed=String(!open);b.textContent=open?'Show less':'Read more';b.setAttribute('aria-label',open?'Collapse comment':'Show full comment');b.setAttribute('aria-expanded',String(open));return}
   if(action==='tree'){navigate({mode:'tree',value:String(id)});return}
   if(action==='preview'&&m){
    if(expanded.has(id)){navigate({mode:'all',value:''},m.parent_id);return}
    const v=version;try{const r=await request('/message',{id:m.parent_id});if(v===version){expanded.set(id,r.message);drawList()}}catch(err){setStatus(err.message)}return
   }
   if(action==='permalink'){try{const url=new URL('/atlas/',document.baseURI);url.searchParams.set('comment',id);await navigator.clipboard.writeText(url.href);setStatus('Comment link copied.')}catch{setStatus('Could not copy the link.')}return}
   if(action==='older'){older();return}
   if(action==='live'){reload();return}
   if(action==='rename'){identity.innerHTML='<span class="sc-id">'+esc(shortId(author))+'</span><input class="sc-nickname-input sc-name-input" aria-label="Nickname" maxlength="48" value="'+esc(nickname)+'">';const n=$('.sc-nickname-input',identity);n.focus();n.select();return}
   if(action==='coordinate'){coordinate();return}
   if(action==='add-tag'){addTag(tag);return}
   if(action==='remove-tag'){draft.tags=draft.tags.filter(t=>t!==tag);save();drawDraft();return}
   if(action==='cancel-reply'){draft.pending=null;save();drawDraft();return}
   if(action==='delete'&&m){deleteComment(m);return}
   if(action==='edit'&&m){openEdit(m);return}
   if(action==='cancel-edit'){closeEdit();return}
   if(action==='save-edit'){saveEdit();return}
   if(action==='strike'&&editing){const part=Number(b.dataset.part),el=editBox.querySelector('[data-part="'+part+'"].sc-edit-part');if(el.selectionEnd>el.selectionStart){editing.strikes.push([part,el.selectionStart,el.selectionEnd]);drawEditPreview()}return}
   return
  }
  const article=e.target.closest('article.sc-message');if(article&&!window.getSelection()?.toString())selectReply(byId(article.dataset.message))
 });
 if(window.ResizeObserver)new ResizeObserver(()=>{if(!root.hidden&&!live.hidden){syncClamps();if(follow&&!historyWindow&&view.mode!=='tree')list.scrollTop=list.scrollHeight}}).observe(list);
 list.addEventListener('scroll',()=>{if(view.mode==='tree')return;follow=nearBottom()&&!historyWindow;drawJump();if(list.scrollTop<20&&more&&messages.length&&list.scrollHeight>list.clientHeight)older()},{passive:true});
 document.addEventListener('visibilitychange',()=>{if(visible())poll();schedule()});
 window.addEventListener('offline',()=>{if(active)gateState(false,false,'Comments require an internet connection.');schedule()});
 window.addEventListener('online',()=>{if(active)poll();schedule()});
 drawIdentity();drawDraft();
 return {async activate(){active=true;try{await authorReady;if(await checkStatus()&&accepted&&active){if(!opened){opened=true;await reload(initialLink);initialLink=0}else await poll();refreshCounts(draft.tags)}}catch{gateState(false,false,navigator.onLine?'Comments are temporarily unavailable.':'Comments require an internet connection.')}schedule()},deactivate(){active=false;clearTimeout(timer);clearTimeout(searchTimer);clearTimeout(tagTimer);searchResults.hidden=true;tagSuggest.hidden=true;save()}};
}
window.STONE_COMMENTS={mount};
})();
