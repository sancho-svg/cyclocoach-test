// R12Z: local map screen transform. North-up world vectors are east/north metres.
// The map and arrow use the same true course in one frame, never the planned route.
export function makeCamera({cap,width,height,pixelsPerMetre}){
 if(!Number.isFinite(cap)||cap<0||cap>=360||![width,height,pixelsPerMetre].every(x=>Number.isFinite(x)&&x>0))return null;
 const theta=cap*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta),x0=width/2,y0=height*.65;
 return {anchor:{x:x0,y:y0},mapRotation:-cap,arrowRotation:0,project(east,north){
 if(!Number.isFinite(east)||!Number.isFinite(north))return null;
 return {x:x0+(east*c-north*s)*pixelsPerMetre,y:y0-(east*s+north*c)*pixelsPerMetre};
 }};
}
