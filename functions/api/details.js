// Public IPO prospectus fact extraction. Fixed source, validated issue identity.
const ORIGIN='https://www.ipoji.com';
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*-ipo$/;
const MAX_BYTES=2_000_000;
function clean(raw){
 return String(raw??'').replace(/<!--[^]*?-->/g,'').replace(/<button\b[^>]*>[\s\S]*?<\/button>/gi,'').replace(/<[^>]*>/g,' ')
 .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|rsquo);/gi,(all,key)=>{
 const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’'};
 if(key[0]!=='#')return named[key.toLowerCase()]??all;
 const code=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
 return code>0&&code<=0x10ffff?String.fromCodePoint(code):' ';
 }).replace(/\s+/g,' ').trim().slice(0,250);
}
function schema(raw){
 const all=[];
 for(const m of raw.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const x=JSON.parse(m[1]);all.push(...(Array.isArray(x)?x:Array.isArray(x?.['@graph'])?x['@graph']:[x]));
  }catch{}
 }
 return all;
}
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function rowsFor(raw,label){
 const match=raw.match(new RegExp('<table\\b[^>]*aria-label=["\']'+label+'["\'][^>]*>([\\s\\S]*?)</table>','i'));
 if(!match)return [];
 const rows=[...match[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(0,24)
 .map(r=>[...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].slice(0,10).map(c=>clean(c[1])));
 if(rows.length<2||rows[0].length<2)return [];
 const header=rows[0];if(!header[0])header[0]='Metric';
 return rows.filter((r,i)=>i===0||r.length===header.length&&r[0]);
}
function pairs(block){return [...block.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)].slice(0,40).map(m=>[clean(m[1]),clean(m[2])]).filter(r=>r[0]&&r[1]);}
export function parseDetails(html,slug){
 const raw=html.replace(/<!--[^]*?-->/g,'');
 const url=ORIGIN+'/ipo/'+slug,objects=schema(raw);
 const item=objects.find(x=>x?.['@type']==='FinancialProduct'&&x.url===url&&/^Mainboard IPO$/i.test(x.category||''));
 const offer=objects.find(x=>x?.['@type']==='Offer'&&x.url===url&&x.priceCurrency==='INR');
 if(!item||!offer)throw Error('Verified mainboard issue not found');
 const props=Object.fromEntries((item.additionalProperty||[]).filter(x=>x?.name&&typeof x.value==='string').map(x=>[x.name,x.value]));
 const name=clean(item.name).replace(/\s+IPO\s*$/i,'');
 const open=props['IPO open date'],close=props['IPO close date'],upper=Number(offer.priceSpecification?.maxPrice??offer.price),lot=Number(props['Lot size']);
 if(!name||!dateOk(open)||!dateOk(close)||close<open||!Number.isFinite(upper)||upper<=0||!Number.isSafeInteger(lot)||lot<=0)throw Error('Missing issue identity');
 const details=pairs(raw.match(/<dl\b[^>]*class=["']detail-list["'][^>]*>([\s\S]*?)<\/dl>/i)?.[1]||'');
 const valuationBlocks=[...raw.matchAll(/<dl\b[^>]*class=["']v-dl["'][^>]*>([\s\S]*?)<\/dl>/gi)].slice(0,6);
 const valuations=valuationBlocks.flatMap(m=>pairs(m[1]));
 const lots=rowsFor(raw,'IPO market lot size details'),reservation=rowsFor(raw,'IPO reservation category-wise details'),financials=rowsFor(raw,'IPO financial statement comparison table'),peers=rowsFor(raw,'IPO peers comparison table');
 if(!details.length&&!lots.length&&!reservation.length&&!financials.length&&!valuations.length)throw Error('No source detail facts');
 // All five data sections are optional; return empty arrays instead of inventing values.
 return {name,open,close,upper,lot,details,lots,reservation,financials,valuations,peers,url,checked:Date.now()};
}
async function readLimited(response){
 if(Number(response.headers.get('content-length')||0)>MAX_BYTES||!response.body)throw Error('Unexpected source size');
 const reader=response.body.getReader(),decoder=new TextDecoder();let length=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BYTES){await reader.cancel();throw Error('Unexpected source size')}text+=decoder.decode(value,{stream:true});}return text+decoder.decode()}finally{reader.releaseLock()}
}
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
export async function onRequestGet(c){
 const u=new URL(c.request.url),slug=u.searchParams.get('slug')||'';
 if(slug.length>100||!SLUG.test(slug)||u.searchParams.getAll('slug').length!==1)return reply({error:'Invalid IPO slug'},400);
 const canonical=new URL('/api/details',u.origin);canonical.searchParams.set('slug',slug);
 const key=new Request(canonical.toString()),cache=globalThis.caches?.default;
 try{const hit=await cache?.match(key);if(hit)return reply(await hit.json(),Number(hit.headers.get('X-Pulse-Status')||200))}catch{}
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 let data,status=200,ttl=1800;
 try{
  const r=await fetch(ORIGIN+'/ipo/'+slug,{signal:ctrl.signal,redirect:'manual',headers:{Accept:'text/html','User-Agent':'IPO-Pulse/1.0 (public IPO fact reader)'}});
  if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('Source unavailable');
  data=parseDetails(await readLimited(r),slug);
 }catch(e){console.warn('IPO detail source:',slug,e.message);data={error:'Published IPO details unavailable. Please try again later.'};status=503;ttl=180}
 finally{clearTimeout(timer)}
 if(cache){const response=new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl,'X-Pulse-Status':String(status)}});c.waitUntil(cache.put(key,response).catch(()=>{}))}
 return reply(data,status);
}
