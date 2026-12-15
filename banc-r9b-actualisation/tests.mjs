import {compareManifests,publicSummary} from './refresh.mjs';
const x=(id,kind='road',source='coros')=>({id,kind,primary:{id,source},alternate:null,proof:'coros-only',reviewKey:'key-'+id});
const manifest=activities=>({schema:'R8F-private-manifest-v1',activities,settingsAudit:{valid:7}});
export function runTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const a=x('a'),b=x('b','indoor'),c=x('c','road'),paired={...a,primary:{id:'a',source:'cyclocoach'},alternate:{id:'z',source:'coros'},proof:'records'};
 check('Ajout sans modification historique',()=>{let r=compareManifests(manifest([a,b]),manifest([b,a,c]));return r.before===2&&r.after===3&&r.added===1&&r.byKind.road===1});
 check('Même contenu réordonné : aucun ajout',()=>compareManifests(manifest([a,b]),manifest([b,a])).added===0);
 check('Suppression ancienne refusée',()=>reject(()=>compareManifests(manifest([a,b]),manifest([a]))));
 check('Substitution de type refusée',()=>reject(()=>compareManifests(manifest([a]),manifest([{...a,kind:'indoor'}]))));
 check('Substitution de source refusée',()=>reject(()=>compareManifests(manifest([a]),manifest([{...a,primary:{id:'a',source:'cyclocoach'}}]))));
 check('Original alternatif préservé',()=>reject(()=>compareManifests(manifest([paired]),manifest([{...paired,alternate:{id:'y',source:'coros'}}]))));
 check('Preuve ou métadonnées modifiées refusées',()=>reject(()=>compareManifests(manifest([a]),manifest([{...a,reviewKey:'other'}])))&&reject(()=>compareManifests(manifest([a]),manifest([{...a,proof:'other'}]))));
 check('Doublons refusés',()=>reject(()=>compareManifests(manifest([a]),manifest([a,a]))));
 check('Paramètres modifiés refusés',()=>reject(()=>compareManifests(manifest([a]),{...manifest([a,b]),settingsAudit:{valid:6}})));
 check('Nouvelle activité historique artificielle refusée',()=>reject(()=>compareManifests(manifest([a]),manifest([a,x('d','road','cyclocoach')]))));
 check('Diagnostic sans archive ni empreinte et sans activation',()=>{const r=publicSummary({schema:'R9B-refresh-preview-v1',summary:compareManifests(manifest([a]),manifest([a,b])),context:{ageDays:2,permissions:{learning:false}},candidate:{},baseSource:['secret'],changed:true,originalPreserved:true});return r.added===1&&!('candidate'in r)&&!('baseSource'in r)&&r.activationAuthorized===false&&r.persisted===false});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
