// R13B : display only, no guidance or coordinate export.
export function screenScene(frame){
 if(!frame||!Array.isArray(frame.lines)||frame.lines.length>20000)return {path:'',arrow:null,message:'Vue indisponible'};
 const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 if(frame.lines.some(l=>!Array.isArray(l)||l.length!==2||!l.every(point)))return {path:'',arrow:null,message:'Vue indisponible'};
 const a=frame.arrow;
 if(!a||!point(a)||a.rotation!==0)return {path:'',arrow:null,message:frame.status==='no-course'?'Cap GPS inconnu':'Position ou vue indisponible'};
 const path=frame.lines.map(l=>'M '+l[0].x.toFixed(2)+' '+l[0].y.toFixed(2)+' L '+l[1].x.toFixed(2)+' '+l[1].y.toFixed(2)).join(' ');
 return {path,arrow:{x:a.x,y:a.y,current:a.current===true},message:a.current?'Cap actuel — haut de l’écran':'Dernier cap connu — non actuel'};
}
export function paintScene(svg,scene){
 const path=svg.querySelector('#trace'),arrow=svg.querySelector('#arrow');
 path.setAttribute('d',scene.path);
 arrow.setAttribute('visibility',scene.arrow?'visible':'hidden');
 if(scene.arrow){arrow.setAttribute('transform','translate('+scene.arrow.x+' '+scene.arrow.y+')');arrow.setAttribute('fill',scene.arrow.current?'#185ca5':'#687685')}
 else arrow.removeAttribute('transform');
}
