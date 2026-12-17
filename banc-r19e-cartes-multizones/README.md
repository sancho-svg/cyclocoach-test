# R19E — Socle cartographique multizone
Prototype préparatoire, sans autorisation de navigation, de MAP-03/D48.
Paquets locaux de graphe candidat, emprises WGS84 variables. Aucun périmètre
Calvados codé en dur. Jeux de tests entièrement fictifs, aucune trace personnelle,
aucune carte réelle publiée. Ne pas confondre capacité d'intégration et
couverture cartographique nationale effective.

- JSON versionné avec provenance, millésime de source, emprise et SHA-256.
  L'empreinte contrôle l'intégrité, pas l'authenticité d'une source.
- Catalogue séparant métadonnées et corps, limite de taille par paquet, budget
  agrégé, budget de lot chargé. Les budgets portent sur les octets encodés,
  non sur la consommation réelle de mémoire Android ou le quota navigateur.
- Remplacement conditionnel par empreinte, validation avant remplacement,
  refus d'écrasement concurrent, conservation si erreur/quota. Prototype
  IndexedDB transactionnel avec métadonnées et corps séparés, relecture après
  fermeture/réouverture. Protection des zones utilisées dans une instance;
  verrouillage inter-onglets pour une vraie navigation encore à intégrer.
- Fusion uniquement sur identités exactes et métadonnées compatibles dans
  un même millésime ; refus des contradictions, restrictions entre paquets,
  contrôle de la couverture du segment entier par l'union des emprises,
  aucune jonction par proximité. Un halo non couvert n'autorise pas un trajet.
- Profil D47 transposé en JavaScript et comparé à la référence Python R19D
  sur cas fictifs ; revêtement incertain exclu, béton admis, exception de piste
  cyclable déclarée à revêtement meuble connu. Aucun paquet ne peut
  s'auto-attester officiellement : la reconnaissance indépendante des pistes
  incertaines n'est pas encore intégrée. Aucun repli ancien profil.
- Parcours de graphe aux fins de contrôle de connexité uniquement. Aucun
  guidage, aucune garantie de complétude, d'état réel, de fraîcheur, de
  restrictions de virage pleinement interprétées ou de couverture nationale.

## Tests
```sh
node --test banc-r19e-cartes-multizones/tests.mjs
CYCLOCOACH_PLAYWRIGHT=/chemin/installation/playwright node banc-r19e-cartes-multizones/browser-ci.mjs
```
Le second contrôle exécute la page de test dans un Chromium isolé avec une
base IndexedDB de test nommée aléatoirement, détruite en fin d'essai.
L'import/export national PBF et le découpage réel, la provenance des preuves
officielles, les fonds cartographiques, altitudes, manœuvres, préparation
locale Android réellement hors connexion et intégration GPS/routage restent
à réaliser et à réceptionner. Ne pas exposer la carte de production ni les
données personnelles à ce banc public.
