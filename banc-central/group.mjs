import {inspectConfirmations,review,saveConfirmation} from '../banc-r10o-local-confirmations/bridge.mjs';
import {openJournal,readJournal,KEYS} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {recurrent,calendarSelection} from './sport.mjs';
function assemble(calendar,journal,now){
 const v=review(calendar),date=localDay(now);if(date!==calendar.snapshot.asOf)throw Error('Date changée');
 recurrent(journal,now);
 return {calendar,trend:v.t,valid:v.rec.valid,stale:v.rec.stale,journal,date,report:{...v.report,schema:'R10U-group-review-v1',contextVerified:true,journalReadVerified:true,privateValuesExported:false,personalFeelingsExported:false,journalPilotOnly:true,activePrescription:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,calendarIntegrated:true,wellbeingRepeatedAnalysis:true,coachPreviewOnly:true}};
}
export async function inspectGroup(now,options={}){
 const calendar=await inspectConfirmations(now,options),db=await openJournal();let journal;try{journal=await readJournal(db)}finally{db.close()}
 if(!(options.active??(()=>true))()||localDay(now)!==localDay(Date.now()))throw Error('Lecture interrompue');
 return assemble(calendar,journal,Date.now());
}
export async function confirmGroup(state,dates,options={}){
 if(options.explicit!==true)throw Error('Confirmation requise');
 const selected=calendarSelection(state.calendar.inv,dates,true),calendar=await saveConfirmation(state.calendar,selected,options);
 if(!(options.active??(()=>true))())throw Error('Relire le calendrier');
 const fresh=await inspectGroup(Date.now(),options);
 if(fresh.calendar.ledger.revision!==calendar.ledger.revision||JSON.stringify(fresh.valid)!==JSON.stringify(selected))throw Error('Confirmation à revérifier');
 return fresh;
}