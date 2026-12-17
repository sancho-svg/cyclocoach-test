# R20H — Transitions de pente, observation expérimentale

La page index.html lance une démonstration accélérée à l'arrêt, sans GPS réel ni envoi de données. Le bouton unique démarre, met en pause, reprend ou rejoue la séquence. La ligne ocre représente la pente fictive, la ligne verte l'estimation calculée à partir des mesures déjà observées. Le champ de cadence reste vide. La page chargée fonctionne sans connexion, le démarrage hors connexion depuis un cache persistant n'est pas implémenté ici.

Le moteur reçoit le temps en millisecondes, la distance cumulée en mètres, l'altitude en mètres et un indicateur préalable de mouvement et de qualité horizontale. Il étudie spécifiquement le cas de la précision verticale absente. Il exige une fenêtre passée de 100 m, estime la pente médiane de cinq cordes de 80 m et combine ensuite ce résultat (55 %) avec la pente sur les 200 derniers mètres (45 %) dès que ces données sont disponibles. La mesure est une estimation arrière expérimentale, sans garantie de pente instantanée. Une indication de variation compare deux fenêtres successives de 60 m, avec deux observations cohérentes d'un écart d'au moins 1,5 point. Un faible écart peut conserver le dernier chiffre si une mesure récente le confirme, sur moins de trois secondes. Les arrêts, ruptures, lectures trop anciennes, inversions contradictoires détectées ou incohérences suppriment la valeur. Certains écarts et signes erronés restent possibles.

Ne pas activer ce banc pour une sortie. Les données expérimentales n'autorisent ni cadence cible, ni voix, ni navigation. L'ancien G9 et le compteur R20C demeurent indépendants. Les seuils sont exploratoires. Les écarts de l'évaluation comparent des fenêtres arrière à un comparateur FIT centré de 40 m calculé après le rejeu, qui peut lui-même comporter des erreurs. Pour les relectures FIT seules, les deux fenêtres partagent le même capteur. Le rapprochement du diagnostic utilise l'échantillon FIT le plus proche à 750 ms maximum, uniquement pour l'évaluation. Aucun FIT ou diagnostic n'est inclus dans le dépôt.

## Contrôles locaux

    node --test banc-r20h-transitions/tests.mjs
    node banc-r20h-transitions/audit.mjs sortie.fit
    node banc-r20h-transitions/audit.mjs sortie.fit diagnostic.json
    node banc-r20h-transitions/browser-ci.mjs

Node.js 22 ou plus récent et Playwright Chromium pour le dernier contrôle. Le CLI accepte un FIT de 8 Mio maximum et un diagnostic de 32 Mio maximum. Les scénarios synthétiques mesurent les temps de réaction et de stabilisation sans anticipation. L'indice de stabilisation est le premier de trois points à 0,5 point ou moins de la nouvelle pente. Les nombres de changements de classe aller-retour comptent uniquement les séquences A–B–A de trois observations. Les séries adjacentes se recouvrent, et les instants sans estimation sont comptabilisés séparément.
