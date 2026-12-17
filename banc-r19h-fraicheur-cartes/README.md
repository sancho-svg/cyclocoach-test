# R19H — Détection de disponibilité des mises à jour cartographiques

Banc indépendant, **aucune carte réelle téléchargée** et aucun guidage autorisé.
Il lit le catalogue local R19G et un index versionné de publication, distinct
du catalogue d'un lot R19F. L'index n'est pas le site Geofabrik : un producteur
de paquets CycloCoach devra le publier régulièrement avec une source qualifiée.
Les fixtures montrent une source plus récente que le dernier lot publié.

- Index routier D47 strict, emprises et groupes atomiques (64 zones par groupe),
  versions de source et publication, budget de lot, empreintes et tailles.
- GET borné à 1 Mio, HTTPS (HTTP uniquement loopback de test), URL fixe
  configurée, sans cookies, referrer, redirection, paramètres ni identifiant.
  Pas de téléchargement de cartes au stade de la notification.
- Vérification au plus une fois par 24 h par défaut après accord réseau ;
  vérification manuelle distincte. Un échec conserve le dernier résultat mais
  ne permet pas de déclarer les cartes à jour. Pas de notification PWA fermée.
- État IndexedDB isolé et verrou inter-onglets pour une seule lecture réseau.
- Classification selon les métadonnées des cartes installées : une source
  nouvelle sans lot prêt, une publication prête mais en retard sur sa source,
  une carte actuelle selon l'index récent, une carte absente, une emprise
  incompatible ou une carte locale plus récente. Aucun statut frais hors ligne.
- Une mise à jour concerne le groupe complet ; les zones absentes supplémentaires
  sont explicitées. Une incompatibilité ou une version locale plus récente dans
  le groupe bloque l'offre. Le téléchargement et la comparaison du contenu
  complet à l'index avant import transactionnel R19G restent à réaliser.
- Contrôles sur métadonnées internes, pas de preuve d'authenticité documentaire,
  d'exhaustivité, de couverture nationale, de revêtement réel ni de persistance
  absolue. Gérer plus tard altitude, fond cartographique, preuves officielles,
  révisions de ces ressources et compatibilité entre groupes distincts.

L'index de test ne pointe vers aucun paquet réel et n'est jamais publié comme
catalogue de production. Les dates et cartes des tests sont fictives.

```sh
node --test banc-r19h-fraicheur-cartes/tests.mjs
CYCLOCOACH_PLAYWRIGHT=/chemin/installation/playwright node banc-r19h-fraicheur-cartes/browser-ci.mjs
```
