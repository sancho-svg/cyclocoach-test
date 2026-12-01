import {distance} from './h6g3g1-routes.mjs';
export const VERSION='H6-G3G6.A';
export const RULES=Object.freeze({pasMaxMetres:10,toleranceLateraleMetres:8,angleMaxDegres:25,separationMinMetres:40,longueurMinMetres:50});
const cosMin=Math.cos(RULES.angleMaxDegres*Math.PI/180),CELL=20,MAX_PIECES=150000,MAX_CHECKS=8000000;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180;
const lonDelta=(x,y)=>((x-y+540)%360)-180;
const key=(x,y)=>`${x},${y}`;
export function detectRepeats(route){
 const pts=route?.pts;if(!Array.isArray(pts)||pts.length<2||pts.length>100000||!pts.every(valid))throw Error('Géométrie absente ou invalide.');
 const origin=pts[0],scale=111194.9266,cos=Math.cos(origin.lat*Math.PI/180),xy=p=>[lonDelta(p.lon,origin.lon)*scale*cos,(p.lat-origin.lat)*scale];
 const grid=new Map(),runs=[];let total=0,pieces=0,checks=0,run=null;
 const finish=()=>{if(run&&run.end-run.start>=RULES.longueurMinMetres-1e-6)runs.push(run);run=null;};
 for(let i=1;i<pts.length;i++){
  const a=xy(pts[i-1]),b=xy(pts[i]),length=distance(pts[i-1],pts[i]);if(length>5000)throw Error('Discontinuité géographique : diagnostic refusé.');if(length<1e-7)continue;
  const dx=b[0]-a[0],dy=b[1]-a[1],norm=Math.hypot(dx,dy);if(norm<1e-9||Math.abs(dx)>10000)throw Error('Projection géométrique hors périmètre.');
  const n=Math.ceil(length/RULES.pasMaxMetres),step=length/n,ux=dx/norm,uy=dy/norm;
  for(let j=0;j<n;j++){
   if(++pieces>MAX_PIECES)throw Error('Limite de calcul atteinte : diagnostic indisponible.');
   const x=a[0]+dx*j/n,y=a[1]+dy*j/n,ex=a[0]+dx*(j+1)/n,ey=a[1]+dy*(j+1)/n,mx=(x+ex)/2,my=(y+ey)/2,mid=total+step/2;
   const cx=Math.floor(mx/CELL),cy=Math.floor(my/CELL);let best=null;
   for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++)for(const p of grid.get(key(gx,gy))??[]){
    if(++checks>MAX_CHECKS)throw Error('Limite de recherche atteinte : diagnostic indisponible.');
    const dot=ux*p.ux+uy*p.uy;if(Math.abs(dot)<cosMin)continue;
    const along=(mx-p.x)*p.ux+(my-p.y)*p.uy;
    if(along< -1e-6||along>p.norm+1e-6)continue;
    const ref=p.start+Math.max(0,Math.min(1,along/p.norm))*p.len;
    if(mid-ref<RULES.separationMinMetres)continue;
    const lateral=Math.hypot(mx-p.x-along*p.ux,my-p.y-along*p.uy);
    if(lateral>RULES.toleranceLateraleMetres)continue;
    const direction=dot>=0?'meme_sens':'sens_inverse';
    // Prefer a coherent preceding match rather than switching references at crossings.
    const coherent=run&&run.direction===direction&&Math.abs(ref-run.lastRef-(direction==='meme_sens'?1:-1)*(mid-run.lastMid))<=25;
    const score=lateral+(coherent?0:10);
    if(!best||score<best.score)best={ref,direction,score,coherent};
   }
   if(best){if(run&&!best.coherent)finish();if(!run)run={start:total,end:total+step,direction:best.direction,lastRef:best.ref,lastMid:mid};else{run.end=total+step;run.lastRef=best.ref;run.lastMid=mid;}}
   else finish();
   const k=key(cx,cy);if(!grid.has(k))grid.set(k,[]);grid.get(k).push({x,y,ux,uy,norm:norm/n,start:total,len:step});total+=step;
  }
 }
 finish();if(total<=0)throw Error('Distance géométrique nulle.');
 let same=0,reverse=0;for(const r of runs){if(r.direction==='meme_sens')same+=r.end-r.start;else reverse+=r.end-r.start;}
 const repeat=same+reverse;
 return {version:VERSION,statut:'estimation_geometrique',distanceGeometriqueMetres:total,metresRepetes:repeat,metresMemeSens:same,metresSensInverse:reverse,partRepetee:repeat/total,portionsRepetees:runs.length,intervalles:runs.map(r=>({kmDebut:r.start/1000,kmFin:r.end/1000,sens:r.direction})),regles:{...RULES},piecesAnalysees:pieces};
}
export function repeatReport(entries){if(!Array.isArray(entries)||entries.length>6)throw Error('Six tracés maximum.');return {version:VERSION,regles:{...RULES},parcours:entries.map(e=>{const base={parcours:e.route?.label??e.label??'Parcours',sens:e.direction==='initial'?'initial':'inverse recalculé',distanceRouteeKm:e.route?.km??null,ancienRatioAretesInversees:e.route?.overlap??null};try{return {...base,...detectRepeats(e.route)};}catch(err){return {...base,statut:'indisponible',motif:err.message};}}),coordonneesMasquees:true,ecrituresFIT:0,ecrituresSuivi:0,ecrituresStockage:0};}
