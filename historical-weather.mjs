import {readFIT,records} from './fit.mjs';
const fields=['temperature_2m','relative_humidity_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m'];
const hour=t=>new Date(Math.floor(t/3600000)*3600000).toISOString().slice(0,13)+':00';
export function weatherSamples(report,buffer){
 if(report.activity?.type!=='road')throw Error('Météo réservée aux sorties routières confirmées');
 const p=records(readFIT(buffer)).filter(x=>Number.isFinite(x.time)&&Number.isFinite(x.lat)&&Number.isFinite(x.lon)&&Math.abs(x.lat)<=90&&Math.abs(x.lon)<=180&&(x.lat!==0||x.lon!==0));
 if(p.length<2)throw Error('Trace GPS horodatée insuffisante');
 const groups=new Map();for(const x of p){const t=(x.time+631065600)*1000,k=hour(t);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
 if(groups.size>24)throw Error('Sortie trop longue pour cette version');
 return [...groups].map(([time,a])=>{const x=a[Math.floor(a.length/2)];return {time,lat:+x.lat.toFixed(2),lon:+x.lon.toFixed(2)}});
}
export async function fetchHistorical(samples,fetcher=fetch){
 if(!samples.length)throw Error('Aucun échantillon météo');
 const rows=[];for(const s of samples){const day=s.time.slice(0,10);const q=new URLSearchParams({latitude:s.lat,longitude:s.lon,start_date:day,end_date:day,hourly:fields.join(','),timezone:'GMT',wind_speed_unit:'kmh'});const response=await fetcher('https://archive-api.open-meteo.com/v1/archive?'+q,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Service météo indisponible ('+response.status+')');const h=(await response.json()).hourly;const i=h?.time?.indexOf(s.time)??-1;if(i<0)throw Error('Heure météo indisponible');const values=fields.map(k=>h[k]?.[i]);if(!values.every(Number.isFinite))throw Error('Données météo incomplètes');rows.push({...s,values});}
 const mean=i=>rows.reduce((a,r)=>a+r.values[i],0)/rows.length;const rad=Math.PI/180;const x=rows.reduce((a,r)=>a+Math.sin(r.values[4]*rad)*r.values[3],0),y=rows.reduce((a,r)=>a+Math.cos(r.values[4]*rad)*r.values[3],0);return {source:'open-meteo-archive',temp:mean(0),humidity:mean(1),rain:rows.some(r=>r.values[2]>0)?'rain':'dry',wind:mean(3),direction:Math.hypot(x,y)<.001?null:Math.round((Math.atan2(x,y)/rad+360)%360)%360,gust:Math.max(...rows.map(r=>r.values[5])),precipitationMm:rows.reduce((a,r)=>a+r.values[2],0),samples:rows.length};
}

// Resumable enrichment: persist each successful ride, never replace existing weather.
export async function enrichHistory(rides,{existing={},persist,fetchWeather=fetchHistorical,sample=weatherSamples,stopped=()=>false,progress=()=>{}}){
 const queue=rides.filter(r=>r.report?.activity?.type==='road'&&!existing[r.id]);
 const result={total:queue.length,processed:0,added:0,errors:[],excluded:rides.length-queue.length};
 for(const r of queue){if(stopped())break;try{const w=await fetchWeather(sample(r.report,r.buffer));if(await persist(r.id,w)!==false)result.added++;}catch(e){result.errors.push({id:r.id,message:String(e.message??e)});}
 result.processed++;progress(result);await new Promise(r=>setTimeout(r,0));}
 return result;
}
