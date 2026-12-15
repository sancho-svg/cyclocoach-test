function auditEntry(kind,diagnosis,gate,partition){
 const ck=(v,m)=>{if(!v)throw Error(m)},modes=['strict','provisional-interior','conditional-candidate','declared-only'];
 const reasons=['exact','no-timer-events','timestamp-missing-or-invalid','event-before-session','event-in-fractional-end-second','event-after-session','events-out-of-order','start-while-running','stop-without-start','zero-length-window','unsupported-event-type','unclosed-window','no-complete-window','duration-mismatch'];
 ck(['road','indoor','virtual'].includes(kind)&&modes.includes(gate.mode)&&reasons.includes(diagnosis.reason)&&diagnosis.strictTimerVerified===(diagnosis.reason==='exact')&&(gate.mode==='strict')===diagnosis.strictTimerVerified,'Classification divergente');
 ck(['exact','compatible-with-quantization-model','conditional-bin-model','outside-pilot-bound','no-interior-window',...reasons].includes(gate.reason),'Motif inconnu');
 ck([null,'exact','up-to-1s','1-to-2s','2-to-5s','over-5s'].includes(diagnosis.differenceBand)&&typeof diagnosis.timerHasFraction==='boolean','Écart invalide');
 const r=partition.result,valid=x=>Number.isSafeInteger(x)&&x>=0;
 ck(valid(r.declaredTimerMs)&&r.declaredTimerMs>0&&valid(r.observedSeconds)&&valid(r.heartSeconds)&&valid(r.inRangeSeconds)&&r.inRangeSeconds<=r.heartSeconds&&r.heartSeconds<=r.observedSeconds&&r.observedSeconds*1000<=r.declaredTimerMs,'Mesures divergentes');
 ck(gate.mode!=='declared-only'||r.observedSeconds===0,'Mesures sans fenêtre');
 return {kind,mode:gate.mode,reason:diagnosis.reason,gateReason:gate.reason,band:diagnosis.differenceBand??'unavailable',fraction:diagnosis.timerHasFraction,withHeart:r.heartSeconds>0,withQualified:r.inRangeSeconds>0,coverage:r.inRangeSeconds*1000/r.declaredTimerMs};
}
function summarizeAudit(entries){
 const ck=(v,m)=>{if(!v)throw Error(m)},inc=(o,k)=>{o[k]=(o[k]??0)+1};
 ck(Array.isArray(entries),'Inventaire invalide');
 const modes={},reasons={},gateReasons={},differenceBands={},byKind={},coverageBands={none:0,under50:0,from50to90:0,from90to99:0,from99to100:0,full:0};let qualified=0,heart=0,fraction=0;
 for(const e of entries){
 ck(['strict','provisional-interior','conditional-candidate','declared-only'].includes(e.mode)&&['road','indoor','virtual'].includes(e.kind)&&Number.isFinite(e.coverage)&&e.coverage>=0&&e.coverage<=1,'Entrée invalide');
 inc(modes,e.mode);inc(reasons,e.reason);inc(gateReasons,e.gateReason);inc(differenceBands,e.band);inc(byKind[e.kind]??={},e.mode);
 if(e.withHeart)heart++;if(e.withQualified)qualified++;if(e.fraction)fraction++;
 inc(coverageBands,e.coverage===0?'none':e.coverage<.5?'under50':e.coverage<.9?'from50to90':e.coverage<.99?'from90to99':e.coverage<1?'from99to100':'full');
 }
 return {activities:entries.length,modes,reasons,gateReasons,differenceBands,byKind,coverageBands,withHeart:heart,withQualified:qualified,fractionalTimer:fraction,clockPromotionAuthorized:false};
}
export {auditEntry,summarizeAudit};
