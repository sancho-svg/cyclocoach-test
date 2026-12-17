# G9 — Sortie terrain guidée, observation indépendante

Extension isolée de G4. Un seul appareil GPS et deux capteurs BLE, un seul
écran de consignes, aucun changement de l'application en roulant. Sortie
habituelle, itinéraire connu et indépendant du banc ; pas de carte routière,
calcul d'itinéraire, annonces vocales ni prescription. Le Dura conserve son
FIT. Les objectifs de cadence affichés sont des témoins fictifs à ne pas suivre.

Ordre pré-départ : préparation cache (15 ressources), autorisation explicite
incluant la trace GPS privée locale, mode avion / Wi-Fi coupé, BLE et GPS,
Dura éteint. Démarrage à l'arrêt ; la trace se prépare sur observations
stationnaires récentes et ne démarre plus tard si la fenêtre initiale expire.
Rouler normalement puis lors d'un arrêt sûr allumer/démarrer le Dura si
nécessaire. Les deux arrêts expérimentaux de 30 puis 75 secondes restent
facultatifs ; la fenêtre de proposition expire après 5 minutes, sans
qualifier un arrêt non observé. En cas d'incertitude, décompte suspendu.
Le reste de la sortie est libre, limite technique 180 minutes, pas d'objectif
de durée. Les capteurs, pente, cap, hydratation visuelle et roue libre possible
restent des mesures/observations, pas des preuves physiques.

La trace R18X locale et les lignes G4 sont écrites dans deux magasins privés
de la même transaction IndexedDB ; le diagnostic exporte exclusivement les
mesures sans coordonnées ni identifiants et un résumé de la trace. Aucune
communication de trace. Sauvegarde périodique 30 s, récupération après
réouverture, aucune référence fantôme homologuée. La comparaison ultérieure
du FIT Dura à la trace privée devra être effectuée localement après la sortie ;
ne pas effacer l'application/cache/stockage du navigateur entre-temps. En cas
d'impossibilité, conserver le FIT et le diagnostic partiel. Pas de modification
des archives ou du Dura, pas de test de routes R19 ni de connexion COROS directe.

Contrôles unitaires G9 et navigateur avec données entièrement fictives.
La sortie réelle et les correspondances FIT restent à recevoir.

G9 : nouveau cache et base séparés, diagnostic explicite même lorsque le bouton Démarrer est disponible mais la condition de départ manque. La récupération antérieure est volontaire et ne bloque plus un nouveau test. Les critères de départ restent inchangés.

G9 : stockage et cache indépendants de G6. Après clôture du test et demande d’export, un bouton permet une nouvelle préparation sans effacer le diagnostic précédent. La demande de téléchargement n’est pas une preuve de conservation du fichier hors du navigateur.

G9 : les bips courts de test sont distincts des annonces vocales finales. Une transition prime sur un repère hydratation simultané ; aucun rappel reporté ou joué après clôture. Un résultat « scheduled » indique une programmation audio, pas une preuve d’audibilité. Les motifs de pente/cible absentes sont exportés avec des compteurs ; les seuils expérimentaux sont inchangés. Aucun diagnostic causal de la sortie G7 n’est affirmé.

G9 — indication de pente sans précision verticale déclarée : deux fenêtres arrière de 100 et 200 m sur déplacement qualifié et continu, différence au plus 1,5 point de pente. Abandon si rupture, altitude inconnue, précision verticale annoncée mais insuffisante, fenêtre trop courte, incohérence. Valeur arrondie affichée avec « ≈ », « moyenne récente » et distance. Aucune borne d’erreur inventée, aucune pente instantanée ni cible fictive de cadence déduite, aucun mode Ascension ni signal de correction. La pente qualifiée historique suit toujours ses critères inchangés. Le choix de fenêtre est expérimental, à éprouver sur d’autres sorties et références; la solution finale doit utiliser une source altimétrique indépendante qualifiée et appariement routier. Aucun fichier de sortie personnelle inclus ni publié.
