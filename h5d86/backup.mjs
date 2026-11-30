import {validateClassifications} from './classification.mjs';
import {validateLinks} from './session-links.mjs';
import {validateGrid,validateGridHistory} from './grid-history.mjs';
import {validateFeelings} from './next.mjs';
import {validateSessions} from './adherence.mjs';
import {validateTracking} from './tracking.mjs';
import {validateWeather} from './weather.mjs';
import {validateWellness} from './wellness.mjs';
import {validateExtras} from './history.mjs';
import {advanced} from './advanced.mjs';
export async function hash(buffer){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('')}
export function encodeBackup(rides,settings){return JSON.stringify({format:'CycloCoach',version:1,created:new Date().toISOString(),settings,rides:rides.map(r=>({id:r.id,fit:Array.from(new Uint8Array(r.buffer),x=>x.toString(16).padStart(2,'0')).join(''),report:r.report}))})}
export async function decodeBackup(text){const b=JSON.parse(text);if(b.format!=='CycloCoach'||b.version!==1||!Array.isArray(b.rides)||!Array.isArray(b.settings))throw Error('Sauvegarde incompatible');const settings=[];const seen=new Set();for(const s of b.settings){if(!['profile','availability','history','athlete','wellness','weather','tracking','sessions','feelings','gridHistory','sessionLinks','h5c-classifications'].includes(s.id)||seen.has(s.id)||!s.value||typeof s.value!=='object')throw Error('Paramètres invalides');seen.add(s.id);const v=s.value;if(s.id==='sessionLinks')validateLinks(v);if(s.id==='gridHistory')validateGridHistory(v);if(s.id==='feelings')validateFeelings(v);if(s.id==='profile'&&(![v.rest,v.max,v.threshold].every(x=>Number.isInteger(x)&&x>=35&&x<=220)||!(v.rest<v.threshold&&v.threshold<=v.max)))throw Error('Profil invalide');if(s.id==='availability'&&Object.entries(v).some(([k,x])=>!/^\d{4}-\d{2}-\d{2}$/.test(k)||!Number.isInteger(x)||x<0||x>600))throw Error('Calendrier invalide');settings.push(s.id==='sessions'?{id:s.id,value:validateSessions(v)}:s.id==='tracking'?{id:s.id,value:validateTracking(v)}:s.id==='weather'?{id:s.id,value:validateWeather(v)}:s.id==='wellness'?{id:s.id,value:validateWellness(v)}:['history','athlete'].includes(s.id)?{id:s.id,value:validateExtras(s.id,v)}:s)}const rides=[];const ids=new Set();for(const r of b.rides){if(typeof r.fit!=='string'||! /^(?:[0-9a-f]{2})+$/.test(r.fit))throw Error('FIT invalide');const buffer=Uint8Array.from(r.fit.match(/../g),x=>parseInt(x,16)).buffer;if(await hash(buffer)!==r.id||ids.has(r.id))throw Error('Empreinte FIT incorrecte ou doublon');ids.add(r.id);const targets=r.report?.bands?.map(b=>b.target);const report=advanced(buffer,settings.find(s=>s.id==='profile')?.value,targets?validateGrid(targets):undefined);rides.push({id:r.id,buffer,report});}for(const s of settings)if(s.id==='h5c-classifications')validateClassifications(s.value,ids);return {rides,settings}}
export function snapshot(db){return new Promise((ok,fail)=>{const tx=db.transaction(['rides','settings']);const r=tx.objectStore('rides').getAll(),s=tx.objectStore('settings').getAll();tx.oncomplete=()=>ok({rides:r.result,settings:s.result});tx.onabort=tx.onerror=()=>fail(tx.error)})}
export function restore(db,data){return new Promise((ok,fail)=>{
 if(!data||!Array.isArray(data.rides)||!Array.isArray(data.settings)){fail(Error('Données de restauration invalides'));return}
 const tx=db.transaction(['rides','settings'],'readwrite');let cause;
 tx.oncomplete=()=>ok();
 tx.onerror=e=>{cause??=e.target?.error||tx.error;};
 tx.onabort=()=>fail(cause||tx.error||Error('Restauration annulée'));
 try{for(const name of ['rides','settings']){const store=tx.objectStore(name);store.clear();for(const item of data[name])store.put(item)}}catch(e){cause=e;try{tx.abort()}catch{fail(e)}}
})}
