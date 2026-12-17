import json,tempfile,unittest,importlib.util
from pathlib import Path
from import_pbf import grid,intersects,run_import,sha_file,extract_ways,extract_nodes
spec=importlib.util.spec_from_file_location('r19b_fixture',Path(__file__).resolve().parents[1]/'banc-r19b-osm-local'/'tests.py')
old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
BOX=(46.,-1.,47.,1.)
def fixture(*,timestamp=True,missing_node=False,nested=False):
    st=['','highway','residential','cycleway','surface','asphalt','concrete','gravel','type','restriction','no_left_turn','from','via','to','barrier','gate']
    def tags(t):return old.pack(2,[st.index(k) for k in t])+old.pack(3,[st.index(v) for v in t.values()])
    def way(i,ns,t):return old.s(3,old.v(1,i)+tags(t)+old.pack(8,old.delta(ns)))
    ids=[1,2,3,4,5,6,7,8]
    lats=[465000000,465000000,465000000,466000000,466000000,467000000,467000000,468000000]
    lons=[-5000000,5000000,7000000,-5000000,5000000,-5000000,5000000,0]
    nodes=old.s(2,old.pack(1,old.delta(ids))+old.pack(8,old.delta(lats))+old.pack(9,old.delta(lons))+old.pack(10,[0]*8))
    ways=b''.join([
        way(101,[1,2 if not missing_node else 999],{'highway':'residential','surface':'asphalt'}),
        way(102,[2,3],{'highway':'residential','surface':'concrete'}),
        way(103,[4,5],{'highway':'residential','surface':'gravel'}),
        way(104,[4,5],{'highway':'cycleway','surface':'gravel'}),
        way(105,[6,7],{'highway':'residential'}),
        way(106,[6,7],{'highway':'residential','surface':'asphalt'}),
        way(107,[7,8],{'highway':'residential','surface':'concrete'}),
    ])
    rel=old.s(4,old.v(1,999)+tags({'type':'restriction','restriction':'no_left_turn'})+old.pack(8,[st.index('from'),st.index('via'),st.index('to')])+old.pack(9,old.delta([106,7,107]))+old.pack(10,[1,2 if nested else 0,1]))
    header=old.s(4,b'OsmSchema-V0.6')+old.s(4,b'DenseNodes')+(old.v(32,1796093555) if timestamp else b'')
    data=old.s(1,b''.join(old.s(1,x.encode()) for x in st))+old.s(2,nodes+ways+rel)
    return old.block(b'OSMHeader',header)+old.block(b'OSMData',data)
class ImportTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.pbf=self.root/'fixture.pbf';self.pbf.write_bytes(fixture());self.selected=set(range(101,108));self.out=self.root/'packs'
    def tearDown(self):self.temp.cleanup()
    def test_grid_arbitrary(self):
        zones=grid((-21.2,55.1,-21.0,55.3),2,2)
        self.assertEqual(len(zones),4);self.assertEqual(zones[0][1][3],zones[1][1][1]);self.assertEqual(zones[0][1][2],zones[2][1][0])
    def test_zone_ids_are_geographic_and_stable(self):
        a=grid(BOX,1,2);b=grid((46,1,47,3),1,2)
        self.assertEqual(a,grid(BOX,1,2));self.assertTrue(set(i for i,_ in a).isdisjoint(i for i,_ in b))
    def test_invalid_grid(self):
        for rows,cols in ((0,1),(9,9),(-1,1)):
            with self.assertRaises(ValueError):grid(BOX,rows,cols)
    def test_invalid_bbox(self):
        with self.assertRaises(ValueError):grid((48,1,47,2),1,1)
    def test_crossing_without_inside_endpoint(self):
        a,b={'lat':46.5,'lon':-2.},{'lat':46.5,'lon':2.}
        self.assertTrue(intersects(a,b,BOX));self.assertFalse(intersects({'lat':48,'lon':-2.},{'lat':48,'lon':2.},BOX))
    def test_antimeridian_refused(self):
        with self.assertRaisesRegex(ValueError,'antimeridian'):intersects({'lat':0,'lon':179},{'lat':0,'lon':-179},BOX)
    def test_extract_strict_filter_and_relation(self):
        header,ways,relations,wanted=extract_ways(self.pbf,self.selected)
        self.assertEqual(set(ways),{101,102,104,106,107});self.assertTrue(header['hasReplicationTimestamp'])
        self.assertEqual(set(relations),{999})
        nodes=extract_nodes(self.pbf,wanted);self.assertEqual(set(nodes),wanted)
    def test_unknown_selected_id_refused(self):
        with self.assertRaisesRegex(ValueError,'selected-ways-missing'):extract_ways(self.pbf,self.selected|{5555})
    def test_missing_node_refused(self):
        self.pbf.write_bytes(fixture(missing_node=True));_,_,_,wanted=extract_ways(self.pbf,self.selected)
        with self.assertRaisesRegex(ValueError,'candidate-way-nodes-missing'):extract_nodes(self.pbf,wanted)
    def test_missing_source_timestamp_refused(self):
        self.pbf.write_bytes(fixture(timestamp=False))
        with self.assertRaisesRegex(ValueError,'timestamp-required'):extract_ways(self.pbf,self.selected)
    def test_nested_restriction_fails_closed(self):
        self.pbf.write_bytes(fixture(nested=True))
        with self.assertRaisesRegex(ValueError,'nested-restriction'):extract_ways(self.pbf,self.selected)
    def test_two_tiles_actual_seal_and_parity(self):
        before=sha_file(self.pbf);r=run_import(self.pbf,self.selected,BOX,1,2,self.out)
        self.assertEqual(sha_file(self.pbf),before);self.assertTrue(r['sourcePreserved'])
        self.assertEqual(r['packages'],2);self.assertTrue(r['exactDirectedEdgeParity']);self.assertEqual(r['reference'],r['merged'])
        self.assertEqual(r['merged']['directedEdges'],6);self.assertEqual(r['merged']['retainedWays'],3)
        self.assertEqual(r['arcsRestoredByMultiZone'],4)
        self.assertEqual(r['merged']['knownElevationEdges'],0);self.assertFalse(r['routingAuthorized'])
        m=json.loads((self.out/'manifest.json').read_text());self.assertEqual(len(m['entries']),2);self.assertFalse(m['selectionExhaustivenessProven'])
        for e in m['entries']:
            data=json.loads((self.out/e['path']).read_text());self.assertEqual(data['sha256'],e['sha256'])
            self.assertTrue(all(x['id'] not in (103,105) for x in data['body']['elements'] if x['type']=='way'))
        with self.assertRaisesRegex(ValueError,'output-exists'):run_import(self.pbf,self.selected,BOX,1,2,self.out)
        self.assertEqual(json.loads((self.out/'manifest.json').read_text()),m)
    def test_failure_leaves_no_output(self):
        self.pbf.write_bytes(fixture(missing_node=True))
        with self.assertRaises(ValueError):run_import(self.pbf,self.selected,BOX,1,2,self.out)
        self.assertFalse(self.out.exists());self.assertFalse(list(self.root.glob('.r19f-stage-*')))
if __name__=='__main__':unittest.main(verbosity=2)
