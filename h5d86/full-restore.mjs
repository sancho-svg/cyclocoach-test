import {decodeFullBackup} from './full-backup.mjs';
import {restore} from './backup.mjs';
import {advanced} from './advanced.mjs';
import {validateGrid} from './grid-history.mjs';

// H5-D8.7 : correctif limité au banc H5-D8.6.
// Même profil que overview() dans d57-session-bench.mjs.
// Ne modifie ni les paramètres sauvegardés ni les FIT.
const BENCH_PROFILE = Object.freeze({rest:55,max:172,threshold:158});
const SCRATCH = 'CycloCoach-H5-D86-SCRATCH';
const limits = [.6,.7,.8,.9,.95,1].map(x=>Math.round(BENCH_PROFILE.rest+x*(BENCH_PROFILE.max-BENCH_PROFILE.rest)));
function matchingZones(cardiac){
  const z=cardiac?.zones;
  return Array.isArray(z)&&z.length===limits.length&&z.every((v,i)=>v?.upper===limits[i]&&v.lower===(i?limits[i-1]+1:0));
}
export async function restoreFullBackup(db,text,{confirmed=false}={}){
  if(confirmed!==true)throw Error('Confirmation explicite requise');
  if(db?.name!==SCRATCH)throw Error('Restauration H5-D8.7 réservée à la base isolée');
  const data=await decodeFullBackup(text);
  let cardiacRecalculated=0;
  for(const r of data.rides){
    if(matchingZones(r.report?.cardiac))continue;
    const targets=r.report?.bands?.map(b=>b.target);
    const recalculated=advanced(r.buffer,BENCH_PROFILE,targets?validateGrid(targets):undefined);
    if(!matchingZones(recalculated?.cardiac))throw Error('Recalcul cardiaque incompatible avec le profil du banc');
    // advanced() utilise le profil uniquement pour la distribution cardiaque.
    // Conserver le reste du rapport déjà validé par decodeFullBackup().
    r.report={...r.report,cardiac:recalculated.cardiac};
    cardiacRecalculated++;
  }
  // Aucune écriture tant que la validation et les recalculs ne sont pas achevés.
  await restore(db,data);
  return {rides:data.rides.length,settings:data.settings.length,cardiacRecalculated,correctif:'H5-D8.7',profilBanc:BENCH_PROFILE};
}
export async function inspectFullBackup(text){
  const data=await decodeFullBackup(text);
  return {rides:data.rides.length,settings:data.settings.length};
}
