import {uniqueSessions} from './d57-unique-sessions.mjs';
// Same descriptive zone-minute weighting as wellness.mjs; no extrapolation.
export function cardiacCandidate(report,seconds,profile){
 const c=report?.cardiac, z=c?.zones, v=c?.validSeconds, a=c?.aboveMaxSeconds??0;
 if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(v)||v<=0||v>seconds+1||!Number.isFinite(a)||a<0||!Array.isArray(z)||z.length!==6)return null;
 const limits=[.6,.7,.8,.9,.95,1].map(x=>Math.round(profile.rest+x*(profile.max-profile.rest)));
 if(z.some((x,i)=>x.upper!==limits[i]||x.lower!==(i?limits[i-1]+1:0)||!Number.isFinite(x.seconds)||x.seconds<0))return null;
 if(Math.abs(z.reduce((s,x)=>s+x.seconds,0)+a-v)>1||v/seconds<.8)return null;
 return {...structuredClone(c),coverage:Math.min(1,v/seconds),points:(z.reduce((s,x,i)=>s+x.seconds*(i+1),0)+a*6)/60};
}
export function sessionCardiac(rows,links=[],profile){
 if(!Number.isFinite(profile?.rest)||!Number.isFinite(profile?.max)||profile.rest<30||profile.max>220||profile.max-profile.rest<30)throw Error('Profil cardiaque invalide');
 const p=uniqueSessions(rows,links), byId=new Map(rows.map(r=>[r.id,r]));
 return {...p,sessions:p.sessions.map(s=>{
 const seconds=s.kind==='single'?s.report.summary.seconds:s.consolidated.metrics.seconds.value;
 const candidates=s.originalIds.map(id=>({id,report:byId.get(id).report}));
 // For a pair, originalIds are indoor then virtual; category is not manufacturer proof.
 const chosen=candidates.map(x=>({...x,cardiac:cardiacCandidate(x.report,seconds,profile)})).find(x=>x.cardiac);
 const summary=chosen?.report.summary;
 const hr=v=>Number.isFinite(v)&&v>=35&&v<=220?v:null;
 return {...s,physiology:{seconds,sourceId:chosen?.id??null,sourceType:chosen?.report.activity.type??null,cardiac:chosen?.cardiac??null,charge:chosen?.cardiac.points??null,hr:hr(summary?.hr),maxHr:hr(summary?.maxHr)}};
 })};
}
