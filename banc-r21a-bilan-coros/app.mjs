const el=id=>document.getElementById(id);
const action=el('action'),files=el('files'),state=el('state'),out=el('results');
const format=x=>x==null?'—':Math.round(x).toLocaleString('fr-FR');
const labels={road:'Vélo de route',indoor:'Vélo en intérieur',virtual:'Vélo virtuel'};
function add(p,tag,s=''){const e=document.createElement(tag);e.textContent=s;p.append(e);return e}
function render(groups){
 for(const [kind,t] of Object.entries(groups)){
  const section=add(out,'section');add(section,'h2',labels[kind]);
  const dl=add(section,'dl');
  for(const [name,n] of [['kcal estimées',t.kcal],['kcal/h active',t.perHour]]){
   const col=add(dl,'div');add(col,'dt',name);add(add(col,'dd'),'strong',format(n));
  }
  add(section,'p','Calories disponibles pour '+t.withKcal+' sur '+t.activities+' · Taux calculé pour '+t.withRate+' sur '+t.activities+'.');
  if(t.blocked)add(section,'p','Enregistrements qui se chevauchent écartés du calcul : '+t.blocked+'.');
  if(t.withKcal+t.blocked<t.activities)add(section,'p','Dépense absente ou invalide pour une partie de la sélection.');
  if(t.withRate<t.withKcal)add(section,'p','Durée active absente ou incohérente pour au moins une séance.');
  if(t.withRate)add(section,'small','Temps actif utilisé : '+Math.floor(t.ms/3600000)+' h '+Math.floor(t.ms/60000%60)+' min '+Math.floor(t.ms/1000%60)+' s. Source FIT uniquement.');
 }
}
let worker,phase,timer;
function stop(msg){
 clearTimeout(timer);worker?.terminate();worker=null;phase='retry';
 action.disabled=false;action.textContent='Relancer le lecteur';state.textContent=msg;
}
function start(message){
 phase='starting';action.disabled=true;
 try{
  const w=worker=new Worker('./worker.mjs',{type:'module'});
  w.onerror=()=>{if(worker===w)stop('Lecture indisponible. Reconnecte-toi puis relance le lecteur.')};
  timer=setTimeout(()=>stop('Chargement trop long. Vérifie la connexion.'),15000);
  w.onmessage=({data:d})=>{
   if(worker!==w)return;
   if(d.ready||d.totals){
    clearTimeout(timer);phase='idle';action.disabled=false;action.textContent='Choisir mes fichiers FIT';
    if(d.ready)state.textContent=message;
    else{
     render(d.totals);
     state.textContent='Lecture terminée. Copies regroupées : '+d.grouped+'. Fichiers refusés : '+d.rejected+'.'+(d.rejected?' Vérifie le format FIT, son intégrité et le type de vélo.':'');
    }
   }else state.textContent='Lecture locale · '+d.done+' / '+phase;
  };
 }catch{stop('Lecteur indisponible. Vérifie ton navigateur.')}
}
action.onclick=()=>{
 if(phase==='retry')return start('Lecteur prêt.');
 if(phase==='idle'){files.click();return}
 clearTimeout(timer);worker.terminate();worker=null;state.textContent='Lecture interrompue.';start('Lecture interrompue. Tu peux recommencer.');
};
files.onchange=()=>{
 const list=Array.from(files.files);files.value='';
 if(phase!=='idle'||!list.length)return;
 out.replaceChildren();
 if(list.length>20||list.some(f=>f.size>8388608)||list.reduce((s,f)=>s+f.size,0)>33554432){
  state.textContent='Sélection trop volumineuse. Choisis moins de fichiers ou des fichiers plus petits.';return;
 }
 phase=list.length;action.textContent='Interrompre';state.textContent='Lecture locale · 0 / '+phase;
 timer=setTimeout(()=>stop('Lecture trop longue. Essaie un lot plus petit.'),90000);
 worker.postMessage(list);
};
start('Lecteur prêt. La page peut rester ouverte hors connexion.');
