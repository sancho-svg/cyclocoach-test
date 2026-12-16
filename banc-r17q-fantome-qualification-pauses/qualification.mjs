// R17Q — separate evidence strength from the size of the declared discrepancy.
// No correction of recorded duration, no qualification of route geometry.
import {analyzePauseEvidence} from '../banc-r17n-fantome-preuves-pauses/evidence.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export const policy=Object.freeze({subsecondLimitMs:1000,briefLimitMs:30000,briefFraction:.02});
export function classifyPauseMagnitude(messages,{active=()=>true}={}){
 const e=analyzePauseEvidence(messages,{active}),s=messages.find(m=>m.global===18)?.fields;
 const result=(category,reason,declaredBand='unknown')=>({schema:'R17Q-pause-qualification-v1',category,reason,declaredBand,routeQualified:false,physicalAbsenceProven:false,referenceApproved:false,activePrescription:false});
 if(!Number.isSafeInteger(e.declaredPauseMs)||!Number.isSafeInteger(s?.[7]))return result('unknown','clock-unqualified');
 const d=e.declaredPauseMs,band=d===0?'zero':d<1000?'subsecond':d<=5000?'1-to-5s':d<=15000?'5-to-15s':d<=30000?'15-to-30s':'over30s';
 const compatible=e.eventEvidence==='quantization-compatible',eventStop=compatible&&e.eventPauseMs>0,still=e.stationaryObservedS>0;
 ck(active(),'interrupted');
 if(eventStop||still)return result('corroborated-pause',eventStop?'timer-stop-events':'stationary-observed',band);
 if(d>=policy.subsecondLimitMs)return result(d<=Math.min(policy.briefLimitMs,s[7]*policy.briefFraction)?'brief-declared-pause':'significant-declared-pause','declared-duration-difference',band);
 if(d>0)return result('subsecond-discrepancy','not-proof-of-no-pause',band);
 if(e.status==='no-pause-observed')return result('no-pause-observed','compatible-evidence',band);
 if(e.status==='no-pause-provisional')return result('no-pause-provisional','incomplete-events',band);
 return result('unknown','insufficient-evidence',band);
}
