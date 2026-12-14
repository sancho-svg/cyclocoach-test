// Synthetic FIT file only; standard definitions, little-endian records and file CRC.
import {crc16} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {UnifiedRows} from '../terrain-guide-g2/unified.mjs';
export const UTC=1800000000000;
const epoch=631065600;
export function makeFit({sport=2,brokenCrc=false,backwards=false,duplicate=false,missingTime=false,header14=false}={}){
 const b=[],u16=n=>b.push(n&255,n>>>8&255),u32=n=>b.push(n&255,n>>>8&255,n>>>16&255,n>>>24&255);
 const define=(id,global,fields)=>{b.push(64|id,0,0);u16(global);b.push(fields.length);for(const f of fields)b.push(...f);};
 const t=UTC/1000-epoch+2;
 define(0,20,[[253,4,0x86],[3,1,2],[4,1,2],[6,2,0x84]]);
 for(let i=0;i<5;i++){b.push(0);u32(missingTime&&i===2?0xffffffff:backwards&&i===3?t:duplicate&&i===3?t+2:t+i);b.push(i===2?255:130+i,i===1?0:i===2?255:90);u16(i===4?0:5000);}
 define(1,18,[[2,4,0x86],[5,1,0],[6,1,0],[7,4,0x86],[8,4,0x86],[9,4,0x86]]);
 b.push(1);u32(t);b.push(sport,7);u32(5000);u32(4000);u32(2000);
 const h=header14?14:12,out=new Uint8Array(h+b.length+2),v=new DataView(out.buffer);out.set([h,0x20,0,0]);v.setUint32(4,b.length,true);out.set([46,70,73,84],8);if(header14)v.setUint16(12,crc16(out.subarray(0,12)),true);out.set(b,h);v.setUint16(h+b.length,crc16(out.subarray(0,h+b.length)),true);if(brokenCrc)out[h+10]^=1;return out;
}
export function makeG2(){
 const u=new UnifiedRows();
 for(let i=0;i<10;i++){let t=i*1000;u.sample({elapsedMs:t,utcMs:UTC+t,mono:t,latest:{sample:{classification:i===0?'unknown':'moving',nativeKmh:18,estimatedKmh:null,accuracy:5,altitude:100,altitudeAccuracy:5,ageMs:0}},lastGps:t,heart:{linked:true,valid:i>=1,value:130},cadence:{linked:true,valid:i>=2,value:90},screenHeld:true});}
 return {version:'Terrain-guide-G2',elapsedMs:9500,startedAt:new Date(UTC).toISOString(),endedAt:new Date(UTC+9500).toISOString(),reason:'Arrêt volontaire',cache:{ok:true,passed:7,total:7},gps:{accepted:10,rejected:0,errors:0},ble:{bothObservedAt:u.bothObservedAt,counts:{heart:{connections:1,notifications:9},cadence:{connections:1,notifications:8}},rowsTruncated:false},rows:u.rows,phase:'roulage-1',guideEvents:[{type:'phase-observee',id:'acquisition',elapsedMs:1000},{type:'consigne',id:'roulage-1',elapsedMs:1000}],events:[{type:'depart',elapsedMs:0,detail:'hors connexion'},{type:'fin',elapsedMs:9500,detail:'Arrêt volontaire'}],networkAtStart:false,networkAtExport:true,batteryStart:80,batteryEnd:79};
}
