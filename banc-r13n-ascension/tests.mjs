import {createAscentDisplay} from './ascent.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const plan={routeKey:'fixture',prescriptionId:'p1',distanceBasis:'basis1',climbs:[{id:'a',startM:100,endM:400,profileReliable:true,profile:[{m:100,ele:40},{m:250,ele:55},{m:400,ele:70}]}]};
 const fresh=()=>createAscentDisplay(plan),target={routeKey:'fixture',prescriptionId:'p1',current:true,range:{low:89,high:91}};
 const f=(alongM,now=1000,extra={})=>({now,target,progress:{routeKey:'fixture',distanceBasis:'basis1',reliable:true,direction:'forward',alongM,at:now,...extra}});
 test('annonce candidate à 50 m',()=>fresh().update(f(50)).announcementCandidate?.distanceM===50);
 test('aucune annonce avant 50 m',()=>fresh().update(f(49)).announcementCandidate===null);
 test('aucune annonce tardive à moins de 20 m',()=>fresh().update(f(81)).announcementCandidate===null);
 test('annonce candidate unique',()=>{const m=fresh();return !!m.update(f(60)).announcementCandidate&&!m.update(f(70,2000)).announcementCandidate});
 test('entrée automatique ascension',()=>fresh().update(f(100)).mode==='ascent');
 test('distance restante et profil',()=>{const r=fresh().update(f(250));return r.climb.remainingM===150&&r.climb.profile.length===3&&r.climb.positionM===250});
 test('sortie au sommet',()=>fresh().update(f(400)).mode==='map');
 test('hors parcours ou progression incertaine',()=>fresh().update(f(250,1000,{reliable:false})).mode==='map');
 test('demi-tour ne déclenche pas ascension',()=>fresh().update(f(250,1000,{direction:'reverse'})).mode==='map');
 test('progression ancienne rejetée',()=>fresh().update(f(250,5000,{at:1000})).mode==='map');
 test('autre parcours rejeté',()=>fresh().update(f(250,1000,{routeKey:'other'})).mode==='map');
 test('référence de distance différente rejetée',()=>fresh().update(f(250,1000,{distanceBasis:'other'})).mode==='map');
 test('cible issue de la prescription unique',()=>{const r=fresh().update(f(250));return r.target.low===89&&r.target.high===91});
 test('prescription différente non affichée',()=>fresh().update({...f(250),target:{...target,prescriptionId:'p2'}}).target===null);
 test('aucune cible inventée en absence de donnée',()=>fresh().update({...f(250),target:null}).target===null);
 test('profil incomplet refusé',()=>{try{createAscentDisplay({...plan,climbs:[{...plan.climbs[0],profile:[{m:100,ele:40},{m:200,ele:50}]}]});return false}catch{return true}});
 test('profil incertain refusé',()=>{try{createAscentDisplay({...plan,climbs:[{...plan.climbs[0],profileReliable:false}]});return false}catch{return true}});
 test('aucune parole émise ou coordonnée exportée',()=>{const m=fresh(),r=m.update(f(70));return !!r.announcementCandidate&&!r.voiceSent&&!m.summary().voiceSent&&!m.summary().coordinatesExported});
 test('profil d’origine intact',()=>{const m=fresh(),r=m.update(f(250));r.climb.profile[0].ele=999;return m.update(f(260,2000)).climb.profile[0].ele===40&&plan.climbs[0].profile[0].ele===40});
 test('perte de progression quitte le mode',()=>{const m=fresh();return m.update(f(250)).mode==='ascent'&&m.update({now:2000,target,progress:null}).mode==='map'});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
