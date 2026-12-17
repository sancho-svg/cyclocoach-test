# R20F — Comparaison locale de profils routiers par zones

Expérience hors ligne. Entrées préparées sur l'ordinateur pour comparer un FIT historique à des axes routiers IGN rigoureusement filtrés. Aucun accès réseau, envoi GPS, conseil de cadence ou guidage. La sortie standard du CLI donne uniquement des agrégats sur le parcours et le périmètre public des cartes.

## Utilisation

Node.js 22 ou ultérieur. Exécuter depuis la racine du dépôt.

    node --test banc-r20f-zones-ign/tests.mjs
    node banc-r20f-zones-ign/audit.mjs dossier-pages dossier-paquets sortie.fit

Le dossier de pages contient hashes.json, tableau ordonné de paires {url, sha256} des pages WFS UTF-8 et les fichiers page-N.json, où N est le STARTINDEX. Les URL de la Géoplateforme sont vérifiées sans être appelées. Le dossier des cartes contient les paquets .ccmap.json R19F. Seuls les paquets relus et acceptés par R19E sont utilisés via R20E. Les tests publics emploient des fixtures synthétiques. Ne jamais déposer une trace ou un diagnostic personnel dans ce dépôt.

## Contrôles et limites

- WFS 2.0, BDTOPO_V3:troncon_de_route, EPSG:2154, tri croissant par cleabs, même emprise, sources paginées, liens précédent et suivant contrôlés, nombre total stable, aucun doublon. Le lot complet est requis. Plafond de 64 pages, 50 000 objets, 96 Mio cumulés et une heure entre réponses. L'empreinte contrôle l'intégrité. L'heure de réponse ne garantit aucun millésime ni instantané atomique. Un manifeste externe fiable reste nécessaire.
- Découpage en quatre zones par défaut, marge intérieure de travail prolongée de 500 m lorsque la source le permet. Les vues compactes dérivées localement utilisent une URL virtuelle pour le contrat de lecture R20E, identifiée comme telle. Les URL d'origine et empreintes des pages sont conservées. Les objets des marges peuvent se répéter. Une position appartient à une seule cellule centrale. La continuité est réinitialisée en cas de changement de cellule.
- L'analyse locale reste limitée à la France métropolitaine et à une zone de 20 km de côté au maximum par lot. Les cartes de la France entière, les référentiels ultramarins, le téléchargement automatique, l'actualisation transactionnelle et les performances Android restent à éprouver.
- Comparaison rétrospective sur les chaînes R20E du graphe D47. Rayons hypothétiques 4, 6 et 8 m. Aucune hypothèse de précision réelle du GPS. Filtre de direction sur deux intervalles, progression sur trois positions, refus des chaînes concurrentes, arrêts, ruptures et lacunes. La vérification des candidats disponibles ne garantit pas la réalité de l'axe emprunté. Fenêtres centrées de 40 et 100 m. Les altitudes FIT servent uniquement à la comparaison, avec interpolation sur distance cumulée de l'enregistrement. Le profil de carte utilise son propre axe de distance. L'absence de couverture ou une faible erreur sur quelques points ne justifie aucune conclusion sur une pente réelle instantanée.
- Les fenêtres peuvent se recouvrir. Ne pas traiter les comparaisons comme des observations indépendantes. Les classes G9 restent expérimentales. L'analyse rétrospective ne commande jamais l'affichage du compteur ou une prescription.
- Références publiques [Géoplateforme WFS](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wfs/), [BD TOPO IGN](https://geoservices.ign.fr/bdtopo), [OpenStreetMap](https://www.openstreetmap.org/copyright).
