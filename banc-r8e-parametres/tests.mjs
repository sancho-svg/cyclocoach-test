import {auditSettings} from './settings.mjs';
import {runTests as prior} from '../banc-r8d-plan/tests.mjs';
const a='a'.repeat(64),s=(id,value)=>({id,value}),session={created:'2026-01-01T10:00:00.000Z',type:'cadence',minutes:90,km:[20,40],gain:[100,300],hr:[120,150]};
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},ok=(id,v)=>auditSettings([s(id,v)]).settingsValuesValidated;
 check('Profil cardiaque cohérent',()=>ok('profile',{rest:50,threshold:150,max:180})&&!ok('profile',{rest:150,threshold:100,max:180}));
 check('Profil physique sans valeur par défaut',()=>ok('athlete',{weight:75,height:175,goal:'cadence'})&&!ok('athlete',{weight:75,height:175,goal:'other'}));
 check('Calendrier date réelle et durée entière',()=>ok('availability',{'2026-02-28':600})&&!ok('availability',{'2026-02-30':90}));
 check('Ressentis valides sans conversion',()=>ok('feelings',{[a]:{effort:3,comfort:'comfortable',legs:'fresh'}})&&!ok('feelings',{[a]:{effort:11,comfort:'comfortable',legs:'fresh'}}));
 check('Météo avec direction absente ou nulle',()=>ok('weather',{[a]:{wind:10,gust:20,temp:9,rain:'dry',direction:null}})&&!ok('weather',{[a]:{wind:20,gust:10,temp:9,rain:'dry'}}));
 check('Suivi et dates de pesée non dupliquées',()=>{let w={date:'2026-01-01',kg:75};return ok('tracking',{weights:[w],targets:[]})&&!ok('tracking',{weights:[w,w],targets:[]})});
 check('Séance et lien historique',()=>ok('sessions',[{...session,rideId:a}])&&!ok('sessions',[{...session,rideId:'bad'}]));
 check('Grille de cadence monotone et dates strictes',()=>ok('sessions',[{...session,cadenceTargets:Array.from({length:7},()=>[80,85,90,95])}])&&!ok('sessions',[{...session,cadenceTargets:Array.from({length:7},()=>[95,85,90,80])}]));
 check('Séance dupliquée refusée',()=>!ok('sessions',[session,session]));
 check('Champ additionnel non reconnu mis en réserve',()=>!ok('athlete',{weight:75,height:175,goal:'cadence',other:1}));
 check('Catégorie inconnue sans nom divulgué',()=>{let r=auditSettings([s('SECRET',{})]);return r.unknown===1&&!r.settingsValuesValidated&&!JSON.stringify(r).includes('SECRET')});
 check('Catégorie dupliquée mise en réserve',()=>auditSettings([s('availability',{}),s('availability',{})]).duplicates===1);
 check('Les sept catégories complètes sont admissibles',()=>{let x=[s('athlete',{weight:75,height:175,goal:'cadence'}),s('profile',{rest:50,max:180,threshold:150}),s('availability',{}),s('feelings',{}),s('weather',{}),s('tracking',{weights:[],targets:[]}),s('sessions',[session])],before=JSON.stringify(x),r=auditSettings(x);return r.valid===7&&r.settingsValuesValidated&&before===JSON.stringify(x)&&!r.persisted&&!r.restoreAuthorized});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
