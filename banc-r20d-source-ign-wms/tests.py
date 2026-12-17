import unittest
from wms_tile import request_contract,make_metadata,check_geometry,crs_disposition,PARAMS
# Public synthetic request coordinates; no personal route.
URL='https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&EXCEPTIONS=text/xml&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&FORMAT=image/geotiff&STYLES=&CRS=EPSG:2154&BBOX=599999.75,6699000.25,600999.75,6700000.25&WIDTH=2000&HEIGHT=2000&FILENAME=LHD_FXX_0600_6700_MNT_O_0M50_LAMB93_IGN69.tif'
def incomplete(**kwargs):return dict({'is_same':False,'is_projected':True,'name':'EPSG:2154','datum':'unnamed','geogcs':'unknown','projection':'Lambert_Conformal_Conic_2SP','linear_unit':1.,'semi_major':6378137.,'inv_flattening':298.257223563,'parameters':dict(PARAMS)},**kwargs)
class ContractTests(unittest.TestCase):
 def test_geo(self):
  c=request_contract(URL);self.assertEqual(c['bbox'],(599999.75,6699000.25,600999.75,6700000.25));self.assertEqual(c['resolutionM'],.5);self.assertEqual(c['verticalReferenceDeclared'],'IGN69')
 def test_hosts(self):
  for u in [URL.replace('https:','http:'),URL.replace('data.geopf.fr','data.geopf.fr.evil.invalid'),URL.replace('data.geopf.fr','other@data.geopf.fr'),URL+'#fragment']:
   with self.assertRaises(ValueError):request_contract(u)
 def test_shape(self):
  for u in [URL+'&STYLES=x',URL+'&user=foo',URL.replace('EPSG:2154','EPSG:4326'),URL.replace('WIDTH=2000','WIDTH=1000'),URL.replace('_MNT_','_MNS_'),URL.replace('FXX','MTQ'),URL.replace('6699000.25','6699000'),URL.replace('599999.75','NaN')]:
   with self.assertRaises(ValueError):request_contract(u)
 def test_metadata(self):
  m=make_metadata(URL,'b'*64,'2026-12-17');self.assertEqual(m['version'],'WMS-retrieved-2026-12-17');self.assertIn('unverified',m['vertical_reference'])
  for sha,t in [('bad','2026-12-17'),('b'*64,'2026-02-31'),('b'*64,'2026-12-17T00:00')]:
   with self.assertRaises(ValueError):make_metadata(URL,sha,t)
 def test_geometry(self):
  c=request_contract(URL);gt=(599999.75,.5,0,6700000.25,0,-.5);self.assertEqual(check_geometry(c,2000,2000,gt),gt)
  for dim,geo in [(1999,gt),(2000,(gt[0],.5,.1,gt[3],0,-.5)),(2000,(gt[0]+1,*gt[1:]))]:
   with self.assertRaises(ValueError):check_geometry(c,dim,2000,geo)
 def test_missing_datum_known_candidate(self):
  self.assertEqual(crs_disposition(**incomplete()),'incomplete-wkt-request-epsg2154-candidate')
 def test_embedded_exact(self):
  self.assertEqual(crs_disposition(**incomplete(is_same=True)),'embedded-epsg2154-consistent')
 def test_different_datum_or_parameters_never_overridden(self):
  for d in [incomplete(datum='NAD83'),incomplete(name='unknown'),incomplete(projection='Mercator_1SP'),incomplete(linear_unit=.3048),incomplete(is_projected=False),incomplete(parameters={**PARAMS,'central_meridian':4}),incomplete(inv_flattening=300)]:
   with self.assertRaises(ValueError):crs_disposition(**d)
if __name__=='__main__':unittest.main()
