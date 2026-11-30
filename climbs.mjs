import {meters} from './route.mjs';
export function sameClimb(a,b){
 if(!a?.gps||!b?.gps||a.gps.length!==11||b.gps.length!==11||!(a.distance>0&&b.distance>0))return false;
 if(Math.abs(a.distance-b.distance)/Math.max(a.distance,b.distance)>.1)return false;
 const d=a.gps.map((p,i)=>meters(p,b.gps[i]));
 return d.every(Number.isFinite)&&d[0]<=50&&d[10]<=50&&d.every(x=>x<=80);
}
export function climbMatches(ride,history){return (ride.climbs??[]).map(c=>({climb:c,matches:history.filter(r=>Date.parse(r.date)<Date.parse(ride.date)).flatMap(r=>(r.climbs??[]).filter(p=>sameClimb(c,p)).map(p=>({date:r.date,vam:p.vam,hr:p.hr,seconds:p.seconds,cadence:p.cadence,speed:p.distance*3.6/p.seconds}))).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))}));}
