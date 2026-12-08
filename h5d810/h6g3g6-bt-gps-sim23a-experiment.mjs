// Hypothèses diagnostiques uniquement ; aucune preuve d'audibilité déduite des événements.
const old='Attention, fréquence de pédalage minimale 93 tours par minute.';
export const experiments=Object.freeze({
 minuteMiddle:{text:'Minute. Attention, hydratation.',rate:0.9,guardMs:0},
 minuteEnd:{text:old,rate:0.9,guardMs:0},
 minuteGuard:{text:old,rate:0.9,guardMs:600},
 minuteSlow:{text:old,rate:0.8,guardMs:0},
 minuteComma:{text:old.slice(0,-1)+',',rate:0.9,guardMs:0},
 minuteFollow:{text:old+' Fin du test.',rate:0.9,guardMs:0},
 finalDroite:{text:'Attention, tourner à droite.',rate:0.9,guardMs:0},
 finalCible:{text:'Fréquence de pédalage cible atteinte.',rate:0.9,guardMs:0}
});
export const profile=(variant)=>Object.hasOwn(experiments,variant)?{...experiments[variant]}:null;
export function visualStatus(status){return status==='terminé'?'done':status==='arrêt'?'interrupted':'error';}
export function selectionReset(busy,oldVariant,newVariant){return !busy&&oldVariant!==newVariant;}
export function endTelemetry(raw,charIndex,boundaryCount,requestElapsedMs,spokenElapsedMs){
 const value=Number.isFinite(raw)&&raw>=0?raw:null;
 const index=Number.isInteger(charIndex)&&charIndex>=0?charIndex:null;
 const count=Number.isInteger(boundaryCount)&&boundaryCount>=0?boundaryCount:0;
 return {engineElapsedRaw:value,engineElapsedUnitDeclared:'s (API)',engineElapsedUnitVerified:false,endCharIndex:index,boundaryCount:count,boundaryAvailable:count>0,requestElapsedMs,spokenElapsedMs,audibility:'non vérifiée par le moteur'};
}
export function experimentTests(){const cases=[
 ['SIM2.3A — arrêt volontaire distinct du succès et de l’échec',()=>visualStatus('arrêt')==='interrupted'&&visualStatus('terminé')==='done'&&visualStatus('échec')==='error'],
 ['SIM2.3A — nouvelle sélection remet la commande à disposition',()=>selectionReset(false,'a','b')],
 ['SIM2.3A — même sélection ne réinitialise pas',()=>!selectionReset(false,'a','a')],
 ['SIM2.3A — changement interdit pendant essai',()=>!selectionReset(true,'a','b')],
 ['SIM2.3A — texte témoin identique à la version précédente',()=>profile('minuteEnd').text===old],
 ['SIM2.3A — temporisation isolée, même texte et débit',()=>profile('minuteGuard').text===old&&profile('minuteGuard').rate===profile('minuteEnd').rate&&profile('minuteGuard').guardMs===600],
 ['SIM2.3A — débit isolé, même texte et temporisation',()=>profile('minuteSlow').text===old&&profile('minuteSlow').guardMs===0&&profile('minuteSlow').rate===0.8],
 ['SIM2.3A — ponctuation isolée, texte identique hors signe final',()=>profile('minuteComma').text.slice(0,-1)===old.slice(0,-1)&&profile('minuteComma').rate===0.9&&profile('minuteComma').guardMs===0],
 ['SIM2.3A — mot minute suivi d’une autre phrase',()=>profile('minuteFollow').text===old+' Fin du test.'],
 ['SIM2.3A — autres fins de phrases disponibles',()=>profile('finalDroite').text.endsWith('droite.')&&profile('finalCible').text.endsWith('atteinte.')],
 ['SIM2.3A — profil inconnu non substitué',()=>profile('inconnu')===null&&profile('toString')===null],
 ['SIM2.3A — profil retourné indépendant',()=>{let p=profile('minuteEnd');p.rate=1;return profile('minuteEnd').rate===0.9;}],
 ['SIM2.3A — valeur moteur brute non convertie',()=>{let r=endTelemetry(4339.7,0,0,4340,3921);return r.engineElapsedRaw===4339.7&&!r.engineElapsedUnitVerified&&r.spokenElapsedMs===3921&&r.requestElapsedMs===4340;}],
 ['SIM2.3A — absence de boundary explicitement indiquée',()=>!endTelemetry(4,0,0,4,3).boundaryAvailable],
 ['SIM2.3A — boundary présent ne prouve pas l’audibilité',()=>{let r=endTelemetry(4,10,2,4,3);return r.boundaryAvailable&&r.audibility==='non vérifiée par le moteur';}],
 ['SIM2.3A — valeur moteur invalide non inventée',()=>{let r=endTelemetry(NaN,-1,0,4,3);return r.engineElapsedRaw===null&&r.endCharIndex===null;}]
 ];return cases.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}
