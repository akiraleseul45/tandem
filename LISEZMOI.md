# Tandem

Ton coéquipier IA en overlay pendant que tu joues, propulsé par Claude.
Tu lui parles ou tu lui écris, il peut regarder la fenêtre de ton jeu, chercher sur le web,
te préparer des fiches à épingler à l'écran et se souvenir de ce qui compte d'une partie à l'autre.

## Lancer

Double-clique sur **Tandem** sur le Bureau. Rien ne s'ouvre en grand : une petite bulle apparaît
dans le coin de l'écran et une icône dans la zone de notification (clic droit : Réglages, Quitter).

Si le raccourci a disparu : `npm run raccourci` dans ce dossier.

## Raccourcis (modifiables dans Réglages)

| Touches | Action |
|---|---|
| `Alt + G` | Ouvrir / fermer l'overlay |
| `Alt + B` | Parler : appuie, parle, réappuie pour envoyer |
| `Alt + N` | « Regarde mon écran » : il regarde les dernières secondes et te conseille tout de suite |
| `Alt + X` | Couper : arrête l'écoute, la voix ou la réponse en cours |
| `Échap` | Fermer l'overlay |
| (à choisir) | Activer / couper le coach en direct |

Ce sont des raccourcis Windows classiques (comme Discord ou OBS) : pas de crochet clavier,
rien n'est injecté ni simulé dans le jeu, la mémoire du jeu n'est jamais lue.

## Premier lancement

1. `Alt + G`, puis **Choisir mon jeu** en haut du panneau : clique sur la fenêtre du jeu.
   Mets le jeu en **plein écran sans bordure** (en plein écran exclusif, l'overlay reste invisible).
2. Pose ta question. L'œil (ou la pellicule) à côté du champ lui montre ton écran ; clique dessus pour ne rien montrer.
3. Les puces (Build, Plan de jeu, Tutoriel…) demandent une **fiche**. Épingle-la : elle reste à l'écran
   même overlay fermé (6 au maximum). Déplace-la par son titre quand l'overlay est ouvert.

## Il voit ton écran en direct (Réglages > Vision)

Dès que ton jeu est choisi, Tandem garde les **7 dernières secondes de l'écran** dans sa mémoire,
à 2 images par seconde. Un petit point bleu sur la bulle te montre qu'il regarde.
Ces images ne sont jamais écrites sur le disque et ne partent vers Claude qu'au moment où tu lui parles.

Quand tu lui poses une question, il reçoit au choix :

- **un clip** (par défaut) : une image par seconde sur les **3, 4 ou 5 dernières secondes**.
  Il comprend ce qui vient de se passer (vie qui baisse, ennemi qui arrive, objet ramassé…) ;
- **une capture** : seulement l'image de l'instant, un peu plus rapide.

Le clip est pris au bon moment :

- `Alt + N` : les secondes juste avant l'appui ;
- `Alt + B` (voix) : les secondes **avant que tu commences à parler**, plus l'image au moment où ta question part ;
- question écrite : les secondes avant l'ouverture de l'overlay, plus l'image actuelle.

Par défaut, il regarde **l'écran** où s'affiche Tandem : ça marche avec tous les jeux en plein écran sans bordure,
et l'overlay lui-même n'apparaît pas sur les images. Tu peux lui faire regarder seulement la fenêtre du jeu.
Si cette fenêtre sort noire, il repasse tout seul sur l'écran. L'aperçu dans Réglages > Vision montre ce qu'il voit.

Pour couper la vision en direct : Réglages > Vision, ou clic droit sur l'icône Tandem près de l'horloge.
Sans elle, il ne prend qu'une capture au moment où tu parles.

## Le coach en direct (coupé au départ)

Le coach regarde ta partie tout seul et ne parle que s'il voit quelque chose d'important à faire tout de suite :
vie critique, danger qui arrive, objectif à prendre, erreur qui te coûte. Le reste du temps, il se tait.

**L'activer ou le couper**, au choix :

- le bouton en forme de pouls en haut du panneau ;
- Réglages > Coach en direct ;
- clic droit sur l'icône Tandem près de l'horloge ;
- un raccourci que tu choisis dans Réglages > Raccourcis (aucun par défaut).

Quand il est actif, le point sur la bulle passe au vert. Ses alertes s'affichent dans le coin, sont lues à voix haute
(réglable), et restent dans la conversation pour que tu puisses lui demander « pourquoi ? ».

**Pour ne pas consommer trop :**

- **Sonnet**, comme tout Tandem (choix du 12/12). Chaque vérification compte dans ton abonnement : espace-les.
- **2 petites images** seulement (il y a 4 s et maintenant), sans recherche web ni historique.
  Rien n'est gardé sur le disque.
- **Une vérification par minute** au plus, réglable entre 30 s et 5 min.
- **Aucune vérification** :
  - quand l'écran ne bouge pas (menu, pause, chargement, PC inactif). Tandem le voit lui-même, sans rien envoyer ;
  - quand l'overlay est ouvert, quand tu parles, ou quand une réponse est en cours.
- Il répond « RAS » quand tout va bien (quelques jetons seulement). Il ignore aussi les redites, et toute réponse
  trop longue ou à côté du jeu.
- **Plafond par jour** (120 par défaut ; 60 ou 300 au choix). Une fois atteint, il se met en pause jusqu'au lendemain.
- **Compteur** dans Réglages > Coach : vérifications, alertes, jetons du jour.

Mesuré avec Haiku (avant le passage à Sonnet) : environ **1 800 jetons par vérification**, 1,5 à 3 s.
Avec Sonnet, compte un peu plus de temps par vérification ; une toutes les 2 ou 5 min suffit souvent.

## Les modules de jeu (Réglages > Jeux)

Pour **League of Legends** et **Path of Exile 2**, Tandem ne répond plus de mémoire : il connaît le patch actuel
et va lui-même chercher les builds, les matchups et le wiki. La puce du jeu affiche « LoL » ou « PoE 2 ».

**Le jeu lancé est reconnu tout seul** (Réglages > Jeux > « Reconnaître le jeu lancé », allumé au départ) :
toutes les 15 s, Tandem regarde la liste des programmes ouverts (`src\detect.js`, comme le Gestionnaire des tâches,
rien n'est lu dans le jeu). Quand tu lances Path of Exile 2, ou une partie de LoL, il passe sur ce jeu : sa
conversation, son module, ta fenêtre de jeu. Une partie de LoL passe avant le client ouvert à côté. Un jeu choisi à
la main reste tant qu'aucun autre jeu n'est lancé ; un petit message « Jeu reconnu » le signale.

### Il garde le fil et te guide avec ton build

- Le build qu'il te propose devient le **build suivi** : la fiche du build, et les parties du guide qu'il a lues
  (gemmes, passifs, équipement…), lui sont redonnées à chaque question. Quand tu demandes « je mets quoi comme
  gemmes de soutien ? », il répond d'après ce build et ton niveau, sans repartir de zéro ni réclamer une capture.
- Ça marche aussi quand il a seulement lu un guide Mobalytics pour te répondre (sans fiche). S'il en a comparé
  plusieurs dans la même réponse, rien n'est suivi.
- Le build suivi s'affiche en haut de la conversation (« Fiche », « Ne plus suivre ») et dans Réglages > Jeux.
  « Ne plus suivre » garde la conversation.
- Ses consignes : une question courte ou vague porte sur ce dont vous parliez ; un mot mal dicté (« redeur »,
  « fâche de foudre ») se comprend avec le jeu et le fil ; il donne les noms exacts, dans l'ordre.
- Pour PoE 2, le filtre des builds comprend le français (Rôdeur → Ranger, Flèche de foudre → Lightning Arrow…).

### Ta bibliothèque de builds (bouton « Builds ▾ » en haut à droite)

- Chaque build proposé ou suivi y est rangé, **par catégorie** : Leveling, Fin de jeu, Boss, Nettoyage rapide,
  Budget, Défensif, Hardcore / SSF. Des pastilles filtrent la liste ; la catégorie se change dans le détail.
- Une fois le build créé, **Sonnet en fait une synthèse en arrière-plan** (une seule fois, environ une minute) à
  partir du guide, de la fiche et de ta demande : idée du build, gemmes et soutiens dans l'ordre, gemmes d'esprit,
  ordre d'ascendance, passifs, équipement, **comment il marche** (d'où viennent les dégâts, les synergies),
  comment le jouer, erreurs à éviter, étapes par niveau, **alternatives** (plus défensive, moins chère…).
- Les noms de gemmes sont remis en **français du jeu** grâce à poe2db, avec un lien vers leur page.
- Le **＋** d'un build ouvre son détail en onglets : Résumé, Gemmes, Comment il marche, Progression, Alternatives.
  Avec le journal du jeu, l'étape de **ton niveau** est mise en avant (« Tu es niveau 18 : Actes 2 et 3 ») et
  rappelée dans la barre du build suivi.
- « Suivre » change le build suivi ; « Demander cette variante » lui demande l'alternative en fiche complète,
  qui rejoint la bibliothèque ; des questions toutes prêtes (« je manque de dégâts », « je bloque sur un boss »…).
- « Nouveau build » : choisis la catégorie, précise si tu veux (classe, aptitude, budget), « Demander ».
- La synthèse du build suivi remplace son résumé dans les consignes de Claude, et ses gemmes aident la dictée.
- **Vérifier mon personnage à l'écran** (onglet Résumé) : ouvre tes gemmes, ton arbre passif ou ton inventaire dans
  le jeu, puis ouvre Tandem et clique. Il compare les dernières secondes de ton écran avec le build et donne les
  3 changements prioritaires.
- **Étapes à cocher** (onglet Progression), gardées d'une fois sur l'autre ; **Copier le build** (onglet Gemmes)
  met les gemmes, les soutiens dans l'ordre et l'ascendance dans le presse-papier ; une recherche apparaît
  au-delà de 5 builds.

### Alertes de partie (PoE 2, Réglages > Jeux > « Alertes de partie »)

D'après le journal du jeu, sans rien envoyer à Claude tant que tu ne cliques pas :
- quand tu montes de niveau et entres dans une **nouvelle étape du build suivi**, il te le dit avec un bouton
  « Que faire maintenant ? » ;
- après **3 morts en 15 minutes**, il propose « Pourquoi je meurs ? » (au plus une fois toutes les 20 min).
Overlay fermé, l'alerte s'affiche dans le coin ; le bouton t'attend 5 minutes dans la conversation.
- **Bilan de session** : après 10 minutes sans rien dans le journal (au moins 20 min de jeu), il résume ta
  session (durée, niveaux, rythme par heure, morts et où) avec « Prépare ma prochaine session ».

### Session en cours (PoE 2)

Une barre sous le build suivi montre la durée, les niveaux gagnés et le rythme par heure, et les morts.
Le survol détaille les zones où tu passes le plus de temps et où tu meurs. « Mon rythme ? » demande un point.
Claude reçoit aussi ce résumé avec chaque question.

### Les vrais chiffres des joueurs (PoE 2, poe.ninja)

Tandem lit le classement public de poe.ninja (plus de 100 000 personnages de la ligue en cours) comme un
visiteur, dans son navigateur caché : son robots.txt l'autorise. Il n'appelle pas l'API interne du site.
- Nouvel outil de Claude **poe2_meta** : part de chaque ascendance, compétences, gemmes et soutiens les plus
  pris, esprit, passifs, armes, objets uniques, et les combinaisons ascendance + compétence du top 100 avec
  vie, bouclier d'énergie, PV effectifs et DPS médians. Filtres : ascendance, compétence (français accepté),
  mode (hc, ssf). Claude s'en sert d'abord dès qu'on parle de « meilleur build », puis lit un guide.
- Dans « Builds » : **Les meilleurs du moment** (5 builds classés avec chiffres) et **Classer mes builds**.
- Chaque build synthétisé affiche « Joué par N joueurs (x % de la ligue, y % en ascendance) ». Dans son détail,
  « Ce que jouent les joueurs » donne les chiffres du top 100, avec « Actualiser », « Voir sur poe.ninja »
  et « Comparer au top », qui liste ce que les meilleurs prennent et que ton build n'a pas.
- Maxroll n'est pas utilisé : son robots.txt interdit l'usage par des IA.

### Créer mon build sur mesure (PoE 2, l'atelier)

Dans « Builds », le bouton **Créer mon build sur mesure** ouvre l'atelier :
- Tu choisis la **classe** et l'**ascendance** (ou « peu importe » : Tandem prend celle qui marche le mieux pour
  ton arme), l'**arme** (la liste montre la part de joueurs de ta classe qui la jouent, puis les armes peu
  jouées), la **compétence** (suggestions chiffrées, ou n'importe quel nom), le **mode** (normal, hardcore, SSF),
  l'**objectif**, le **budget**, la **défense** préférée, la **difficulté** et une remarque libre.
- Le nombre de personnages du classement qui jouent ce choix s'affiche à mesure.
- **Créer le build complet** : Tandem lit poe.ninja filtré sur tes choix, puis 3 ou 4 vrais personnages en entier
  (chaque gemme, son niveau, ses soutiens dans l'ordre, vie, défenses, résistances, DPS). Sonnet (effort élevé)
  écrit ensuite le build : gemmes et soutiens, esprit, progression du niveau 1 à la fin de jeu, ordre de
  l'ascendance, arbre, stats à viser, couches de défense, équipement par palier de budget, mécaniques,
  rotation, erreurs, et 3 ou 4 variantes complètes (gemmes et changements). « Ce que font les vrais joueurs »
  justifie les choix avec les chiffres ; « Construit à partir de » donne les liens des personnages lus.
- Pour chaque personnage lu, Tandem prend aussi le **code Path of Building** affiché sur sa fiche poe.ninja :
  l'arbre exact (chaque nœud pris), les objets portés (uniques, et lignes utiles des rares) et les gemmes.
- **Leveling détaillé** (onglet Progression) : 7 à 10 étapes du niveau 1 à la fin de jeu, serrées au début.
  Chaque étape donne toutes les gemmes à porter avec leurs soutiens, **« En attendant »** (ce qui remplace
  une gemme pas encore disponible, et quand changer), la direction dans l'arbre, ses notables et les objets.
  Le niveau où chaque gemme devient utilisable vient des données de Path of Building (palier de la gemme).
- **Onglet Arbre** : l'arbre passif dessiné comme dans le jeu. Glisser pour se déplacer, molette ou boutons
  + / − pour zoomer, double-clic pour zoomer sur un point, survol pour lire un passif. Les étapes (1–4, 4–8…)
  colorent ce qui est déjà pris (bleu), ce qu'on prend pendant l'étape (jaune) et la suite. **Agrandir**,
  **Recentrer**, **Ascendance**, et le choix du personnage montré (le modèle du build, ou un autre lu).
  Tandem recalcule les notables de chaque étape pour qu'ils tiennent dans les points de passif qu'on a à ce
  niveau (estimation : niveau − 1, plus les points de quêtes). **Copier pour Path of Building** copie le code
  du personnage (Importer dans Path of Building 2) ; on peut aussi ouvrir l'arbre sur pathofexile.com.
  Les noms des passifs sont en anglais (ceux de Path of Building).
- Chaque variante a **Créer cette variante en entier** : un nouveau build complet, rangé à côté.
- **Refaire le build** relit les joueurs et réécrit le build avec les mêmes choix. Les noms que poe2db ne
  connaît pas sont signalés « À vérifier ».
- Si personne ne joue ton choix exact, Tandem élargit le filtre et le build est marqué en partie théorique.
- Dans la conversation, Claude a aussi l'outil **poe2_vrais_builds** (mêmes données) et `poe2_meta` accepte
  un filtre d'arme.
- Données de l'arbre et des gemmes : Path of Building Community (licence MIT), lues sur GitHub une fois par
  semaine.
- Compte 2 à 4 minutes par build ; tout se fait en arrière-plan. Un build en cours quand Tandem est fermé
  est marqué « interrompu » : un clic sur « réessayer » le relance.

### Partager un build

Dans le détail d'un build, **Partager** copie un code « TANDEM-BUILD:… » (la synthèse entière). Ton ami
ouvre « Builds », clique **Coller un build partagé** : le build arrive tout prêt, sans appel à Claude.

### Économies de jetons

- Dans un clip, les images identiques (menu, inventaire, arbre passif, écran figé) ne partent qu'une fois :
  un écran immobile coûte 1 image au lieu de 6.
- « Vérifier mon personnage à l'écran » envoie une seule image pleine taille, plus lisible qu'un clip réduit.
- Au-delà de 80 000 jetons de conversation, Tandem repart d'un résumé : les vieilles images ne sont plus
  relues à chaque question.

### Il connaît le jeu en profondeur (PoE 2)

- **Synthèse du jeu** écrite pour Tandem le 12/12/2026 (`src\games\poe2-savoir.md`), d'après le wiki PoE2 et
  poe2db : version 1.0 et ligue, classes et ascendances, dégâts et conversion, altérations, défenses, gemmes,
  arbre passif, flacons et charmes, artisanat, campagne, épreuves, fin de jeu, comment juger un build.
  L'essentiel est dans ses consignes ; le reste, il le lit avec l'outil `poe2_savoir` quand il explique.
- **Gemmes en français** depuis poe2db.tw : `poe2_gemmes` (liste filtrée : aptitude, soutien, esprit, mot-clé)
  et `poe2_gemme` (fiche d'une gemme : effet, coût, prérequis, aptitudes concernées). Il vérifie les noms au lieu
  de traduire (Lightning Rod = Flèche paratonnerre, Chain = Ricochet). Pages gardées une semaine.
- Essai du 12/12 avec Haiku (réflexion rapide) : « un build leveling Flèche de foudre » puis « quelles gemmes de
  soutien ? » puis « et l'équipement ? ». Il lit le guide de Fubgun, fait la fiche, puis répond en 4 à 5 s avec les
  vraies gemmes (Innervation, Armement élémentaire I…) et va lire la partie Équipement du même guide.

**League of Legends**
- Patch actuel lu chez Riot (Data Dragon) : 26.24 aujourd'hui (Riot et op.gg l'appellent « 16.24 »).
- Builds, runes, sorts, ordre des compétences et matchups : **op.gg** (Émeraude+), en français.
- Mécaniques, objectifs, notes de patch : **wiki LoL** (anglais).
- Pendant une partie : l'**API officielle de Riot sur ton PC** (`127.0.0.1:2999`, lecture seule, celle
  qu'utilisent Porofessor ou Blitz). Vie, ressource, or, objets, KDA, adversaire direct, morts, dragons, tours,
  derniers événements. Rien n'est injecté dans le jeu.
- Avant que tu poses ta question, il prépare déjà le build et le matchup de ton champion.

**Path of Exile 2**
- Version actuelle et notes de patch : **wiki PoE2** (poe2wiki.net). Le lien poewiki.net couvre PoE 1 ;
  pour PoE 2, c'est son wiki « frère » poe2wiki.net qu'il lit.
- Ton personnage : le **journal du jeu** (`logs\Client.txt`, trouvé tout seul dans tes bibliothèques Steam ;
  sinon indique son chemin). Niveau, classe, zone, acte, morts, derniers passifs.
- Builds : **Mobalytics**. Le build proposé dans la conversation est suivi tout seul (voir plus haut). Tu peux
  aussi coller l'adresse d'un guide dans « Mon build » > « Suivre ce build » : il est résumé une fois en fiche
  (Sonnet, environ 20 000 jetons, une demi-minute). Pour en changer : « Ne plus suivre ».
- Le coach regarde une image plus nette pour PoE 2 (1024 px au lieu de 640) : vie, mana et dangers s'y lisent
  à l'image.

**Les sites qui vérifient les visiteurs**
- Les API (wikis, Data Dragon, op.gg) sont lues comme ce qu'elles sont : une appli qui se présente sous le nom
  « Tandem/0.1 ». C'est ce que demandent les règles des wikis.
- Mobalytics est lu dans le **vrai navigateur de Tandem** (le Chromium d'Electron, caché), comme tu le lirais
  toi-même, une page à la fois, avec un cache de quelques heures.
- Si un site demande un jour de cocher « je suis humain », Tandem ne triche pas : il te prévient, et
  « Ouvrir la page » te l'affiche pour que tu valides toi-même, une fois. Ensuite le site te reconnaît.

Ce que les modules changent pour Claude : le patch, la version et ton build sont dans ses consignes, avec la
règle de faire confiance à ces données plutôt qu'à sa mémoire et de ne plus vérifier le patch sur le web.
L'état de la partie arrive en texte devant ta question (les chiffres priment sur l'image). Il a 8 outils pour
LoL (`lol_build`, `lol_matchup`, `lol_contres`, `lol_champion`, `lol_objet`, `lol_notes_patch`, `lol_wiki`,
`lol_partie`) et 8 pour PoE 2 (`poe2_builds`, `poe2_build`, `poe2_notes_patch`, `poe2_wiki`, `poe2_gemmes`,
`poe2_gemme`, `poe2_savoir`, `poe2_personnage`).
Avec ton abonnement, ils passent par un petit serveur local (`src\mcp-server.js`) que seul Tandem peut joindre.

Mesuré : une question de build prend 8 à 9 s (2 appels d'outils), au lieu de plusieurs recherches web.

### Régler un jeu, ajouter le tien

En haut de Réglages > Jeux, un menu déroulant liste les jeux : LoL, PoE 2, ceux que tu as ajoutés, et
« ＋ Ajouter un jeu… ». À côté, **⚙ Modifier** ouvre les réglages du jeu choisi (LoL et PoE 2 compris) et
**＋ Ajouter** ajoute un jeu. Fermé, l'éditeur laisse une ligne de résumé (sources, web, tes consignes) ; un clic
dessus l'ouvre aussi. Un jeu ajouté est reconnu au titre de sa fenêtre quand tu le choisis en haut du panneau.
Le menu suit le jeu en cours. Pour chaque jeu, tu règles ce que Claude reçoit :

- **Utiliser ce profil** (ou « Module … ») : le couper sans le supprimer.
- **Nom** et **Reconnu à** (jeux ajoutés) : les mots du titre de la fenêtre, séparés par des virgules.
- **Données de partie** (LoL, PoE 2) : l'API de Riot ou le journal du jeu.
- **Guides en français** (PoE 2) : Claude te renvoie vers la bonne rubrique de poe2tutos.fr, avec le lien.
  Il ne lit pas ce site : son robots.txt interdit aux assistants IA, dont Claude, de lire ses pages (voir plus bas).
  « Ouvrir » l'ouvre dans ton navigateur.
- **Recherche sur le web** : « Si besoin » ou « Jamais » (alors seulement ses sources et ce qu'il sait).
- **Consignes pour Claude** : comment te répondre (ton rôle, ton rang, la longueur, ce qui compte). Elles passent
  avant sa façon de répondre par défaut.
- **À savoir** : des faits qu'il tient pour vrais (version, méta, ton personnage, ce qui a changé).
- **Sources** :
  - pour LoL et PoE 2, chaque source intégrée a son interrupteur (op.gg, wiki, Mobalytics…) ;
  - tu ajoutes tes pages : un nom, l'adresse, et quand s'en servir. Chaque source devient un outil pour Claude.
    Mets `{recherche}` dans l'adresse pour qu'il puisse y chercher : `https://eldenring.wiki.fextralife.com/{recherche}`
    (nom de page) ou `https://site.com/search?q={recherche}` (mots-clés). Si la page demandée n'existe pas,
    Tandem réessaie en majuscules puis avec moins de mots (« Moonveil katana location » → « Moonveil »).
  - « Navigateur » : pour un site qui se remplit en JavaScript. « Tester » lit la source une fois ; une source
    ajoutée est testée tout de suite, ce qui montre aussi si le site refuse les IA.
- **Lecture de l'écran** : ce qu'il doit savoir pour comprendre tes images (prérempli pour LoL et PoE 2 ;
  « Rétablir le texte de Tandem » revient au texte d'origine).
- **Coach : à surveiller** : ce qui vaut une alerte du coach en direct.
- **Voir ce que Claude reçoit** : les consignes exactes, la liste des outils et les données de partie, avec
  une estimation en jetons. Pratique pour optimiser : moins de texte = réponses plus rapides.

Tout s'enregistre en sortant du champ et s'applique à la question suivante, sans redémarrer.

### Les sites qui refusent les IA

Avant de lire un site, Tandem lit son `robots.txt` (`src/robots.js`, norme RFC 9309) et suit les règles écrites
pour lui (« Tandem ») et pour l'agent de Claude qui lit le web à la demande d'un utilisateur (« Claude-User »).
Il ne lit pas non plus un site qui écrit `Content-Signal: ai-input=no` (pas de réponses d'IA tirées de ses pages).
Un site refusé donne un message clair, avec son adresse pour que tu l'ouvres toi-même. Rien n'est contourné.

- poe2tutos.fr interdit Claude-User : Claude ne le lit pas, il donne seulement les liens de ses rubriques.
- Le wiki LoL interdit aux robots son API et sa recherche : l'outil wiki LoL lit donc les pages par leur nom
  (« Baron Nashor », « Critical strike »), comme les sources du joueur.
- Le wiki PoE 2 interdit certains paramètres d'adresse (`limit=`…) : Tandem ne les utilise pas.
- op.gg, Data Dragon, Mobalytics, le site de Riot et Fextralife autorisent la lecture.
Mesuré : avec un profil Elden Ring et la source Fextralife, « Où je trouve la Moonveil ? » prend 4 s
(un appel à la source), réponse en 2 phrases comme demandé dans les consignes.

## Le cerveau : deux moteurs (Réglages > Cerveau)

- **Mon abonnement Claude** (par défaut) : passe par Claude Code (`claude.exe`) et ton compte claude.ai.
  Rien à payer en plus ; ça compte dans les limites de ton abonnement (un clip de 5 s pèse environ 5 000 jetons).
  Les images partent directement dans le message. Outils autorisés : chercher sur le web et les outils
  de jeu de Tandem (pas de commandes, pas de fichiers). Quand la conversation devient trop lourde, il en ouvre une nouvelle
  avec un résumé des derniers échanges.
- **Clé API Anthropic** : plus rapide à démarrer, facturé à l'usage sur console.anthropic.com.
  La clé est chiffrée par Windows dans les réglages.

Modèle : **toujours Claude Sonnet 5.5, réflexion normale** (choix du 12/12/2026), pour les questions, le coach,
les fiches et les synthèses de builds. Réglages > Cerveau l'affiche sans sélecteur.

## La voix

- Reconnaissance : whisper.cpp en local (`%USERPROFILE%\tools\whisper`), modèle *small* par défaut.
  Ta voix ne quitte pas le PC.
- Vocabulaire du jeu : à chaque phrase, whisper reçoit les mots du jeu en cours (classes, compétences, « gemmes de
  soutien », « leveling »…), le build suivi et la fin de la dernière réponse. Essai : sans ça, « build Flèche de
  foudre pour le leveling » devenait « built flash de fouilles de repours le live ligne » ; avec, tout est juste.
  Avec ce vocabulaire, *Base* suffit (environ 1,3 s par phrase) ; *Small* était 3 fois plus lent et pas meilleur.
- Réponses lues à voix haute avec la voix Windows (Hortense) quand tu as parlé (réglable).
- Si le micro ne marche pas : Paramètres Windows > Confidentialité > Microphone >
  « Autoriser les applications de bureau à accéder au microphone ».

## Où sont mes données

`%APPDATA%\Tandem\data` : `settings.json`, `games.json` (mémoire et conversation par jeu),
`fiches.json`, `web-cache\` (pages des sources de jeu, 7 jours au plus). Les images de l'écran ne sont jamais enregistrées ; seule une petite vignette de la dernière image
est gardée dans la conversation.

## Pour développer

```
npm start                                  # lance Tandem depuis ce dossier
electron . --verifier <dossier>            # vérification sans écran : fenêtre cachée, rapport VERIF
electron . --verifier <dossier> --vision   # idem + 6 s de flux de l'écran (statistiques seulement)
electron . --verifier <dossier> --jeux     # modules de jeu : vraies sources, navigateur caché
   (+ --jeux-claude : une vraie question PoE 2 à Claude ; + --jeux-adopt : un guide Mobalytics en fiche)
electron . --verifier <dossier> --profils  # jeu ajouté + source du joueur (+ --profils-claude : vraie question)
electron . --verifier <dossier> --suivi --sans-claude  # jeu lancé reconnu + filtre de builds en français
electron . --verifier <dossier> --suivi    # idem + 3 vraies questions (Sonnet) qui se suivent, puis la synthèse du build
electron . --verifier <dossier> --suivi --tours 2 --neuf  # 2 questions seulement, conversation et bibliothèque vidées avant
electron . --verifier <dossier> --suivi --sans-claude --alertes  # journal simulé : étape, 3 morts, bilan, partage
electron . --verifier <dossier> --meta [--meta-claude]  # poe.ninja sans Claude (+ une vraie question)
electron . --verifier <dossier> --forge [--forge-claude]  # atelier : choix et dossier sans Claude (+ un vrai build complet, vérifié dans le panneau)
electron . --verifier <dossier> --forge-ui                # le dernier build de l'atelier dans le panneau : Progression, onglet Arbre, capture arbre.png
electron . --verifier <dossier> --mesure  # taille des consignes, outils et données de partie par jeu
   (+ --modele <id> pour un autre modèle, + --effort-bas)
renderer\index.html dans un navigateur     # démo de l'interface avec des réponses préparées
```

Si `npm install` ne télécharge pas Electron : `node node_modules\electron\install.js`.

Fichiers : `main.js` (overlay, raccourcis, questions), `src\engine-cli.js` et `src\engine-api.js`
(les deux moteurs), `src\prompt.js` (consignes, fiches, mémoire), `src\voice.js` (whisper),
`src\capture.js`, `src\perf.js`, `src\store.js`, `renderer\vision.js` (flux de l'écran et clips),
`src\games\` (un fichier par jeu : `lol.js`, `poe2.js` ; `custom.js` pour les jeux ajoutés, `profile.js` pour les
réglages par jeu et les sources du joueur, `index.js` pour tout brancher), `src\robots.js` (règles des sites),
`src\detect.js` (jeu lancé reconnu),
`src\web.js`
(lecture des sources, cache, navigateur caché), `src\bridge.js` et `src\mcp-server.js` (outils pour Claude Code),
`renderer\` (interface).
