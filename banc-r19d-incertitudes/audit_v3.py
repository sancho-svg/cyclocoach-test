"""D47 stricter profile audit. No real guidance. CLI has no official recognition evidence."""
import sys, argparse, json, math
from pathlib import Path
from collections import Counter, defaultdict
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"banc-r19b-osm-local"))
from pbf_audit import (BBOX,require,sha_file,blocks,parse_header,proto,fields,one,tags,deltas,packed,scan_nodes,inside,components,read_ids,write_report)
from policy_v3 import qualify,PROFILE,ORDINARY,OTHER
def scan_ways(path,selected,verified_official_cycleway_ids):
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
                    t=tags(f,table);reason,direction=qualify(t,official_cycleway_confirmed=i in verified_official_cycleway_ids);counts[reason]+=1
                    if t.get('highway') in ORDINARY|OTHER:surface[t.get('surface','(absent)')]+=1
                    if direction is not None:
                        refs=list(deltas(packed(f,8)));require(len(refs)>=2 and all(n>0 for n in refs),'invalid-way-references')
                        candidates[i]=(refs,direction,reason)
                elif k==4:
                    f=list(fields(v));t=tags(f,table)
                    if not(t.get('type','').startswith('restriction') or any(k.startswith('restriction') for k in t)):continue
                    roles=list(packed(f,8));refs=list(deltas(packed(f,9)));types=list(packed(f,10))
                    require(len(roles)==len(refs)==len(types) and all(m in (0,1,2) for m in types) and all(0<=role<len(table) for role in roles) and all(r>0 for r in refs),'invalid-restriction-relation')
                    affected={r for r,m in zip(refs,types) if m==1 and r in selected}
                    if affected:relation_count+=1;restrictions.update(affected)
    require(header is not None,'missing-header')
    return header,seen,candidates,restrictions,relation_count,counts,surface
def audit(path,selected,bbox=BBOX,*,verified_official_cycleway_ids=frozenset()):
    # Only independently verified, exact-way IDs belong here. The CLI provides none.
    require(isinstance(verified_official_cycleway_ids,frozenset) and verified_official_cycleway_ids<=selected,'invalid-official-recognition-input')
    require(len(selected)>0 and all(isinstance(i,int) and i>0 for i in selected),'invalid-selection')
    require(len(bbox)==4 and all(math.isfinite(v) for v in bbox) and -90<=bbox[0]<bbox[2]<=90 and -180<=bbox[1]<bbox[3]<=180,'invalid-bbox')
    original=sha_file(path)
    header,seen,candidates,restricted,relations,counts,surface=scan_ways(path,selected,verified_official_cycleway_ids)
    need={n for refs,_,_ in candidates.values() for n in refs}
    found=scan_nodes(path,need)
    missing=need-set(found);adj=defaultdict(set);edges=Counter();retained=0;length=0.;retained_reasons=Counter();length_reasons=Counter()
    for i,(refs,direction,reason) in candidates.items():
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
            segment_length=6371000*2*math.asin(math.sqrt(max(0,min(1,h))))
            length+=segment_length;length_reasons[reason]+=segment_length/1000
            edges['segmentsRetained']+=1;used=True
        if used:retained+=1;retained_reasons[reason]+=1
    require(sha_file(path)==original,'source-changed')
    return {'schema':'R19D-osm-local-audit-v3','profile':PROFILE,'verifiedOfficialCyclewayIdsCount':len(verified_official_cycleway_ids),'sourceSha256':original,'header':header,'selectedWays':len(selected),'waysFound':len(seen),'waysMissing':len(selected-seen),'surfaceCounts':dict(surface),'wayReasons':dict(counts),'surfaceAccessDirectionCandidates':len(candidates),'restrictionRelationsTouchingSelection':relations,'candidateWaysExcludedByRestrictions':len(restricted&set(candidates)),'referencedNodes':len(need),'nodesFound':len(found),'nodesMissing':len(missing),'retainedWays':retained,'retainedByQualification':dict(retained_reasons),'candidateLengthKmByQualification':dict(length_reasons),'segmentCounts':dict(edges),'candidateLengthKm':length/1000,'connectivity':components(adj),'sourcePreserved':True,'rawMapExported':False,'routeGuidanceActive':False,'networkCompletenessProven':False,'roadRealityVerified':False,'turnRestrictionsProven':False,'routingAuthorized':False,'networkUsed':False}
def main():
    p=argparse.ArgumentParser();p.add_argument('pbf');p.add_argument('csv');p.add_argument('--output');args=p.parse_args()
    result=audit(args.pbf,read_ids(args.csv))
    data=json.dumps(result,indent=2,ensure_ascii=False)
    if args.output:write_report(args.output,data)
    print(data)
if __name__=='__main__':main()
