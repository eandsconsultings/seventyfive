'use strict';
// Seventyfive: serves the app, accounts and syncing. Plain Node, no packages.
// Each person gets one folder: log.json plus their photos. Passwords are scrambled
// one way (scrypt), sessions and recovery codes are stored only as fingerprints.
const http=require('http'),fs=require('fs'),fsp=fs.promises,path=require('path'),crypto=require('crypto');
const DATA=process.env.DATA_DIR||path.join(__dirname,'..','data'),SITE=process.env.SITE_DIR||path.join(__dirname,'..','site'),PORT=+(process.env.PORT??8080);
const LIVE=process.env.NODE_ENV==='production',COOKIE=LIVE?'__Host-s75':'s75',DAYS=180,MAX_USERS=+process.env.MAX_USERS||100;
const LIMIT={tries:+process.env.TRIES||10,signups:+process.env.SIGNUPS||5};
fs.mkdirSync(path.join(DATA,'u'),{recursive:true});
const wp=require('./push.js'),VAPID=wp.keys(DATA),CONTACT=process.env.CONTACT||'https://github.com/eandsconsultings/seventyfive';
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const write=async(f,s)=>{const t=f+'.'+crypto.randomBytes(4).toString('hex')+'.tmp';await fsp.writeFile(t,s);await fsp.rename(t,f)};
const pk=require('./passkey.js');
/* the one address passkeys work on. On a test copy it is whatever localhost port is running. */
const HOME=process.env.ORIGIN||'',home=q=>{const o=HOME||(!LIVE?'http://'+q.headers.host:'');return o?[o,new URL(o).hostname]:null};
/* ---- people ---- */
const PF=path.join(DATA,'people.json');let P={users:{},sessions:{}};
try{P=JSON.parse(fs.readFileSync(PF,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const byEmail=new Map(Object.values(P.users).map(u=>[u.email,u]));
/* one save at a time, and a caller only hears "done" once its change is on disk */
let saving=null,again=null;
const saveP=()=>{if(saving)return again||(again=saving.catch(()=>{}).then(()=>{again=null;return saveP()}));return saving=write(PF,JSON.stringify(P)).finally(()=>{saving=null})};
const locks=new Map();
const lock=(id,fn)=>{const p=(locks.get(id)||Promise.resolve()).catch(()=>{}).then(fn);locks.set(id,p);p.catch(()=>{}).finally(()=>{if(locks.get(id)===p)locks.delete(id)});return p};
/* ---- passwords ---- */
let hashing=0;const line=[];
async function scrypt(pw,salt){if(hashing>=2){if(line.length>40)throw bad(503,'Busy right now. Try again in a minute.');await new Promise(r=>line.push(r))}hashing++;
  try{return await new Promise((ok,no)=>crypto.scrypt(pw,salt,32,{N:16384,r:8,p:2},(e,k)=>e?no(e):ok(k)))}finally{hashing--;const n=line.shift();if(n)n()}}
const makePw=async pw=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+(await scrypt(pw,s)).toString('hex')};
const NOBODY='00'.repeat(16)+':'+'00'.repeat(32);
const checkPw=async(pw,h)=>{const[s,k]=(h||NOBODY).split(':');const g=await scrypt(pw,Buffer.from(s,'hex'));return crypto.timingSafeEqual(g,Buffer.from(k,'hex'))&&!!h};
const AZ='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode=()=>{let c='';while(c.length<16){const b=crypto.randomBytes(1)[0];if(b<AZ.length*8)c+=AZ[b%AZ.length]}return c.match(/.{4}/g).join('-')};
const plain=c=>String(c).toUpperCase().replace(/[^A-Z0-9]/g,'');
/* ---- slowing down guesses: only wrong ones count ---- */
const hits=new Map();
const over=(k,max)=>{const h=hits.get(k);return !!h&&h.until>Date.now()&&h.n>=max};
const hit=(k,ms)=>{const h=hits.get(k);if(!h||h.until<Date.now())hits.set(k,{n:1,until:Date.now()+ms});else h.n++};
setInterval(()=>{const n=Date.now();for(const[k,h]of hits)if(h.until<n)hits.delete(k);let c=0;for(const k in P.sessions)if(P.sessions[k].until<n){delete P.sessions[k];c++}if(c)saveP().catch(()=>{})},3600e3).unref();
/* ---- requests ---- */
function bad(code,msg){const e=new Error(msg);e.http=code;return e}
const ipOf=q=>LIVE&&q.headers['fly-client-ip']||q.socket.remoteAddress||'';
const body=(q,max)=>new Promise((ok,no)=>{if(+q.headers['content-length']>max){no(bad(413,'That is too big.'));return q.resume()}const a=[];let n=0;q.on('data',c=>{n+=c.length;if(n>max){no(bad(413,'That is too big.'));q.removeAllListeners('data');q.resume()}else a.push(c)});q.on('end',()=>ok(Buffer.concat(a)));q.on('error',no)});
const json=async(q,max=20e3)=>{let j;try{j=JSON.parse((await body(q,max)).toString('utf8'))}catch(e){if(e.http)throw e;throw bad(400,'That did not come through right. Try again.')}if(!j||typeof j!=='object'||Array.isArray(j))throw bad(400,'That did not come through right. Try again.');return j};
const HEAD={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin','Permissions-Policy':'geolocation=(), microphone=()','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'self';script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';img-src 'self' data: blob:;connect-src 'self';object-src 'none';base-uri 'none';form-action 'self';frame-ancestors 'none'",...(LIVE?{'Strict-Transport-Security':'max-age=31536000'}:{})};
const send=(r,code,o,h={})=>{const s=JSON.stringify(o);r.writeHead(code,{...HEAD,'Content-Type':'application/json','Cache-Control':'no-store','Content-Length':Buffer.byteLength(s),...h});r.end(s)};
const cookie=(v,age)=>`${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${LIVE?'; Secure':''}`;
const token=q=>{const m=(q.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(COOKIE+'='));return m?sha(m.slice(COOKIE.length+1)):''};
const me=q=>{const s=P.sessions[token(q)];return s&&s.until>Date.now()&&P.users[s.u]||null};
const login=(u,how='pw')=>{const t=crypto.randomBytes(32).toString('base64url');P.sessions[sha(t)]={u:u.id,until:Date.now()+DAYS*864e5,at:Date.now(),how};return cookie(t,DAYS*86400)};
/* just proved it is them, minutes ago */
const fresh=(q,how)=>{const s=P.sessions[token(q)];return!!s&&s.at>Date.now()-6e5&&(!how||s.how===how)};
const endAll=(id,but)=>{for(const k in P.sessions)if(P.sessions[k].u===id&&k!==but)delete P.sessions[k]};
const email=v=>{const e=String(v??'').trim().toLowerCase();if(!/^[^\s@<>"']{1,64}@[^\s@<>"']{1,180}\.[^\s@<>"']{2,}$/.test(e))throw bad(400,'Enter a full email, like name@example.com.');return e};
const pass=v=>{if(typeof v!=='string'||v.length<10)throw bad(400,'Use at least 10 characters for the password.');if(v.length>200)throw bad(400,'That password is too long.');return v};
const dir=u=>path.join(DATA,'u',u.id),isDate=s=>/^\d{4}-\d\d-\d\d$/.test(s);
/* ---- merging: each field keeps whichever change is newer ---- */
const obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
function clean(d){if(!obj(d)||!obj(d.t))throw bad(400,'That did not come through right.');const o={t:{}};let n=0;for(const k of Object.keys(d.t)){if(!/^[A-Za-z0-9]{1,20}$/.test(k)||k==='t'||!Number.isFinite(d.t[k])||++n>60)throw bad(400,'That did not come through right.');o[k]=d[k]??null;o.t[k]=d.t[k]}return o}
function merge(a,b){const o={t:{}};for(const k of new Set([...Object.keys(a.t),...Object.keys(b.t)])){const w=(b.t[k]||0)>(a.t[k]||0)?b:a;o[k]=w[k]??null;o.t[k]=Math.max(a.t[k]||0,b.t[k]||0)}return o}
const same=(a,b)=>{const k=Object.keys(a.t);return k.length===Object.keys(b.t).length&&k.every(i=>a.t[i]===b.t[i])};
const readLog=async u=>{try{return JSON.parse(await fsp.readFile(path.join(dir(u),'log.json'),'utf8'))}catch(e){if(e.code==='ENOENT')return{seq:0,docs:{}};throw e}};

const API={
  'POST /api/signup':async(q,r)=>{const b=await json(q),ip='up:'+ipOf(q);if(over(ip,LIMIT.signups))throw bad(429,'Too many new accounts from here. Try again in an hour.');
    const e=email(b.email),p=pass(b.password);if(b.adult!==true)throw bad(400,'You need to be 18 or older to sign up.');
    if(byEmail.has(e)){hit(ip,3600e3);throw bad(409,'That email already has an account. Log in instead.')}
    if(byEmail.size>=MAX_USERS)throw bad(403,'Sign-ups are full right now.');
    hit(ip,3600e3);const code=newCode(),pw=await makePw(p);if(byEmail.has(e))throw bad(409,'That email already has an account. Log in instead.');
    const u={id:crypto.randomBytes(9).toString('hex'),email:e,pw,code:sha(plain(code)),at:Date.now()};P.users[u.id]=u;byEmail.set(e,u);const c=login(u);
    await fsp.mkdir(dir(u),{recursive:true});await saveP();send(r,200,{user:{id:u.id,email:e},code},{'Set-Cookie':c})},
  'POST /api/login':async(q,r)=>{const b=await json(q),e=String(b.email??'').trim().toLowerCase().slice(0,250),a='in:'+ipOf(q),k='in:'+e;
    if(over(a,LIMIT.tries*3)||over(k,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes, or use your recovery code.');
    const u=byEmail.get(e);if(!await checkPw(String(b.password??'').slice(0,200),u&&u.pw)){hit(a,9e5);hit(k,9e5);throw bad(401,'That email and password do not match.')}
    hits.delete(k);const c=login(u);await saveP();send(r,200,{user:{id:u.id,email:u.email},keys:(u.keys||[]).length},{'Set-Cookie':c})},
  'POST /api/reset':async(q,r)=>{const b=await json(q),e=String(b.email??'').trim().toLowerCase().slice(0,250),a='rc:'+ipOf(q);if(over(a,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes.');
    const p=pass(b.password),u=byEmail.get(e),g=sha(plain(b.code??''));if(!crypto.timingSafeEqual(Buffer.from(g),Buffer.from(u?u.code:sha('nobody')))||!u){hit(a,9e5);throw bad(401,'That email and recovery code do not match.')}
    u.pw=await makePw(p);const code=newCode();u.code=sha(plain(code));u.keys=[];endAll(u.id);hits.delete('in:'+e);const c=login(u);await saveP();send(r,200,{user:{id:u.id,email:u.email},code},{'Set-Cookie':c})},
  'POST /api/passkey/start':async(q,r)=>{const o=home(q);if(!o)throw bad(400,'Face ID is not available here.');send(r,200,{challenge:pk.ask('in'),host:o[1]})},
  'POST /api/passkey/login':async(q,r)=>{const b=await json(q),o=home(q),a='fk:'+ipOf(q);if(over(a,LIMIT.tries*3))throw bad(429,'Too many tries. Wait 15 minutes, or use your password.');
    const id=String(b.id||'').slice(0,1400);let u=null,c=null;if(id)for(const x of Object.values(P.users)){c=x.keys?.find(k=>k.id===id);if(c){u=x;break}}
    if(!o||!pk.verify(b,c,o[0],o[1])){hit(a,9e5);throw bad(401,u?'That did not work. Try again, or use your password.':'This one is not connected to an account any more. Use your password.')}
    const k=login(u,'key');await saveP();send(r,200,{user:{id:u.id,email:u.email},keys:u.keys.length},{'Set-Cookie':k})},
  'POST /api/logout':async(q,r)=>{const t=token(q);if(P.sessions[t]){delete P.sessions[t];await saveP()}send(r,200,{ok:true},{'Set-Cookie':cookie('',0)})},
  'GET /api/me':async(q,r)=>{const u=me(q);send(r,200,{user:u?{id:u.id,email:u.email}:null,keys:(u?.keys||[]).length})},
};
const MINE={
  'POST /api/passkey/new':async(q,r,u)=>{const b=await json(q),o=home(q),k='pw:'+u.id;if(!o)throw bad(400,'Face ID is not available here.');if(over(k,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes.');
    /* right after logging in is enough. Later, a phone left unlocked must not be able to add itself */
    if(!fresh(q)&&!await checkPw(String(b.password??'').slice(0,200),u.pw)){hit(k,9e5);throw bad(403,b.password?'That is not your password.':'Enter your password first.')}
    send(r,200,{challenge:pk.ask('add',u.id),host:o[1],user:Buffer.from(u.id).toString('base64url'),email:u.email,have:(u.keys||[]).map(x=>x.id)})},
  'POST /api/passkey/add':async(q,r,u)=>{const b=await json(q),o=home(q),c=o&&pk.add(b,u.id,o[0],o[1]);if(!c)throw bad(400,'That did not go through. Try again.');if(Object.values(P.users).some(x=>x.keys?.some(k=>k.id===c.id)))throw bad(409,'That is already set up.');
    u.keys=[...(u.keys||[]),c].slice(-10);await saveP();send(r,200,{keys:u.keys.length})},
  'POST /api/passkey/off':async(q,r,u)=>{u.keys=[];await saveP();send(r,200,{keys:0})},
  'POST /api/password':async(q,r,u)=>{const b=await json(q),k='pw:'+u.id;if(over(k,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes.');const p=pass(b.next);if(!fresh(q,'key')&&!await checkPw(String(b.password??'').slice(0,200),u.pw)){hit(k,9e5);throw bad(403,'That is not your current password.')}
    u.pw=await makePw(p);endAll(u.id,token(q));await saveP();send(r,200,{ok:true})},
  'POST /api/code':async(q,r,u)=>{const b=await json(q),k='pw:'+u.id;if(over(k,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes.');if(!fresh(q,'key')&&!await checkPw(String(b.password??'').slice(0,200),u.pw)){hit(k,9e5);throw bad(403,'That is not your password.')}
    const code=newCode();u.code=sha(plain(code));await saveP();send(r,200,{code})},
  'POST /api/delete':async(q,r,u)=>{const b=await json(q),k='pw:'+u.id;if(over(k,LIMIT.tries))throw bad(429,'Too many wrong tries. Wait 15 minutes.');if(!await checkPw(String(b.password??'').slice(0,200),u.pw)){hit(k,9e5);throw bad(403,'That is not your password.')}
    await lock(u.id,async()=>{endAll(u.id);delete P.users[u.id];byEmail.delete(u.email);await saveP();await fsp.rm(dir(u),{recursive:true,force:true})});send(r,200,{ok:true},{'Set-Cookie':cookie('',0)})},
  'POST /api/sync':async(q,r,u)=>{const b=await json(q,6e6),inn=obj(b.docs)?b.docs:{},since=Number.isFinite(b.since)?b.since:0,keys=Object.keys(inn);
    for(const k of keys){if(k!=='p'&&!isDate(k))throw bad(400,'That did not come through right.');if(JSON.stringify(inn[k]).length>12e4)throw bad(413,'One day is too big to save.');inn[k]=clean(inn[k])}
    await lock(u.id,async()=>{if(!P.users[u.id])throw bad(401,'Log in again.');const L=await readLog(u);let ch=false;
      for(const k of keys){const o=L.docs[k],m=o?merge(o.v,inn[k]):inn[k];if(!o||!same(m,o.v)){L.docs[k]={v:m,s:++L.seq};ch=true}}
      if(Object.keys(L.docs).length>1500)throw bad(413,'This account is full.');
      if(ch){await fsp.mkdir(dir(u),{recursive:true});await write(path.join(dir(u),'log.json'),JSON.stringify(L))}
      if(L.docs.p&&(ch||!u.rem)){const was=JSON.stringify([u.rem,u.run]);setRem(u,L.docs.p.v);if(was!==JSON.stringify([u.rem,u.run]))await saveP()}
      const out={};for(const k in L.docs)if((L.docs[k].s>since||since>L.seq)&&!(inn[k]&&same(inn[k],L.docs[k].v)))out[k]=L.docs[k].v;
      send(r,200,{docs:out,seq:L.seq})})},
};
/* ---- reminders ---- */
const TASKS={w0:['Workout 1','45 minutes, one straight session.'],w1:['Workout 2','45 minutes. At least one of the two has to be outside.'],photo:['Take progress picture','Same spot, same light.'],water:['Water',''],pages:['Reading',''],diet:['Diet','Check it off if you stuck to your plan.'],clean:['No cheat meals, no alcohol','Check it off for today.'],wt:['Weigh in','Snap the scale or type it in.']};
const HM=/^([01]\d|2[0-3]):[0-5]\d$/;
function setRem(u,p){const o={};for(const k in TASKS){const a=p['rem'+k];if(Array.isArray(a)){const g=[...new Set(a.filter(t=>typeof t==='string'&&HM.test(t)))].slice(0,10);if(g.length)o[k]=g}}
  u.rem=o;u.run={start:isDate(p.start||'')?p.start:'',roll:Number.isInteger(p.roll)&&p.roll>=0&&p.roll<=12?p.roll:3,goal:Number.isFinite(p.goal)?p.goal:128}}
const clocks=new Map();const clock=tz=>{let c=clocks.get(tz);if(!c){c=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});clocks.set(tz,c)}return c};
const local=(tz,ms)=>{const o={};for(const x of clock(tz).formatToParts(ms))o[x.type]=x.value;return{day:`${o.year}-${o.month}-${o.day}`,hm:`${o.hour}:${o.minute}`}};
const back=d=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-1);return x.toISOString().slice(0,10)};
function isDone(k,x,run){if(!x)return false;if(x.ok)return true;if(k==='w0'||k==='w1'){const w=x[k];return!!w&&(w.min>=45||(w.run&&Date.now()-w.run>=27e5))}if(k==='water')return(x.oz||0)>=run.goal;if(k==='pages')return(x.pages||0)>=10;return!!x[k]}
async function tell(u,msg){let ok=0,gone=false;for(const s of[...u.subs||[]]){let c=0;try{c=await wp.push(s,msg,VAPID,CONTACT)}catch(e){console.error('push',e.message)}if(c>=200&&c<300)ok++;else if(c===404||c===410){u.subs=u.subs.filter(y=>y!==s);gone=true}else if(c)console.error('push answered',c)}if(gone)await saveP();return ok}
let last=Date.now(),ticking=false;
async function tick(){if(ticking)return;ticking=true;try{
  const now=Date.now(),from=Math.max(last,now-10*6e4);last=now;const mins=[];for(let m=Math.floor(from/6e4)+1;m<=Math.floor(now/6e4);m++)mins.push(m*6e4);if(!mins.length)return;
  for(const u of Object.values(P.users)){if(!u.subs?.length||!u.rem||!u.run?.start)continue;let L=null;
    for(const ms of mins){const t=local(u.tz||'America/New_York',ms),day=+t.hm.slice(0,2)<u.run.roll?back(t.day):t.day,n=Math.round((Date.parse(day)-Date.parse(u.run.start))/864e5)+1;if(n<1||n>75)continue;
      for(const k in u.rem)if(u.rem[k].includes(t.hm)){L=L||await readLog(u);const x=L.docs[day]?.v;if(isDone(k,x,u.run))continue;
        const[a,b]=TASKS[k],text=k==='water'?`${Math.max(0,u.run.goal-(x?.oz||0))} oz to go. Spread it out.`:k==='pages'?`${Math.max(0,10-(x?.pages||0))} pages to go.`:b;
        await tell(u,{title:a,body:text,tag:k,day:n}).catch(e=>console.error('push',e.message))}}}
}catch(e){console.error('reminders',e.message)}finally{ticking=false}}
setInterval(tick,+process.env.TICK||15e3).unref();
Object.assign(MINE,{
  'GET /api/push':async(q,r,u)=>send(r,200,{key:VAPID.pub,on:(u.subs||[]).length}),
  'POST /api/push/on':async(q,r,u)=>{const b=await json(q),s=obj(b.sub)?{endpoint:String(b.sub.endpoint||''),p256dh:String(b.sub.p256dh||''),auth:String(b.sub.auth||'')}:null;if(!s||!wp.valid(s))throw bad(400,'This phone could not be set up for reminders.');
    let tz='America/New_York';try{clock(String(b.tz).slice(0,60));tz=String(b.tz).slice(0,60)}catch{}
    for(const o of Object.values(P.users))if(o!==u&&o.subs)o.subs=o.subs.filter(y=>y.endpoint!==s.endpoint);
    u.tz=tz;u.subs=[...(u.subs||[]).filter(y=>y.endpoint!==s.endpoint),s].slice(-5);await saveP();send(r,200,{ok:true})},
  'POST /api/push/off':async(q,r,u)=>{const b=await json(q);u.subs=(u.subs||[]).filter(y=>y.endpoint!==b.endpoint);await saveP();send(r,200,{ok:true})},
  'POST /api/push/test':async(q,r,u)=>{const k='pt:'+u.id;if(over(k,6))throw bad(429,'That is enough tests for now.');hit(k,6e5);const n=await tell(u,{title:'Reminders are on',body:'This is what they look like.',tag:'test'});if(!n)throw bad(400,'The test did not go through. Turn reminders off and on again.');send(r,200,{ok:true})},
});
async function photo(q,r,u,d){const f=path.join(dir(u),d+'.jpg');
  if(q.method==='GET'){let b;try{b=await fsp.readFile(f)}catch{throw bad(404,'No photo for that day.')}r.writeHead(200,{...HEAD,'Content-Type':'image/jpeg','Cache-Control':'private, no-store','Content-Length':b.length});return r.end(b)}
  if(q.method==='DELETE'){await lock(u.id,()=>fsp.rm(f,{force:true}));return send(r,200,{ok:true})}
  if(q.method!=='PUT')throw bad(405,'Not allowed.');
  const b=await body(q,1.5e6);if(b.length<200||b[0]!==0xff||b[1]!==0xd8||b[2]!==0xff)throw bad(400,'That is not a photo.');
  await lock(u.id,async()=>{if(!P.users[u.id])throw bad(401,'Log in again.');await fsp.mkdir(dir(u),{recursive:true});const n=(await fsp.readdir(dir(u))).filter(x=>x.endsWith('.jpg'));if(n.length>=800&&!n.includes(d+'.jpg'))throw bad(413,'This account is full of photos.');await write(f,b)});send(r,200,{ok:true})}
/* ---- the app's own files, loaded once ---- */
const TYPE={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.bin':'application/octet-stream','.txt':'text/plain; charset=utf-8'};
const files={};const h=crypto.createHash('sha256');for(const n of fs.readdirSync(SITE).sort()){const b=fs.readFileSync(path.join(SITE,n));files['/'+n]={b,type:TYPE[path.extname(n)]||'application/octet-stream'};h.update(b)}
const VERSION=h.digest('hex').slice(0,10);files['/sw.js'].b=Buffer.from(files['/sw.js'].b.toString().replace("VERSION='dev'",`VERSION='${VERSION}'`));/* a new logo gets a new address, which is what makes phones and computers notice it */
const ih=crypto.createHash('sha256');for(const k in files)if(/^\/icon-/.test(k))ih.update(files[k].b);const ICON=ih.digest('hex').slice(0,8);
for(const k of['/index.html','/manifest.webmanifest'])files[k].b=Buffer.from(files[k].b.toString().replace(/"(icon-[a-z0-9]+\.png)"/g,`"$1?v=${ICON}"`).replace("ICON='dev'",`ICON='${ICON}'`));
files['/']=files['/index.html'];
for(const k in files)files[k].tag='"'+sha(files[k].b).slice(0,20)+'"';

async function handle(q,r){
  let p;try{p=new URL(q.url,'http://x').pathname}catch{throw bad(400,'Bad address.')}
  if(p==='/healthz')return send(r,200,{ok:true,version:VERSION});
  if(p.startsWith('/api/')){
    if(q.method!=='GET'){/* only this app's own pages may change anything */
      const o=q.headers.origin;if(q.headers['x-app']!=='75'||(o&&new URL(o==='null'?'http://null':o).host!==q.headers.host))throw bad(403,'Not allowed.')}
    const k=q.method+' '+p;if(Object.hasOwn(API,k))return API[k](q,r);
    const m=/^\/api\/photo\/(\d{4}-\d\d-\d\d[wbcd]?)$/.exec(p);if(!m&&!Object.hasOwn(MINE,k))throw bad(404,'Not found.');
    const u=me(q);if(!u)throw bad(401,'Log in again.');return m?photo(q,r,u,m[1]):MINE[k](q,r,u)}
  if(q.method!=='GET'&&q.method!=='HEAD')throw bad(405,'Not allowed.');
  const f=Object.hasOwn(files,p)&&files[p];if(!f)throw bad(404,'Not found.');
  const H={...HEAD,'Content-Type':f.type,ETag:f.tag,'Cache-Control':'no-cache'};if(q.headers['if-none-match']===f.tag){r.writeHead(304,H);return r.end()}
  r.writeHead(200,{...H,'Content-Length':f.b.length});r.end(q.method==='HEAD'?undefined:f.b)}
const srv=http.createServer((q,r)=>handle(q,r).catch(e=>{if(!e.http)console.error(new Date().toISOString(),q.method,(q.url||'').split('?')[0],e.message);if(r.headersSent)return r.destroy();send(r,e.http||500,{error:e.http?e.message:'Something went wrong on our side. Your log is still on your phone.'})}));
srv.requestTimeout=60e3;srv.headersTimeout=15e3;
srv.listen(PORT,()=>console.log('listening',srv.address().port));
for(const s of['SIGTERM','SIGINT'])process.on(s,()=>{srv.close(()=>process.exit(0));setTimeout(()=>process.exit(0),4000).unref()});
