// R3D7 — conservative extension check on authenticated, validated fixture snapshots only.
import {signature} from '../banc-r3c6/rotation.mjs';
import {blockKey} from '../banc-r3c6/blocks.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),prefix=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length<=b.length&&a.every((x,i)=>same(x,b[i]));
function monotone(a,b){return Number.isSafeInteger(a.revision)&&Number.isSafeInteger(b.revision)&&b.revision>=a.revision&&(b.revision!==a.revision||same(a,b));}
export function preservesDocument(old,next){
 if(next.generation<old.generation)return false;
 if(next.generation===old.generation)return same(old.state,next.state);
 const a=old.state.document,b=next.state.document,h=a.history,j=b.history,x=h.base,y=j.base,c=x.common,d=y.common,p=c.payload,q=d.payload;
 return next.state.revision>old.state.revision&&[ [a,b],[h,j],[x,y],[c,d],[x.registry,y.registry],[p.profile,q.profile],[p.strategy,q.strategy] ].every(([u,v])=>monotone(u,v))&&prefix(a.notes,b.notes)&&prefix(h.records,j.records)&&prefix(x.registry.events,y.registry.events)&&['sessions','sensations','missed','completeWeeks'].every(k=>prefix(p[k],q[k]))&&prefix(p.profile.events,q.profile.events)&&prefix(p.strategy.events,q.strategy.events);
}
export async function preservesBlocks(old,cat){const next=cat.manifest(),map=new Map(next.map(h=>[h.series,h]));if(map.size!==next.length)return false;for(const h of old){const n=map.get(h.series);if(!n||n.kind!==h.kind)return false;if(same(h,n))continue;if(h.kind!=='events'||h.seal||n.seal||n.count<=h.count||n.bytes<=h.bytes||n.rows<=h.rows||n.lastAt<h.lastAt)return false;const b=await cat.port.block(blockKey(h.series,h.count-1));if(!b||b.digest!==h.tail||b.lastAt!==h.lastAt)return false;}return true;}
export async function inspectExtension({mode,scope,locks,capture,rotation,pass,active=()=>true}){
 if(mode!=='simulation'||!/^cyclocoach\.r3d1\.test\.[a-f0-9-]{36}$/.test(scope)||typeof locks?.request!=='function')throw Error('Configuration fictive invalide');
 const result=(status,eligible=false)=>({status,eligible});if(!active())return result('inactive');if(typeof pass!=='string'||pass.length<16||pass.length>1024)return result('locked');
 return locks.request(scope,{mode:'exclusive',ifAvailable:true},async lock=>{if(!lock)return result('busy');try{
 const before=await rotation.read(),a=await capture(active),doc=a.document(),manifest=a.catalogue.manifest();if(!active())return result('inactive');if(!before.revision)return result('first-confirmation');
 const last=await rotation.preview(before.revision,pass),old={generation:last.generation,state:last.document()},previous=last.manifest();
 const docOK=preservesDocument(old,doc),blocksOK=await preservesBlocks(previous,a.catalogue);
 const b=await capture(active),after=await rotation.read();if(!active())return result('inactive');if(signature(before)!==signature(after)||!same(doc,b.document())||!same(manifest,b.catalogue.manifest()))return result('unstable');
 if(!docOK)return result('document-divergent');if(!blocksOK)return result('blocks-divergent');if(same(old,doc)&&same(previous,manifest))return result('current');return result('extension',true);
 }catch{return result(active()?'unavailable':'inactive')}});
}
