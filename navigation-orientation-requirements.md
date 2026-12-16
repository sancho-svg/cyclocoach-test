# Navigation GPS — orientation obligatoire (16 décembre 2026)

- En navigation portrait, verrouiller l'orientation physique portrait-primary. Aucun virage, demi-tour ou changement de cap ne doit faire pivoter le cadre, la cadence, les chiffres ou les commandes.
- Carte cap en haut : faire pivoter uniquement le contenu cartographique, maintenir la flèche vers le haut si cap fiable. Ne pas déduire le cap de la seule orientation physique du téléphone. À l'arrêt ou cap incertain, conserver le dernier cap fiable, sans inventer de direction.
- Conserver le mode paysage choisi explicitement si requis par les précédents réglages; jamais de basculement automatique pendant le trajet. Si l'utilisateur choisit portrait, rester en portrait.
- Utiliser le manifeste PWA et ScreenOrientation.lock en contexte pris en charge; en cas de refus, signaler le verrouillage indisponible et proposer le verrouillage système avant le départ. Ne pas prétendre avoir verrouillé si l'API échoue.
- Tests obligatoires : gauche/droite, demi-tour, cap 359°/0°, arrêt, reprise, perte GPS, rotations physiques du téléphone, entrée/sortie plein écran Android et contrôle hors connexion sur le téléphone. Carte et cadence lisibles, aucune manipulation en roulant.
- Exigence documentée; implémentation et validation terrain à venir. Voir MDN ScreenOrientation.lock et manifest orientation.
