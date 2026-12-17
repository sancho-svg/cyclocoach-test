"""R20D: locally inspect a downloaded public IGN WMS MNT tile; not a road proof."""
import sys,math,re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit,parse_qsl
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'banc-r20b-altimetrie-locale'))
from dem import Tile,open_gdal_tile,validate_meta,number

REQUIRED={'SERVICE':'WMS','VERSION':'1.3.0','EXCEPTIONS':'text/xml','REQUEST':'GetMap',
'LAYERS':'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93',
'FORMAT':'image/geotiff','STYLES':'','CRS':'EPSG:2154','WIDTH':'2000','HEIGHT':'2000'}
FILENAME=re.compile(r'LHD_FXX_(\d{4})_(\d{4})_MNT_O_0M50_LAMB93_IGN69\.tif\Z')
PARAMS={'latitude_of_origin':46.5,'central_meridian':3.,'standard_parallel_1':49.,'standard_parallel_2':44.,'false_easting':700000.,'false_northing':6600000.}

def request_contract(url):
    if not isinstance(url,str) or len(url)>2000:raise ValueError('bad-source-url')
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc!='data.geopf.fr' or u.path!='/wms-r' or u.fragment:raise ValueError('not-official-wms-url')
    pairs=parse_qsl(u.query,keep_blank_values=True,strict_parsing=True)
    params=dict(pairs)
    if len(params)!=len(pairs) or set(params)!=set(REQUIRED)|{'BBOX','FILENAME'} or any(params[k]!=v for k,v in REQUIRED.items()):raise ValueError('bad-request-fields')
    name=FILENAME.fullmatch(params['FILENAME'])
    if not name:raise ValueError('not-mainland-mnt-tile')
    try:
        box=tuple(float(v) for v in params['BBOX'].split(','))
    except ValueError:raise ValueError('bad-bbox')
    if len(box)!=4 or not all(math.isfinite(v) for v in box):raise ValueError('bad-bbox')
    x,y=map(int,name.groups())
    expected=(x*1000-.25,y*1000-999.75,x*1000+999.75,y*1000+.25)
    if box!=expected or not (0<=x<=1300 and 6000<=y<=7300):raise ValueError('bbox-filename-mismatch')
    return {'url':url,'filename':params['FILENAME'],'bbox':box,'width':2000,'height':2000,'crs':'EPSG:2154','verticalReferenceDeclared':'IGN69','resolutionM':.5}

def make_metadata(url,sha256,retrieved):
    c=request_contract(url)
    if not isinstance(retrieved,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',retrieved) or date.fromisoformat(retrieved).isoformat()!=retrieved:raise ValueError('bad-retrieval-date')
    # WMS retrieval date is NOT tile vintage/acquisition date or accuracy.
    return validate_meta({'product':'MNT LiDAR HD WMS','publisher':'IGN','version':'WMS-retrieved-'+retrieved,
       'license':'Licence Ouverte v2.0','vertical_reference':'IGN69 (declared by filename; unverified)', 'unit':'m','sha256':sha256,'source_url':c['url']})

def check_geometry(contract,width,height,gt):
    x0,y0,x1,y1=contract['bbox'];expected=(x0,.5,0.,y1,0.,-.5)
    if width!=contract['width'] or height!=contract['height'] or gt is None or len(gt)!=6 or not all(number(v) and abs(v-w)<1e-8 for v,w in zip(gt,expected)):raise ValueError('raster-geometry-mismatch')
    return expected

def crs_disposition(*,is_same,is_projected,name,datum,geogcs,projection,linear_unit,semi_major,inv_flattening,parameters):
    if is_projected is not True or not number(linear_unit) or abs(linear_unit-1.)>1e-10:raise ValueError('invalid-projected-crs')
    if is_same is True:return 'embedded-epsg2154-consistent'
    # This specific incomplete WMS encoding is only acceptable for *candidate* data.
    # Do NOT override another known datum, another projection, or merely trust its name.
    if name!='EPSG:2154' or datum!='unnamed' or geogcs!='unknown' or projection!='Lambert_Conformal_Conic_2SP' or not number(semi_major) or not number(inv_flattening) or abs(semi_major-6378137.)>1e-6 or abs(inv_flattening-298.257223563)>1e-8:raise ValueError('unrecognized-crs')
    if not isinstance(parameters,dict) or set(parameters)!=set(PARAMS) or any(not number(parameters[k]) or abs(parameters[k]-v)>1e-8 for k,v in PARAMS.items()):raise ValueError('projection-parameter-mismatch')
    return 'incomplete-wkt-request-epsg2154-candidate'

def open_ign_wms_candidate(path,url,sha256,retrieved):
    from osgeo import osr
    contract=request_contract(url);meta=make_metadata(url,sha256,retrieved)
    base=open_gdal_tile(path,meta)
    ds=base._dataset
    gt=check_geometry(contract,base.width,base.height,ds.GetGeoTransform(can_return_null=True))
    embedded=ds.GetSpatialRef()
    official=osr.SpatialReference();official.ImportFromEPSG(2154);official.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    embedded.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    disposition=crs_disposition(is_same=bool(embedded.IsSame(official)),is_projected=bool(embedded.IsProjected()),name=embedded.GetName(),datum=embedded.GetAttrValue('DATUM'),geogcs=embedded.GetAttrValue('GEOGCS'),projection=embedded.GetAttrValue('PROJECTION'),linear_unit=embedded.GetLinearUnits(),semi_major=embedded.GetSemiMajor(),inv_flattening=embedded.GetInvFlattening(),parameters={k:embedded.GetProjParm(k,float('nan')) for k in PARAMS})
    wgs=osr.SpatialReference();wgs.ImportFromEPSG(4326);wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    transform=osr.CoordinateTransformation(wgs,official)
    def locate(lat,lon):
        try:
            x,y,_=transform.TransformPoint(lon,lat)
            if not number(x) or not number(y):return None
            return (x-gt[0])/gt[1],(y-gt[3])/gt[5]
        except RuntimeError:return None
    tile=Tile(meta,base.width,base.height,locate,base.read);tile._dataset=ds
    audit={'schema':'ign-wms-candidate-audit-v1','sha256':sha256,'resolutionM':.5,'rasterDimensions':[base.width,base.height],'requestCrs':'EPSG:2154','embeddedCrsDisposition':disposition,'verticalReferenceDeclared':'IGN69','retrievedDate':retrieved,'tileVintageKnown':False,'verticalAccuracyKnown':False,'groundRoadProof':False,'productionApproved':False,'sourceAuthenticityCryptographicallyProven':False,'target':None}
    return tile,audit
