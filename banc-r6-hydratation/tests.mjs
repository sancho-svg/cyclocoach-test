import {RollingHydration} from './clock.mjs';
export function runTests(){const checks=[];function check(name,fn){try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}}
const free=c=>({nowMs:c.last?.t,navigationBusy:false,audioBusy:false});const roll=(c,a,b)=>{for(let t=a;t<=b;t+=1000)c.observe(t,'moving')};const due=()=>{const c=new RollingHydration();roll(c,0,600000);return c};
check('Aucune annonce avant dix minutes',()=>{let c=new RollingHydration();roll(c,0,599000);return c.request(free(c))===null&&c.rollingMs===599000});
check('Annonce exacte à dix minutes',()=>{let c=due();return c.request(free(c))?.text==='Hydratation'&&c.rollingMs===600000});
check('Arrêt exclu',()=>{let c=new RollingHydration();roll(c,0,300000);for(let t=301000;t<=600000;t+=1000)c.observe(t,'still');roll(c,601000,901000);return c.rollingMs===600000&&c.pending===1});
check('Reprise: premier point seul ne compte pas',()=>{let c=new RollingHydration();c.observe(0,'still');c.observe(1000,'moving');return c.rollingMs===0});
check('Pause exclue',()=>{let c=new RollingHydration();roll(c,0,10000);c.observe(11000,'paused');roll(c,20000,21000);return c.rollingMs===11000});
check('Perte GPS exclue',()=>{let c=new RollingHydration();roll(c,0,10000);c.observe(11000,'unknown');roll(c,12000,13000);return c.rollingMs===11000});
check('Trou de plus de quatre secondes exclu',()=>{let c=new RollingHydration();c.observe(0,'moving');c.observe(4001,'moving');return c.rollingMs===0});
check('Quatre secondes admises',()=>{let c=new RollingHydration();c.observe(0,'moving');c.observe(4000,'moving');return c.rollingMs===4000});
check('Horodatage répété refusé',()=>{let c=new RollingHydration();c.observe(0,'moving');return c.observe(0,'moving')===false&&c.rollingMs===0});
check('Horodatage invalide refusé',()=>{let c=new RollingHydration();c.observe(0,'moving');c.observe(NaN,'moving');c.observe(1000,'moving');return c.rollingMs===0});
check('Navigation prioritaire',()=>{let c=due();return c.request({nowMs:c.last?.t,navigationBusy:true,audioBusy:false})===null&&c.pending===1});
check('Canal vocal occupé: report',()=>{let c=due();return c.request({nowMs:c.last?.t,navigationBusy:false,audioBusy:true})===null&&c.pending===1});
check('Priorité non renseignée: silence',()=>due().request()===null);
check('Pas de rappel à l’arrêt',()=>{let c=due();c.observe(601000,'still');return c.request(free(c))===null&&c.pending===1});
check('Réservation unique',()=>{let c=due();return !!c.request(free(c))&&c.request(free(c))===null});
check('Lecture échouée: rappel conservé',()=>{let c=due(),r=c.request(free(c));c.finish(r.id,false);return c.pending===1&&c.request(free(c)).id!==r.id});
check('Lecture achevée: pas de doublon',()=>{let c=due(),r=c.request(free(c));c.finish(r.id,true);return c.pending===null&&c.request(free(c))===null});
check('Accusé ancien ignoré',()=>{let c=due(),r=c.request(free(c));c.finish(r.id,false);let r2=c.request(free(c));return !c.finish(r.id,true)&&c.inFlight.id===r2.id});
check('Rappels manqués fusionnés',()=>{let c=due();roll(c,601000,1800000);return c.pending===3&&c.request(free(c)).slot===3});
check('Nouvelle échéance conservée après lecture ancienne',()=>{let c=due(),r=c.request(free(c));roll(c,601000,1200000);c.finish(r.id,true);return c.pending===2});
check('Interruption explicite: aucun pont',()=>{let c=due();c.gap();c.observe(601000,'moving');return c.rollingMs===600000});
check('Fin: aucun rappel ni temps supplémentaire',()=>{let c=due();c.end();c.observe(601000,'moving');return c.request(free(c))===null&&c.rollingMs===600000&&c.pending===null});
check('Dernière mesure périmée: silence',()=>{let c=due();return c.request({...free(c),nowMs:604001})===null});
check('Retour temporel ne recompte pas le passé',()=>{let c=new RollingHydration();roll(c,0,10000);c.observe(5000,'moving');c.observe(6000,'moving');c.observe(11000,'moving');return c.rollingMs===10000});
return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};}
