"""Local candidate terrain elevation sampler. No network, no navigation or qualification."""
import hashlib,math,re
from datetime import date
from pathlib import Path

def number(v):return type(v) in (float,int) and math.isfinite(v)
def valid_coord(lat,lon):return number(lat) and number(lon) and -90<=lat<=90 and -180<=lon<=180

def validate_meta(d):
    fields={'product','publisher','version','license','vertical_reference','unit','sha256','source_url'}
    if not isinstance(d,dict) or set(d)!=fields:raise ValueError('invalid-provenance')
    if not all(isinstance(d[k],str) and d[k].strip() and len(d[k])<=500 for k in fields):raise ValueError('missing-provenance')
    if d['unit']!='m' or not re.fullmatch(r'[0-9a-f]{64}',d['sha256']) or not d['source_url'].startswith('https://'):raise ValueError('bad-source-metadata')
    return dict(d)

def sha_file(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()

def bilinear(col,row,width,height,read_four):
    # GDAL geotransform refers to pixel corners: values at pixel centres.
    if not number(col) or not number(row):return None
    u,v=col-.5,row-.5;x,y=math.floor(u),math.floor(v)
    if x<0 or y<0 or x+1>=width or y+1>=height:return None
    values=read_four(x,y)
    if values is None or len(values)!=4 or not all(number(z) and -1000<=z<=10000 for z in values):return None
    a,b,c,d=values;fx,fy=u-x,v-y
    return (1-fy)*((1-fx)*a+fx*b)+fy*((1-fx)*c+fx*d)

class Tile:
    def __init__(self,metadata,width,height,locate,read_four):
        self.metadata=validate_meta(metadata)
        if type(width)!=int or type(height)!=int or width<2 or height<2:raise ValueError('bad-dimensions')
        self.width=width;self.height=height;self.locate=locate;self.read=read_four
    def elevation(self,lat,lon):
        if not valid_coord(lat,lon):return None
        p=self.locate(lat,lon)
        if p is None:return None
        return bilinear(*p,self.width,self.height,self.read)

# Strict ground evidence is an input contract only. This module cannot establish it from OSM tags alone.
def ground_candidate(p):
    if p.get('ground_confirmed') is not True:return False
    tags=p.get('tags')
    if not isinstance(tags,dict) or any(not isinstance(k,str) or not isinstance(v,str) for k,v in tags.items()):return False
    if tags.get('bridge','no')!='no' or tags.get('tunnel','no')!='no' or tags.get('layer','0')!='0':return False
    if tags.get('embankment','no')!='no' or tags.get('cutting','no')!='no' or tags.get('covered','no')!='no':return False
    if tags.get('location') not in (None,'surface'):return False
    return True

def sample_route(points,tiles):
    if not isinstance(points,list) or not 1<=len(points)<=20000 or not isinstance(tiles,list) or not 1<=len(tiles)<=128:raise ValueError('resource-budget')
    # Never silently mix vertical datums / versions of the same product.
    key=lambda t:(t.metadata['publisher'],t.metadata['product'],t.metadata['version'],t.metadata['vertical_reference'],t.metadata['unit'])
    if len(set(map(key,tiles)))!=1:raise ValueError('incompatible-tile-provenance')
    if len(set(t.metadata['sha256'] for t in tiles))!=len(tiles):raise ValueError('duplicate-tile')
    counts={};out=[]
    for p in points:
        if not isinstance(p,dict) or not valid_coord(p.get('lat'),p.get('lon')):raise ValueError('bad-route-point')
        lat,lon=p['lat'],p['lon'];values=[];reason='ground-unconfirmed';z=None
        if ground_candidate(p):
            values=[(t.metadata['sha256'],v) for t in tiles if (v:=t.elevation(lat,lon)) is not None]
            if not values:reason='nodata-or-uncovered'
            elif len(values)>1:reason='overlapping-tiles-unreviewed'
            else:reason='candidate-terrain-height';z=values[0][1]
        counts[reason]=counts.get(reason,0)+1
        out.append({'lat':lat,'lon':lon,'alt':z,'breakBefore':p.get('breakBefore') is True or z is None,'terrainReason':reason,'sourceHash':values[0][0] if z is not None else None})
    return {'schema':'candidate-terrain-profile-v1','source':'cartographic-unreviewed','metadata':[dict(t.metadata) for t in tiles],'points':out,'counts':counts,'verticalToleranceM':None,'productionApproved':False,'target':None}

def open_gdal_tile(path,metadata):
    from osgeo import gdal,osr
    gdal.UseExceptions();metadata=validate_meta(metadata);p=Path(path)
    if not p.is_file() or p.stat().st_size>4*1024**3:raise ValueError('bad-raster-file')
    if sha_file(p)!=metadata['sha256']:raise ValueError('raster-integrity')
    # Restrict to local GeoTIFF, never a remote URL or VRT dependency.
    ds=gdal.OpenEx(str(p.resolve()),gdal.OF_RASTER|gdal.OF_READONLY,allowed_drivers=['GTiff'])
    if ds is None or ds.RasterCount!=1:raise ValueError('bad-raster')
    if ds.RasterXSize*ds.RasterYSize>200000000:raise ValueError('raster-cell-budget')
    target=ds.GetSpatialRef()
    if target is None:raise ValueError('missing-crs')
    target.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    wgs=osr.SpatialReference();wgs.ImportFromEPSG(4326);wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    tx=osr.CoordinateTransformation(wgs,target);gt=ds.GetGeoTransform(can_return_null=True)
    if gt is None:raise ValueError('missing-geotransform')
    inverse=gdal.InvGeoTransform(gt)
    if inverse is None:raise ValueError('bad-geotransform')
    band=ds.GetRasterBand(1);unit=band.GetUnitType()
    if unit and unit.lower() not in ('m','metre','meter','metres','meters'):raise ValueError('not-metres')
    nodata=band.GetNoDataValue();scale=band.GetScale();offset=band.GetOffset();scale=1 if scale is None else scale;offset=0 if offset is None else offset
    if not number(scale) or scale<=0 or not number(offset):raise ValueError('bad-raster-scale')
    def locate(lat,lon):
        try:
            x,y,_=tx.TransformPoint(lon,lat)
            if not number(x) or not number(y):return None
            c,r=gdal.ApplyGeoTransform(inverse,x,y);return c,r
        except RuntimeError:return None
    def read(x,y):
        try:
            arr=band.ReadAsArray(x,y,2,2);mask=band.GetMaskBand().ReadAsArray(x,y,2,2)
            if arr is None or mask is None or not mask.all():return None
            z=[float(i) for i in arr.flatten()]
            if any(not number(i) or (nodata is not None and i==nodata) for i in z):return None
            return [i*scale+offset for i in z]
        except RuntimeError:return None
    tile=Tile(metadata,ds.RasterXSize,ds.RasterYSize,locate,read);tile._dataset=ds;return tile
