import unittest,tempfile,sys
from pathlib import Path
from policy_v3 import qualify
from audit_v3 import audit
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'banc-r19b-osm-local'))
import importlib.util
_spec=importlib.util.spec_from_file_location("r19b_fixture",Path(__file__).resolve().parents[1]/"banc-r19b-osm-local"/"tests.py")
_old=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(_old);fixture=_old.fixture
class TestPolicy(unittest.TestCase):
    def q(self,h,**t):return qualify({'highway':h,**t})
    def test_hard(self):
        for s in ('asphalt','concrete','concrete:plates','paved','paving_stones','sett'):
            self.assertEqual(self.q('residential',surface=s)[0],'hard-surface-candidate')
    def test_gravel_dirt_stones(self):
        for s in ('gravel','fine_gravel','ground','dirt','pebblestone','compacted','stone'):
            for h in ('residential','service','track','path'):
                self.assertIsNone(self.q(h,surface=s,bicycle='yes')[1])
    def test_cycleway_exception(self):
        for s in ('gravel','fine_gravel','ground','dirt','pebblestone','compacted','stone'):
            self.assertEqual(self.q('cycleway',surface=s),('cycleway-loose-exception','both'))
    def test_no_fake_cycleway(self):
        self.assertIsNone(self.q('residential',surface='gravel',bicycle='designated',cycleway='track')[1])
        self.assertIsNone(self.q('path',surface='gravel',bicycle='designated')[1])
    def test_permission(self):
        self.assertIsNone(self.q('cycleway',surface='gravel',access='private')[1])
        self.assertIsNone(self.q('cycleway',surface='dirt',bicycle='no')[1])
    def test_unknown_ordinary(self):
        for surface in ({},{'surface':'unknown'}):
            self.assertEqual(self.q('residential',**surface),('uncertain-noncycleway-excluded',None))
    def test_unknown_path(self):
        self.assertIsNone(self.q('path',bicycle='yes')[1])
        self.assertIsNone(self.q('track',bicycle='yes')[1])
    def test_unknown_cycleway(self):self.assertEqual(self.q('cycleway'),('uncertain-cycleway-official-proof-missing',None))
    def test_official_cycleway(self):
        for surface in ({},{'surface':'unknown'},{'surface':'unspecified'}):
            self.assertEqual(qualify({'highway':'cycleway',**surface},official_cycleway_confirmed=True),('cycleway-unknown-official-exception','both'))
    def test_official_proof_noncycleway(self):
        self.assertIsNone(qualify({'highway':'residential','bicycle':'designated'},official_cycleway_confirmed=True)[1])
    def test_no_self_attestation(self):
        self.assertIsNone(self.q('cycleway',official='yes',bicycle='designated')[1])
    def test_official_proof_no_safety_bypass(self):
        for tags in ({'access':'private'},{'smoothness':'horrible'},{'surface':'mud'},{'surface':'asphalt;gravel'},{'oneway':'alternating'}):
            self.assertIsNone(qualify({'highway':'cycleway',**tags},official_cycleway_confirmed=True)[1])
    def test_no_truthy_promotion(self):
        self.assertIsNone(qualify({'highway':'cycleway'},official_cycleway_confirmed='yes')[1])
    def test_concrete_path(self):self.assertEqual(self.q('path',surface='concrete',bicycle='designated')[0],'hard-surface-candidate')
    def test_mtb(self):
        self.assertIsNone(self.q('cycleway',surface='gravel',mtb='designated')[1])
        self.assertIsNone(self.q('residential',surface='concrete',**{'mtb:scale':'2'})[1])
    def test_mtb_permission_not_dedication(self):self.assertEqual(self.q('residential',surface='concrete',mtb='yes')[0],'hard-surface-candidate')
    def test_danger(self):
        for s in ('sand','mud','rocky'):
            self.assertIsNone(self.q('cycleway',surface=s)[1])
        self.assertIsNone(self.q('cycleway',surface='gravel',smoothness='horrible')[1])
    def test_ambiguous(self):self.assertIsNone(self.q('residential',surface='asphalt;gravel')[1])
    def test_generic_unpaved(self):self.assertIsNone(self.q('cycleway',surface='unpaved')[1])
    def test_track_indicator(self):self.assertIsNone(self.q('residential',tracktype='grade4')[1])
    def test_direction(self):self.assertEqual(self.q('cycleway',surface='dirt',oneway='yes')[1],'forward')
    def test_cycleway_and_concrete_in_graph(self):
        strings=['','highway','cycleway','residential','path','surface','gravel','concrete','bicycle','designated','yes']
        st=b''.join(_old.s(1,x.encode()) for x in strings)
        def way(i,refs,t):
            keys=_old.pack(2,[strings.index(k) for k in t]);values=_old.pack(3,[strings.index(v) for v in t.values()])
            return _old.s(3,_old.v(1,i)+keys+values+_old.pack(8,_old.delta(refs)))
        nodes=_old.s(2,_old.pack(1,_old.delta([1,2,3,4,5]))+_old.pack(8,_old.delta([491000000+i*100 for i in range(5)]))+_old.pack(9,_old.delta([2000000]*5))+_old.pack(10,[0]*5))
        ways=b''.join([way(101,[1,2],{'highway':'cycleway','surface':'gravel'}),way(102,[2,3],{'highway':'residential','surface':'gravel'}),way(103,[3,4],{'highway':'path','surface':'concrete','bicycle':'designated'}),way(104,[4,5],{'highway':'residential'}),way(105,[4,5],{'highway':'cycleway'})])
        raw=_old.block(b'OSMHeader',_old.s(4,b'OsmSchema-V0.6')+_old.s(4,b'DenseNodes'))+_old.block(b'OSMData',_old.s(1,st)+_old.s(2,nodes+ways))
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'fiction.pbf';p.write_bytes(raw);r=audit(p,{101,102,103,104,105})
            self.assertEqual(r['retainedByQualification'],{'cycleway-loose-exception':1,'hard-surface-candidate':1})
            self.assertEqual(r['wayReasons']['loose-surface-excluded'],1)
            self.assertEqual(r['connectivity']['weakComponents'],2)
            self.assertEqual(r['wayReasons']['uncertain-noncycleway-excluded'],1)
            self.assertEqual(r['wayReasons']['uncertain-cycleway-official-proof-missing'],1)
            r2=audit(p,{101,102,103,104,105},verified_official_cycleway_ids=frozenset({105}))
            self.assertEqual(r2['retainedByQualification']['cycleway-unknown-official-exception'],1)
            self.assertEqual(r2['retainedWays'],3)
            self.assertEqual(r2['wayReasons']['uncertain-noncycleway-excluded'],1)
            self.assertFalse(r2['routingAuthorized'])
            with self.assertRaises(ValueError):audit(p,{101,102,103,104,105},verified_official_cycleway_ids=frozenset({999}))
            self.assertFalse(r['routingAuthorized'])
    def test_restrictions_and_source(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'fiction.pbf';p.write_bytes(fixture());old=p.read_bytes()
            r=audit(p,set(range(101,112)))
            self.assertEqual(r['waysFound'],11);self.assertEqual(r['candidateWaysExcludedByRestrictions'],1)
            self.assertTrue(r['sourcePreserved']);self.assertEqual(p.read_bytes(),old);self.assertFalse(r['routingAuthorized']);self.assertFalse(r['roadRealityVerified'])
if __name__=='__main__':unittest.main(verbosity=2)
