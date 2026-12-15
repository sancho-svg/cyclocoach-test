import {historyService} from '../banc-r9s-history/history.mjs';
import {CATALOG,cards,publicResult} from './library.mjs';
export async function inspectLibrary(asOf,options={}){
 const active=options.active??(()=>true),r=await historyService.current(asOf,options);
 const base={asOf,date:asOf,environment:'road',weather:'safe',goal:'cadence',available:true,previousPlanned:false,pain:false,fatigue:2};
 const example={schema:'R10B-fictional-volume-v1',speed:[18,24],gainPerHour:[100,300]};
 const samples=[cards(r,base,example),cards(r,{...base,goal:'endurance'},example),cards(r,{...base,environment:'indoor'}),cards(r,{...base,pain:true},example),cards(r,base)];
 const results=samples.map(publicResult);
 if(!active()||!results.every(x=>x.phaseTotalsValid&&x.visualKeysDefined)||!results[0].outdoorRangesPresent||!results[1].outdoorRangesPresent||results[2].rangeStatus!=='not-applicable'||results[3].selected!=='rest'||results[4].rangeStatus!=='pending')throw Error('Fiches divergentes');
 const display=samples.map((s,i)=>{const c=s.recommended,v=c.volume;return 'Scénario fictif '+(i+1)+' — '+c.title+'\n'+c.minutes+' min indicatives | '+(v.km?v.km.join('–')+' km | '+v.gain.join('–')+' m D+ (exemple fictif)':v.status==='pending'?'Distance et D+ à déterminer':'Distance et D+ non applicables')+'\nObjectif : '+c.main+'\nSecondaire : '+c.secondary+'\n'+c.phases.map(p=>p.minutes+' min — '+p.label).join('\n')+'\nPourquoi : '+c.why+'\nCritère : '+c.criterion+'\n'+c.stopRule+'\nVisuel prévu : '+c.visual.brief+' (image non intégrée)'}).join('\n\n');
 return {report:{schema:'R10B-library-review-v1',activities:r.summary.context.activities,catalogFamilies:CATALOG.length,selectableFamilies:CATALOG.filter(x=>x.selectable).length,visualMappings:CATALOG.filter(x=>x.visualKey).length,imagesIntegrated:0,scenarios:results,syntheticInputs:true,personalVolumeEstimated:false,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false},display};
}
