# Navigation GPS — orientation obligatoire (16 décembre 2026)

- En navigation portrait, verrouiller l'orientation physique portrait-primary. Aucun virage, demi-tour ou changement de cap ne doit faire pivoter le cadre, la cadence, les chiffres ou les commandes.
- Carte cap en haut : faire pivoter uniquement le contenu cartographique, maintenir la flèche vers le haut si cap fiable. Ne pas déduire le cap de la seule orientation physique du téléphone. À l'arrêt ou cap incertain, conserver le dernier cap fiable, sans inventer de direction.
- Conserver le mode paysage choisi explicitement si requis par les précédents réglages; jamais de basculement automatique pendant le trajet. Si l'utilisateur choisit portrait, rester en portrait.
- Utiliser le manifeste PWA et ScreenOrientation.lock en contexte pris en charge; en cas de refus, signaler le verrouillage indisponible et proposer le verrouillage système avant le départ. Ne pas prétendre avoir verrouillé si l'API échoue.
- Tests obligatoires : gauche/droite, demi-tour, cap 359°/0°, arrêt, reprise, perte GPS, rotations physiques du téléphone, entrée/sortie plein écran Android et contrôle hors connexion sur le téléphone. Carte et cadence lisibles, aucune manipulation en roulant.
- Exigence documentée; implémentation et validation terrain à venir. Voir MDN ScreenOrientation.lock et manifest orientation.

## Précision utilisateur — direction réelle de la flèche

- La flèche représente le cap réel du déplacement GPS, y compris lorsque le cycliste quitte volontairement le tracé ou fait demi-tour. Le cap prévu du parcours, la direction vers la prochaine instruction et la rotation physique du téléphone ne remplacent jamais le cap réel.
- En cap en haut, la carte tourne à l'opposé du cap et la flèche reste orientée vers le haut relativement à l'écran. En l'absence de cap initial fiable, afficher une position neutre; en cas d'arrêt ou de perte GPS, figer le dernier cap et signaler qu'il n'est plus actuel.
- R12W : adaptateur expérimental de cap GPS avec contrôle de fraîcheur, précision et vitesse. Pas encore raccordé au GPS de navigation. Un cap absent ne doit pas être inventé; une estimation à partir de déplacements pourra être validée séparément.
- R12V : le retour téléphone du 16 décembre valide la simulation visuelle mais pas le verrouillage logiciel (not-requested). Refaire la validation physique avec état de l'API explicite et suivi de sortie plein écran.

## Critère utilisateur définitif — cap en haut en permanence

- L'orientation cartographique est distincte du verrouillage physique portrait. Pendant la navigation, le haut de l'écran correspond au sens réel de déplacement, jamais au nord par défaut ni au cap prévu du parcours. La flèche reste vers le haut et les routes/repères tournent ensemble autour de la position réelle. Les changements de direction et demi-tours (y compris hors parcours) ne doivent jamais laisser le déplacement affiché vers le bas ou sur le côté lorsque le cap fiable est connu.
- R12X : le verrouillage portrait a été accepté par l'API sur le téléphone, confirmé physiquement par l'utilisateur, et 34/34 tests et 8/8 ressources vérifiées. GPS en mouvement non validé (0 cap accepté sur 14 mesures).
- R12Z : prototype de transformation des vecteurs locaux est/nord vers l'écran, position du cycliste stable, avant vers le haut pour tous caps. Ancrage visuel expérimental à 65 % de la hauteur pour dégager la route devant; à ajuster lors de l'intégration. Pas encore intégré au moteur cartographique réel. Lorsque le cap est inconnu, ne pas afficher une orientation actuelle fictive.

## Zoom pendant la navigation — exigence utilisateur

- Zoom/dézoom manuel par pincement et boutons +/−, sans rotation ni retour au nord. Ancrage GPS stable, niveau conservé pendant virages et demi-tours. Flèche et cadence ne changent pas de taille. Fonctionnement local et en ligne, commandes à utiliser à l'arrêt. Pas de zoom automatique qui annule le choix manuel. R13C prototype, validation tactile et intégration au fond routier à venir.
