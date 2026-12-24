// Factual listing data from public source pages; fixed-path API.
const origin='https://www.ipoji.com';
const routes={
  main:'/ipo/listed-ipo'
};
const text=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|ndash|mdash|lt|gt|quot);/gi,v=>({'&nbsp;':' ','&amp;':'&','&ndash;':'–','&mdash;':'—','&lt;':'<','&gt;':'>','&quot;':'"'})[v.toLowerCase()]).replace(/\s+/g,' ').trim();
const first=(s,re)=>s.match(re)?.[1]??'';
const num=s=>{const x=s.replace(/[₹,\s]/g,'');return /^\d+(?:\.\d+)?$/.test(x)&&Number.isFinite(+x)?+x:null};
function stats(s){
 const a={};
 for(const m of s.matchAll(/<span\b[^>]*class=["']ipo-card-secondary-label["'][^>]*>([\s\S]*?)<\/span>\s*<span\b[^>]*class=["']ipo-card-body-value[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi))a[text(m[1])]=text(m[2]).slice(0,120);
 return a;
}
export function parseMarket(raw,kind){
 raw=raw.replace(/<!--[^]*?-->/g,'');
 const items=[];
 if(kind==='main'){
  for(const m of raw.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/gi)){
   if(!/data-ipo-board=["']mainboard["']/i.test(m[1]))continue;
   const slug=first(m[1],/data-agent-href=["']\/ipo\/([a-z0-9-]+)["']/i),s=m[2],st=stats(s);
   const name=text(first(s,/<h3\b[^>]*class=["']ipo-card-name["'][^>]*>([\s\S]*?)<\/h3>/i));
   const dates=[...s.matchAll(/<time\b[^>]*datetime=["'](\d{4}-\d{2}-\d{2})["']/gi)].map(x=>x[1]);
   const listing=text(s).match(/Listing Price\s*:\s*₹\s*([\d,.]+)(?:\s+at a\s+(?:Premium|Discount) of\s+[\d.]+%)?/i);
   const p=st['Offer Price']?.match(/([\d,.]+)\s*$/),price=p?num(p[1]):null,listed=listing?num(listing[1]):null;
   if(!slug||!name||dates.length<2||price==null||price<=0||listed==null||listed<=0)continue;
   items.push({slug,name,open:dates[0],close:dates[1],price,listed,gain:(listed-price)/price*100,subscription:st.Subscription||'',size:st['Issue Size']||'',board:kind,url:origin+'/ipo/'+slug});
  }
 }
 return [...new Map(items.map(x=>[x.slug,x])).values()].slice(0,100);
}
function response(data,status=200,cache='no-store'){
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff'}});
}
export async function onRequestGet(c){
 const u=new URL(c.request.url),kind=u.searchParams.get('kind');
 if(!Object.hasOwn(routes,kind))return response({error:'Invalid market category'},400);
 const canonical=new URL('/api/market',u.origin);canonical.searchParams.set('kind',kind);
 const key=new Request(canonical.toString()),cache=globalThis.caches?.default;
 try{const hit=await cache?.match(key);if(hit)return hit;}catch{}
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const url=origin+routes[kind],r=await fetch(url,{redirect:'manual',signal:ctrl.signal,headers:{Accept:'text/html','User-Agent':'IPO-Pulse/1.0 (public market status reader)'}});
  if(!r.ok||!r.headers.get('content-type')?.includes('text/html')||Number(r.headers.get('content-length')||0)>2000000)throw Error('Source unavailable');
  const raw=await r.text();if(raw.length>2000000)throw Error('Source too large');
  const items=parseMarket(raw,kind);
  if(!items.length&&!/no\s+(?:current|upcoming|closed|listed|active)\s+ipo|no\s+ipos?\s+(?:found|available)/i.test(text(raw)))throw Error('No verified rows');
  const result={items,source:url,fetched:Date.now()};
  if(cache)c.waitUntil(cache.put(key,response(result,200,'public, max-age=300')).catch(()=>{}));
  return response(result);
 }catch(e){return response({error:'Market source unavailable. Try again later.'},503);}
 finally{clearTimeout(timer);}
}
