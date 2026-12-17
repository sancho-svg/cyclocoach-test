# R19C — Profil vélo de route par exclusion
Profil `road-exclusion-v2`, banc préparatoire indépendant. Le précédent audit
R19B reste intact : ses résultats ne sont pas interchangeables.

- Écarter les revêtements meubles (terre, gravier, cailloux), les voies dédiées
  au gravel/VTT, les indices de danger, les interdictions et obstacles.
- Autoriser comme candidats les voies à revêtement dur, dont béton.
- Seule exception explicite aux surfaces meubles visées : voie cartographiée
  `highway=cycleway` avec revêtement de la liste de l'exception et accès
  admissible. `bicycle=yes` / `designated` et une piste parallèle ne suffisent
  pas à prouver que le tronçon même est une piste cyclable.
- Routes ordinaires sans surface : candidates distinctes et incertaines, jamais
  présentées comme revêtement vérifié; les chemins sans revêtement confirmé,
  les surfaces contradictoires ou les dangers restent exclus.
- Les contrôles de sens, accès, barrières, restrictions détectées, nœuds
  manquants et limites de zone restent actifs. Ni routage ni guidage autorisé.
  La qualification complète des restrictions et de l'état réel reste ouverte.
- Les résultats ventilent la longueur et le nombre de voies par catégorie de
  qualification. Ce sont des statistiques du graphe candidat, pas des
  kilomètres de routes validées ni d'itinéraires réalisables.

```sh
python3 banc-r19b-osm-local/tests.py
python3 banc-r19c-revetements/tests.py
python3 banc-r19c-revetements/audit_v2.py carte.osm.pbf ids.csv --output nouveau-rapport.json
```

Réutilise le lecteur PBF R19B en lecture seule. La carte et chaque résultat
réel restent locaux; aucun GPS personnel ni extrait réel n'est publié.
Tests publics uniquement fictifs. L'intégration et la réception du nouveau
profil par les consommateurs web, GPX, navigation et recalcul sont à faire.
