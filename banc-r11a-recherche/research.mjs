// R11A: public bibliographic discovery only. No personal inputs, full text, prescriptions or storage.
const ENDPOINT='https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const TOPICS=Object.freeze({
 cadence:'SRC:MED AND (TITLE_ABS:cycling OR TITLE_ABS:cyclists) AND TITLE_ABS:cadence',
 endurance:'SRC:MED AND (TITLE_ABS:cycling OR TITLE_ABS:cyclists) AND (TITLE_ABS:"endurance training" OR TITLE_ABS:"training intensity distribution")',
 recovery:'SRC:MED AND (TITLE_ABS:cycling OR TITLE_ABS:cyclists) AND (TITLE_ABS:recovery OR TITLE_ABS:fatigue)',
 load:'SRC:MED AND (TITLE_ABS:"training load" OR TITLE_ABS:"athlete monitoring") AND (TITLE_ABS:athlete OR TITLE_ABS:athletes OR TITLE_ABS:cyclists)',
 masters:'SRC:MED AND (TITLE_ABS:cycling OR TITLE_ABS:cyclists) AND (TITLE_ABS:masters OR TITLE_ABS:veteran OR TITLE_ABS:older)'
});
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeTitle=s=>typeof s==='string'&&s.trim().length>0&&s.length<=1000&&!/[\x00-\x1f\x7f<>]/.test(s);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function queryFor(topic){
 ck(typeof topic==='string'&&own(TOPICS,topic),'Sujet de recherche non admis');
 return ENDPOINT+'?query='+encodeURIComponent(TOPICS[topic])+'&format=json&resultType=lite&pageSize=20';
}
export function normalizeMetadata(raw,year){
 ck(Number.isSafeInteger(year)&&year>=1900&&year<=2200,'Année de consultation invalide');
 ck(plain(raw)&&Number.isSafeInteger(raw.hitCount)&&raw.hitCount>=0&&plain(raw.resultList)&&Array.isArray(raw.resultList.result)&&raw.resultList.result.length<=20&&raw.hitCount>=raw.resultList.result.length,'Réponse bibliographique invalide');
 const byId=new Map(),conflicts=new Set();let ignored=0,duplicates=0;
 for(const x of raw.resultList.result){
  const valid=plain(x)&&x.source==='MED'&&typeof x.id==='string'&&/^[1-9][0-9]{0,9}$/.test(x.id)&&(x.pmid===undefined||x.pmid===x.id)&&safeTitle(x.title)&&typeof x.pubYear==='string'&&/^\d{4}$/.test(x.pubYear)&&Number(x.pubYear)>=1900&&Number(x.pubYear)<=year;
  if(!valid){ignored++;continue}
  const record={pmid:x.id,title:x.title.trim(),year:Number(x.pubYear),url:'https://pubmed.ncbi.nlm.nih.gov/'+x.id+'/',verification:'unreviewed-metadata'};
  if(conflicts.has(x.id)){ignored++;continue}
  const old=byId.get(x.id);
  if(old){duplicates++;if(old.title!==record.title||old.year!==record.year){byId.delete(x.id);conflicts.add(x.id)}continue}
  byId.set(x.id,record);
 }
 const records=[...byId.values()].sort((a,b)=>b.year-a.year||a.pmid.localeCompare(b.pmid));
 return {schema:'R11A-bibliographic-discovery-v1',provider:'Europe PMC',hitCount:raw.hitCount,records,ignored,duplicates,conflicts:conflicts.size,order:'publication-year-descending-within-first-page',exhaustive:false,scientificReviewCompleted:false,activePrescription:false,persisted:false};
}
async function boundedJSON(response){
 ck(response?.ok===true&&typeof response.headers?.get==='function'&&/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''),'Réponse du service non admissible');
 const limit=512*1024,header=response.headers.get('content-length');
 ck(header===null||(/^\d+$/.test(header)&&Number(header)<=limit),'Réponse trop volumineuse');
 ck(typeof response.body?.getReader==='function','Lecture bornée indisponible');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{for(;;){const x=await reader.read();if(x.done)break;ck(x.value instanceof Uint8Array,'Réponse binaire invalide');size+=x.value.length;ck(size<=limit,'Réponse trop volumineuse');text+=decoder.decode(x.value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
 finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
export async function discover({topic,consent,online,year},{fetcher=globalThis.fetch,active=()=>true,signal}={}){
 ck(consent===true&&online===true&&active()&&!signal?.aborted,'Recherche non autorisée ou hors connexion');
 ck(Number.isSafeInteger(year)&&year>=1900&&year<=2200,'Année de consultation invalide');
 const url=queryFor(topic);
 ck(typeof fetcher==='function','Réseau indisponible');
 const controller=new AbortController(),cancel=()=>controller.abort(),timer=setTimeout(cancel,12000);
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  ck(active()&&!signal?.aborted,'Recherche interrompue');
  const response=await fetcher(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'}});
  ck(active()&&!controller.signal.aborted,'Recherche interrompue');
  const raw=await boundedJSON(response);
  ck(active()&&!controller.signal.aborted,'Recherche interrompue');
  return {...normalizeMetadata(raw,year),topic,personalDataIncludedInQuery:false};
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
export {TOPICS};
