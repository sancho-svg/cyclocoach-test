import json,struct,tempfile,unittest,zlib
from pathlib import Path
from pbf_audit import audit,way_meta,node_safe,components,fields,blocks,parse_header,read_ids,write_report
def vint(n):
    assert n>=0
    b=bytearray()
    while n>127:b.append((n&127)|128);n>>=7
    b.append(n);return bytes(b)
def zz(n):return (n<<1) if n>=0 else ((-n)<<1)-1
def v(k,n):return vint(k<<3)+vint(n)
def s(k,b):return vint((k<<3)|2)+vint(len(b))+b
def pack(k,xs):return s(k,b''.join(map(vint,xs)))
def delta(xs):return [zz(x-(xs[i-1] if i else 0)) for i,x in enumerate(xs)]
def block(kind,data):
    z=zlib.compress(data);blob=v(2,len(data))+s(3,z);h=s(1,kind)+v(3,len(blob));return struct.pack('>I',len(h))+h+blob
def fixture():
    # Entirely fictitious topology. Same-coordinate node identities remain distinct.
    strings=['','highway','residential','surface','asphalt','gravel','oneway','yes','-1','barrier','gate','type','restriction','no_left_turn','from','via','to','service','access','no']
    st=b''.join(s(1,x.encode()) for x in strings)
    def tags(t):return pack(2,[strings.index(k) for k in t])+pack(3,[strings.index(t[k]) for k in t])
    def w(i,refs,t):return s(3,v(1,i)+tags(t)+pack(8,delta(refs)))
    ids=list(range(1,13));lats=[491000000+i*100 for i in ids];lons=[2000000]*len(ids)
    # PBF default granularity 100 nanodegrees; lat 49.1 means 491000000 units.
    # Node 12 has the same position as 11; 10 is outside the public rectangle.
    lats[9]=500000000;lats[11]=lats[10]
    kv=[]
    for i in ids:kv.extend(([strings.index('barrier'),strings.index('gate')] if i==8 else [])+[0])
    nodes=s(2,pack(1,delta(ids))+pack(8,delta(lats))+pack(9,delta(lons))+pack(10,kv))
    a={'highway':'residential','surface':'asphalt'}
    ways=b''.join([w(101,[1,2,3],a),w(102,[3,4],{**a,'oneway':'yes'}),w(103,[4,5],{'highway':'residential','surface':'gravel'}),w(104,[5,6],{'highway':'residential'}),w(105,[6,7],a),w(106,[7,8],a),w(107,[9,999],a),w(108,[8,9],{'highway':'service','surface':'asphalt'}),w(109,[9,10],a),w(110,[11,12],a),w(111,[4,5],{**a,'access':'no'})])
    rel=s(4,v(1,900)+tags({'type':'restriction','restriction':'no_left_turn'})+pack(8,[strings.index('from'),strings.index('via'),strings.index('to')])+pack(9,delta([105,6,104]))+pack(10,[1,0,1]))
    data=s(1,st)+s(2,nodes+ways+rel)
    header=s(4,b'OsmSchema-V0.6')+s(4,b'DenseNodes')
    return block(b'OSMHeader',header)+block(b'OSMData',data)
class AuditTests(unittest.TestCase):
    def setUp(self):
        self.dir=tempfile.TemporaryDirectory();self.p=Path(self.dir.name)/'synthetic.osm.pbf';self.p.write_bytes(fixture())
        self.selected=set(range(101,112))
    def tearDown(self):self.dir.cleanup()
    def test_explicit_asphalt_only(self):
        for tag in ({},{'surface':'paved'},{'surface':'gravel'}):self.assertEqual(way_meta({'highway':'residential',**tag})[0],'asphalt-unconfirmed')
    def test_road_class(self):self.assertEqual(way_meta({'highway':'motorway','surface':'asphalt'})[0],'road-type-excluded')
    def test_service_requires_access(self):self.assertEqual(way_meta({'highway':'service','surface':'asphalt'})[0],'access-unconfirmed')
    def test_prohibition(self):self.assertEqual(way_meta({'highway':'residential','surface':'asphalt','access':'private'})[0],'access-conditional-or-restricted')
    def test_conditional(self):self.assertEqual(way_meta({'highway':'residential','surface':'asphalt','access:conditional':'yes @ (Mo)'}),('access-conditional-or-restricted',None))
    def test_directions(self):
        a={'highway':'residential','surface':'asphalt'}
        self.assertEqual(way_meta(a)[1],'both');self.assertEqual(way_meta({**a,'oneway':'yes'})[1],'forward');self.assertEqual(way_meta({**a,'oneway':'-1'})[1],'reverse')
        self.assertIsNone(way_meta({**a,'oneway':'alternating'})[1]);self.assertEqual(way_meta({**a,'junction':'roundabout'})[1],'forward')
    def test_road_area_excluded(self):self.assertIsNone(way_meta({'highway':'residential','surface':'asphalt','area':'yes'})[1])
    def test_node_barrier(self):self.assertFalse(node_safe({'barrier':'gate'}));self.assertFalse(node_safe({'bicycle':'no'}))
    def test_components(self):
        c=components({1:{2},2:{1,3},4:{5},5:{4}})
        self.assertEqual(c,{'nodes':5,'weakComponents':2,'largestWeak':3,'strongComponents':3,'largestStrong':2})
    def test_source_preserved(self):
        old=self.p.read_bytes();r=audit(self.p,self.selected);self.assertEqual(old,self.p.read_bytes());self.assertTrue(r['sourcePreserved'])
    def test_restrictions_and_missing_nodes(self):
        r=audit(self.p,self.selected)
        self.assertEqual(r['waysFound'],11);self.assertEqual(r['candidateWaysExcludedByRestrictions'],1);self.assertEqual(r['nodesMissing'],1)
        self.assertEqual(r['segmentCounts']['wayRestrictionExcluded'],1);self.assertEqual(r['segmentCounts']['nodeRestrictionExcluded'],1);self.assertEqual(r['segmentCounts']['missingWayNodeExcluded'],1)
    def test_no_coordinate_snapping(self):
        r=audit(self.p,self.selected);self.assertEqual(r['segmentCounts']['coincidentNodesExcluded'],1)
    def test_boundary_and_direction(self):
        r=audit(self.p,self.selected);self.assertEqual(r['segmentCounts']['boundaryExcluded'],1);self.assertEqual(r['segmentCounts']['segmentsRetained'],3);self.assertEqual(r['segmentCounts']['directedArcs'],5)
        self.assertEqual(r['connectivity']['largestStrong'],3);self.assertEqual(r['connectivity']['largestWeak'],4)
    def test_missing_way_never_completeness(self):
        r=audit(self.p,self.selected|{9999});self.assertEqual(r['waysMissing'],1);self.assertFalse(r['networkCompletenessProven'])
    def test_no_authorization_or_raw_geometry(self):
        r=audit(self.p,self.selected);self.assertFalse(any(r[k] for k in ['routingAuthorized','routeGuidanceActive','roadRealityVerified','networkCompletenessProven','turnRestrictionsProven','rawMapExported','networkUsed']))
        self.assertNotIn('coordinates',r);self.assertNotIn('elements',r)
    def test_truncated_block_refused(self):
        self.p.write_bytes(self.p.read_bytes()[:-2])
        with self.assertRaises(ValueError):audit(self.p,self.selected)
    def test_bad_header_refused(self):
        bad=block(b'OSMHeader',s(4,b'HistoricalInformation')+s(4,b'OsmSchema-V0.6'))
        self.p.write_bytes(bad)
        with self.assertRaises(ValueError):audit(self.p,self.selected)
    def test_duplicate_selected_ids_refused(self):
        p=Path(self.dir.name)/'ids.csv';p.write_text('osm_id\n1\n1\n')
        with self.assertRaises(ValueError):read_ids(p)
    def test_invalid_bbox_refused(self):
        with self.assertRaises(ValueError):audit(self.p,self.selected,(50,1,49,0))
    def test_output_never_overwrites_source(self):
        old=self.p.read_bytes()
        with self.assertRaises(FileExistsError):write_report(self.p,'{}')
        self.assertEqual(self.p.read_bytes(),old)
        report=self.p.with_suffix('.json');write_report(report,'{}');self.assertEqual(report.read_text(),'{}\n')
    def test_bad_varint_refused(self):
        with self.assertRaises(ValueError):list(fields(b'\x80'))
if __name__=='__main__':unittest.main(verbosity=2)
