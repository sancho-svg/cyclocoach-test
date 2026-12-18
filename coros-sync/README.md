# R21C · Compatibilité de la PWA avec COROS

Contrôle isolé de SYNC-01, en lecture publique, sans connexion à un compte. Le workflow dédié distingue la lecture serveur des métadonnées publiques, une demande OPTIONS de politique navigateur sur le point d’entrée officiel et la lecture réelle des métadonnées dans Chromium depuis une page existante du projet. Les documents utilisés suivent la découverte OAuth de MCP. Le contrôle est volontairement limité à l’origine du service mondial et aux adresses publiques fixes. Aucun appel de données, aucun enregistrement de client et aucune tentative d’ouverture de session.

Le succès du workflow signale l’exécution des contrôles. Lire séparément les résultats DOC, MCP-PREFLIGHT et CHROME-RESULT. Une lecture indisponible ne prouve pas sa cause. Des déclarations complètes n’attestent ni l’autorisation effective, ni le transfert FIT. Une autre autorité ou une autre forme d’enregistrement doit être examinée avant toute poursuite. Les tests ne modifient aucun ancien banc.

## Test sur le téléphone R21C

Le bouton unique déclenche trois lectures publiques et permet d’interrompre. Le résultat peut être copié sans capture ni identifiant. La région correspond au nom de la passerelle déclarée depuis le réseau, sans présumer du lieu de stockage du compte. Les trois statuts correspondent à la ressource MCP, la racine et le serveur OAuth. X signifie que la réponse est illisible. Les sept indicateurs binaires désignent dans l’ordre la cohérence ressource/émetteur, S256, client public, code, autorisation, jeton et enregistrement sur la même origine. Un 0 demande une vérification, sans conclure que COROS est incompatible. La dernière étape de connexion reste désactivée même si tous les indicateurs valent 1.

## R21D — Préparation européenne

La page preparer.html vérifie l’origine et les métadonnées européennes, puis demande un identifiant public avec un seul appui explicite. Le POST officiel d’enregistrement déclare uniquement le type public, un retour fixe pour l’application, le flux code et la portée générale mcp.tools. Ne pas confondre cet enregistrement technique avec l’autorisation d’accéder au compte. Aucun accès hors ligne, aucune demande de jeton, aucune connexion à un compte et aucune donnée sportive. L’adresse retour.html reste inactive. Le stockage est limité à la référence publique et, pendant une demande ou en cas de réponse ambiguë, à un horodatage anti-doublon. Ne pas relancer après une réponse incertaine sans vérification.

Pour la suite, la portée générale mcp.tools ne démontre pas une restriction de lecture chez le fournisseur. Le client devra limiter lui-même les opérations de lecture et informer clairement le cycliste avant toute autorisation. Aucune permission de modification de séance ne peut être présumée. Les tests de navigateur interceptent les inscriptions sur des réponses fictives. Les seuls appels réels de la validation automatique sont les vérifications publiques GET et OPTIONS.

## R21D2 — Reprise contrôlée après REPONSE

R21D donnait REPONSE après un HTTP 200 ou 201, du JSON lisible et un identifiant ou des métadonnées non conformes à ses contrôles. Le premier contenu a été perdu. La cause exacte est indéterminée. La date de départ locale ne permet pas de retrouver une inscription ni de distinguer cette réponse d’une interruption. La page reprise.html s’adresse uniquement à la personne ayant effectivement observé REPONSE. Une inscription précédente peut subsister. Aucune relance à l’ouverture. Une demande de remplacement est possible sur autorisation explicite dans le même profil Chrome, avec verrou et repère persistant avant tout nouvel envoi.

Le diagnostic contient le statut, le code HTTP et sept indicateurs dans l’ordre suivant. Présence d’un identifiant exploitable, absence de secret client, méthode publique, adresse de retour, permission, type de flux, type de réponse. 1 signifie conforme, 0 écart, et un tiret indique un champ absent. Les identifiants candidats non confirmés sont isolés du chemin de connexion. En l’absence d’identifiant, en cas de secret ou de réponse ambigüe, le diagnostic interdit toute validation automatique. Aucun compte n’est connecté, aucun jeton n’est demandé. La copie du diagnostic ne contient ni identifiant ni réponse brute.

## R21E — Essai fermé

La page controle.html est désormais statique, sans bouton ni script. L’ancien module de démarrage est désactivé dans le navigateur. Les essais locaux utilisent uniquement le transport fictif fourni. La page de retour conserve le nettoyage des paramètres pour les retours déjà en cours. Aucun changement de permission côté fournisseur ne découle de la fermeture du test.

### Historique du contrôle de refus, sans jeton

La page controle.html accepte uniquement la configuration observée avec R21D2, statut ECART, HTTP 201 et sept indicateurs 111100-. L’identifiant candidat n’est jamais promu au statut validé. Deux champs différents et un champ absent dans la réponse d’inscription empêchent de déduire les droits réels. Le test ouvre le site officiel européen sur action volontaire pour observer l’écran d’autorisation puis refuser. Si un mot de passe est demandé, revenir en arrière. Ne partager que la ligne R21E.

Flux demandé code avec PKCE S256, retour par fragment demandé pour éviter la transmission des paramètres au serveur statique, portée mcp.tools uniquement. Le support du mode fragment par COROS reste à vérifier. Le vérificateur de PKCE est abandonné dès la génération du défi. Seuls une empreinte de l’état et l’instant de début restent en session pour dix minutes maximum de validité. Le retour consomme cet état, efface les paramètres visibles et ne transmet aucune requête de jeton. L’éventuelle réponse positive est ignorée. Si une permission a été accordée par inadvertance, examiner les autorisations du compte COROS. Un retour access_denied peut provenir du service ou du cycliste. Il ne valide ni une connexion, ni l’accès aux FIT, ni le détail des permissions. Le test dans Chromium emploie des réponses fictives et ne demande jamais un accès personnel.

## R21F — Catalogue temporaire, accès volontaire

Point d’entrée temporaire.html. Consulter uniquement le catalogue technique et demander la révocation immédiate des jetons de ce test. L’identifiant candidat doit correspondre au constat R21D2. Aucun nouvel enregistrement ni promotion automatique de cet identifiant. Le navigateur vérifie la configuration UE et le mécanisme de révocation publique avant de partir vers COROS. L’accord explicite sur cette page précède la redirection, même si COROS réutilise un consentement antérieur.

La seule portée demandée est mcp.tools. Cette portée générique peut permettre des écritures chez le fournisseur. Les messages autorisés par ce banc sont limités à l’initialisation, sa notification et tools/list, au plus cinq pages. Aucune invocation de fonction du compte. Aucun accès hors ligne demandé. Un périmètre explicitement élargi ou un jeton de renouvellement inattendu empêche la consultation. Un jeton sans portée dans la réponse OAuth est interprété selon la portée demandée conformément à RFC 6749 §5.1. Seule la réponse par fragment est exploitable pour R21F. La preuve temporaire de l’onglet est consommée avant échange et expire logiquement après dix minutes. Le retour R21E antérieur reste inapte à déclencher cet échange.

Le résultat CATALOGUE donne dans l’ordre les fonctions de liste des sorties, de résumé, de téléchargement FIT et de consultation EvoLab annoncées par le serveur. Il ne valide ni le contenu des sorties, ni le transfert FIT, ni le droit effectif d’utiliser chaque fonction. REVOCATION-200 indique la réponse HTTP du fournisseur à la demande de révocation. Elle ne confirme pas la suppression du consentement du compte. Une interruption, un problème réseau ou un rejet peuvent empêcher la révocation. Ne pas renouveler un essai ambigu avant contrôle. Les jetons restent en mémoire, aucun n’est confié au stockage persistant ni à la ligne copiée.

Tests de navigateur intégralement simulés pour R21F, sans passation vers COROS. Les contrôles publics séparés R21C/D lisent les documents publics et utilisent OPTIONS. Avant usage durable, réexaminer l’isolation de l’origine Web, la révocation et les droits réellement accordés.

## R21F2 — Retour local standard

Le code FORMAT-RETOUR de R21F peut correspondre à des paramètres de requête, à un fragment absent ou à une taille excessive. Aucune valeur de ce retour n’a été conservée pour analyse. Le point d’entrée relance.html démarre une nouvelle tentative uniquement sur accord. La page réutilise la même inscription et le même chemin de retour. Elle prépare un service worker limité à la page de retour. Si cette préparation échoue, elle ne démarre pas la demande.

R21F2 laisse le fournisseur utiliser son mode de réponse par défaut. Le worker demande au serveur la page de retour sans paramètres, sans référent et sans cache. La requête de navigation initiale n’est jamais retransmise par le worker. Le navigateur doit toutefois prendre en charge et maintenir ce contrôle. Si ce dernier manque à l’arrivée, la page refuse tout échange à partir des paramètres de requête. Dans ce cas, le serveur a pu recevoir ces paramètres. Un retour mixte, absent, trop long, expiré ou sans état valide est écarté. Le chemin par fragment demeure accepté. Les diagnostics Q et F désignent respectivement la requête et le fragment. Seul un retour avec état valide dans le même onglet et la durée prévue permet un échange protégé par PKCE. L’ancien R21F conserve ses règles.

Les scénarios de relance-browser.mjs utilisent un serveur local de test et un fournisseur simulé. Le serveur vérifie l’absence des données fictives dans les URL et les référents reçus. Le catalogue ne sert à exécuter aucune fonction. La révocation reste une demande distincte qui peut échouer.

## R21G — Vérifier une sortie de route par date

Point d’entrée sortie.html, connexion temporaire séparée de la consultation du catalogue. R21F2 ne donne aucun droit de lire une sortie. La date Europe/Paris et l’action volontaire de lecture sont liées à la tentative R21G. Aucune valeur personnelle n’est intégrée au site.

Après autorisation, pour le jour sélectionné, le banc limite les opérations à querySportRecords (vélo de route, deux résultats maximum pour détecter les dates ambiguës), queryActivitySummary pour une seule activité terminée puis downloadActivityFitFiles pour cet identifiant et ce sport, limite un. Aucun lien renvoyé n’est suivi. Aucun nouvel essai automatique après erreur. Formats de résumé attendus en anglais dans le protocole, distance en kilomètres, heures de début et fin en secondes. Les réponses non reconnues ou ambiguës interrompent le traitement. Les formats du service peuvent évoluer.

Le lecteur R21A local contrôle l’enveloppe, le CRC, la discipline, la date de départ, la durée et la distance. Tolérances expérimentales pour les arrondis du résumé, 1,5 s et 10 m. Le résultat FIT-VERIFIE indique aussi un accord sur les kcal à l’unité. Il ne prouve pas l’identité de chaque point avec un autre fichier. Consultation en mémoire uniquement, aucune importation en base. Les agrégats sportifs restent à l’écran et sont exclus du texte copié. La révocation est demandée même si le contrôle échoue. Aucune lecture des indicateurs de santé quotidiens ni modification sur le compte.

Les tests du navigateur utilisent exclusivement des données simulées pour les opérations de compte. Les fichiers d’activité réels restent séparés du dépôt.

## R21H — Une séance en intérieur, puis relecture hors connexion

Ouvrir interieur.html dans le profil préparé. Choisir la date locale Europe/Paris. Le consentement est spécifique à ce test du vélo en intérieur (201). Le retour standard utilise la protection de R21F2. Une seule activité terminée, un résumé puis un seul FIT au maximum. Le type intérieur doit aussi être établi par le FIT. Les séances virtuelles, les formats ou distances non reconnus et les rapprochements ambigus ne valident pas cet essai. Les valeurs de charge et les effets reconnus s’affichent séparément, sans prescription.

Le fragment facultatif du lien privé contient un sel aléatoire et un condensat de comparaison tronqué à 128 bits. Ne pas partager le lien personnalisé. Ce fragment est retiré de la barre d’adresse. La référence et la date restent dans l’état temporaire de l’onglet et sont liées à la tentative par son empreinte. Seule la date est nécessaire au service de recherche. Le contrôle réutilise R8C2 pour les douze champs sélectionnés de chaque relevé et vérifie aussi la discipline, le début, les durées, la distance, le nombre de points et les calories. ARCHIVE-OK ne garantit pas une identité binaire. ECART signale une différence ou une mauvaise date, INCOMPLET une preuve insuffisante et SANS-REF l’absence de référence. Aucun rapprochement automatique avec l’historique.

Après accord énergétique et réponse 200 à la révocation, garder la page ouverte et couper le réseau. Un bouton lance l’écriture temporaire du FIT chiffré par AES-GCM dans une base IndexedDB de test distincte, la fermeture et la réouverture, le contrôle du SHA-256 et du CRC et la tentative de réinsertion locale de la même séance. La clé de chiffrement reste en mémoire. La contrainte d’unicité doit bloquer cette seconde insertion. La lecture finale contrôle le nombre d’entrées et l’intégrité du fichier. Le total est calculé une seule fois après regroupement. La base est supprimée en fin de contrôle. Une interruption brutale peut laisser des octets chiffrés sans clé. Le diagnostic ne reprend aucune mesure, aucun identifiant, aucune date ni empreinte.

La mention HORS-LIGNE repose sur le signal réseau du navigateur pendant le contrôle. Le banc ne vérifie pas le redémarrage de l’application après fermeture. La confirmation en deux temps et l’insertion conditionnelle sont expérimentales. Il n’y a ni intégration à la collection R9, ni synchronisation permanente, ni récupération en arrière-plan. Les commandes de test existantes utilisent uniquement des simulations pour le compte, dont la révocation non confirmée.

En intérieur uniquement, si le FIT ne contient aucune distance et que le résumé omet cette donnée ou annonce zéro, FIT-SANS-DISTANCE conserve la durée et les calories concordantes et signale l’absence de distance. Une distance positive annoncée uniquement par le résumé, un doublon de champ ou une valeur illisible empêchent cette qualification. Une valeur manquante ne devient jamais un zéro dans le bilan. La distance n’est pas estimée.

## R21I — Simulation de la continuité d’accès

Le module session.mjs ne reçoit que des états et des dates. Il n’est raccordé à aucune page et ne stocke aucun secret. Les deux tests physiques précédents restent temporaires. Une prochaine connexion durable nécessitera un accord explicite, une origine isolée et un stockage protégé. Le mot de passe reste chez COROS. L’accès aux fonctions de lecture doit être limité par le client et les droits réellement accordés doivent être compris avant activation.

Le modèle distingue la consultation locale, la réutilisation de l’accès, son renouvellement, le refus et la déconnexion. Les exemples de 30 et 180 jours reprennent la FAQ officielle COROS MCP, question 11. Les échéances effectives doivent être prises en compte. Les lectures interrompues ne relancent aucune autorisation. Après un renouvellement incertain, l’ancien accès ne doit pas être rejoué. Les opérations concurrentes, la rotation atomique du stockage, la déconnexion distante et la résistance aux interruptions doivent encore être mises en œuvre et vérifiées en situation réelle. La simulation ne garantit pas la disponibilité du renouvellement pour l’inscription actuelle.

Référence consultée le 17 décembre 2026, [FAQ COROS MCP](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/faq.md).

## R21J — Reprise hors connexion sur données fictives

Page continuite/index.html. À l’arrêt dans Chrome, préparer avec Internet puis couper Wi-Fi et données mobiles au signal. Un seul bouton recharge la page depuis les ressources locales après contrôle des empreintes. L’indicateur de Chrome et le contrôle de la page par son service worker sont vérifiés après rechargement. Les douze ressources statiques restent disponibles dans un cache spécifique. La portée du worker se limite au dossier continuite. Il ne traite aucun retour COROS.

Un état de session fictif est chiffré par AES-GCM avec une clé non exportable dans une base de démonstration IndexedDB. Le test vérifie la relecture après rechargement, l’annulation avant toute opération distante, le blocage après une rotation simulée incertaine, deux demandes concurrentes de renouvellement fictif et la suppression de la base. Les horloges et droits simulés de R21I restent fictifs. Deux onglets réels sont aussi testés dans Chromium. Sur téléphone, deux tâches sont lancées dans la même page. Une interruption peut laisser uniquement des données fictives dans la base dédiée, réinitialisée au prochain essai.

Le contrôle FIT applique les empreintes des fichiers complets et des données après neutralisation des dates techniques, les métadonnées et douze champs des messages sportifs. Les conflits et chevauchements sont soumis à examen. Le rapprochement avec une collection R8/R9 se fait sur une entrée identifiée dans un manifeste préalablement vérifié. Le classement en prévisualisation ne permet aucune écriture. Aucun historique réel consulté par la page.

Une clé non exportable stockée dans la même origine que le contenu chiffré ne protège pas contre un script malveillant de cette origine. Cette démonstration ne doit recevoir aucun véritable identifiant ni jeton. L’isolation de la future application, les droits et l’accord explicite de connexion durable restent à traiter. Aucun appel de compte, aucun renouvellement OAuth réel et aucune écriture dans la collection active. Aucun test de fermeture forcée d’Android.

Après modification des ressources statiques, régénérer le manifeste avec node coros-sync/index-continuite.mjs --write. Vérifier ensuite node --test coros-sync/*.test.mjs et la validation Chromium du projet.
