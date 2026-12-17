"""Replay with actual local GDAL and synthetic GeoTIFF; no download."""
from osgeo import gdal,osr
from tempfile import TemporaryDirectory
from pathlib import Path
import numpy as np
from dem import open_gdal_tile,sha_file,sample_route
with TemporaryDirectory() as d:
 p=Path(d)/'fixture.tif';driver=gdal.GetDriverByName('GTiff');ds=driver.Create(str(p),4,4,1,gdal.GDT_Float32)
 s=osr.SpatialReference();s.ImportFromEPSG(4326);ds.SetSpatialRef(s);ds.SetGeoTransform((0,0.001,0,49,0,-0.001));b=ds.GetRasterBand(1);b.SetUnitType('m');b.SetNoDataValue(-9999);b.WriteArray(np.array([[100,102,104,106],[104,106,108,110],[108,110,-9999,114],[112,114,116,118]],dtype='float32'));b=None;ds=None
 meta={'product':'synthetic','publisher':'test','version':'1','license':'test','vertical_reference':'synthetic','unit':'m','sha256':sha_file(p),'source_url':'https://example.invalid/fixture'};t=open_gdal_tile(p,meta)
 assert abs(t.elevation(48.999,.001)-103)<1e-5,t.elevation(48.999,.001)
 assert t.elevation(48.998,.002) is None
 assert t.elevation(49.1,.001) is None
 v=sample_route([{'lat':48.999,'lon':.001,'ground_confirmed':True,'tags':{}},{'lat':48.998,'lon':.002,'ground_confirmed':True,'tags':{}}],[t]);assert v['counts']=={'candidate-terrain-height':1,'nodata-or-uncovered':1};assert not v['productionApproved']
 try:open_gdal_tile(p,{**meta,'sha256':'b'*64});raise AssertionError('digest gate')
 except ValueError as e:assert str(e)=='raster-integrity'
 print('GeoTIFF local : interpolation, CRS, nodata, hors emprise et empreinte — conformes.')
