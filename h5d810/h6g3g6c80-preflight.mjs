// P17: pure policy for simulated observations only. Never invokes a device API.
export const FIELDS={trace:['Tracé validé',['ok','bad','unknown']],gps:['Position et précision',['ok','stale','poor','denied','unknown']],network:['Réseau',['ok','bad','unknown']],map:['Couverture locale et cache vérifiés',['ok','bad','unknown']],remote:['Service distant de guidage vérifié',['ok','bad','unknown']],localRouting:['Calcul local de raccordement vérifié',['ok','bad','unknown']],cadence:['Cadence',['ok','missing','disconnected','unknown']],heart:['Fréquence cardiaque',['ok','missing','disconnected','unknown']],voice:['Voix française locale',['ok','bad','unknown']],battery:['Batterie',['ok','low','critical','unknown']],wake:['Protection anti-veille',['ok','bad','unknown']]};
export const BASE=Object.freeze(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,'unknown'])));
export const READY=Object.freeze(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,'ok'])));
export function assess(input={},active=false){
 const s=Object.fromEntries(Object.entries(FIELDS).map(([k,[,values]])=>[k,values.includes(input[k])?input[k]:'unknown']));
 const issues=[];const add=(key,level,message)=>issues.push({key,level,message});
 const gps=s.gps==='ok',trace=s.trace==='ok',local=s.map==='ok',online=s.network==='ok'&&s.remote==='ok';
 const visual=active&&gps&&trace&&(local||online)&&s.battery!=='critical';
 const features={trace:active&&trace,progress:active&&gps&&trace,guide:visual,reroute:visual&&((local&&s.localRouting==='ok')||online),voice:visual&&s.voice==='ok',cadence:visual&&s.cadence==='ok',heart:active&&s.heart==='ok',hydration:active&&s.battery!=='critical'};
 // A known critical battery suspends optional operations; no estimate from unknown battery.
 if(s.battery==='critical'){features.progress=false;features.heart=false;}
 if(!trace)add('trace','block','Tracé absent ou non vérifié : aucun guidage ni progression.');
 if(!gps)add('gps','block',s.gps==='denied'?'Autorisation GPS absente : aucun guidage.':s.gps==='stale'?'Position périmée : progression et guidage suspendus.':s.gps==='poor'?'Position imprécise : progression et guidage suspendus.':'Position non vérifiée : aucun guidage.');
 if(!local&&!online)add('map','block','Aucune couverture locale ou distante vérifiée : guidage suspendu.');
 if(s.battery==='critical')add('battery','block','Batterie critique simulée : suspendre les fonctions de navigation et privilégier le Dura.');
 if(s.network!=='ok')add('network','warn',local?'Réseau indisponible ou inconnu : fonctionnement local si les données nécessaires sont vérifiées.':'Réseau indisponible ou inconnu.');
 if(!local&&online)add('map','warn','Guidage distant simulé uniquement : hors connexion non préparé.');
 if(!((local&&s.localRouting==='ok')||online))add('routing','warn','Raccordement non vérifié : aucun recalcul automatique.');
 if(s.cadence!=='ok')add('cadence','warn','Cadence non fiable ou absente : aucune correction de pédalage.');
 if(s.heart!=='ok')add('heart','warn','FC non fiable ou absente : afficher indisponible. Aucune annonce FC.');
 if(s.voice!=='ok')add('voice','warn','Voix locale non vérifiée : indications visuelles seulement si guidage disponible.');
 if(s.battery==='low')add('battery','warn','Batterie faible simulée : vérifier l’autonomie à l’arrêt.');
 if(s.battery==='unknown')add('battery','warn','Batterie non vérifiable : aucun pourcentage ni autonomie inventés.');
 if(s.wake!=='ok')add('wake','warn','Anti-veille non confirmé : écran susceptible de s’éteindre.');
 const status=!active?'stopped':issues.some(i=>i.level==='block')?'blocked':issues.length?'degraded':'ready';
 return {status,features,issues,source:local?'local':online?'distant':'none',observations:s};
}
export function createBench(){let active=false,observations={...BASE},revision=0;return {
 start(){active=true;observations={...BASE};revision++;return this.snapshot();},stop(){active=false;observations={...BASE};revision++;return this.snapshot();},
 apply(values){if(!active)return false;for(const [k,v] of Object.entries(values))if(Object.hasOwn(FIELDS,k)&&FIELDS[k][1].includes(v))observations[k]=v;revision++;return true;},
 snapshot(){return {...assess(observations,active),active,revision};}
};}
export const SCENARIOS={ready:{...READY},offline:{...READY,network:'bad',remote:'unknown'},noMap:{...READY,network:'bad',remote:'unknown',map:'bad'},stale:{...READY,gps:'stale'},poor:{...READY,gps:'poor'},noCadence:{...READY,cadence:'disconnected'},noHeart:{...READY,heart:'disconnected'},noVoice:{...READY,voice:'bad'},denied:{...READY,gps:'denied'},low:{...READY,battery:'low'},critical:{...READY,battery:'critical'},unknownBattery:{...READY,battery:'unknown'},noWake:{...READY,wake:'bad'},noReroute:{...READY,network:'bad',remote:'unknown',localRouting:'bad'},unknown:{...BASE}};
