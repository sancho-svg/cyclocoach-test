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
