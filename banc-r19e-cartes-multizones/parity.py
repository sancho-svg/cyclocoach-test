"""Generate deterministic synthetic policy cases against the R19D reference."""
import json,sys,itertools
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'banc-r19d-incertitudes'))
from policy_v3 import qualify
cases=[]
def add(t,official=False):
    cases.append({'tags':t,'official':official,'expected':qualify(t,official_cycleway_confirmed=official)})
for h,s,access,official in itertools.product(
    ['residential','tertiary','service','cycleway','path','track','motorway','footway'],
    [None,'unknown','asphalt','concrete','paved','cobblestone','gravel','dirt','pebblestone','mud','sand','unpaved','asphalt;gravel','unspecified','compacted'],
    [None,'yes','designated','private','no','permissive'],
    [False,True]):
    t={'highway':h}
    if s is not None:t['surface']=s
    if access is not None:t['bicycle']=access
    add(t,official)
for h,s,extra in itertools.product(['cycleway','residential','track'],[None,'concrete','dirt'],[
    {'oneway':'yes'},{'oneway':'-1'},{'oneway':'alternating'},{'junction':'roundabout'},{'oneway:bicycle':'no','oneway':'yes'},
    {'access:conditional':'yes @ (Mo)'},{'barrier':'gate'},{'access':'private'},{'vehicle':'no'},{'motorroad':'yes'},
    {'area':'yes'},{'construction':'yes'},{'smoothness':'horrible'},{'mtb:scale':'2'},{'mtb':'designated'},{'mtb':'yes'},
    {'tracktype':'grade4'},{'cycleway':'track','bicycle':'designated'},{'gravel':'designated'},{'bicycle:type':'mtb'}]):
    t={'highway':h,**extra}
    if s is not None:t['surface']=s
    add(t,True)
print(json.dumps(cases,separators=(',',':')))
