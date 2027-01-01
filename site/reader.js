// Reads the number off a scale's display, on the phone itself. The picture is never sent anywhere to be read.
// A small network trained on made-up displays; reader.bin holds its weights.
(()=>{
const H=32,W=128,CH=[1,16,32,48,64],ABC='0123456789.';let net=null;
async function load(){if(net)return net;const b=await(await fetch('reader.bin')).arrayBuffer(),n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o={};let p=4+n;
  for(const[k,len,sc]of h){const q=new Int8Array(b,p,len),f=new Float32Array(len);for(let i=0;i<len;i++)f[i]=q[i]*sc;o[k]=f;p+=len}return net=o}
function conv(x,h,w,ci,co,K,B){const y=new Float32Array(h*w*co);
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){const o=(r*w+c)*co;for(let j=0;j<co;j++)y[o+j]=B[j];
    for(let a=-1;a<2;a++){const rr=r+a;if(rr<0||rr>=h)continue;for(let b=-1;b<2;b++){const cc=c+b;if(cc<0||cc>=w)continue;const s=(rr*w+cc)*ci,k0=((a+1)*3+b+1)*ci*co;
      for(let i=0;i<ci;i++){const v=x[s+i];if(v===0)continue;const k=k0+i*co;for(let j=0;j<co;j++)y[o+j]+=v*K[k+j]}}}
    for(let j=0;j<co;j++)if(y[o+j]<0)y[o+j]=0}return y}
function pool(x,h,w,c,ph,pw){const hh=h/ph,ww=w/pw,y=new Float32Array(hh*ww*c).fill(-1e9);for(let r=0;r<h;r++)for(let q=0;q<w;q++){const o=((r/ph|0)*ww+(q/pw|0))*c,s=(r*w+q)*c;for(let j=0;j<c;j++)if(x[s+j]>y[o+j])y[o+j]=x[s+j]}return y}
function conv1(x,w,ci,co,K,B,n,dl){const y=new Float32Array(w*co),m=n>>1;for(let c=0;c<w;c++){const o=c*co;for(let j=0;j<co;j++)y[o+j]=B[j];for(let a=0;a<n;a++){const q=c+(a-m)*dl;if(q<0||q>=w)continue;for(let i=0;i<ci;i++){const v=x[q*ci+i],k=(a*ci+i)*co;if(v)for(let j=0;j<co;j++)y[o+j]+=v*K[k+j]}}for(let j=0;j<co;j++)if(y[o+j]<0)y[o+j]=0}return y}
function run(n,g){let m=0,s=0;for(const v of g)m+=v;m/=g.length;for(const v of g)s+=(v-m)**2;s=Math.sqrt(s/g.length)+4;let x=Float32Array.from(g,v=>(v-m)/s),h=H,w=W;
  for(let i=0;i<4;i++){x=conv(x,h,w,CH[i],CH[i+1],n['c'+i],n['b'+i]);const p=i<2?2:1;x=pool(x,h,w,CH[i+1],2,p);h/=2;w/=p}
  const t=new Float32Array(w*h*64);for(let c=0;c<w;c++)for(let r=0;r<h;r++)for(let j=0;j<64;j++)t[c*h*64+r*64+j]=x[(r*w+c)*64+j];
  const y=conv1(conv1(t,w,128,64,n.r,n.rb,3,1),w,64,64,n.r2,n.r2b,5,3),out=[];
  for(let c=0;c<w;c++){const l=Array.from(n.ob);for(let i=0;i<64;i++){const v=y[c*64+i];if(v)for(let j=0;j<12;j++)l[j]+=v*n.o[i*12+j]}const mx=Math.max(...l),e=l.map(v=>Math.exp(v-mx)),z=e.reduce((a,b)=>a+b);out.push(e.map(v=>v/z))}
  let txt='',cf=1,last=0,best=0;for(const r of out){const k=r.indexOf(Math.max(...r));if(k!==last){if(last)cf=Math.min(cf,best);best=0;if(k)txt+=ABC[k-1]}if(k)best=Math.max(best,r[k]);last=k}if(last)cf=Math.min(cf,best);return{txt,cf:txt?cf:0}}
/* same shape the network practised on: 32 tall, up to 128 wide, edges carried outward */
function gray(im,x,y,w,h){const k=Math.min(H/h,W/w),c=document.createElement('canvas');c.width=W;c.height=H;const q=c.getContext('2d',{willReadFrequently:true});q.imageSmoothingQuality='high';
  const dw=w*k,dh=h*k,px=(W-dw)/2/k,py=(H-dh)/2/k;q.fillStyle='#888';q.fillRect(0,0,W,H);
  /* shrink in steps so thin segments are not lost */
  let s=document.createElement('canvas'),sw=Math.round(w+2*px),sh=Math.round(h+2*py);s.width=Math.max(W,Math.min(sw,1024));s.height=Math.max(H,Math.round(s.width*H/W));const z=s.getContext('2d');z.imageSmoothingQuality='high';
  const ix=Math.max(0,x-px),iy=Math.max(0,y-py),ex=Math.min(im.width,x+w+px),ey=Math.min(im.height,y+h+py),f=s.width/sw;z.drawImage(im,x-px<0?0:ix,iy,ex-ix,ey-iy,(ix-(x-px))*f,(iy-(y-py))*f,(ex-ix)*f,(ey-iy)*f);
  const miss=(ex-ix)<sw-1||(ey-iy)<sh-1;while(s.width>W*2){const t=document.createElement('canvas');t.width=s.width>>1;t.height=s.height>>1;const u=t.getContext('2d');u.imageSmoothingQuality='high';u.drawImage(s,0,0,t.width,t.height);s=t}
  q.drawImage(s,0,0,W,H);const d=q.getImageData(0,0,W,H).data,g=new Float32Array(W*H);for(let i=0;i<g.length;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  if(miss){const x0=Math.ceil((ix-(x-px))*k),x1=Math.floor((ex-(x-px))*k)-1,y0=Math.ceil((iy-(y-py))*k),y1=Math.floor((ey-(y-py))*k)-1;for(let r=0;r<H;r++)for(let c2=0;c2<W;c2++)g[r*W+c2]=g[Math.min(y1,Math.max(y0,r))*W+Math.min(x1,Math.max(x0,c2))]}
  return g}
/* several slightly different looks at the same spot, then a vote */
window.readScale=async(im,b)=>{const n=await load(),votes={};for(const[dx,dy,k]of[[0,0,1],[0,0,1.12],[0,0,.93],[.02,.04,1.05],[-.02,-.04,1.05]]){const w=b.w*k,h=b.h*k,r=run(n,gray(im,b.x+(b.w-w)/2+b.w*dx,b.y+(b.h-h)/2+b.h*dy,w,h));if(r.txt)(votes[r.txt]=votes[r.txt]||[]).push(r.cf)}
  const t=Object.entries(votes).map(([t,c])=>[t,c.reduce((a,b)=>a+b)/5]).sort((a,b)=>b[1]-a[1])[0];return t?{text:t[0],sure:t[1]}:{text:'',sure:0}};
/* look over the whole picture. The real number is the one that many overlapping spots agree on. */
window.findScale=async(im,good,stop)=>{const n=await load(),c=document.createElement('canvas');c.width=96;c.height=Math.round(96*im.height/im.width);const q=c.getContext('2d',{willReadFrequently:true});q.drawImage(im,0,0,c.width,c.height);const d=q.getImageData(0,0,c.width,c.height).data,L=[];
  for(const w of[.5,.66,.38,.28,.84,.2]){const h=w*im.width/3.1/im.height;if(h>.6)continue;for(let y=.06;y+h<.96;y+=h*.36)for(let x=.04;x+w<.97;x+=w*.2){
    let a=0,b=0,k=0;for(let r=y*c.height|0;r<(y+h)*c.height;r+=1)for(let z=x*c.width|0;z<(x+w)*c.width;z+=2){const v=d[(r*c.width+z)*4+1]||0;a+=v;b+=v*v;k++}const sd=Math.sqrt(Math.max(0,b/k-(a/k)**2));if(sd>7)L.push({x,y,w,h,s:Math.hypot(x+w/2-.5,(y+h/2-.47)*.8)+(w===.2?.25:0)})}}
  L.sort((a,b)=>a.s-b.s);const V={},t0=Date.now();let m=0;
  for(const b of L){if(m++%6===0){await new Promise(r=>setTimeout(r));if(stop()||Date.now()-t0>5000)break}
    const r=run(n,gray(im,b.x*im.width,b.y*im.height,b.w*im.width,b.h*im.height));if(r.cf<.8)continue;const g=good(r.txt);if(!g)continue;const e=V[g]||(V[g]={n:0,cf:0,b,x:0,y:0,k:0});e.n+=r.cf*(r.txt.includes('.')?1:.6);e.x+=b.x+b.w/2;e.y+=b.y+b.h/2;e.k++;if(r.cf>e.cf){e.cf=r.cf;e.b=b}if(e.n>3.4&&m>20&&!Object.values(V).some(o=>o!==e&&o.n>e.n*.5))break}
  const o=Object.entries(V).sort((a,b)=>b[1].n-a[1].n);return o.length&&o[0][1].n>1.5&&(!o[1]||o[0][1].n>o[1][1].n*1.25)?(e=>({text:o[0][0],box:{...e.b,x:Math.max(0,Math.min(1-e.b.w,e.x/e.k-e.b.w/2)),y:Math.max(0,Math.min(1-e.b.h,e.y/e.k-e.b.h/2))}}))(o[0][1]):null};
window.readGray=async g=>run(await load(),g);
})();
