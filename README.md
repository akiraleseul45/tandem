# Tandem

Assistant IA en surimpression (overlay) pour les jeux vidéo, propulsé par Claude. Le joueur l'interroge à la voix ou par écrit ; Tandem analyse les dernières secondes de l'écran, consulte des sources de données sur le jeu et répond pendant la partie, sous forme de messages ou de fiches épinglables.

![Aperçu de l'interface de Tandem (mode démonstration)](docs/apercu.png)

*Capture réalisée en mode démonstration : l'interface tourne dans un navigateur avec des réponses préparées.*

## Fonctionnalités

- **Vision en direct** : l'application conserve en mémoire les 7 dernières secondes de l'écran (2 images par seconde) et transmet un court extrait à Claude au moment de la question. Aucune image n'est enregistrée sur le disque.
- **Commande vocale** : reconnaissance vocale locale avec whisper.cpp, enrichie du vocabulaire du jeu en cours ; lecture des réponses à voix haute.
- **Fiches épinglables** : build, plan de jeu, tutoriel ou comparatif, affichés par-dessus le jeu.
- **Modules de jeu** : League of Legends et Path of Exile 2, avec détection automatique du jeu lancé. D'autres jeux peuvent être ajoutés depuis les réglages.
- **Bibliothèque de builds** (Path of Exile 2) : synthèse de guides par l'IA, progression par niveau, arbre de passifs, partage par code.
- **Coach en direct** (désactivé par défaut) : conseils ponctuels, avec un plafond quotidien et aucun envoi lorsque l'écran n'a pas changé.

## Architecture

- **Application de bureau** Electron (Node.js), interface en HTML, CSS et JavaScript.
- **Moteur IA** : Claude Code en mode non interactif (flux JSON), qui s'appuie sur l'abonnement Claude de l'utilisateur.
- **Outils de jeu exposés par un serveur MCP** : données officielles Riot (Data Dragon, Live Client API), wikis, poe2db et poe.ninja, journal local de Path of Exile 2.
- **Respect des sources** : le fichier `robots.txt` et les signaux de refus d'usage par l'IA de chaque site sont vérifiés avant toute lecture ; un site qui refuse n'est jamais contourné.
- **Raccourcis clavier** déclarés auprès de Windows (comme Discord ou OBS) : aucun crochet clavier, aucune injection dans le jeu, aucune lecture de sa mémoire.

## Maîtrise des coûts

La consommation de jetons a été mesurée puis réduite : les images identiques d'un extrait sont dédoublonnées, la taille des consignes système reste stable (4 à 7 Ko), le contexte d'une conversation est plafonné et les lectures de sources sont mises en cache.

## Méthode

Tandem a été développé en pilotant un agent IA ([Claude Code](https://claude.com/claude-code)). Chaque fonctionnalité dispose d'un mode de vérification sans affichage (`electron . --verifier <dossier>` et ses options), décrit dans [LISEZMOI.md](LISEZMOI.md#pour-développer).

## Installation et utilisation

Prérequis : Windows, Node.js et Claude Code connecté à un compte Claude ; whisper.cpp pour la commande vocale (facultatif).

```bash
npm install
npm start
```

Le guide d'utilisation complet (raccourcis, vision, coach, modules de jeu, données enregistrées) se trouve dans [LISEZMOI.md](LISEZMOI.md).

## Licence

MIT
