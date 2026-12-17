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
