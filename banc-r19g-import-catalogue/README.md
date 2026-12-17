# R19G — Import local atomique d'un lot cartographique R19F

Banc indépendant du moteur de guidage. Il n'active ni la navigation ni la
planification et ne contient aucune carte réelle. Les fixtures sont fictives.

- Lecture ZIP locale bornée (32 Mio par défaut, au maximum 64 paquets), CRC et
  SHA-256, manifeste et contenu en accord, compatibilité du profil D47.
- Vérification intégrale et reconstruction du graphe candidat avant écriture.
- IndexedDB : transaction unique pour les index et tous les paquets du lot ;
  annulation ou échec d'une écriture conserve le lot précédent.
- Remplacement explicite conditionné par les empreintes antérieures ; réimport
  identique vérifié et restauré atomiquement ; quotas cumulés et de lecture.
- Web Locks requis : verrous partagés pour la lecture et exclusifs pour les
  modifications, limités aux zones concernées et communs aux onglets.
  Sans Web Locks l'ouverture est refusée, et un conflit est signalé sans attente.
- Les données relues sont revalidées avant fusion. L'intégrité interne ne prouve
  ni l'authenticité documentaire de la source, ni l'exhaustivité cartographique.
  Les altitudes absentes et l'éligibilité des pistes cyclables ne sont pas inventées.
- Le stockage est borné : ni téléchargement national d'un seul bloc, ni
  promesse de couverture ou de persistance absolue après effacement du navigateur.

Contrôles :
```sh
node --test banc-r19g-import-catalogue/tests.mjs
CYCLOCOACH_PLAYWRIGHT=/chemin/installation/playwright node banc-r19g-import-catalogue/browser-ci.mjs
```
Le second contrôle exécute les scénarios IndexedDB dans Chromium et vérifie
également le verrou entre deux vrais onglets et sa libération après fermeture.
Aucun fichier privé n'est nécessaire aux tests publics.
