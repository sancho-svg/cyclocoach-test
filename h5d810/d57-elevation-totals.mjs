import {activityType} from './d57-scopes.mjs';
export function elevationTotals(rows){
 const result={real:{metres:null,known:0,missing:0},virtual:{metres:null,known:0,missing:0},excluded:0};
 for(const row of rows){const type=activityType(row),bucket=type==='road'?result.real:type==='virtual'?result.virtual:null;if(!bucket){result.excluded++;continue;}const gain=row.summary?.gain;if(Number.isFinite(gain)&&gain>=0){bucket.metres=(bucket.metres??0)+gain;bucket.known++;}else bucket.missing++;}return result;
}
export function elevationPeriods(rows,unit='month'){if(!['month','quarter','year'].includes(unit))throw Error('Période invalide');const groups=new Map();for(const r of rows){if(!r.date)continue;const d=new Date(r.date);if(!Number.isFinite(+d))continue;const y=d.getFullYear(),m=d.getMonth()+1,key=unit==='year'?String(y):unit==='quarter'?`${y}-T${Math.ceil(m/3)}`:`${y}-${String(m).padStart(2,'0')}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}return [...groups].sort(([a],[b])=>b.localeCompare(a)).map(([key,rs])=>({key,...elevationTotals(rs)}));}
