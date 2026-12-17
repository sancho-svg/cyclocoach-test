"""Repeat the actual-file interpolation checks with a supplied local source manifest.
Consistency with the pixel values is not independently verified elevation accuracy.
Usage: python verify-tile.py path/to/source.json [--candidate local-output.json]
"""
import argparse,json
from pathlib import Path
from osgeo import osr
from wms_tile import open_ign_wms_candidate
from dem import sample_route
def main():
 parser=argparse.ArgumentParser();parser.add_argument('source');parser.add_argument('--candidate');args=parser.parse_args()
 manifest=Path(args.source);s=json.loads(manifest.read_text())
 name=s['filename']
 if not isinstance(name,str) or Path(name).name!=name:raise ValueError('invalid filename')
 tile,audit=open_ign_wms_candidate(manifest.parent/name,s['url'],s['sha256'],s['retrieved'])
 official=osr.SpatialReference();official.ImportFromEPSG(2154);official.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
 wgs=osr.SpatialReference();wgs.ImportFromEPSG(4326);wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);to_wgs=osr.CoordinateTransformation(official,wgs)
 gt=tile._dataset.GetGeoTransform();rb=tile._dataset.GetRasterBand(1)
 def from_pix(c,r):
  x,y=gt[0]+c*gt[1],gt[3]+r*gt[5];lon,lat,_=to_wgs.TransformPoint(x,y);return lat,lon
 err=[];mid=[]
 for x in [100,350,600,850,1100,1350,1600,1850]:
  for y in [100,350,600,850,1100,1350,1600,1850]:
   v=tile.elevation(*from_pix(x+.5,y+.5));direct=float(rb.ReadAsArray(x,y,1,1)[0,0]);assert v is not None and direct!=-9999
   err.append(abs(v-direct))
 for x,y in [(200,300),(600,900),(1500,1300),(1800,100)]:
  v=tile.elevation(*from_pix(x+1,y+1));direct=float(rb.ReadAsArray(x,y,2,2).astype('float64').mean());assert v is not None;mid.append(abs(v-direct))
 assert max(err)<.001 and max(mid)<.001 and tile.elevation(*from_pix(-2,200)) is None
 # Synthetic geometry on real terrain. The true ground flag is only a simulated producer contract.
 points=[dict(lat=from_pix(300+10*i,1000)[0],lon=from_pix(300+10*i,1000)[1],tags={},ground_confirmed=False) for i in range(121)]
 refused=sample_route(points,[tile]);assert refused['counts']=={'ground-unconfirmed':len(points)}
 synthetic=sample_route([dict(p,ground_confirmed=True) for p in points],[tile])
 assert synthetic['counts']=={'candidate-terrain-height':len(points)}
 if args.candidate:
  with open(args.candidate,'x') as out:json.dump(synthetic,out)
 audit.update({'interpolation':{'pixels':len(err),'pixelMaxAbsErrorM':max(err),'midpoints':len(mid),'midpointMaxAbsErrorM':max(mid),'outsideRefused':True},'unqualifiedGroundPointsRefused':len(points),'syntheticGeometryCandidatePoints':len(points),'syntheticGeometry':True})
 print(json.dumps(audit,indent=2))
if __name__=='__main__':main()
