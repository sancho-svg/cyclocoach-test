import {crc16} from '../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs';
// Synthetic FIT records with a physical geometry, not user records.
export function roadFixture({start=1165399200,elapsed=100,timer=elapsed,windows=[[0,elapsed]],sub=7,grade=5,speed=21.6,hr=130,cad=90,dx=6,edit=(p)=>p,events=true,variant=0,power=65535}={}){
 const out=[];const bytes=(n,v)=>{const a=new Uint8Array(n),d=new DataView(a.buffer);if(n===1)d.setUint8(0,v);if(n===2)d.setUint16(0,v,true);if(n===4)d.setUint32(0,v,true);out.push(...a);};
 const def=(id,g,fs)=>{out.push(64|id,0,0);bytes(2,g);out.push(fs.length);for(const f of fs)out.push(...f);};
 const rf=[[253,4,0x86],[3,1,2],[4,1,2],[5,4,0x86],[2,2,0x84],[6,2,0x84],[7,2,0x84],[0,4,0x85],[1,4,0x85]], sf=[[2,4,0x86],[5,1,0],[6,1,0],[7,4,0x86],[8,4,0x86],[9,4,0x86],[14,2,0x84],[16,1,2],[18,1,2],[22,2,0x84]];
 def(0,20,rf);for(let i=0;i<=elapsed;i++){const p=edit({i,t:start+i,hr,cad,d:i*dx,alt:100+i*dx*grade/100,speed});if(p===null)continue;out.push(0);bytes(4,p.t??0xffffffff);bytes(1,p.hr??255);bytes(1,p.cad??255);bytes(4,p.d===null?0xffffffff:Math.round(p.d*100));bytes(2,p.alt===null?65535:Math.round((p.alt+500)*5));bytes(2,p.speed===null?65535:Math.round(p.speed/.0036));bytes(2,power);bytes(4,p.missingGps?2147483647:Math.round((49+p.i*dx/111194.9266)*2147483648/180));bytes(4,p.missingGps?2147483647:Math.round(.2*2147483648/180));}
 if(events){def(2,21,[[253,4,0x86],[0,1,0],[1,1,0]]);for(const [a,b] of windows){for(const [t,e] of [[a,0],[b,4]]){out.push(2);bytes(4,start+t);bytes(1,0);bytes(1,e);}}}
 def(1,18,sf);out.push(1);for(const [n,v] of [[4,start],[1,2],[1,sub],[4,elapsed*1000],[4,timer*1000],[4,Math.round(elapsed*dx*100)+variant],[2,Math.round(speed/.0036)],[1,hr],[1,cad],[2,Math.max(0,Math.round(elapsed*dx*grade/100))]])bytes(n,v);
 const b=new Uint8Array(14+out.length+2),v=new DataView(b.buffer);b[0]=14;b[1]=0x20;v.setUint16(2,2100,true);v.setUint32(4,out.length,true);b.set([46,70,73,84],8);v.setUint16(12,crc16(b.subarray(0,12)),true);b.set(out,14);v.setUint16(b.length-2,crc16(b.subarray(0,-2)),true);return b.buffer;
}
