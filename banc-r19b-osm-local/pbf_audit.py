"""Read-only, offline OSM PBF candidate topology audit, no route authorization.

CSV IDs are a spatial discovery aid (e.g. GDAL lines query), not evidence of
surface, direction, node identity or exhaustive coverage. Never infer asphalt.
The public test data are synthetic. Real map data are kept by the user locally.
"""
import argparse, csv, hashlib, json, math, struct, zlib
from collections import Counter, defaultdict
from pathlib import Path

MAX_HEADER=64*1024
MAX_BLOB=32*1024*1024
BBOX=(49.02,0.08,49.22,0.36)  # fixed public R12U test area, not user GPS
ROAD={'residential','tertiary','secondary','primary','unclassified','living_street','service','cycleway'}
IMPLICIT=ROAD-{'service','cycleway'}
ACCESS={'yes','designated','permissive'}
def require(ok,reason):
    if not ok: raise ValueError(reason)
def varint(buf,i):
    v=0
    for n in range(10):
        require(i<len(buf),'truncated-varint')
        x=buf[i];i+=1
        require(n<9 or x<=1,'varint-overflow')
        v|=(x&127)<<(7*n)
        if not x&128:return v,i
    raise ValueError('varint-overflow')
def fields(buf):
    i=0
    while i<len(buf):
        tag,i=varint(buf,i);num,w=tag>>3,tag&7
        require(num>0,'invalid-field-number')
        if w==0: value,i=varint(buf,i)
        elif w==2:
            n,i=varint(buf,i);require(n<=len(buf)-i,'truncated-field')
            value=buf[i:i+n];i+=n
        elif w in (1,5):
            n=8 if w==1 else 4;require(n<=len(buf)-i,'truncated-field')
            value=buf[i:i+n];i+=n
        else: raise ValueError('unsupported-wire-type')
        yield num,value
def one(f,k,default=None):
    vals=[v for n,v in f if n==k]
    require(len(vals)<=1,'duplicate-single-field')
    return vals[0] if vals else default
def packed(f,k):
    for n,v in f:
        if n!=k:continue
        if isinstance(v,int):yield v
        else:
            i=0
            while i<len(v):x,i=varint(v,i);yield x
def zz(x):return (x>>1)^-(x&1)
def signed(x):return x-(1<<64) if x>=1<<63 else x
def deltas(xs):
    a=0
    for x in xs:a+=zz(x);yield a
def read_exact(f,n):
    x=f.read(n);require(len(x)==n,'truncated-block');return x
def blocks(path):
    header_seen=False
    with open(path,'rb') as f:
        while True:
            x=f.read(4)
            if not x:break
            require(len(x)==4,'truncated-header-size')
            n=struct.unpack('>I',x)[0];require(0<n<=MAX_HEADER,'header-size-limit')
            h=list(fields(read_exact(f,n)));kind=one(h,1);size=one(h,3)
            require(isinstance(size,int) and 0<size<=MAX_BLOB,'blob-size-limit')
            body=list(fields(read_exact(f,size)))
            data=one(body,1);compressed=one(body,3);raw_size=one(body,2)
            require(sum(v is not None for v in (data,compressed))==1 and not any(k in (4,5,6,7) for k,v in body),'unsupported-or-ambiguous-compression')
            if compressed is not None:
                require(isinstance(raw_size,int) and 0<raw_size<=MAX_BLOB,'raw-size-limit')
                d=zlib.decompressobj();data=d.decompress(compressed,raw_size+1)
                require(len(data)==raw_size and d.eof and not d.unused_data and not d.unconsumed_tail,'decompression-divergent')
            else:require(len(data)<=MAX_BLOB and (raw_size is None or raw_size==len(data)),'raw-size-divergent')
            if kind==b'OSMHeader':
                require(not header_seen,'duplicate-header');header_seen=True
            else:require(header_seen and kind==b'OSMData','unexpected-block-type')
            yield kind,data
    require(header_seen,'missing-header')
def parse_header(data):
    f=list(fields(data))
    req={v.decode() for k,v in f if k==4}
    require('OsmSchema-V0.6' in req and req<= {'OsmSchema-V0.6','DenseNodes'},'unsupported-required-features')
    stamp=one(f,32)
    return {'requiredFeatures':sorted(req),'replicationTimestamp':stamp,'hasReplicationTimestamp':isinstance(stamp,int) and stamp>0}
def proto(data,groups=None):
    f=list(fields(data));st=one(f,1)
    require(isinstance(st,bytes),'missing-string-table')
    table=[v.decode('utf-8') for k,v in fields(st) if k==1];require(table and table[0]=='','string-table-invalid')
    gran=one(f,17,100);lat0=signed(one(f,19,0));lon0=signed(one(f,20,0));require(isinstance(gran,int) and 0<gran<=1000000000,'granularity-invalid')
    return table,gran,lat0,lon0,[v for k,v in f if k==2]
def tags(f,table):
    keys=list(packed(f,2));vals=list(packed(f,3));require(len(keys)==len(vals),'tag-count-divergent')
    return tagpairs(keys,vals,table)
def tagpairs(keys,vals,table):
    out={}
    for k,v in zip(keys,vals):
        require(0<k<len(table) and 0<=v<len(table) and table[k] not in out,'invalid-tag-index-or-duplicate')
        out[table[k]]=table[v]
    return out
def way_meta(t):
    if t.get('highway') not in ROAD:return 'road-type-excluded',None
    if t.get('surface')!='asphalt':return 'asphalt-unconfirmed',None
    if any(':conditional' in k or k.startswith('barrier') for k in t) or any(t.get(k) is not None and t[k] not in ACCESS for k in ('access','vehicle','bicycle')):return 'access-conditional-or-restricted',None
    access=t.get('bicycle',t.get('vehicle',t.get('access')))
    if access not in ACCESS and not (access is None and t.get('highway') in IMPLICIT):return 'access-unconfirmed',None
    if t.get('motorroad') not in (None,'no') or t.get('area') not in (None,'no') or t.get('construction') is not None or t.get('junction') not in (None,'roundabout'):return 'other-road-restriction',None
    direction=t.get('oneway:bicycle',t.get('oneway','yes' if t.get('junction')=='roundabout' else 'no'))
    if direction in ('yes','1','true'):return 'candidate','forward'
    if direction=='-1':return 'candidate','reverse'
    if direction=='no':return 'candidate','both'
    return 'direction-unconfirmed',None
def node_safe(t):
    return not any(k.startswith('barrier') or ':conditional' in k for k in t) and all(t.get(k) is None or t[k] in ACCESS for k in ('access','vehicle','bicycle')) and t.get('highway') not in ('construction','proposed') and t.get('motorroad') in (None,'no')
def inside(lat,lon,bbox):return bbox[0]<=lat<=bbox[2] and bbox[1]<=lon<=bbox[3]
def sha_file(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for x in iter(lambda:f.read(1024*1024),b''):h.update(x)
    return h.hexdigest()
def scan_ways(path,selected):
    seen=set();candidates={};restrictions=set();relation_count=0;counts=Counter();surface=Counter();header=None
    for typ,raw in blocks(path):
        if typ==b'OSMHeader':header=parse_header(raw);continue
        table,_,_,_,pg=proto(raw)
        for group in pg:
            for k,v in fields(group):
                if k==3:
                    f=list(fields(v));i=one(f,1)
                    if i not in selected:continue
                    require(i not in seen,'selected-way-duplicated');seen.add(i)
                    t=tags(f,table);reason,direction=way_meta(t);counts[reason]+=1
                    if t.get('highway') in ROAD:surface[t.get('surface','(absent)')]+=1
                    if direction is not None:
                        refs=list(deltas(packed(f,8)));require(len(refs)>=2 and all(n>0 for n in refs),'invalid-way-references')
                        candidates[i]=(refs,direction)
                elif k==4:
                    f=list(fields(v));t=tags(f,table)
                    if not(t.get('type','').startswith('restriction') or any(k.startswith('restriction') for k in t)):continue
                    roles=list(packed(f,8));refs=list(deltas(packed(f,9)));types=list(packed(f,10))
                    require(len(roles)==len(refs)==len(types) and all(m in (0,1,2) for m in types) and all(0<=role<len(table) for role in roles) and all(r>0 for r in refs),'invalid-restriction-relation')
                    affected={r for r,m in zip(refs,types) if m==1 and r in selected}
                    if affected:relation_count+=1;restrictions.update(affected)
    require(header is not None,'missing-header')
    return header,seen,candidates,restrictions,relation_count,counts,surface
def scan_nodes(path,wanted):
    found={}
    def add(i,lat,lon,t):
        require(i not in found,'selected-node-duplicated')
        require(math.isfinite(lat) and math.isfinite(lon) and -90<=lat<=90 and -180<=lon<=180,'invalid-node-coordinate')
        found[i]=(lat,lon,node_safe(t))
    for typ,raw in blocks(path):
        if typ==b'OSMHeader':parse_header(raw);continue
        table,gran,lat0,lon0,pg=proto(raw)
        for group in pg:
            for k,v in fields(group):
                if k==1:
                    f=list(fields(v));i=zz(one(f,1,0))
                    if i in wanted:add(i,(lat0+gran*zz(one(f,8)))/1e9,(lon0+gran*zz(one(f,9)))/1e9,tags(f,table))
                elif k==2:
                    f=list(fields(v));ids=list(deltas(packed(f,1)));lat=list(deltas(packed(f,8)));lon=list(deltas(packed(f,9)))
                    require(len(ids)==len(lat)==len(lon),'dense-node-count-divergent')
                    kv=list(packed(f,10));pos=0
                    for i,a,b in zip(ids,lat,lon):
                        if kv:
                            start=pos
                            while pos<len(kv) and kv[pos]!=0:pos+=2
                            require(pos<len(kv) and kv[pos]==0,'dense-tag-sentinel-missing');end=pos;pos+=1
                        else:start=end=0
                        if i in wanted:add(i,(lat0+gran*a)/1e9,(lon0+gran*b)/1e9,tagpairs(kv[start:end:2],kv[start+1:end:2],table))
                    require(pos==len(kv),'dense-tag-count-divergent')
    return found
def components(adj):
    # Weak components, and largest strongly connected component (directed).
    nodes=set(adj)|{v for vs in adj.values() for v in vs}
    rev={i:set() for i in nodes}
    for a,vs in adj.items():
        for b in vs:rev[b].add(a)
    weak=[];seen=set()
    for i in nodes:
        if i in seen:continue
        todo=[i];seen.add(i);size=0
        while todo:
            u=todo.pop();size+=1
            for v in set(adj.get(u,()))|rev[u]:
                if v not in seen:seen.add(v);todo.append(v)
        weak.append(size)
    order=[];seen=set()
    for i in nodes:
        if i in seen:continue
        todo=[(i,False)]
        while todo:
            u,done=todo.pop()
            if done:order.append(u);continue
            if u in seen:continue
            seen.add(u);todo.append((u,True));todo.extend((v,False) for v in adj.get(u,()) if v not in seen)
    seen=set();strong=[]
    for i in reversed(order):
        if i in seen:continue
        todo=[i];seen.add(i);size=0
        while todo:
            u=todo.pop();size+=1
            for v in rev[u]:
                if v not in seen:seen.add(v);todo.append(v)
        strong.append(size)
    return {'nodes':len(nodes),'weakComponents':len(weak),'largestWeak':max(weak,default=0),'strongComponents':len(strong),'largestStrong':max(strong,default=0)}
def audit(path,selected,bbox=BBOX):
    require(len(selected)>0 and all(isinstance(i,int) and i>0 for i in selected),'invalid-selection')
    require(len(bbox)==4 and all(math.isfinite(v) for v in bbox) and -90<=bbox[0]<bbox[2]<=90 and -180<=bbox[1]<bbox[3]<=180,'invalid-bbox')
    original=sha_file(path)
    header,seen,candidates,restricted,relations,counts,surface=scan_ways(path,selected)
    need={n for refs,_ in candidates.values() for n in refs}
    found=scan_nodes(path,need)
    missing=need-set(found);adj=defaultdict(set);edges=Counter();retained=0;length=0.
    for i,(refs,direction) in candidates.items():
        if i in restricted:edges['wayRestrictionExcluded']+=len(refs)-1;continue
        if any(n in missing for n in refs):edges['missingWayNodeExcluded']+=len(refs)-1;continue
        used=False
        for a,b in zip(refs,refs[1:]):
            if a==b:edges['degenerateExcluded']+=1;continue
            lat1,lon1,ok1=found[a];lat2,lon2,ok2=found[b]
            if not ok1 or not ok2:edges['nodeRestrictionExcluded']+=1;continue
            if not inside(lat1,lon1,bbox) or not inside(lat2,lon2,bbox):edges['boundaryExcluded']+=1;continue
            if lat1==lat2 and lon1==lon2:edges['coincidentNodesExcluded']+=1;continue
            # Only exact OSM node identities join; never snap coordinates.
            if direction in ('forward','both'):adj[a].add(b);edges['directedArcs']+=1
            if direction in ('reverse','both'):adj[b].add(a);edges['directedArcs']+=1
            rad=math.pi/180;h=math.sin((lat2-lat1)*rad/2)**2+math.cos(lat1*rad)*math.cos(lat2*rad)*math.sin((lon2-lon1)*rad/2)**2
            length+=6371000*2*math.asin(math.sqrt(max(0,min(1,h))))
            edges['segmentsRetained']+=1;used=True
        if used:retained+=1
    require(sha_file(path)==original,'source-changed')
    return {'schema':'R19B-osm-local-audit-v1','sourceSha256':original,'header':header,'selectedWays':len(selected),'waysFound':len(seen),'waysMissing':len(selected-seen),'surfaceCounts':dict(surface),'wayReasons':dict(counts),'asphaltAccessDirectionCandidates':len(candidates),'restrictionRelationsTouchingSelection':relations,'candidateWaysExcludedByRestrictions':len(restricted&set(candidates)),'referencedNodes':len(need),'nodesFound':len(found),'nodesMissing':len(missing),'retainedWays':retained,'segmentCounts':dict(edges),'candidateLengthKm':length/1000,'connectivity':components(adj),'sourcePreserved':True,'rawMapExported':False,'routeGuidanceActive':False,'networkCompletenessProven':False,'roadRealityVerified':False,'turnRestrictionsProven':False,'routingAuthorized':False,'networkUsed':False}
def read_ids(path):
    with open(path,newline='',encoding='utf-8') as f:
        rows=csv.DictReader(f);require('osm_id' in (rows.fieldnames or []),'missing-id-column')
        ids=set()
        for row in rows:
            i=int(row['osm_id']);require(i>0 and i not in ids,'duplicate-or-invalid-selection');ids.add(i)
        return ids
def write_report(path,data):
    # Exclusive creation: never overwrite the PBF, CSV or an earlier report.
    with open(path,'x',encoding='utf-8') as f:f.write(data+'\n')
def main():
    p=argparse.ArgumentParser();p.add_argument('pbf');p.add_argument('csv');p.add_argument('--output');args=p.parse_args()
    result=audit(args.pbf,read_ids(args.csv))
    data=json.dumps(result,indent=2,ensure_ascii=False)
    if args.output:write_report(args.output,data)
    print(data)
if __name__=='__main__':main()
