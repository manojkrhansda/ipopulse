// IPO Pulse's own opinion score from public InvestorGain recommendation counts.
// No source narrative, GMP, star rating, or static IPO Guru score is used.
const ORIGIN='https://www.investorgain.com';
const PATH=/^\/ipo\/([a-z0-9]+(?:-[a-z0-9]+)*-ipo)\/(\d{1,10})\/$/;
const MAX=2_000_000, TTL=600;
const clean=x=>String(x||'').replace(/<!--[^]*?-->/g,'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function date(s,label){
 const m=s.match(new RegExp('\\b'+label+'(?:ed|d)?\\s*-\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+([a-z]{3})\\s+(20\\d{2})','i'));
 if(!m)return null;
 const mo=month.indexOf(m[2].toLowerCase())+1;
 const d=m[3]+'-'+String(mo).padStart(2,'0')+'-'+m[1].padStart(2,'0');
 return mo&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:null;
}
function validCounts(a){return a.length===5&&a.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000);}
export function scoreCounts(c){
 const rated=c.apply+c.may+c.neutral+c.avoid;
 const score=rated?Math.round((100*c.apply+50*(c.may+c.neutral))/rated):null;
 return {rated,score,verdict:score===null?'Not rated':score>=80?'Strong positive':score>=65?'Positive':score>=45?'Mixed':score>=25?'Cautious':'Negative'};
}
export function parseRecommendations(html,path,checked=Date.now()){
 if(!PATH.test(path))throw Error('Invalid issue path');
 const url=ORIGIN+path.replace('/ipo/','/recommendations/');
 // Read rendered public HTML only; never the framework's hidden serialized state.
 const raw=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<!--[^]*?-->/g,'');
 const canonical=raw.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
 if(canonical!==url)throw Error('Issue canonical mismatch');
 const name=clean(raw.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]).replace(/\s+IPO Recommendations$/i,'');
 const badge=clean(raw.match(/<div class="ipo-hero-badges">([\s\S]*?)<\/div>/i)?.[1]);
 const meta=raw.match(/<div class="ipo-hero-sub">([\s\S]*?)<\/div>/i)?.[1]||'';
 const open=date(badge,'Open'),close=date(badge,'Close');
 if(!name||!open||!close||close<open||!/<\/i>IPO<\/span>/i.test(meta))throw Error('Unverified mainboard issue');
 let counts=null,method=null;
 // The rendered provider summary explicitly reports totals. The review table can be
 // an all-zero SSR placeholder, even when the summary reports actual recommendations.
 const desc=clean(raw.match(/<div class="ipo-hero-desc">([\s\S]*?)<\/div>/i)?.[1]);
 const sm=desc.match(/A total of (\d+) recommendations were tracked for (.+?) IPO\. Out of (\d+)\s*,\s*(\d+) financial institutes\/analysts have given rating for Subscribe,\s*(\d+) for May Apply \(50-50\),\s*(\d+) for Avoid\s+and\s+(\d+) hasn't given any rating/i);
 let summary=null;
 if(sm){
  const total=+sm[1], a=[+sm[4],+sm[5],0,+sm[6],+sm[7]];
  if(sm[2].toLowerCase()!==name.toLowerCase()||+sm[3]!==total||!validCounts(a)||a.reduce((x,y)=>x+y,0)!==total)throw Error('Invalid recommendation summary');
  summary=a;
 }
 const table=raw.match(/<table class="rsv-table">([\s\S]*?)<\/table>/i)?.[1];
 if(table){
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>clean(x[1])));
  const expect=['Review By','Apply','May Apply','Neutral','Avoid','Not Rated'];
  if(rows[0]?.join('|')===expect.join('|')&&rows[1]?.[0]==='Count'&&rows[1].slice(1).every(x=>/^\d+$/.test(x))){
   const a=rows[1].slice(1).map(Number);
   if(validCounts(a)){
    if(a.some(Boolean)){
     if(summary&&a.reduce((x,y)=>x+y,0)!==summary.reduce((x,y)=>x+y,0))throw Error('Conflicting review totals');
     if(summary&&(a[0]!==summary[0]||a[1]!==summary[1]||a[3]!==summary[3]||a[2]+a[4]!==summary[4]))throw Error('Conflicting verdict counts');
     counts=a;method='table';
    }else if(summary){counts=summary;method='published summary';}
    else{counts=a;method='no published ratings';}
   }
  }
 }
 if(!counts&&summary){counts=summary;method='published summary';}
 if(!counts)throw Error('Recommendation data missing or changed');
 const [apply,may,neutral,avoid,notRated]=counts,c={apply,may,neutral,avoid,notRated};
 const updated=clean(raw.match(/<time\b[^>]*>([^]*?Last updated:[^]*?)<\/time>/i)?.[1]).match(/Last updated:\s*(\d{1,2}-[A-Za-z]{3}-20\d{2}\s+\d{2}:\d{2}:\d{2})/)?.[1]||null;
 return {name,open,close,path,url,counts:c,...scoreCounts(c),checked,sourceUpdated:updated,method};
}
function json(data,status=200,cacheControl='no-store'){
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cacheControl,'X-Content-Type-Options':'nosniff'}});
}
async function readLimited(r){
 if(!r.body||Number(r.headers.get('content-length')||0)>MAX)throw Error('Source body size');
 const reader=r.body.getReader(),decoder=new TextDecoder();let n=0,s='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX){await reader.cancel();throw Error('Source body size')}s+=decoder.decode(value,{stream:true});}return s+decoder.decode();}finally{reader.releaseLock();}
}
export async function onRequestGet(ctx){
 const u=new URL(ctx.request.url),path=u.searchParams.get('path')||'';
 if(path.length>140||!PATH.test(path)||u.searchParams.getAll('path').length!==1)return json({error:'Invalid issue path'},400);
 const k=new URL('/api/analysts',u.origin);k.searchParams.set('path',path);
 const key=new Request(k.toString()),cache=globalThis.caches?.default;
 try{const hit=await cache?.match(key);if(hit)return json(await hit.json(),Number(hit.headers.get('X-Pulse-Status')||200));}catch{}
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 let data,status=200,ttl=TTL;
 try{
  const res=await fetch(ORIGIN+path.replace('/ipo/','/recommendations/'),{redirect:'manual',signal:ctrl.signal,headers:{Accept:'text/html','User-Agent':'IPO-Pulse/1.0 (public recommendation summary reader)'}});
  if(!res.ok||!res.headers.get('content-type')?.includes('text/html')){if([403,429].includes(res.status))ttl=3600;throw Error('Source unavailable: '+res.status);}
  data=parseRecommendations(await readLimited(res),path);
 }catch(e){console.warn('IPO Pulse analysts:',path,e.message);data={error:'Analyst source unavailable'};status=503;ttl=Math.max(ttl,600);}
 finally{clearTimeout(timer);}
 if(cache){const h=new Headers({'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl,'X-Pulse-Status':String(status)});ctx.waitUntil(cache.put(key,new Response(JSON.stringify(data),{headers:h})).catch(()=>{}));}
 return json(data,status);
}
