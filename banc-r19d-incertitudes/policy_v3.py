"""Profile v3: no uncertain surface unless official cycleway recognition is verified."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'banc-r19c-revetements'))
from policy import qualify as classify_v2,ORDINARY,OTHER
PROFILE='road-exclusion-v3'
def qualify(t,*,official_cycleway_confirmed=False):
    """Flag is an upstream, independently verified exact-way recognition result.
    Never derive it from a tag, bicycle permission, or a route name.
    Production audit CLI has no authority evidence input and defaults to False.
    """
    category,direction=classify_v2(t)
    if category=='ordinary-unknown-candidate':
        return 'uncertain-noncycleway-excluded',None
    if category=='cycleway-unknown-candidate':
        if official_cycleway_confirmed is True:
            return 'cycleway-unknown-official-exception',direction
        return 'uncertain-cycleway-official-proof-missing',None
    return category,direction
