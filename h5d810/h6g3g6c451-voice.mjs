// Local French (France) speech only. One owner per page; no network fallback.
export function localFrenchVoices(list){return Array.from(list||[]).filter(v=>v?.localService===true&&String(v.lang).trim().replace(/_/g,'-').toLowerCase()==='fr-fr');}
export function createVoiceEngine({speech,makeUtterance,hidden=()=>false,schedule=setTimeout,unschedule=clearTimeout,timeout=20000}={}){
 let active=null,preferred='';
 function voices(){try{return localFrenchVoices(speech?.getVoices());}catch{return [];}}
 function choose(id){preferred=String(id||'');}
 function selected(){const a=voices();return a.find(v=>v.voiceURI===preferred)||a[0]||null;}
 function finish(job,ok,message,cancel=false){if(active!==job)return;active=null;unschedule(job.timer);if(cancel){try{speech.cancel();}catch{}}job.done(ok,message);}
 function stop(owner){if(active&&active.owner===owner)finish(active,false,'Lecture interrompue ; annonce conservée.',true);}
 function play(owner,text,done){if(active)return {ok:false,message:'Une autre lecture est en cours.'};if(hidden())return {ok:false,message:'Page masquée ; lecture non lancée.'};const v=selected();if(!v)return {ok:false,message:'Voix française locale fr-FR indisponible ; annonce conservée.'};const job={owner,done,timer:null,u:null};active=job;
 try{const u=makeUtterance(text);job.u=u;u.voice=v;u.lang=v.lang;u.rate=.95;u.volume=1;u.onend=()=>finish(job,true,'Lecture terminée ; son à confirmer.');u.onerror=e=>finish(job,false,'Échec vocal : '+(e?.error||'inconnu')+' ; annonce conservée.');job.timer=schedule(()=>finish(job,false,'Délai vocal dépassé ; annonce conservée.',true),timeout);speech.resume();speech.speak(u);}catch(e){finish(job,false,'Échec vocal : '+e.message+' ; annonce conservée.',true);}return {ok:true};}
 return {voices,choose,selected,play,stop,busy:()=>!!active,stopAll:()=>{if(active)stop(active.owner);}};
}
export const voiceEngine=createVoiceEngine({speech:globalThis.speechSynthesis,makeUtterance:t=>new SpeechSynthesisUtterance(t),hidden:()=>!!globalThis.document?.hidden});
export function renderVoicePanel(parent,engine=voiceEngine){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t)e.textContent=t;return e;};const owner={};const select=make('select');select.setAttribute('aria-label','Voix française locale');const status=make('p','Recherche des voix…');status.setAttribute('role','status');const report=make('p');report.setAttribute('role','status');const refresh=make('button','Rechercher les voix locales');const test=make('button','Tester la voix française de France');const water=make('button','Tester uniquement Hydratation');const stop=make('button','Arrêter le test vocal');for(const b of [refresh,test,water,stop])b.type='button';
 function update(){const all=engine.voices(),chosen=engine.selected();select.replaceChildren();if(!all.length)select.append(make('option','Aucune voix locale fr-FR'));for(const v of all){const o=make('option',v.name+' · '+v.lang);o.value=v.voiceURI;select.append(o);}if(chosen)select.value=chosen.voiceURI;select.disabled=!chosen;status.textContent=all.length+' voix locale(s) français de France détectée(s). '+(chosen?'Voix sélectionnée : '+chosen.name+' ('+chosen.lang+').':'Aucune voix compatible actuellement.');}
 function play(text){update();report.textContent='Lecture demandée : '+text;const r=engine.play(owner,text,(ok,msg)=>{report.textContent=msg;update();});if(!r.ok)report.textContent=r.message;}
 refresh.onclick=update;select.onchange=()=>{engine.choose(select.value);update();};test.onclick=()=>play('CycloCoach. Voix française de France.');water.onclick=()=>play('Hydratation.');stop.onclick=()=>engine.stop(owner);parent.append(select,refresh,test,water,stop,status,report);globalThis.speechSynthesis?.addEventListener?.('voiceschanged',update);update();
}
if(globalThis.document){document.addEventListener('visibilitychange',()=>{if(document.hidden)voiceEngine.stopAll();});globalThis.addEventListener?.('pagehide',()=>voiceEngine.stopAll());}
