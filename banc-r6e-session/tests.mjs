import {createHydrationSession} from './session.mjs';
import {runTests as prior} from '../banc-r6d-gps/tests.mjs';
const WALL=1800000000000;
function point(t,speed=5){return {timestamp:WALL+t,coords:{latitude:49,longitude:0.2+t*0.00000006,accuracy:5,speed}};}
function fakePlayer({getStatus,take,finish,visible,port}){
 let m=null,stopping=false;return {pump(){if(m||!visible())return false;m=take();if(!m)return false;port.starts++;return true;},poll(){if(m&&(!visible()||getStatus().cancelRequested)){if(port.delayed){stopping=true;return;}const old=m;m=null;finish(old,'cancelled');}},status(){return {phase:m?(stopping?'stopping':'playing'):'idle',fault:null}},complete(){if(!m)return;const old=m;m=null;const out=stopping?'cancelled':'ended';stopping=false;finish(old,out);}};
}
function fixture(opts={}){
 const env={offline:true,visible:true,cacheOK:true,screenHeld:true,...opts.env},port={starts:0,delayed:!!opts.delayed};let player,cb,released=0;
 const x=createHydrationSession({environment:()=>env,port,makePlayer:args=>player=fakePlayer(args)});
 const subscribe=f=>{cb=f;return ()=>{released++;if(opts.releaseError)throw Error('libération');}};
 function at(t,speed=5){cb.position(point(t,speed),WALL+t,t);x.tick(t)}
 function roll(a,z,speed=5){for(let t=a;t<=z;t+=1000)at(t,speed)}
 return {x,env,port,subscribe,at,roll,complete:()=>player.complete(),get released(){return released},get cb(){return cb}};
}
export function runTests(){
 const checks=prior().checks.map(x=>({...x,name:'R6D témoin — '+x.name}));
 const check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const started=opts=>{const f=fixture(opts);if(!f.x.start({subscribe:f.subscribe}))throw Error('Départ refusé');return f;};
 check('Refus de départ si réseau actif',()=>{let f=fixture({env:{offline:false}});return !f.x.start({subscribe:f.subscribe})&&f.cb===undefined});
 check('Refus de départ si écran non protégé',()=>{let f=fixture({env:{screenHeld:false}});return !f.x.start({subscribe:f.subscribe})});
 check('Un seul abonnement par session',()=>{let f=started();return !f.x.start({subscribe:f.subscribe})&&f.x.status().phase==='active'});
 check('600 secondes GPS qualifiées : une lecture',()=>{let f=started();f.roll(0,600000);if(f.port.starts)return false;f.at(601000);f.x.tick(601000);return f.port.starts===1&&f.x.status().rolling.rollingMs===600000});
 check('Acquittement du port simulé : aucun doublon',()=>{let f=started();f.roll(0,601000);f.complete();f.at(602000);return f.port.starts===1&&f.x.status().rolling.pending===null});
 check('Pause : aucune lecture avant reprise qualifiée',()=>{let f=started();f.roll(0,300000);f.x.pause(300000,true);f.roll(301000,900000);f.x.pause(900000,false);f.roll(901000,1202000);if(f.port.starts!==0||f.x.status().rolling.rollingMs!==599000)return false;f.at(1203000);return f.x.status().rolling.rollingMs===600000&&f.port.starts===1});
 check('Perte GPS : durée suspendue',()=>{let f=started();f.roll(0,10000);let ms=f.x.status().rolling.rollingMs;f.cb.error(11000);f.at(12000);f.at(13000);return f.x.status().rolling.rollingMs===ms});
 for(const field of ['offline','visible','cacheOK','screenHeld'])check('Perte '+field+' : arrêt et libération uniques',()=>{let f=started();f.roll(0,601000);f.env[field]=false;f.x.tick(602000);f.x.stop();f.cb.position(point(603000),WALL+603000,603000);return f.x.status().phase==='ended'&&f.released===1&&f.port.starts===1&&f.x.status().rolling.ended===true});
 check('Arrêt différé : attendre acquittement audio',()=>{let f=started({delayed:true});f.roll(0,601000);f.x.stop();if(f.x.status().phase!=='closing'||f.released!==1)return false;f.complete();f.x.tick(602000);return f.x.status().phase==='ended'&&f.released===1});
 check('Libération GPS en erreur : défaut explicite',()=>{let f=started({releaseError:true});f.x.stop();return f.x.status().phase==='fault'&&f.x.status().releaseFailed});
 check('Horloge rétrograde : arrêt conservateur',()=>{let f=started();f.at(1000);f.x.tick(500);return f.x.status().phase==='ended'&&f.released===1});
 check('Mode silencieux : pas de rattrapage',()=>{let f=started();f.x.mode(0,'silencieux');f.roll(0,601000);f.x.mode(601000,'actif');f.at(602000);return f.port.starts===0});
 check('Abonnement interrompu synchroniquement : libération',()=>{let f=fixture();let calls=0;let ok=f.x.start({subscribe:cb=>{f.env.visible=false;cb.error(0);return ()=>calls++;}});return !ok&&calls===1&&f.x.status().phase==='ended'});
 check('Libération synchrone échouée : défaut conservé',()=>{let f=fixture();let ok=f.x.start({subscribe:cb=>{f.env.visible=false;cb.error(0);return ()=>{throw Error('libération')}}});return !ok&&f.x.status().phase==='fault'&&f.x.status().releaseFailed});
 check('Abonnement sans port de libération : défaut explicite',()=>{let f=fixture();return !f.x.start({subscribe:()=>null})&&f.x.status().phase==='fault'});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
