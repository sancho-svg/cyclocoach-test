// R16C — connect optional declared history to the local preparatory review.
// A declaration is never used as a verified assessment or as permission to ride.
import {inspectPreparatoryReview,buildPreparatoryReview} from '../banc-r15z-consolidation/context.mjs';
import {emptyRegister,reviewRegister} from '../banc-r16a-registre-rendezvous/register.mjs';
import {inspectRegister} from '../banc-r16b-stockage-rendezvous/store.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function attachAppointmentContext(context,read,now){
 ck(context?.schema==='R15Z-preparatory-context-v1'&&context.date===localDay(now)&&context.activePrescription===false&&context.exerciseClearance===false&&typeof read?.present==='boolean','invalid-context');
 ck(read.present||same(read.register,emptyRegister()),'absent-register-with-data');
 const a=reviewRegister(read.register,now);
 return {schema:'R16C-coach-context-v1',context,appointments:{storePresent:read.present,historyStatus:a.historyStatus,declaredReference:a.declared,indicativeReviewDate:a.declaredReviewDate,indicativeReviewDue:a.declaredReviewDue,monthlyAttemptHistory:'not-connected',verifiedAssessmentHistory:'not-connected',verifiedFTP:null,historyDeclarationOptional:true,canActivateAssessment:false,automaticRescheduling:false},activePrescription:false,exerciseClearance:false,recoveryEstimated:false,missingIntegrations:[...context.missing],privateValuesExported:false};
}
export function buildCoachContext({history,registerRead,now}={}){
 ck(history?.now===now,'time-divergent');
 return attachAppointmentContext(buildPreparatoryReview(history),registerRead,now);
}
export async function inspectCoachContext({explicit=false,active=()=>true,progress=()=>{}}={}){
 ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active(),'explicit-offline-read-required');
 const now=Date.now(),guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===localDay(now);
 const before=await inspectRegister(),context=await inspectPreparatoryReview({explicit:true,active:guard,progress});
 const after=await inspectRegister();
 ck(guard()&&same(before,after),'appointment-context-changed');
 const r=attachAppointmentContext(context,after,Date.now());
 return {...r,localHistoryRead:true};
}
export function publicSummary(r){return {schema:r.schema,historyDeclared:r.appointments.historyStatus!=='unknown',referenceDeclared:!!r.appointments.declaredReference,appointmentStorePresent:r.appointments.storePresent,verifiedAssessmentHistoryConnected:false,verifiedFTPAvailable:false,localHistoryRead:r.localHistoryRead===true,activePrescription:false,privateValuesExported:false}}
