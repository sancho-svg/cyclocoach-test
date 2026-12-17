"""Private local PBF -> R19E candidate graph packs; no network or routing."""
import argparse,sys,math,json,os,tempfile,shutil,subprocess,hashlib
from pathlib import Path
from datetime import datetime,timezone
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'banc-r19b-osm-local'))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'banc-r19d-incertitudes'))
from pbf_audit import (require,sha_file,blocks,parse_header,proto,fields,one,tags,
    deltas,packed,zz,tagpairs,read_ids)
from policy_v3 import qualify,PROFILE
MAX_SELECTED=200000
MAX_REFS=600000
MAX_PBF_BYTES=30*1024**3
MAX_PACK_BYTES=16*1024**2
MAX_TILES=64
ID_LIMIT=2**53-1
SCHEMA='cyclocoach-map-pack-v1'
def valid_id(i):return type(i) is int and 0<i<=ID_LIMIT
def check_bbox(b):
    require(len(b)==4 and all(math.isfinite(x) for x in b) and -90<=b[0]<b[2]<=90 and -180<=b[1]<b[3]<=180,'invalid-bbox')
    return tuple(b)
def grid(b,rows,cols):
    b=check_bbox(b);require(type(rows) is int and type(cols) is int and 0<rows and 0<cols and rows*cols<=MAX_TILES,'tile-count-limit')
    lats=[b[0]+(b[2]-b[0])*i/rows for i in range(rows)]+[b[2]]
    lons=[b[1]+(b[3]-b[1])*j/cols for j in range(cols)]+[b[3]]
    result=[]
    for i in range(rows):
        for j in range(cols):
            extent=(lats[i],lons[j],lats[i+1],lons[j+1])
            # Identity is derived from the exact geographic extent, not a local row/column index.
            key=hashlib.sha256(json.dumps(extent,separators=(',',':'),allow_nan=False).encode()).hexdigest()[:32]
            result.append(('zone-'+key,extent))
    require(len({i for i,_ in result})==len(result),'zone-id-collision')
    return result
def intersects(a,b,box):
    # Closed rectangle vs full segment, including a segment with both endpoints outside.
    require(abs(a['lon']-b['lon'])<=180,'antimeridian-segment-not-supported')
    lo,hi=0.,1.
    for x,y,mn,mx in ((a['lat'],b['lat'],box[0],box[2]),(a['lon'],b['lon'],box[1],box[3])):
        d=y-x
        if d==0:
            if x<mn or x>mx:return False
        else:
            u,v=(mn-x)/d,(mx-x)/d
            lo=max(lo,min(u,v));hi=min(hi,max(u,v))
            if lo>hi:return False
    return True
def extract_ways(path,selected):
    seen=set();candidates={};relations={};wanted=set();ref_count=0;header=None
    for kind,raw in blocks(path):
        if kind==b'OSMHeader':header=parse_header(raw);continue
        table,_,_,_,groups=proto(raw)
        for group in groups:
            for k,v in fields(group):
                if k==3:
                    f=list(fields(v));i=one(f,1)
                    if i not in selected:continue
                    require(valid_id(i) and i not in seen,'duplicate-or-invalid-way');seen.add(i)
                    t=tags(f,table);reason,direction=qualify(t)
                    if direction is None:continue
                    refs=list(deltas(packed(f,8)))
                    require(len(refs)>=2 and all(valid_id(x) for x in refs),'invalid-way-references')
                    ref_count+=len(refs);require(ref_count<=MAX_REFS,'reference-budget')
                    wanted.update(refs);candidates[i]={'type':'way','id':i,'nodes':refs,'tags':t}
                elif k==4:
                    f=list(fields(v));t=tags(f,table)
                    if not(t.get('type','').startswith('restriction') or any(k.startswith('restriction') for k in t)):continue
                    roles=list(packed(f,8));refs=list(deltas(packed(f,9)));types=list(packed(f,10))
                    require(len(roles)==len(refs)==len(types) and all(0<=r<len(table) for r in roles) and all(m in (0,1,2) for m in types) and all(valid_id(x) for x in refs),'invalid-restriction-relation')
                    # Fail closed for nested restrictions anywhere in this source:
                    # deciding whether an indirect member affects the selection requires relation closure.
                    require(2 not in types,'nested-restriction-unresolved')
                    if not any(m==1 and r in selected for r,m in zip(refs,types)):continue
                    i=one(f,1);require(valid_id(i) and i not in relations,'duplicate-or-invalid-relation')
                    relations[i]={'type':'relation','id':i,'tags':t,'members':[{'type':('node','way','relation')[m],'ref':r,'role':table[role]} for r,m,role in zip(refs,types,roles)]}
    require(header is not None and header['hasReplicationTimestamp'],'source-replication-timestamp-required')
    require(seen==selected,'selected-ways-missing')
    return header,candidates,relations,wanted
def extract_nodes(path,wanted):
    nodes={}
    def add(i,a,b,t):
        require(valid_id(i) and i not in nodes,'duplicate-or-invalid-node')
        require(math.isfinite(a) and math.isfinite(b) and -90<=a<=90 and -180<=b<=180,'invalid-node-coordinate')
        nodes[i]={'type':'node','id':i,'lat':a,'lon':b,'tags':t}
    for kind,raw in blocks(path):
        if kind==b'OSMHeader':parse_header(raw);continue
        table,gran,lat0,lon0,groups=proto(raw)
        for group in groups:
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
    require(set(nodes)==wanted,'candidate-way-nodes-missing')
    return nodes
def ways_for_bbox(ways,nodes,box):
    return [w for w in ways.values() if any(intersects(nodes[a],nodes[b],box) for a,b in zip(w['nodes'],w['nodes'][1:]))]
def build_body(id,box,ways,nodes,relations,source_sha,snapshot):
    ids={w['id'] for w in ways};refs={n for w in ways for n in w['nodes']}
    rels=[r for r in relations.values() if any(m['type']=='way' and m['ref'] in ids for m in r['members'])]
    return dict(schema=SCHEMA,profile=PROFILE,id=id,dataset='osm-'+source_sha,snapshot=snapshot,
                source='OpenStreetMap contributors | original PBF SHA256 '+source_sha,bbox=list(box),
                elements=[nodes[i] for i in sorted(refs)]+sorted(ways,key=lambda w:w['id'])+sorted(rels,key=lambda r:r['id']),elevations=[])
def write_body(path,body):
    data=json.dumps(body,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
    require(0<len(data)<=MAX_PACK_BYTES,'body-size-limit; subdivide area')
    with path.open('xb') as f:f.write(data)
def run_import(path,selected,box,rows,cols,out):
    path=Path(path);out=Path(out)
    require(path.is_file() and 0<path.stat().st_size<=MAX_PBF_BYTES,'source-file-size')
    require(len(selected)>0 and len(selected)<=MAX_SELECTED and all(valid_id(i) for i in selected),'selection-budget')
    tiles=grid(box,rows,cols);require(not out.exists() and not out.is_symlink(),'output-exists')
    require(out.parent.is_dir(),'output-parent-missing')
    before=sha_file(path)
    header,candidates,relations,wanted=extract_ways(path,selected)
    require(bool(candidates),'no-candidate-ways')
    nodes=extract_nodes(path,wanted)
    snapshot=datetime.fromtimestamp(header['replicationTimestamp'],timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    original=ways_for_bbox(candidates,nodes,check_bbox(box));require(bool(original),'no-candidate-in-zone')
    temp=Path(tempfile.mkdtemp(prefix='.r19f-stage-',dir=out.parent));stage=temp/'published';stage.mkdir()
    try:
        # Keep the unsplit body only in the temporary workspace for exact graph parity.
        write_body(temp/'reference.body.json',build_body('reference-unsplit',box,original,nodes,relations,before,snapshot))
        bodies=temp/'bodies';bodies.mkdir();counts=[];assigned=set()
        for id,b in tiles:
            ws=ways_for_bbox(candidates,nodes,b)
            if not ws:counts.append({'id':id,'bbox':list(b),'empty':True});continue
            data=build_body(id,b,ws,nodes,relations,before,snapshot);write_body(bodies/(id+'.body.json'),data)
            counts.append({'id':id,'bbox':list(b),'empty':False,'ways':len(ws)});assigned.update(w['id'] for w in ws)
        require(assigned=={w['id'] for w in original},'split-way-assignment-divergent')
        command=['node',str(Path(__file__).resolve().with_name('seal_compare.mjs')),str(bodies),str(temp/'reference.body.json'),str(stage)]
        subprocess.run(command,check=True)
        require(sha_file(path)==before,'source-changed')
        summary=json.loads((stage/'audit.json').read_text())
        summary.update({'sourceSha256':before,'sourcePreserved':True,'sourceReplicationUTC':snapshot,'selectedWays':len(selected),
                       'surfaceAccessCandidates':len(candidates),'referencedNodes':len(nodes),'directRestrictionRelations':len(relations),
                       'tilesRequested':len(tiles),'requestedBBox':list(box),'gridRows':rows,'gridCols':cols,'tileResults':counts,'networkUsed':False,'networkCompletenessProven':False,'rawMapPublishedToGitHub':False,
                       'altitudeSourceAvailable':False,'routingAuthorized':False})
        with (stage/'audit.json').open('w',encoding='utf-8') as f:json.dump(summary,f,indent=2,ensure_ascii=False)
        # Exclusive destination; never replace an existing directory.
        require(not out.exists() and not out.is_symlink(),'output-exists')
        out.mkdir()  # exclusive reservation; no manifest is visible yet
        try:
            os.replace(stage,out)  # same-filesystem atomic directory publication
        except BaseException:
            try:out.rmdir()  # only remove our still-empty reservation
            except OSError:pass
            raise
        return summary
    finally:shutil.rmtree(temp)
def cli():
    p=argparse.ArgumentParser()
    p.add_argument('pbf');p.add_argument('csv');p.add_argument('--bbox',nargs=4,type=float,required=True,metavar=('S','W','N','E'))
    p.add_argument('--rows',type=int,required=True);p.add_argument('--cols',type=int,required=True);p.add_argument('--output',required=True)
    a=p.parse_args()
    print(json.dumps(run_import(a.pbf,read_ids(a.csv),a.bbox,a.rows,a.cols,a.output),indent=2,ensure_ascii=False))
if __name__=='__main__':cli()
