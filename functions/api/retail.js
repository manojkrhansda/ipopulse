// Cloudflare Pages Function: /api/retail?slug=...
// Reads only the public IPO Ji subscription status page; no credentials or open proxy.
const ORIGIN = 'https://www.ipoji.com';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*-ipo$/;
const MAX_BYTES = 2_000_000;
function need(value, message='Required source field missing') {
  if (!value) throw new Error(message);
  return value;
}
function clean(raw) {
  return raw.replace(/<!--[^]*?-->/g,'').replace(/<[^>]*>/g,' ')
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|rsquo);/gi, (all,key)=>{
      const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’'};
      if(key[0]!=='#')return named[key.toLowerCase()]??all;
      const code=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      return code>0&&code<=0x10ffff?String.fromCodePoint(code):' ';
    }).replace(/\s+/g,' ').trim();
}
function field(raw,re) {return need(raw.match(re)?.[1]);}
function count(value) {
  const s=value.replaceAll(',','').trim();
  if(!/^\d+$/.test(s))throw new Error('Invalid source count');
  const n=Number(s);
  if(!Number.isSafeInteger(n)||n>1e12)throw new Error('Unreasonable source count');
  return n;
}
function offerDate(s) {
  const m=need(s.match(/^([A-Za-z]{3}) (\d{1,2}), (\d{4})$/),'Invalid offer date');
  const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[1].toLowerCase())+1;
  const day=m[3]+'-'+String(month).padStart(2,'0')+'-'+m[2].padStart(2,'0');
  if(!month||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw new Error('Invalid offer date');
  return day;
}
function table(raw,label) {
  const re=new RegExp('<table\\b[^>]*aria-labelledby=["\']'+label+'["\'][^>]*>([\\s\\S]*?)</table>','i');
  const t=field(raw,re);
  return [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(0,50)
    .map(r=>[...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].slice(0,12).map(c=>clean(c[1])));
}
function retailRow(rows,offerNames) {
  const header=need(rows[0]).map(x=>x.toLowerCase());
  const cat=header.indexOf('category'),offer=header.findIndex(x=>offerNames.includes(x)),applied=header.indexOf('applied');
  if(Math.min(cat,offer,applied)<0)throw new Error('Missing application columns');
  const matching=rows.slice(1).filter(r=>r.length===header.length&&r[cat].toLowerCase()==='retail');
  if(matching.length!==1)throw new Error('Retail row unavailable');
  return [count(matching[0][offer]),count(matching[0][applied])];
}
export function parseSource(html,slug,now=Date.now()) {
  const raw=html.replace(/<!--[^]*?-->/g,'');
  const name=clean(field(raw,/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)).replace(/(?:\s+IPO)+\s+Subscription Status\s*$/i,'');
  if(!name||name.length>120)throw new Error('IPO name unavailable');
  const period=clean(field(raw,/Offer Date:\s*([^<]+)/i));
  const dates=need(period.match(/^([A-Za-z]{3} \d{1,2}, \d{4})\s*[-–]\s*([A-Za-z]{3} \d{1,2}, \d{4})$/),'Issue dates unavailable');
  const open=offerDate(dates[1]),close=offerDate(dates[2]);
  if(close<open)throw new Error('Invalid issue period');
  const stamp=field(raw,/IPO subscription data last updated\s*<time\s+datetime=["']([^"']+)/i);
  const date=Date.parse(stamp);
  if(!/(?:Z|[+-]\d{2}:\d{2})$/i.test(stamp)||!Number.isFinite(date)||date>now+300000||stamp.slice(0,10)<open)throw new Error('Invalid source timestamp');
  const investmentBlock=field(raw,/<div\b[^>]*class=["'][^"']*\bsubs-investment-value\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const investment=count(clean(field(investmentBlock,/<span\b[^>]*class=["']price["'][^>]*>([\s\S]*?)<\/span>/i)).replace('₹','').trim());
  const lot=count(clean(field(investmentBlock,/<small\b[^>]*class=["']subs-investment-shares["'][^>]*>([\s\S]*?)<\/small>/i)).split(' ')[0]);
  if(!lot||!investment)throw new Error('Invalid lot');
  const appRows=table(raw,'subscription-applications-heading'),shares=table(raw,'subscription-shares-heading');
  const [reserved,applied]=retailRow(appRows,['reserve','reserved']);
  const [offered,bid]=retailRow(shares,['offer','offered']);
  if(!reserved||!applied||!offered||!bid||Math.abs(Math.floor(offered/lot)-reserved)>1||applied>bid/lot+1)throw new Error('Inconsistent or unavailable retail figures');
  const rows=appRows.filter(row=>row.length===appRows[0].length).slice(0,20);
  return {name,open,close,date,upper:investment/lot,lot,reserved,applied,offered,bid,rows,url:ORIGIN+'/ipo-subscription/'+slug};
}
async function readLimited(response) {
  if(Number(response.headers.get('content-length')||0)>MAX_BYTES||!response.body)throw new Error('Unexpected source size');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let length=0,text='';
  try{
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
      if(length>MAX_BYTES){await reader.cancel();throw new Error('Unexpected source size');}
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  }finally{reader.releaseLock();}
}
function reply(data,status=200) {
  return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status===503?{'Retry-After':'180'}:{})}});
}
async function fetchSource(slug) {
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),12000);
  try{
    const r=await fetch(ORIGIN+'/ipo-subscription/'+slug,{redirect:'manual',signal:ctrl.signal,headers:{Accept:'text/html','User-Agent':'IPO-Pulse/1.0 (public subscription status reader)'}});
    if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw new Error('Source HTTP '+r.status);
    return parseSource(await readLimited(r),slug);
  }finally{clearTimeout(timer);}
}
export async function onRequestGet(context) {
  const url=new URL(context.request.url),slug=url.searchParams.get('slug')||'';
  if(slug.length>100||!SLUG.test(slug)||url.searchParams.getAll('slug').length!==1)return reply({error:'Invalid IPO slug'},400);
  // Canonical cache key so unrelated query strings cannot bypass the cache.
  const cacheUrl=new URL('/api/retail',url.origin);cacheUrl.searchParams.set('slug',slug);
  const key=new Request(cacheUrl.toString());
  const cache=globalThis.caches?.default;
  try{
    const hit=await cache?.match(key);
    if(hit){const status=Number(hit.headers.get('X-Pulse-Status')||200);return reply(await hit.json(),status);}
  }catch(e){console.warn('Retail cache read unavailable');}
  let data,status=200,ttl=60;
  try{data=await fetchSource(slug);}
  catch(e){console.warn('Retail source unavailable:',slug,e.message);status=503;ttl=180;data={error:'Retail application source unavailable; retry shortly.'};}
  if(cache){
    // Internal cache response remains 200, even when storing a short backoff for errors.
    const stored=new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl,'X-Pulse-Status':String(status)}});
    context.waitUntil(cache.put(key,stored).catch(()=>console.warn('Retail cache write unavailable')));
  }
  return reply(data,status);
}
export function onRequest(context) {
  return context.request.method==='GET'?onRequestGet(context):reply({error:'Method not allowed'},405);
}
