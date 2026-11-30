import {decodeFullBackup} from './full-backup.mjs';
import {restore} from './backup.mjs';
export async function restoreFullBackup(db,text,{confirmed=false}={}){
 if(confirmed!==true)throw Error('Confirmation explicite requise');
 const data=await decodeFullBackup(text);
 await restore(db,data);
 return {rides:data.rides.length,settings:data.settings.length};
}
export async function inspectFullBackup(text){
 const data=await decodeFullBackup(text);
 return {rides:data.rides.length,settings:data.settings.length};
}
