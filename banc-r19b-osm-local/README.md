# R19B — Audit topologique d'un réseau routier local
Outil préparatoire indépendant, **sans autorisation de navigation**. Aucune page
Android ni version précédente modifiée. Les tests publics utilisent exclusivement
des données fictives. Le fichier cartographique réel et les résultats détaillés
restent locaux. Source cartographique possible : © OpenStreetMap contributors
(https://www.openstreetmap.org/copyright).

## Exécution locale
Python 3, bibliothèque standard. Fournir un fichier OSM PBF local et un CSV
avec colonne `osm_id`, identifiants de voies sélectionnés par étude spatiale
(par exemple les lignes de GDAL) dans la zone fixe des essais R12U.
La sélection est une aide à la découverte, pas une preuve d'exhaustivité.

```sh
python3 banc-r19b-osm-local/tests.py
python3 banc-r19b-osm-local/pbf_audit.py carte.osm.pbf ids.csv --output nouveau-rapport.json
```

L'audit lit les tags et références de nœuds du PBF, conserve les candidats avec
asphalte explicite, classe routière admissible et aucune interdiction détectée;
pour le service et les pistes cyclables, une autorisation explicite est requise.
Il écarte les voies concernées directement par les relations de restriction
détectées, les segments avec nœud manquant/restrictif, hors rectangle ou
dégénérés. Il respecte les sens détectés et joint exclusivement par identités OSM.
Le résultat est un rapport agrégé, sans coordonnées, avec empreinte de l'original
avant et après. Le chemin de rapport doit être neuf : aucun remplacement.

Les restrictions de virage complexes ne sont pas interprétées et l'absence de
tag ne prouve ni accès réel ni absence de travaux. Le graphe peut être fragmenté,
l'extrait obsolète ou incomplet. Les longueurs agrègent les segments candidats,
non des kilomètres de routes uniques homologuées. Aucun guidage, raccourci,
itinéraire, téléchargement, ou validation terrain n'est activé. Les contrôles
d'intégrité ne remplacent pas la prise en compte complète des restrictions,
la vérification des revêtements et la qualification Android.
