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
