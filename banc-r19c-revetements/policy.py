"""Profile v2, exclusion-based candidate qualification. No routing authorization."""
PROFILE='road-exclusion-v2'
ORDINARY={'residential','tertiary','secondary','primary','unclassified','living_street'}
OTHER={'service','cycleway','path','track'}
ACCESS={'yes','designated','permissive'}
HARD={'asphalt','concrete','concrete:plates','concrete:lanes','paved','paving_stones','sett','cobblestone','unhewn_cobblestone','chipseal','bitumen','tarmac'}
LOOSE={'gravel','fine_gravel','pebblestone','ground','dirt','earth','compacted','unpaved','grass','clay','stone','rock','rocky','gravel;dirt'}
# Generic "unpaved", grass and clay do not establish the specified exception.
CYCLE_EXCEPTION={'gravel','fine_gravel','pebblestone','ground','dirt','earth','compacted','stone'}
HAZARD={'sand','mud','woodchips','ice','snow','salt','metal','grass_paver'}
ROUGH={'bad','very_bad','horrible','very_horrible','impassable'}
def qualify(t):
    h=t.get('highway')
    cycle=h=='cycleway'  # a lane tag or bicycle=yes is not a dedicated way
    if h not in ORDINARY|OTHER:return 'road-type-excluded',None
    if any(':conditional' in k or k.startswith('barrier') for k in t) or any(t.get(k) is not None and t[k] not in ACCESS for k in ('access','vehicle','bicycle')):return 'access-conditional-or-restricted',None
    access=t.get('bicycle',t.get('vehicle',t.get('access')))
    if access not in ACCESS and not (access is None and (h in ORDINARY or cycle)):return 'access-unconfirmed',None
    if t.get('motorroad') not in (None,'no') or t.get('area') not in (None,'no') or t.get('construction') is not None or t.get('junction') not in (None,'roundabout'):return 'other-road-restriction',None
    if t.get('bicycle') in ('dismount','no') or t.get('smoothness') in ROUGH:return 'rough-or-unsafe',None
    if any(k.startswith('mtb:scale') and str(v) not in ('0','0.0','no') for k,v in t.items()) or t.get('mtb')=='designated' or t.get('gravel')=='designated' or t.get('bicycle:type') in ('mtb','gravel') or t.get('route') in ('mtb','gravel'):return 'gravel-mtb-dedicated',None
    surface=t.get('surface')
    if surface in HAZARD:return 'rough-or-unsafe',None
    if surface in LOOSE:
        if not cycle or surface not in CYCLE_EXCEPTION:return 'loose-surface-excluded',None
        reason='cycleway-loose-exception'
    elif surface in HARD:
        reason='hard-surface-candidate'
    elif surface is None or surface in ('','unknown','unspecified'):
        if h not in ORDINARY and not cycle:return 'nonroad-surface-unconfirmed',None
        reason='ordinary-unknown-candidate' if h in ORDINARY else 'cycleway-unknown-candidate'
    else:
        # Mixed/other unknown tags may explicitly contain an excluded token.
        # Do not silently classify any unrecognized value as an ordinary missing tag.
        return 'ambiguous-surface-excluded',None
    if t.get('tracktype') in ('grade2','grade3','grade4','grade5') and reason!='cycleway-loose-exception':
        return 'loose-track-indicator',None
    if h in ('path','track') and reason!='hard-surface-candidate':
        return 'nonroad-surface-unconfirmed',None
    direction=t.get('oneway:bicycle',t.get('oneway','yes' if t.get('junction')=='roundabout' else 'no'))
    if direction in ('yes','1','true'):return reason,'forward'
    if direction=='-1':return reason,'reverse'
    if direction=='no':return reason,'both'
    return 'direction-unconfirmed',None
