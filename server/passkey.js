'use strict';
// Face ID, Touch ID and fingerprint login (passkeys, WebAuthn) with Node's own crypto.
// The phone keeps the private key. This server only ever holds the public half.
const crypto=require('crypto');
const un=s=>Buffer.from(String(s||''),'base64url'),eq=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(a,b),sha=b=>crypto.createHash('sha256').update(b).digest();
const asked=new Map();
function ask(kind,who=''){const now=Date.now();for(const[k,v]of asked)if(v.until<now)asked.delete(k);if(asked.size>5000)asked.delete(asked.keys().next().value);
  const c=crypto.randomBytes(32).toString('base64url');asked.set(c,{kind,who,until:now+3e5});return c}
/* right question, asked by us, answered once, on our own address, with the face or finger actually checked */
function check(type,kind,who,clientData,auth,origin,host){
  let c;try{c=JSON.parse(clientData.toString('utf8'))}catch{return false}
  const a=c&&typeof c.challenge==='string'&&asked.get(c.challenge);if(a)asked.delete(c.challenge);
  return!!a&&a.until>Date.now()&&a.kind===kind&&a.who===who&&c.type===type&&c.origin===origin&&c.crossOrigin!==true&&auth.length>=37&&eq(auth.subarray(0,32),sha(host))&&(auth[32]&5)===5}
function add(b,who,origin,host){
  const cd=un(b.clientData),a=un(b.auth),der=un(b.key);if(!check('webauthn.create','add',who,cd,a,origin,host)||!(a[32]&64)||a.length<55)return null;
  const n=a.readUInt16BE(53);if(n<1||n>1023||a.length<55+n)return null;let k;try{k=crypto.createPublicKey({key:der,format:'der',type:'spki'})}catch{return null}
  const ec=k.asymmetricKeyType==='ec'&&k.asymmetricKeyDetails.namedCurve==='prime256v1',rsa=k.asymmetricKeyType==='rsa'&&k.asymmetricKeyDetails.modulusLength>=2048;if(!ec&&!rsa)return null;
  return{id:a.subarray(55,55+n).toString('base64url'),pub:der.toString('base64url'),count:a.readUInt32BE(33),at:Date.now()}}
function verify(b,cred,origin,host){
  const cd=un(b.clientData),a=un(b.auth);if(!check('webauthn.get','in','',cd,a,origin,host)||!cred)return false;
  try{if(!crypto.verify('sha256',Buffer.concat([a,sha(cd)]),crypto.createPublicKey({key:un(cred.pub),format:'der',type:'spki'}),un(b.sig)))return false}catch{return false}
  const n=a.readUInt32BE(33);if((n||cred.count)&&n<=cred.count)return false;cred.count=n;return true}
module.exports={ask,add,verify};
