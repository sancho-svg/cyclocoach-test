# R19F — Import PBF local et découpage multi-zones
Étape préparatoire MAP-03/D48. Aucun réseau ni guidage, données de carte
réelles traitées en privé. Le banc public ne contient que le code et de petits
jeux d'essai fictifs. Source cartographique possible : © OpenStreetMap
contributors (https://www.openstreetmap.org/copyright).

## Exécution locale
Python 3 et Node.js avec Web Crypto. Le CSV fournit les identifiants de voies
`osm_id`, obtenus par sélection spatiale locale par exemple avec GDAL.
La sélection est une aide à la découverte ; elle ne prouve pas l'exhaustivité
des routes d'une zone. L'emprise et le nombre de lignes/colonnes sont
obligatoires, sans rectangle Calvados codé en dur.

```sh
python3 banc-r19f-import-pbf/tests.py
python3 banc-r19f-import-pbf/import_pbf.py carte.osm.pbf ids.csv \
  --bbox SUD OUEST NORD EST --rows 2 --cols 2 --output nouveau-dossier
```

- Lecture PBF en blocs ; deux passes sur le fichier source : candidats et
  relations de restriction, puis tous les nœuds référencés. Le profil D47
  s'applique avant export, puis de nouveau à la lecture R19E. Ne jamais
  promouvoir une incertitude sur la seule foi d'un tag de piste cyclable.
- Conserver tous les tags et la liste **intégrale** des nœuds de chaque voie
  candidate qui touche la tuile. Un segment traversant une tuile avec deux
  extrémités hors de celle-ci est pris en compte. Les voies de bord sont
  dupliquées à l'identique, pas tronquées ni raccordées arbitrairement.
  Toutes les relations de restriction qui concernent les voies du paquet
  sont conservées ; une relation de restriction imbriquée non résolue
  bloque l'import. Un identifiant de voie/nœud manquant bloque l'import.
- Identifiants de paquets dérivés de l'emprise géographique exacte, pas de
  la position ligne/colonne d'un découpage local. Source et millésime
  proviennent du même PBF original, identifié par SHA-256. Des extraits
  indépendants ne sont pas joints sur simple similitude de leurs dates.
- Sceller chaque paquet avec le code R19E et vérifier le graphe final
  assemblé, **arête orientée par arête orientée** contre celui d'un
  paquet de référence non découpé, construit de la même sélection.
  Toute divergence empêche la publication locale du lot. Les corps
  temporaires et la référence non découpée sont supprimés ; le dossier
  final nouvellement réservé est publié par remplacement atomique de la
  réservation vide. Aucun dossier existant n'est écrasé.
- Le manifeste contient les empreintes des paquets, leur provenance,
  leurs tailles et emprises, et l'audit contient seulement des statistiques.
  Ne pas publier les paquets réels au dépôt public.
- Budgets bornés par lot (200 000 identifiants, 600 000 références de nœuds,
  64 tuiles maximum, 16 Mio par paquet, 32 Mio pour la comparaison
  R19E). L'empreinte contrôle l'intégrité, pas l'authenticité. Les tuiles
  sans voie candidate ne sont pas présentées comme couvertes. La source
  doit avoir un horodatage de réplication valide. L'import vérifie que le
  fichier original n'a pas changé.

L'import d'un grand fichier national en lots progressifs et son index spatial,
la performance Android, la préparation de plusieurs paquets persistés en un
lot, la vérification des preuves officielles pour les pistes incertaines, les
fonds cartographiques, altitudes, manœuvres, planification et navigation
restent à développer ou à réceptionner. Ne jamais interpréter l'absence de
restriction connue comme une garantie de sécurité : le guidage reste
désactivé. Les segments traversant l'antiméridien ne sont pas pris en charge
par ce banc (refus explicite). Aucune couverture nationale n'est démontrée
par la réussite d'un lot local.
