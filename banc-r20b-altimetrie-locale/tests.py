import unittest
from dem import Tile,bilinear,sample_route,validate_meta
M={'product':'fixture','publisher':'fixture','version':'1','license':'fixture-only','vertical_reference':'fixture-datum','unit':'m','sha256':'a'*64,'source_url':'https://example.invalid/fixture'}
def tile(meta=M,read=lambda x,y:[100,102,104,106],locate=lambda lat,lon:(1,1)):return Tile(meta,4,4,locate,read)
def pt(**kw):return {'lat':48,'lon':.1,'ground_confirmed':True,'tags':{},**kw}
class Tests(unittest.TestCase):
    def test_interpolation(self):self.assertEqual(tile().elevation(48,.1),103)
    def test_no_extrapolation(self):self.assertIsNone(bilinear(.1,.1,4,4,lambda *_:[1]*4))
    def test_nodata(self):self.assertIsNone(tile(read=lambda *_:[100,None,100,100]).elevation(48,.1))
    def test_valid_real_candidate_not_authorized(self):
        p=sample_route([pt()],[tile()]);self.assertEqual(p['points'][0]['alt'],103);self.assertIsNone(p['verticalToleranceM']);self.assertFalse(p['productionApproved']);self.assertIsNone(p['target'])
    def test_non_ground_cases(self):
        points=[pt(ground_confirmed=False),pt(tags={'bridge':'yes'}),pt(tags={'tunnel':'yes'}),pt(tags={'layer':'1'}),pt(tags={'embankment':'yes'}),pt(tags={'cutting':'yes'}),pt(tags={'covered':'yes'}),pt(tags={'location':'underground'})];r=sample_route(points,[tile()]);self.assertEqual(r['counts']['ground-unconfirmed'],8);self.assertTrue(all(x['alt'] is None and x['breakBefore'] for x in r['points']))
    def test_overlapping_tiles(self):
        r=sample_route([pt()],[tile(),tile({**M,'sha256':'b'*64})]);self.assertIsNone(r['points'][0]['alt']);self.assertEqual(r['points'][0]['terrainReason'],'overlapping-tiles-unreviewed')
    def test_no_source_datum_mixing(self):
        with self.assertRaisesRegex(ValueError,'incompatible'):sample_route([pt()],[tile(),tile({**M,'vertical_reference':'other','sha256':'b'*64})])
    def test_duplicate_tile(self):
        with self.assertRaisesRegex(ValueError,'duplicate'):sample_route([pt()],[tile(),tile()])
    def test_invalid_point_and_metadata(self):
        with self.assertRaises(ValueError):sample_route([pt(lat=95)],[tile()])
        with self.assertRaises(ValueError):validate_meta({**M,'unit':'ft'})
    def test_nodata_reason(self):
        r=sample_route([pt()],[tile(locate=lambda *_:None)]);self.assertEqual(r['counts']['nodata-or-uncovered'],1);self.assertIsNone(r['points'][0]['alt'])
    def test_input_immutable(self):
        a=pt();snapshot=dict(a);sample_route([a],[tile()]);self.assertEqual(a,snapshot)
if __name__=='__main__':unittest.main(verbosity=2)
