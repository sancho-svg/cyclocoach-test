import {inspectContext,reviewFeel} from '../banc-r10r-training-context/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {openJournal,readJournal,writeJournal,summarize,KEYS} from './journal.mjs';
const unknown=Object.fromEntries(KEYS.map(k=>[k,'unknown']));
export async function inspectJournal(now,options={}){
 const active=options.active??(()=>true),state=await inspectContext(now,options),db=await openJournal();let j;try{j=await readJournal(db)}finally{db.close()}
 if(!active()||state.trend.rows[42].date!==localDay(Date.now()))throw Error('Date changée : relire');
 return {...state,journal:j,date:localDay(now),report:{...state.report,schema:'R10S-wellbeing-journal-review-v1',journalReadVerified:true,privateValuesExported:false,journalPilotOnly:true,activePrescription:false}};
}
export function displayJournal(s,feel=unknown){
 const r=summarize(s.journal,Date.now());
 if(r.date!==s.date)throw Error('Date changée : relire');
 const p=r.periods[0],q=r.periods[1];
 return reviewFeel(s,feel).replace('RESSENTI AVANT SÉANCE — non enregistré','RESSENTI À LA CONSULTATION — formulaire courant')+'\n\nJOURNAL LOCAL — observations déclarées, pas des mesures physiologiques\n'+[p,q].map(w=>w.days+' jours (aujourd’hui inclus) : '+w.daysRecorded+' jours renseignés ; fatigue élevée '+w.fields.fatigue.counts.high+'/'+w.fields.fatigue.known+' observations connues ; jambes lourdes '+w.fields.legs.counts.heavy+'/'+w.fields.legs.known+' ; sommeil mauvais '+w.fields.sleep.counts.poor+'/'+w.fields.sleep.known+' ; stress élevé '+w.fields.stress.counts.high+'/'+w.fields.stress.known).join('\n')+'\n'+(r.today?'Une observation est enregistrée aujourd’hui ; elle peut être consultée et corrigée.':'Aucune observation enregistrée aujourd’hui. Les anciennes réponses ne sont pas un état actuel.');
}
export async function saveToday(s,feel,action,options={}){
 const active=options.active??(()=>true);if(options.explicit!==true||s.date!==localDay(Date.now())||!active())throw Error('Action ou date non valide');
 const db=await openJournal();let j,read;try{j=await writeJournal(db,{action,date:s.date,expectedRevision:s.journal.revision,explicit:true,feel},{active});read=await readJournal(db)}finally{db.close()}
 if(!active()||JSON.stringify(j)!==JSON.stringify(read))throw Error('Écriture éventuellement terminée : relire le journal');
 return {...s,journal:read,report:{...s.report,journalWriteRechecked:true}};
}
