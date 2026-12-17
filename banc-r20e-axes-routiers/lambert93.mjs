// EPSG:2154 Lambert-93, GRS80 ellipsoid; RGF93/WGS84 approximation for candidate matching only.
// No datum transformation for altitude; no projection for overseas zones.
const RAD=Math.PI/180, E=.0818191910428158,N=.725607765053267,C=11754255.426096,XS=700000,YS=12655612.049876,LON0=3*RAD;
export const validXY=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=-400000&&x<=1500000&&y>=5900000&&y<=7400000;
const validLL=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=40&&lat<=52&&lon>=-7&&lon<=11;
function iso(p){return Math.log(Math.tan(Math.PI/4+p/2))-E/2*Math.log((1+E*Math.sin(p))/(1-E*Math.sin(p)));}
export function forward(lat,lon){if(!validLL(lat,lon))throw Error('outside-metropolitan-projection');const r=C*Math.exp(-N*iso(lat*RAD)),g=N*(lon*RAD-LON0),x=XS+r*Math.sin(g),y=YS-r*Math.cos(g);if(!validXY(x,y))throw Error('outside-metropolitan-projection');return [x,y];}
export function inverse(x,y){if(!validXY(x,y))throw Error('outside-metropolitan-projection');const r=Math.hypot(x-XS,YS-y),g=Math.atan2(x-XS,YS-y),l=-Math.log(r/C)/N;let p=2*Math.atan(Math.exp(l))-Math.PI/2;for(let i=0;i<12;i++){const es=E*Math.sin(p);p=2*Math.atan(Math.exp(l)*Math.pow((1+es)/(1-es),E/2))-Math.PI/2;}const lat=p/RAD,lon=(LON0+g/N)/RAD;if(!validLL(lat,lon))throw Error('outside-metropolitan-projection');return {lat,lon};}
