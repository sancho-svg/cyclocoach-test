// H6-E2 — analyse descriptive des paires H6-E1, sans modification des seuils.
import {policy} from './h6e-lab.mjs';
export function assess(p,metric){
 if(!['Speed','Vam'].includes(metric))throw Error('Indicateur inconnu');
 if(!p?.eligible)return {kind:'missing',winner:null,delta:null,agreement:null};
 const a=p['a'+metric],b=p['b'+metric];
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=0)return {kind:'missing',winner:null,delta:null,agreement:null};
 const delta=b/a-1;
 if(a===b)return {kind:'uncertain',winner:null,delta,agreement:null};
 const first=a>b, agreement=p['win'+metric+(first?'A':'B')];
 const gain=Math.max(a,b)/Math.min(a,b)-1;
 const win=gain>=policy.margin&&agreement>=policy.agreement;
 return {kind:win?'win':'uncertain',winner:win?(first?p.a:p.b):null,delta,agreement};
}
export function rank(result,metric){
 const raw=result.raw.filter(x=>x.eligible).map(x=>x.rpm).sort((a,b)=>a-b);
 const stats=new Map(raw.map(rpm=>[rpm,{rpm,wins:0,losses:0,uncertain:0,missing:0}]));
 const map=new Map(result.pairs.map(p=>[`${p.a}:${p.b}`,p]));
 const pairs=[];
 for(let i=0;i<raw.length;i++)for(let j=i+1;j<raw.length;j++){
  const a=raw[i],b=raw[j],p=map.get(`${a}:${b}`),v=assess(p,metric),x=stats.get(a),y=stats.get(b);
  if(v.kind==='win'){(v.winner===a?x:y).wins++;(v.winner===a?y:x).losses++;}
  else {x[v.kind]++;y[v.kind]++;}
  pairs.push({a,b,p,...v});
 }
 const rows=[...stats.values()].sort((a,b)=>b.wins-a.wins||a.losses-b.losses||a.missing-b.missing||a.rpm-b.rpm);
 const strict=metric==='Speed'?result.speed:result.vam;
 const promising=rows.filter(x=>x.wins>0&&x.losses===0);
 const count=pairs.filter(p=>p.kind==='win').length;
 return {rows,pairs,strict,promising,count,usable:pairs.filter(p=>p.kind!=='missing').length,total:pairs.length};
}
