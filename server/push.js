'use strict';
// Phone notifications (Web Push, RFC 8291 and 8292) with nothing but Node's own crypto.
const crypto=require('crypto'),fs=require('fs'),path=require('path');
const b64=b=>Buffer.from(b).toString('base64url'),un=s=>Buffer.from(String(s),'base64url');
/* only the real push services, so a made-up address can't make this server call anything else */
const HOSTS=/^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$|^[a-z0-9.-]+\.notify\.windows\.com$/;
const TEST=process.env.NODE_ENV!=='production'&&process.env.PUSH_TEST_HOST;
function valid(s){try{const u=new URL(s.endpoint);return s.endpoint.length<1000&&((u.protocol==='https:'&&!u.port&&HOSTS.test(u.hostname))||(!!TEST&&u.host===TEST))&&un(s.p256dh).length===65&&un(s.p256dh)[0]===4&&un(s.auth).length===16}catch{return false}}
function keys(dir){const f=path.join(dir,'push-keys.json');try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  const e=crypto.createECDH('prime256v1');e.generateKeys();let d=e.getPrivateKey();d=Buffer.concat([Buffer.alloc(32-d.length),d]);const k={pub:b64(e.getPublicKey()),priv:b64(d)};fs.writeFileSync(f,JSON.stringify(k),{mode:0o600});return k}
function seal(text,sub,salt=crypto.randomBytes(16),as=null){
  if(!as){as=crypto.createECDH('prime256v1');as.generateKeys()}
  const ua=un(sub.p256dh),pub=as.getPublicKey(),hk=(ikm,s,info,n)=>Buffer.from(crypto.hkdfSync('sha256',ikm,s,info,n));
  const ikm=hk(as.computeSecret(ua),un(sub.auth),Buffer.concat([Buffer.from('WebPush: info\0'),ua,pub]),32);
  const c=crypto.createCipheriv('aes-128-gcm',hk(ikm,salt,'Content-Encoding: aes128gcm\0',16),hk(ikm,salt,'Content-Encoding: nonce\0',12));
  const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
  return Buffer.concat([salt,rs,Buffer.from([65]),pub,c.update(Buffer.concat([Buffer.from(text),Buffer.from([2])])),c.final(),c.getAuthTag()])}
function pass(endpoint,k,contact){
  const p=un(k.pub),key=crypto.createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(p.subarray(1,33)),y:b64(p.subarray(33)),d:k.priv}});
  const h=b64(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:contact}));
  return`vapid t=${h}.${b64(crypto.sign('sha256',Buffer.from(h),{key,dsaEncoding:'ieee-p1363'}))}, k=${k.pub}`}
async function push(sub,msg,k,contact){
  const r=await fetch(sub.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10e3),headers:{TTL:'3600',Urgency:'high','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',Authorization:pass(sub.endpoint,k,contact)},body:seal(JSON.stringify(msg),sub)});
  await r.arrayBuffer().catch(()=>{});return r.status}
module.exports={valid,keys,seal,push};
