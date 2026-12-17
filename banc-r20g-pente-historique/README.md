# R20G — Pente historique en observation locale

Ce banc compare une activité de référence à au moins deux enregistrements terminés avant son départ. Il ne modifie aucun trajet, n'autorise aucune route et n'émet aucune prescription. Aucun réseau ni fichier de sortie personnelle dans le dépôt. Le rapport du programme en ligne de commande ne contient que des agrégats.

## Méthode

- Les enregistrements antérieurs fournissent les fenêtres d'altitude centrées sur 40 et 100 m. Au moment du rejeu, la recherche ne lit sur la sortie courante que la date, la position, la distance cumulée et, si elle existe, la précision horizontale. Elle utilise les 50 m déjà parcourus. Le calcul du comparateur lit séparément les hauteurs de cette sortie une fois les estimations terminées.
- La méthode utilise des secondes sur la même échelle de temps pour toutes les entrées, des mètres et une projection Lambert-93 pour la métropole. Le mode de rejeu FIT autorise explicitement une précision horizontale inconnue. Le mode d'observation ordinaire exige une valeur fournie de 0 à 8 m, zéro exclu. Aucune conversion automatique entre l'horloge FIT et celle du téléphone.
- Le centre doit être à 6 m au plus et les repères arrière à 8 m au plus. Deux passages doivent être cohérents sur au moins trois positions. Les passages ambigus et les divergences des anciens parcours en aval sont écartés. Le trajet réellement suivi peut toutefois changer ensuite. L'algorithme ne peut exclure toutes les routes parallèles ou superposées.
- Choix exploratoires de dispersion entre passages de 1,5 point sur 40 m et 1 point sur 100 m, avec accord des classes G9 pour les deux fenêtres. La médiane donne un candidat. Les calculs refusent les données périmées, la marche arrière temporelle et les pertes de continuité. Pour rafraîchir l'état sans nouvelle mesure, appeler read avec le temps courant. Les activités doivent être ordonnées et ne pas se recouvrir dans le temps. Aucune indépendance des capteurs n'est présumée.
- Le module evidence compare des diagnostics synchronisés de même époque. Il distingue accord, désaccord, présence d'une seule source et absence. Une estimation G9 sur environ 200 m reste séparée. Aucun de ces états ne commande l'affichage du compteur, la cadence, le guidage ou la voix.
- Les fenêtres successives se recouvrent. Le rapport inclut un sous-échantillon espacé d'au moins 100 mètres de distance parcourue. Les écarts mesurent la répétabilité par rapport au FIT courant. Le compteur peut présenter des erreurs corrélées entre sorties. Aucune exactitude terrain ni performance Android garantie.

## Exécution locale avec Node.js 22 ou ultérieur

    node --test banc-r20g-pente-historique/tests.mjs
    node banc-r20g-pente-historique/audit.mjs jour.fit precedent1.fit precedent2.fit

Le CLI accepte jusqu'à 11 historiques, 8 Mio par FIT et 32 Mio cumulés. Les tests emploient des tracés fictifs. L'évaluation du téléphone exige sa propre trace géographique, séparée du diagnostic anonymisé. Les tests intégrés à ce module ne changent aucune version antérieure.
