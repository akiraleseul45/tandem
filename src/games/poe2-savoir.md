# Synthèse de Path of Exile 2 pour Tandem
Rédigée le 12/12/2026 à partir du wiki PoE2 (poe2wiki.net : notes de la version 1.0.0 et pages de mécaniques) et de poe2db.tw.
Les noms en jeu sont en français ; entre parenthèses, le nom anglais des guides. Chaque `## ` est un thème que l'outil `poe2_savoir` renvoie.

## Version 1.0
- Sortie complète le 11 décembre 2026 (version 1.0.0), après l'accès anticipé ouvert en décembre 2024.
- Campagne complète en 6 actes. Les actes 5 et 6 sont nouveaux, avec 24 zones et 18 boss uniques. Les interludes ont disparu : leur contenu a été déplacé ailleurs.
- Ligue de lancement : « Conquerors of Wraeclast ». On recrute des troupes avec Varric, on prend des châteaux et on choisit une faction parmi trois. Les trésors des châteaux donnent un matériau qui remplace des modificateurs non voulus par des modificateurs fracturés, verrouillés sur l'objet. Des commandants peuvent aussi faire des cartes de l'Atlas à ta place. Elle existe en Standard, Hardcore et SSF.
- Deux nouvelles classes : le Duelliste (épées ; ascendances Knight et Master-at-Arms) et l'Ombre (dagues, pièges ; Assassin et Infiltrator).
- 10 classes sur 12 sont jouables. Le Maraudeur et le Templier arriveront plus tard.
- Arbre passif refait : tout le monde a reçu un remboursement gratuit. Presque toutes les sources de chance de critique, de Saignement, de Poison, de Bris d'armure, d'Aveuglement, d'Hébétement et d'Empalement ont été retirées de l'arbre. Ces effets s'obtiennent désormais par les gemmes et l'équipement.
- Changements de chiffres à connaître :
  - Poison : 4 s de base, contre 2 avant. Il existe maintenant un Poison nécrotique, qui ne compte pas dans la limite des poisons.
  - Saignement : 30 % des dégâts physiques du coup par seconde, contre 15 % avant.
  - Embrasement : 5 s.
  - Exposition : −30 % de résistance.
  - 6 emplacements de charmes, contre 3 avant.
  - Le Combo retombe après 6 s.
  - Les recharges démarrent quand l'effet commence : être interrompu ne met plus une aptitude en recharge.
- Les PNJ du refuge peuvent « refaçonner » une gemme contre de l'or : elle redevient une gemme brute du même type et du même niveau. Pratique pour changer de build sans tout perdre.

## Classes et ascendances
- Trois attributs : Force (rouge), Dextérité (vert), Intelligence (bleu). Chaque paire de classes partage un départ sur l'arbre.
- Tout le monde peut utiliser n'importe quelle arme ou gemme s'il a le niveau et les attributs requis. Pour débuter, rester dans les attributs de sa classe reste le plus simple.
- Les classes et leurs ascendances :
  - Guerrier (Warrior, masses, cris, boucliers) : Titan, Warbringer, Smith of Kitava.
  - Rôdeur / Rôdeuse (Ranger, arcs) : Deadeye, Pathfinder.
  - Chasseresse (Huntress, lances) : Amazon, Ritualist, Spirit Walker.
  - Sorcière (Witch, sorts occultes, morts-vivants, chaos) : Infernalist, Blood Mage, Lich. L'Abyssal Lich est une variante, débloquée en battant Vessel of Kulemak à pleine puissance en étant déjà Lich.
  - Ensorceleuse (Sorceress, sorts élémentaires) : Stormweaver, Chronomancer, Disciple of Varashta.
  - Mercenaire (Mercenary, arbalètes, grenades) : Witchhunter, Gemling Legionnaire, Tactician.
  - Moine (Monk, mains nues, bâtons) : Invoker, Acolyte of Chayula, Martial Artist.
  - Druide (Druid, métamorphoses, créatures animales, sorts de nature) : Shaman, Oracle.
  - Duelliste (Duelist) : Knight, Master-at-Arms.
  - Ombre (Shadow) : Assassin, Infiltrator.
- Ascendance : on la débloque en finissant une Épreuve d'ascension (voir « Épreuves »). Il y a 4 paliers d'épreuves, chacun donne 2 points, soit 8 points d'ascendance en tout. Pour changer d'ascendance, il faut refaire une épreuve jusqu'au même palier, avec 0 point placé.

## Dégâts et conversion
- 5 types de dégâts : Physique (réduit par l'Armure), Feu, Froid, Foudre (réduits par les résistances) et Chaos (résistance au chaos ; enlève 2 fois plus de Bouclier d'énergie).
- Coup (Hit) contre dégâts dans la durée : tout ce qui n'est pas « dans la durée » est un coup. Une altération qui fait des dégâts se calcule une fois, au coup qui l'applique. Augmenter les dégâts du coup renforce donc l'altération.
- Conversion : des dégâts convertis (ex. Physique → Foudre) deviennent le nouveau type. Ils profitent des bonus de ce type et appliquent ses altérations, mais plus celles de l'ancien type. Exemple : Flèche de foudre convertit 80 % du Physique en Foudre (100 % pour ses rayons). Les bonus Physiques comptent encore sur la base de l'arme avant conversion, mais l'altération devient la Foudre (Choc, Électrocution).
- « Augmenté » (increased) s'additionne avec les autres « augmenté ». « Davantage » (more) se multiplie : les « davantage » des gemmes de soutien comptent donc beaucoup.
- Attaques : elles utilisent les dégâts, la vitesse et le critique de l'arme. Sorts : leurs dégâts et leur critique sont sur la gemme ; l'arme ne compte pas (sauf bonus « aux sorts »).
- Coup critique : +100 % de dégâts par défaut. En 1.0, presque tout le bonus de chance de critique a été retiré de l'arbre. Le critique vient surtout de la base de l'arme ou du sort, de l'équipement et des soutiens. Faiblesse critique : +1 % de chance de critique totale par charge, pendant 8 s.
- Précision : une attaque peut rater. Au-delà de 2 m, la précision baisse, jusqu'à −90 % à 9 m ou plus. Les arcs et arbalètes ont donc besoin de précision.

## Altérations
Chaque altération est liée à un type de dégât. Seule la plus forte de chaque sorte s'applique, sauf mention contraire.
- Choc (Foudre) : la cible subit 20 % de dégâts en plus, pendant 8 s sur les monstres (4 s sur toi). La chance vient du rapport entre les dégâts Foudre du coup et le seuil d'altération de la cible : environ 1 % de chance par tranche de 4 % du seuil.
- Électrocution (Foudre, seulement avec certaines aptitudes ou certains effets) : une jauge se remplit ; pleine, la cible ne peut plus agir pendant 5 s. C'est très fort contre les boss, et ça déclenche des effets comme Innervation.
- Gel (Froid) : une jauge se remplit ; pleine, la cible est gelée 4 s. Le Froid ralentit aussi (Refroidissement). En 1.0, le Gel et l'Immobilisation (Pin) peuvent être « consommés » plusieurs fois avant de se terminer : une fois sur un monstre normal ou magique, deux fois sur un rare.
- Embrasement (Feu) : des dégâts de feu dans la durée, 5 s. La chance vient de l'Inflammabilité, qui monte avec les dégâts Feu des coups (environ 1 % par tranche de 5 % du seuil).
- Saignement (Physique) : il faut une source explicite de chance de Saignement. Il fait 30 % des dégâts physiques du coup par seconde et dure 8 s sur les monstres. Il fait le double si la cible bouge ou si le Saignement est Aggravé. Il ignore le Bouclier d'énergie.
- Poison (Physique + Chaos) : il faut une source de chance de Poison. Il dure 4 s, se cumule jusqu'à une limite (sauf le Poison nécrotique) et ignore le Bouclier d'énergie.
- Étourdissement : l'étourdissement léger interrompt une fraction de seconde. Le lourd arrive quand la barre d'étourdissement est pleine et dure plusieurs secondes. Les dégâts Physiques et la mêlée étourdissent plus. Une cible lourdement étourdie peut être achevée par des aptitudes « Écrasement » : très utile contre les boss.
- Bris d'armure : l'armure de la cible baisse. Totalement brisée, elle subit +25 % de dégâts physiques pendant 15 s.
- Exposition : −30 % à une résistance élémentaire.

## Défenses
- Résistances (Feu, Froid, Foudre, Chaos) : maximum 75 % par défaut, jamais plus de 90 %. Chaque acte retire des résistances (pénalités de campagne). En fin de jeu, monter Feu, Froid et Foudre à 75 % est la priorité n°1, avant les dégâts.
- Vie : la base de tout. On en cherche sur presque chaque pièce d'équipement.
- Armure (Force) : réduit les coups physiques. Elle protège bien des petits coups, moins des très gros.
- Évasion (Dextérité) : chance d'esquiver complètement les coups, selon ta valeur contre la précision de l'ennemi. La Déviation (souvent liée à l'Évasion) retire 40 % des dégâts d'un coup dévié.
- Bouclier d'énergie (Intelligence) : il prend les dégâts avant la Vie et se recharge à 12,5 % par seconde après 4 s sans en perdre. Le Chaos l'enlève en double ; le Saignement et le Poison passent à travers.
- Blocage (boucliers, certaines armes) : il annule un coup bloqué ; on peut aussi lever son bouclier.
- Couches de défense : une bonne défense combine plusieurs couches (vie + résistances au max + une défense principale + de la récupération via flacons, sangsue ou régénération). Si le joueur meurt souvent, regarde d'abord les résistances et la vie, avant de chercher des dégâts.

## Gemmes
Tout se gère dans le panneau des aptitudes. Les noms français exacts sont dans poe2db : vérifie-les avec `poe2_gemme` ou `poe2_gemmes`.
- Gemmes brutes (Uncut) : on les trouve en jouant. Une « gemme d'aptitude brute » crée une gemme d'aptitude au choix, au niveau de la gemme brute, ou monte une gemme existante, jusqu'au niveau 20. Il en existe aussi pour l'esprit et pour les soutiens.
- Gemmes d'aptitude : on en équipe 9 en même temps par défaut. Elles demandent un niveau et des attributs qui montent avec leur niveau. Ne pas oublier de les monter : c'est la plus grosse source de dégâts en campagne.
- Gemmes de soutien : chaque aptitude a 2 emplacements au départ ; les Orbes de joaillier (mineur, majeur, parfait) en ajoutent jusqu'à 3, soit 5 au maximum. Deux soutiens de la même catégorie ne vont pas sur la même aptitude (ex. Ricochet I et Ricochet II).
  - Une gemme de soutien n'est utilisable que dans une seule aptitude à la fois.
  - Les soutiens de lignée (Lineage, rares) sont uniques sur tout le personnage.
  - Un soutien n'aide que si l'aptitude a les bons mots-clés : Projectile, Zone d'effet, Foudre, Attaque, Sort…
- Gemmes d'esprit (persistantes) : auras, effets permanents, créatures permanentes, déclencheurs (Méta). Elles réservent de l'Esprit. On gagne de l'Esprit avec les quêtes, les sceptres, certains objets et des passifs. Les soutiens posés sur une gemme d'esprit augmentent souvent sa réservation.
- Gemmes Méta : on y place d'autres aptitudes pour les déclencher (ex. sur coup critique, en esquivant).
- Qualité : le Prisme de lapidaire ajoute 5 % de qualité, jusqu'à 20 %. La corruption peut donner ±1 niveau, une châsse ou de la qualité, mais c'est risqué.

## Arbre passif et sets d'armes
- Un point par niveau, plus des points de quête. Les nœuds d'attribut donnent +5 au choix. Les petits nœuds donnent des petits bonus ; les Notables sont les gros bonus ; les Keystones changent une règle du jeu.
- 63 emplacements de joyaux en 1.0, placés derrière des Notables.
- Deux sets d'armes : chacun a ses armes et ses propres points de passif, qu'on place différemment par set. Une aptitude peut basculer seule sur le bon set (ex. un arc pour attaquer et un sceptre pour l'esprit).
- Remboursement de points : contre de l'or, auprès d'un PNJ (Doryani en fin de jeu). Ça coûte de plus en plus cher avec le niveau : mieux vaut suivre le plan du guide tôt.

## Flacons et charmes
- Flacons de Vie et de Mana : ils ne s'épuisent pas, mais demandent des charges. On regagne des charges en tuant (plus avec les monstres rares et les boss) ; les points de contrôle et les puits les remplissent.
- Charmes : jusqu'à 6 emplacements en 1.0 (selon la ceinture). Ils se déclenchent seuls dans une situation donnée (gel, étourdissement, poison…) et ont leurs propres charges. Ce sont des « assurances » contre ce qui te tue.

## Artisanat et monnaie
- Les raretés : Normal (blanc), Magique (bleu, 2 modificateurs au plus), Rare (jaune, jusqu'à 6), Unique (orange-brun).
- Orbe de transmutation : Normal → Magique. Orbe d'augmentation : ajoute un modificateur à un Magique. Orbe royal (Regal) : Magique → Rare. Orbe d'alchimie : Normal ou Magique → Rare avec 4 modificateurs. Orbe exalté : ajoute un modificateur à un Rare. Orbe du chaos : remplace un modificateur d'un Rare. Orbe d'annulation : retire un modificateur au hasard. Orbe divin : relance les valeurs. Orbe de chance : tente de faire un Unique.
- Les versions « Supérieure » et « Parfaite » des orbes garantissent des modificateurs de niveau plus élevé.
- Orbe vaal / corruption : un objet corrompu ne se modifie plus (sauf runes et noyaux d'âme dans ses châsses).
- Runes et noyaux d'âme : ils s'enchâssent dans l'équipement pour des bonus simples (résistances, dégâts…). C'est souvent le moyen le plus simple de combler une résistance qui manque.
- En campagne : ne pas chercher à crafter. Prendre les objets avec de la vie, des résistances et des dégâts d'arme ; garder ses orbes pour l'arme (la plus grosse amélioration de dégâts) ; acheter ou échanger chez les marchands.

## Campagne et leveling
- 6 actes. Après la campagne : la fin de jeu (Atlas), depuis le Refuge de la Ziggurat.
- Règles d'or du leveling :
  - Monter l'arme principale (attaques) ou les gemmes (sorts) en priorité.
  - Garder ses gemmes au niveau maximum permis.
  - Prendre les résistances quand on en trouve, surtout après chaque acte (les pénalités de résistance s'ajoutent).
  - Ne pas s'attarder : avancer vite rapporte plus que nettoyer chaque zone.
- Épreuves d'ascension : faire la première dès qu'elle est accessible, pour avoir l'ascendance tôt. La deuxième vient plus tard dans la campagne.
- Boss : apprendre les attaques signalées (les gros coups se voient venir) et l'esquive par roulade ; un charme contre ce que le boss inflige aide beaucoup.
- Si le joueur est « sous-niveau » (en 1.0, l'expérience a été rééquilibrée pour l'éviter) : refaire une zone ou deux, ou changer d'équipement.

## Épreuves d'ascension
- Épreuve des Sekhemas (acte 2, salle Ardura) : une suite de salles au hasard. La ressource est l'Honneur : on perd quand il tombe à 0. On choisit des bénédictions et des afflictions ; en 1.0, les dégâts subis sur la Garde font aussi perdre de l'Honneur.
- Épreuve du Chaos (acte 3, Temple du Chaos) : il faut un Ultimatum inscrit. On enchaîne des défis avec des modificateurs qui s'empilent, sans mourir. Celle de 7 salles (4 points) se fait dès le niveau 55 ; celle de 10 salles (6 points) dès le niveau 65.
- Il y a 4 paliers en tout, et chacun donne 2 points d'ascendance.

## Fin de jeu
- Elle se passe dans le Refuge de la Ziggurat. Doryani y vend des Waystones (les « clés » des cartes), identifie les objets et rembourse les passifs. Zelina vend des armes martiales et des armures. Zolin vend des armes de lanceur, des flacons et des charmes, et désenchante. Ange propose les jeux de hasard, l'échange de monnaie et le commerce asynchrone.
- L'Atlas s'ouvre avec le Dispositif de cartes et des Waystones. Plus le palier du Waystone est haut, plus la zone est dure et rapporte.
  - Un Waystone peut avoir jusqu'à 6 modificateurs, qui rendent la carte plus dure et plus rentable. Mais chaque modificateur retire une résurrection : 6 sans modificateur, 0 avec 6.
- Arbre de l'Atlas (refait en 1.0) : ses points viennent des cartes à icône et des quêtes. Il y a aussi des arbres propres aux mécaniques de ligue. Battre un boss pinacle de ligue donne 3 points.
- Ordre conseillé : finir la campagne, viser les résistances à 75 %, faire les cartes de palier bas pour les points d'Atlas, puis monter les paliers en améliorant l'équipement.

## Comprendre et juger un build
- Un build, c'est d'abord une aptitude principale. Ensuite viennent ce qui la renforce (soutiens, passifs, arme), ce qui la fait tenir (défense, récupération), ce qui gère les boss (un deuxième outil de dégâts en cible unique, ou un affaiblissement comme le Choc, l'Exposition, le Bris d'armure ou la Faiblesse critique) et ce qui fait bouger (vitesse, esquive).
- Pour expliquer un build : dis d'où vient la puissance (type de dégâts, conversion, « davantage » des soutiens, synergie avec l'ascendance) et comment on le joue. Par exemple : poser 3 ou 4 Flèches paratonnerres sur un boss, puis tirer des Flèches de foudre dessus.
- Leveling ou fin de jeu : un build de leveling utilise ce qu'on trouve et monte vite. La version fin de jeu demande des objets précis (uniques, armes à haute valeur, joyaux) et un arbre complet. Préviens quand une pièce est chère ou rare.
- Alternatives à proposer selon le besoin du joueur : plus de défense (au prix de dégâts), « budget » (sans unique cher), « boss » (cible unique), « nettoyage » (zones rapides), ou une autre aptitude du même style.
- Diagnostic rapide :
  - Il meurt : résistances, vie, défense principale, charmes.
  - Il manque de dégâts : niveau des gemmes, arme, soutiens « davantage », qualité.
  - Il manque de mana : coût des soutiens, flacon de mana, régénération.
  - Les boss durent trop longtemps : un outil de cible unique, des affaiblissements.
