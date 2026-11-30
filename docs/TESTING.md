# Tests

## Commandes

À exécuter dans `apps/web`.

| Commande | Ce qui est vérifié |
| --- | --- |
| `npm run typecheck` | Types de l’application, de la configuration et des tests |
| `npm test` | Règles de lecture et de contrôle, textes affichés, formats et tailles de fichiers, lecture réelle de PDF inventés, choix et arrêt de la caméra |
| `npm run build` | Build de production |

Les tests utilisent `node --test`, qui exécute directement le TypeScript avec
Node.js 24.

## Données

Les tickets des tests et des exemples sont inventés. N’ajoutez au dépôt aucun
document réel, aucune photo de ticket et aucun texte reconnu sur un vrai document.

Les PDF des tests sont construits par `tests/support/pdf.ts`. Les fichiers à
essayer à la main sont dans `fixtures`.

## Parcours à vérifier à la main

1. `Essayer avec un exemple`, puis `Vérifier le document` : le paiement est
   `cohérent`.
2. Remplacer le total par `21,90` : l’ancien résultat disparaît, puis l’écart de
   `3,00 €` est affiché avec la mention `Corrigé par vous`.
3. `Saisir les informations` sans total : le total est signalé manquant. Avec `0`,
   il est affiché comme saisi.
4. `Effacer ce document` : le formulaire de départ est vide.
5. À 320 px de large : aucun défilement horizontal, et le champ actif n’est pas
   caché par le bouton principal.
6. Au clavier seul : tous les champs et boutons sont atteignables.
7. Importer `fixtures/ticket-fictif.pdf`, puis `Lire ce document` : les champs
   sont proposés et `Voir sur le document` encadre la bonne ligne.
8. Importer `fixtures/ticket-fictif.png` : seul `Saisir les informations` est
   proposé et l’image reste visible à côté du formulaire.
9. Importer un fichier d’un autre format : un message apparaît, le texte déjà
   saisi reste en place.
10. Outils du navigateur, onglet réseau : aucune requête ne part vers un autre
    site et aucune n’envoie de contenu.

Les écrans (caméra, import, aperçu, cadre) n’ont pas de test automatique dans le
dépôt.

## Caméra sur un ordinateur

À faire avec une vraie webcam, puis avec une seconde caméra branchée en USB.
Notez le système et le navigateur.

| Essai | Attendu |
| --- | --- |
| `Prendre une photo`, autoriser | L’image de la caméra s’affiche dans la page |
| Brancher une caméra pendant la visée | La liste `Caméra` apparaît ou s’allonge |
| Changer de caméra | L’image change, l’ancienne caméra s’éteint |
| Débrancher la caméra utilisée | Message, `Réessayer` revient à une autre caméra |
| `Photographier` | L’aperçu montre la photo, aucun voyant ne reste allumé |

## Caméra sur un téléphone

À faire sur un vrai appareil, Android Chrome et Safari sur iPhone, avec le site
en HTTPS. Notez le modèle, le système, le navigateur et l’adresse utilisée.

| Essai | Attendu |
| --- | --- |
| `Prendre une photo`, autoriser | La caméra arrière s’affiche dans la page |
| Choisir la caméra avant dans la liste, puis revenir | L’image change à chaque fois |
| `Photographier` | L’aperçu montre la photo dans le bon sens, le voyant s’éteint |
| `Reprendre la photo` | La caméra revient |
| `Fermer la caméra`, puis rouvrir | La caméra revient, un seul voyant à la fois |
| Changer d’application pendant la visée | La caméra s’arrête, `Réessayer` fonctionne |
| Refuser l’accès | Message, repli vers le choix d’une photo, saisie manuelle possible |

Les tests automatiques n’utilisent aucune caméra réelle.
