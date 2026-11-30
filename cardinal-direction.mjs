import {meters} from './route.mjs';
// Length-weighted geographic centroid, not the initial heading.
export function cardinalDirection(points,origin){let x=0,y=0,total=0;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],w=meters(a,b);if(!Number.isFinite(w)||w<=0)continue;const delta=p=>((p.lon-origin.lon+540)%360)-180;x+=w*(delta(a)+delta(b))/2*Math.cos(origin.lat*Math.PI/180);y+=w*((a.lat+b.lat)/2-origin.lat);total+=w;}if(!total||Math.hypot(x,y)/total<1e-8)return null;return Math.abs(y)>=Math.abs(x)?y>=0?'N':'S':x>=0?'E':'O';}
