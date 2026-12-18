const el=id=>document.getElementById(id);
const fmt=(n,d=0)=>n==null?'—':n.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const duration=ms=>{
 if(!(ms>0))return '—';
 const s=Math.round(ms/1000);
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
};
function cell(title,value,unit=''){
 const block=document.createElement('div'),label=document.createElement('dt'),data=document.createElement('dd');
 label.textContent=title;data.textContent=value;
 if(unit&&value!=='—'){const small=document.createElement('span');small.textContent=unit;data.append(' ',small)}
 block.append(label,data);el('numbers').append(block);
}
const svgNS='http://www.w3.org/2000/svg';
function plot(title,samples,color){
 const active=samples.filter(Number.isFinite);
 if(active.length<2)return false;
 const min=Math.floor(Math.min(...active)),max=Math.max(min+1,Math.ceil(Math.max(...active)));
 const figure=document.createElement('figure'),caption=document.createElement('figcaption');
 caption.textContent=title;figure.append(caption);
 const chart=document.createElementNS(svgNS,'svg');chart.setAttribute('viewBox','0 0 320 78');
 chart.setAttribute('role','img');chart.setAttribute('aria-label',title+' · moyennes par intervalle, échelle de '+min+' à '+max);
 function draw(tag,attrs){
  const node=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  chart.append(node);return node;
 }
 for(const [v,y] of [[max,12],[min,67]]){
  draw('text',{x:0,y:y+4,'font-size':12,fill:'#425f57'}).textContent=v;
  draw('line',{x1:31,x2:318,y1:y,y2:y,stroke:'#d6e5df'});
 }
 let d='',pen=false;
 samples.forEach((value,i)=>{
  if(value===null){pen=false;return}
  const x=32+284*(i+.5)/samples.length,y=67-55*(value-min)/(max-min);
  d+=(pen?'L':'M')+x+' '+y;pen=true;
  draw('circle',{cx:x,cy:y,r:1.35,fill:color});
 });
 draw('path',{d,fill:'none',stroke:color,'stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
 figure.append(chart);el('plots').append(figure);return true;
}
export function clear(){
 el('panel').hidden=true;
 for(const id of ['discipline','date','numbers','plots','legend'])el(id).replaceChildren();
}
export function display(s){
 clear();
 el('discipline').textContent=({road:'Vélo de route',indoor:'Home trainer',virtual:'Vélo virtuel'})[s.kind];
 el('date').textContent=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',dateStyle:'long',timeStyle:'short'}).format(s.start);
 cell('Distance',fmt(s.distance,2),'km');cell('Temps actif',duration(s.timer));
 cell('FC moyenne',fmt(s.heart),'bpm');cell('Cadence moyenne',fmt(s.cadence),'tr/min');
 cell('Énergie estimée',fmt(s.kcal),'kcal');cell('Par heure active',fmt(s.rate),'kcal/h');
 const h=plot('Fréquence cardiaque · bpm',s.series.map(x=>x[0]),'#b54738');
 const c=plot('Cadence · tr/min',s.series.map(x=>x[1]),'#08715f');
 el('legend').textContent='Moyennes de séance issues du FIT. Un tiret indique une valeur indisponible.'+
 (h||c?' Courbes du départ à l’arrivée sur '+duration(s.elapsed)+' écoulées. Chaque point représente la moyenne des relevés disponibles sur un intervalle. Les intervalles vides restent visibles en blanc.':'');
 el('panel').hidden=false;
}
