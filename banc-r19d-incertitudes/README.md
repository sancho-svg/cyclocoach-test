# R19D — Exclusion stricte des surfaces incertaines
Profil routier `road-exclusion-v3`, audit préparatoire indépendant. R19B et R19C
restent historiques, inchangés. Le filtre R19C (surfaces dures dont béton,
exclusion des voies gravel/VTT, exception de piste cyclable déclarée à
surface meuble connue) est conservé sauf pour les surfaces incertaines.

Toute route ordinaire ou autre voie à surface inconnue est exclue. Seule
exception : piste cyclable déclarée avec reconnaissance officielle du
tronçon vérifiée indépendamment. Le tag `highway=cycleway` est une indication
cartographique, pas une preuve administrative ; une permission de circuler à
vélo ou un itinéraire balisé ne suffit pas. Le CLI ne reçoit aucune preuve
officielle : une piste incertaine reste hors du graphe. Le paramètre interne
`verified_official_cycleway_ids` est testé seulement avec des données
fictives et réservé à une future intégration de preuves qualifiées par tronçon.
Il ne constitue pas un système de vérification des preuves.
Une contradiction, un accès interdit ou un danger connu ne peut être contourné
par l'exception. Les anciens critères d'accès, sens, barrières, restrictions,
nœuds, frontière de zone restent actifs.

```sh
python3 banc-r19d-incertitudes/tests.py
python3 banc-r19d-incertitudes/audit_v3.py carte.osm.pbf ids.csv --output nouveau-rapport.json
```

Données réelles locales uniquement, rapport agrégé, pas de guidage ni
d'autorisation de routage. La reconnaissance officielle, la qualité des
sources, les restrictions complexes et la réalité terrain restent à qualifier.
L'intégration de ce profil aux consommateurs web, GPX, navigation et recalcul
reste à faire ; ne pas utiliser une ancienne version en remplacement.
