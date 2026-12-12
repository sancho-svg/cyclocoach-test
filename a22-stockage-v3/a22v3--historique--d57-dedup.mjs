// Conservative activity identity: same start, distance and moving time.
export function sameActivity(a,b){const x=a.report,y=b.report,s=x?.summary,t=y?.summary;return !!(!indoorPair(a,b)&&x?.activity?.type===y?.activity?.type&&s&&t&&Number.isFinite(Date.parse(x.date))&&Date.parse(x.date)===Date.parse(y.date)&&[s.km,t.km,s.seconds,t.seconds].every(Number.isFinite)&&Math.abs(s.km-t.km)<=0.02&&Math.abs(s.seconds-t.seconds)<=2);}
export function cleanActivities(data){const kept=[],aliases=new Map();for(const r of data.rides){const k=kept.find(x=>x.id===r.id);if(k)aliases.set(r.id,k.id);else kept.push(r);}const settings=structuredClone(data.settings);for(const s of settings){if(['weather','feelings'].includes(s.id)){for(const [old,id] of aliases){if(old===id)continue;if(s.value[old]&&!s.value[id])s.value[id]=s.value[old];else if(s.value[old]&&JSON.stringify(s.value[old])!==JSON.stringify(s.value[id]))throw Error('Informations différentes sur un doublon : nettoyage annulé pour préserver les données.');delete s.value[old];}}if(s.id==='sessions')for(const p of s.value)if(aliases.has(p.rideId))p.rideId=aliases.get(p.rideId);}return {rides:kept,settings,removed:data.rides.length-kept.length};}

// Suggest complementary indoor recordings; never delete or merge automatically.
export function indoorPair(a,b){
 if(a.id&&a.id===b.id)return null;
 const x=a.report,y=b.report,s=x?.summary,t=y?.summary;
 const types=[x?.activity?.type,y?.activity?.type];
 if(!types.includes('indoor')||!types.includes('virtual')||!s||!t)return null;
 const start=Date.parse(x.date)/1000,end=Date.parse(y.date)/1000;
 if(![start,end,s.seconds,t.seconds].every(Number.isFinite)||Math.min(s.seconds,t.seconds)<300)return null;
 const delta=Math.abs(start-end),durationDelta=Math.abs(s.seconds-t.seconds);
 const overlap=Math.max(0,Math.min(start+s.seconds,end+t.seconds)-Math.max(start,end));
 if(delta>180||durationDelta>Math.max(120,.05*Math.max(s.seconds,t.seconds))||overlap/Math.max(s.seconds,t.seconds)<.9)return null;
 return {startDelta:delta,durationDelta,overlapRatio:overlap/Math.max(s.seconds,t.seconds),status:'confirmation_required'};
}

// Review only: no automatic deletion of distinct FIT files.
export function reviewCandidates(rows){const out=[];for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){const a=rows[j],b=rows[i];if(a.id===b.id)continue;const p=indoorPair(a,b);if(p||sameActivity(a,b))out.push({a,b,kind:p?'indoor-pair':'similar'});}return out;}
