// Tries to break into and break the server. Runs on a throwaway copy only.
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),crypto=require('crypto');
const wp0=path.join(__dirname,'..','server','push.js');let fails=0;const ok=(n,c)=>{console.log(c?'ok  ':'FAIL',n);if(!c)fails++};
(async()=>{
const DATA=fs.mkdtempSync(path.join(os.tmpdir(),'s75-'));let got=[];
const fake=http.createServer((q,r)=>{const a=[];q.on('data',c=>a.push(c)).on('end',()=>{got.push({h:q.headers,b:Buffer.concat(a)});r.writeHead(q.url==='/gone'?410:201);r.end()})});await new Promise(r=>fake.listen(0,'127.0.0.1',r));const PH='127.0.0.1:'+fake.address().port;
const boot=(x={})=>new Promise(r=>{const p=spawn('node',[path.join(__dirname,'..','server','server.js')],{env:{...process.env,DATA_DIR:DATA,PORT:'0',NODE_ENV:'test',SIGNUPS:'4',TRIES:'5',PUSH_TEST_HOST:PH,TICK:'300',...x}});p.stdout.once('data',d=>r([p,+String(d).match(/\d+/)[0]]));p.stderr.on('data',d=>process.stderr.write(d))});
let[srv,port]=await boot();let U=`http://127.0.0.1:${port}`;
const call=async(m,p,b,h={})=>{const r=await fetch(U+p,{method:m,headers:{'X-App':'75','Content-Type':'application/json',...h},body:b===undefined?undefined:typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b)});let j=null;const t=Buffer.from(await r.arrayBuffer());try{j=JSON.parse(t)}catch{}return{s:r.status,j,t,h:r.headers,c:(r.headers.get('set-cookie')||'').split(';')[0]}};
const join=async(e,p='long enough 75')=>{const r=await call('POST','/api/signup',{email:e,password:p,adult:true});return{...r,C:{Cookie:r.c}}};
const a=await join('a@example.com'),b=await join('b@example.com');ok('two people can join',a.s===200&&b.s===200);
const DAY='2027-01-01',doc=o=>({...o,t:Object.fromEntries(Object.keys(o).map(k=>[k,5]))});
ok('strangers get nothing',(await Promise.all([['POST','/api/sync',{}],['GET','/api/photo/'+DAY],['PUT','/api/photo/'+DAY,'x'],['POST','/api/password',{}],['POST','/api/delete',{}],['POST','/api/code',{}],['GET','/api/push'],['POST','/api/push/on',{}],['POST','/api/push/test',{}]].map(x=>call(...x)))).every(r=>r.s===401));
await call('POST','/api/sync',{docs:{[DAY]:doc({note:'private to a'})}},a.C);const jpg=Buffer.concat([Buffer.from([255,216,255,224]),Buffer.alloc(900,7)]);
ok('photo saves and comes back',(await call('PUT','/api/photo/'+DAY,jpg,a.C)).s===200&&(await call('GET','/api/photo/'+DAY,undefined,a.C)).t.equals(jpg));ok('scale picture too',(await call('PUT','/api/photo/'+DAY+'w',jpg,a.C)).s===200);
const bs=await call('POST','/api/sync',{since:0},b.C);ok('b cannot see a',!Object.keys(bs.j.docs).length&&(await call('GET','/api/photo/'+DAY,undefined,b.C)).s===404);
ok('file names cannot wander',(await Promise.all(['/api/photo/..%2f..%2fpeople.json','/api/photo/../people.json','/../data/people.json','/..%2fserver%2fserver.js','/server/server.js','/people.json','/constructor','/__proto__'].map(p=>call('GET',p,undefined,a.C)))).every(r=>r.s===404));
ok('another website cannot act',(await call('POST','/api/sync',{},{...a.C,Origin:'https://evil.example'})).s===403&&(await call('POST','/api/sync',{},{...a.C,'X-App':''})).s===403&&(await call('POST','/api/sync',{},{...a.C,Origin:'null'})).s===403);
const junk=await Promise.all(['','null','[]','{','"x"','{"docs":5}','{"docs":{"2027-01-01":null}}','{"docs":{"2027-01-01":{"t":{"__proto__":1,"x-y":2}}}}','{"docs":{"../x":{"t":{}}}}','{"docs":{"p":{"t":{"a":"x"}}}}'].map(x=>call('POST','/api/sync',x,a.C)));ok('broken requests get a polite no '+junk.map(r=>r.s),junk.every(r=>r.s<500));
ok('too big is refused',(await call('POST','/api/sync',{docs:{[DAY]:doc({note:'x'.repeat(2e5)})}},a.C)).s===413&&(await call('PUT','/api/photo/'+DAY,Buffer.alloc(2e6,1),a.C).catch(()=>({s:413}))).s===413);
ok('not-a-photo is refused',(await call('PUT','/api/photo/'+DAY,Buffer.from('<script>'.repeat(99)),a.C)).s===400);
ok('bad sign-ups',(await call('POST','/api/signup',{email:'x',password:'long enough 75',adult:true})).s===400&&(await call('POST','/api/signup',{email:'c@example.com',password:'short',adult:true})).s===400&&(await call('POST','/api/signup',{email:'c@example.com',password:'long enough 75'})).s===400);
ok('same email twice',(await join('A@example.com ')).s===409);
const raw=fs.readFileSync(path.join(DATA,'people.json'),'utf8');ok('no password, code or session readable on disk',!raw.includes('long enough')&&!raw.includes(a.j.code)&&!raw.includes(a.j.code.replace(/-/g,''))&&!raw.includes(a.c.split('=')[1]));
ok('cookie is locked down',/HttpOnly/.test(a.h.get('set-cookie'))&&/SameSite=Lax/.test(a.h.get('set-cookie')));ok('safety headers',['content-security-policy','x-content-type-options','x-frame-options'].every(k=>a.h.get(k)));
const t=async e=>{const s=performance.now();await call('POST','/api/login',{email:e,password:'nope nope nope'});return performance.now()-s};await t('b@example.com');const t1=await t('b@example.com'),t2=await t('nobody@example.com');ok(`unknown email takes as long (${t1|0} and ${t2|0} ms)`,t2>t1*.5);
for(let i=0;i<4;i++)await call('POST','/api/login',{email:'b@example.com',password:'guess'+i});ok('guessing gets slowed down',(await call('POST','/api/login',{email:'b@example.com',password:'guess'})).s===429);
ok('recovery code clears the block',(await call('POST','/api/reset',{email:'b@example.com',code:b.j.code,password:'another long one'})).s===200);ok('a used code is dead',(await call('POST','/api/reset',{email:'b@example.com',code:b.j.code,password:'another long one'})).s===401);ok('other logins ended',(await call('POST','/api/sync',{},b.C)).s===401);
ok('wrong current password',(await call('POST','/api/password',{password:'x',next:'yet another long one'},a.C)).s===403);
/* merging and doing it at once */
await Promise.all([...Array(12)].map((_,i)=>call('POST','/api/sync',{docs:{[DAY]:{['f'+i]:i,t:{['f'+i]:9}}}},a.C)));const m=(await call('POST','/api/sync',{since:0},a.C)).j.docs[DAY];ok('twelve saves at once all land',[...Array(12).keys()].every(i=>m['f'+i]===i)&&m.note==='private to a');
await call('POST','/api/sync',{docs:{[DAY]:{note:'older',t:{note:1}}}},a.C);ok('an older change never wins',(await call('POST','/api/sync',{since:0},a.C)).j.docs[DAY].note==='private to a');
/* reminders */
const ua=crypto.createECDH('prime256v1');ua.generateKeys();const sub=p=>({endpoint:`http://${PH}${p}`,p256dh:ua.getPublicKey('base64url'),auth:crypto.randomBytes(16).toString('base64url')});
ok('reminders only go to real push services',(await Promise.all(['https://evil.example/x','http://169.254.169.254/latest','https://web.push.apple.com.evil.example/','https://web.push.apple.com:8443/'].map(endpoint=>call('POST','/api/push/on',{sub:{...sub('/x'),endpoint}},a.C)))).every(r=>r.s===400));
await call('POST','/api/push/on',{sub:sub('/ok'),tz:'UTC'},a.C);ok('test alert arrives, sealed',(await call('POST','/api/push/test',{},a.C)).s===200&&got.length===1&&got[0].h['content-encoding']==='aes128gcm'&&!got[0].b.includes('Reminders')&&/^vapid t=/.test(got[0].h.authorization));
const soon=new Date(Date.now()+6e4).toISOString(),hm=soon.slice(11,16),td=soon.slice(0,10),yd=new Date(Date.now()-864e5).toISOString().slice(0,10);got=[];
await call('POST','/api/sync',{docs:{p:{start:yd,roll:0,remw0:[hm],remwater:[hm],rempages:[hm,'99:99',5],t:{start:5,roll:5,remw0:5,remwater:5,rempages:5}},[td]:{pages:10,oz:80,t:{pages:5,oz:5}}}},a.C);
const end=Date.now()+75e3;while(Date.now()<end&&got.length<2)await new Promise(r=>setTimeout(r,300));await new Promise(r=>setTimeout(r,1200));ok('due reminders go out once, finished tasks are skipped ('+got.length+')',got.length===2);
await call('POST','/api/push/on',{sub:sub('/gone'),tz:'bad/zone'},a.C);await call('POST','/api/push/test',{},a.C);ok('a dead phone is forgotten',(await call('GET','/api/push',undefined,a.C)).j.on===1);
/* restart keeps everything */
srv.kill();await new Promise(r=>srv.once('exit',r));[srv,port]=await boot();U=`http://127.0.0.1:${port}`;ok('restart keeps people and logs',(await call('POST','/api/sync',{since:0},a.C)).j.docs[DAY].note==='private to a');
ok('delete removes it all',(await call('POST','/api/delete',{password:'long enough 75'},a.C)).s===200&&(await call('POST','/api/sync',{},a.C)).s===401&&!fs.readdirSync(path.join(DATA,'u')).some(d=>fs.existsSync(path.join(DATA,'u',d,DAY+'.jpg'))));
await join('d@example.com');await join('e@example.com');await join('f@example.com');ok('too many sign-ups from one place',(await join('g@example.com')).s!==200||(await join('h@example.com')).s===429);
ok('never leaves half-written files',!fs.readdirSync(DATA).some(f=>f.endsWith('.tmp')));
srv.kill();fake.close();process.exit(fails?1:0)})();
