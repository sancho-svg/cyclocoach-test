# Continuité des exigences CycloCoach AI — 16 décembre 2026

Référentiel de travail privé retrouvé dans la bibliothèque de l'utilisateur : CycloCoach-AI-CAHIER-DES-CHARGES-V3.2-2026-12-15.md (142 références, selon sa section 2), à lire avec les décisions postérieures du 16 décembre et les dispositions historiques non contredites. Additif de référence pour les icônes : CycloCoach-AI-additif-cahier-des-charges-2026-12-07-v19.md, P22 et P22.1. Ces fichiers privés ne sont pas publiés dans ce dépôt. Ce registre est un pointeur de continuité, pas une copie exhaustive du cahier ni une validation.

## Règles de reprise

1. Avant tout nouveau module, relire les exigences applicables du référentiel et les dernières décisions ; une conversation tronquée ou un prototype ne constitue pas un nouveau cahier des charges. La dernière décision utilisateur prime uniquement pour les points effectivement modifiés.
2. Pour chaque exigence, associer identifiant original, version/décision applicable, fichiers d'implémentation, tests et preuves, reste à faire et éventuel blocage. Distinguer documenté, prototype, intégré, validé automatique, validé terrain. Aucune exigence omise parce qu'elle n'apparaît pas dans un prototype.
3. Avant livraison, revue de toutes les 153 références V3.6 et décisions postérieures, et validation dans l'application intégrée. Une exigence sans preuve reste ouverte. Ne pas annoncer une couverture exhaustive avant cette revue.
4. Ne pas republier les données personnelles ou les documents privés pour faciliter une reprise. Ne pas modifier les anciennes versions ni les validations historiques sans preuve.

## Rappels navigation vérifiés le 16 décembre

- BT-01/02/03 et P22/P22.1 : icônes capteurs permanentes indépendantes, reconnexion manuelle ciblée à l'arrêt et automatique bornée, mesures valides, coexistence compteur. Critères détaillés dans navigation-orientation-requirements.md ; intégration encore ouverte.
- MAP-01/02 : fond clair, chiffres gras, seule cadence cible comme donnée sportive permanente, flèche visible, cap en haut, zoom sans changement de cap, plein écran/recentrage, mode Ascension, villages et autres couches prévues. R12X verrouillage portrait confirmé, R12Y terrain en attente, R13D fond indicatif expérimental ; aucun guidage intégré déclaré validé.
- NAV-01/02/03, ROUTE-02, ENER-01, VOX-01/02 : conserver les critères du référentiel et les vérifier lors des intégrations. Ne pas déduire leur validation des seuls bancs cartographiques.

## Point d'arrêt

Essai terrain R12Y déjà prévu. Aucun essai capteurs supplémentaire demandé par cette mise à jour documentaire. La matrice complète de réception reste à établir/reconcilier avec les preuves de chaque module.

## Référentiel actuel V3.5 (16 décembre)

Le cahier privé V3.5 (152 références, décisions D01–D40) remplace V3.2/V3.3/V3.4 comme référence. Le maître privé V0.18 compact nécessite V0.17 ; jalon R13Q, audit R13V complet réussi (49754933196). Intégrer V3.5 et preuves suivantes au prochain jalon cohérent, ne pas publier les documents privés. GUIDE-01–06 : séance guidée mensuelle décidée par le coach, remplace une séance. FTP-01/02 : réévaluation guidée environ six mois, sans obligation de puissance ni rattrapage. FCZ-01/02 : évolution étayée des références et fiche des zones COROS, jamais réglage externe automatique. R14A prototype d'échéances uniquement : créneaux R11Q, 23 tests fictifs ; prescription, forme/récupération, persistance transactionnelle, interface et analyse restent ouvertes. Les dix exigences nouvelles ne sont pas déclarées livrées.

## Référentiel actuel V3.6 (16 décembre)

Le cahier privé V3.6 (153 références, D01–D41) remplace V3.5. STRAT-22 / D41 : disponibilités comme possibilités, jours de repos décidés selon charge réelle et prévue, récupération et incertitude. Distinguer repos complet, récupération active, indisponibilité, créneau non retenu et réalisation effective. Réexaminer après nouvelle activité, y compris aux frontières calendaires ; aucune compensation ni surcharge imposée par les échéances. R11Q impose actuellement un espacement expérimental fixe de deux dates civiles : évoluer vers une planification adaptative avant réception, sans relâcher les protections prématurément. Exigence documentée, pas implémentée. Intégrer V3.6 au prochain dossier maître cohérent ; document et données privés non publiés.
