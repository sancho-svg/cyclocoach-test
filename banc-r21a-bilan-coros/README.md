# R21A — Bilan énergétique local

Ce lecteur expérimental traite des FIT de vélo dans un worker. Une fois la page prête, la lecture est possible hors connexion tant que la page reste ouverte. Une interruption arrête le worker. Relancer le lecteur peut demander une connexion. Aucun accès au compte, aucune persistance, aucune prescription. Choisir les fichiers à l’arrêt. La sélection est limitée à 20 fichiers, 8 Mio par fichier et 32 Mio par lot. Les autres formats et les activités multiples sont refusés.

La durée retenue est celle du chronomètre de séance. Le taux de groupe divise la somme des kcal par les heures actives sur les mêmes séances valides. Une séance ayant des calories mais sans durée exploitable ne contribue qu’au total. Les groupes route, intérieur et virtuel restent distincts. Aucune conclusion de forme ou de rendement ne peut être tirée de ces chiffres seuls.

Le contrôle de structure et du CRC réutilise le lecteur du projet. Deux copies identiques ou ne différant que par les dates techniques de création et de description du matériel et le CRC associé peuvent être réunies. Les formats à temps compressés demandent une identité binaire stricte. Les enregistrements différents qui se chevauchent restent en attente et sont exclus des calculs. Cette politique conservatrice ne résout pas tous les décalages de montre ou réencodages.

Les fonctions de rapprochement avec un résumé déjà identifié et de comparaison historique sont expérimentales. Le contexte comparable doit être vérifié en amont. L’écran ne charge que les FIT. Les empreintes restent en mémoire, le stockage des originaux et la synchronisation du compte sont hors de ce banc.

## Vérifications

- node --test tests.mjs
- node browser-ci.mjs avec Playwright et Chromium installés
- node audit.mjs fichier.fit autre.fit pour obtenir seulement des agrégats locaux, au maximum 300 fichiers
