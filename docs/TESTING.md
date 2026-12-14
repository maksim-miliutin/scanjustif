# Tests

## Commandes

À exécuter dans `apps/web`.

| Commande | Ce qui est vérifié |
| --- | --- |
| `npm run typecheck` | Types de l’application, de la configuration et des tests |
| `npm test` | Règles de lecture et de contrôle, textes affichés, formats et tailles de fichiers, lecture réelle de PDF inventés, choix et arrêt de la caméra, rotation et rognage, annulation d’une lecture, copie des fichiers du moteur, contrôles du devis dentaire et listes des limites et des bases, contrôles du devis d’optique et prix limites de la classe A, contrôles du devis d’aides auditives, prix limites de la classe I et délai de renouvellement, tête des résultats et questions copiées, champs marqués par une question, sphère et cylindre réglés par quarts, contrôles de la facture de soins, libellés et montants officiels, lecture du tableau d’un devis en PDF ou sur des réponses enregistrées du moteur de lecture d’image, contraste des couleurs des deux thèmes, choix du thème et script qui le relit avant l’affichage, adresses des documents et anciennes adresses en `#`, titre et description de chaque page, pages dessinées à la construction (tête, échappement, JSON-LD, plan du site, robots) |
| `npm run build` | Build de production : le site, puis chaque page dessinée d’avance avec sa tête, `sitemap.xml` et `robots.txt` |
| `npm run test:e2e` | Le site construit, dans de vrais navigateurs |

Les tests utilisent `node --test`, qui exécute directement le TypeScript avec
Node.js 24.

## Tests dans un navigateur

Ils sont dans `e2e` et utilisent Playwright. Une fois, installer les navigateurs,
puis construire le site avant chaque essai.

```bash
npx playwright install chromium webkit
npm run build
npm run test:e2e
```

Sur GitHub, ces tests tournent dans le job `browser` de `check`, et dans le job `build` de
`deploy`, sur Ubuntu 24.04 (une image nommée, pas `ubuntu-latest`, que GitHub change
sans prévenir). L’installation des navigateurs y a sa propre limite de 10 minutes : si
elle s’arrête, relancer le job (`Re-run failed jobs`) suffit, le code n’y est pour rien.

Cinq cibles : un ordinateur avec Chromium, trois iPhone simulés avec WebKit (le
plus petit encore vendu, l’iPhone SE de troisième génération, 375 px ; la taille
la plus courante, l’iPhone 13, 390 px ; le plus grand, l’iPhone 16 Pro Max, 440 px)
et un téléphone Android simulé avec Chromium. « Toutes » désigne les cinq.

| Vérification | Cibles |
| --- | --- |
| À 320 px, les six documents de la liste sont visibles sans défiler ; la ligne sous chaque titre est masquée, le lien la garde comme description | Toutes |
| Les documents de la liste sont l’un sous l’autre, chacun dessiné dans sa couleur ; la page d’un document a les titres du site | Toutes |
| Un document s’ouvre depuis la liste et depuis son adresse, avec ou sans la dernière barre ; son titre reçoit le curseur, la tête de la page change avec lui, le bouton Retour revient à la liste | Toutes |
| Une ancienne adresse en `#devis-optique` ouvre le document sous sa nouvelle adresse | Toutes |
| Sans JavaScript, chaque adresse répond 200 avec son titre, sa description, son adresse canonique, son seul `h1` et son JSON-LD ; les liens de la liste se suivent | Toutes |
| Le navigateur reprend la page dessinée à la construction sans la redessiner | Toutes |
| `sitemap.xml` liste les sept pages, `robots.txt` le donne | Toutes |
| Le nom du site est dans la barre, le seul `h1` est le titre de la page | Toutes |
| Ouvert au clavier, le titre d’une page reçoit le curseur sans cadre ; une ligne de la liste garde le sien | Toutes |
| La page suit le thème de l’appareil ; le bouton de la barre passe au thème sombre puis au clair, et le choix reste après un rechargement | Toutes |
| À 320 px, tous les moyens de commencer un ticket sont visibles sans défiler | Toutes |
| Un PDF avec texte remplit le formulaire, un montant illisible reçoit le curseur, et le contrôle est cohérent | Toutes |
| Une image est lue par le vrai Tesseract.js servi par le site | Toutes |
| Une photo de 24 mégapixels s’ouvre, réduite à 16 | Toutes |
| Changer de caméra, photographier, la caméra s’éteint | Chromium, caméras de test |
| Résultat : la question vient d’abord, les points cohérents sont repliés et s’ouvrent, `Copier les questions` copie les questions numérotées | Chromium |
| Devis : pendant la visée, le bouton Retour ne quitte pas la page ; la caméra s’éteint à la fermeture et à la prise de vue, puis l’image de test, sans tableau, donne un message | Chromium, caméras de test |
| Devis : le résultat suit la saisie, un montant illisible est signalé et laissé de côté, les valeurs restent après un passage par le ticket | Toutes |
| À 320 px, le formulaire et le résultat du devis ne débordent pas | Toutes |
| Les icônes et l’image d’aperçu des liens sont servies | Toutes |
| Devis : une lecture annulée ne change rien, une image sans tableau donne un message, la photo inventée remplit le formulaire avec le vrai Tesseract.js | Toutes |
| Devis : la photo inventée, tournée d’un quart de tour, est relue dans le bon sens | Toutes |
| `Choisir un fichier`, en français quelle que soit la langue de l’appareil, ouvre le choix du fichier au toucher et au clavier | Toutes |
| Chaque contrôle d’un résultat, ticket ou devis, porte sa marque dans la marge | Toutes |
| Devis : le PDF inventé remplit le formulaire ; le résultat n’apparaît qu’après `J’ai comparé les valeurs`, et le curseur va sur son titre | Toutes |
| Devis d’optique : le résultat suit la saisie ; l’exemple donne sa question, un verre sans correction n’est pas vérifié, une offre cochée vide reçoit sa question et la saisie revient, un cylindre illisible n’est signalé qu’une fois le champ quitté | Toutes |
| Devis d’optique : le prix du verre en question est marqué dans le formulaire, et ne l’est plus une fois corrigé ; trois `−` sur la sphère changent le prix limite du verre | Toutes |
| Sur un téléphone, `Voir` ouvre le résultat en fenêtre, le curseur va sur son titre, Échap la ferme et rend le curseur à `Voir` ; sur un ordinateur, le résultat est à côté du formulaire | Toutes |
| À 320 px, le formulaire et le résultat du devis d’optique ne débordent pas | Toutes |
| Devis d’aides auditives : l’exemple donne sa question et marque le prix de l’oreille gauche ; sans l’âge, un prix entre 950 € et 1 400 € n’est pas vérifié ; la date du précédent appareillage n’apparaît que pour un renouvellement et revient avec lui ; un renouvellement trop tôt reçoit sa question ; une offre cochée vide reçoit sa question et la saisie revient ; un prix illisible n’est signalé qu’une fois le champ quitté | Toutes |
| À 320 px, le formulaire et le résultat du devis d’aides auditives ne débordent pas | Toutes |
| Facture : le résultat suit la saisie ; l’exemple donne ses questions, une ligne est lue par son libellé, une date de sortie avant l’entrée est signalée et laissée de côté, la saisie reste après un passage par le devis | Toutes |
| À 320 px, le formulaire et le résultat de la facture ne débordent pas | Toutes |

Après chaque essai : aucune erreur dans la page, aucun fichier manquant, aucune
requête vers un autre site ni envoi de données, rien d’écrit dans le navigateur
hormis le thème choisi.

`E2E_ENGINES=chromium` limite les cibles. `E2E_URL` vise un site déjà en ligne.

Le premier écran dépend de la police. Sur GitHub, la police par défaut est DejaVu
Sans, plus large que celles de Windows ou de macOS : un texte qui tient sur une
ligne ailleurs y passe sur deux. Un texte ajouté au-dessus des boutons de départ
se vérifie donc aussi avec elle.

D’autres essais regardent l’apparence là où elle porte un sens : chaque document de la
liste a une couleur à lui, dans son dessin, et la carte des soins se tient à côté de la
liste sur un ordinateur (en restant en vue quand la page défile) et au-dessus sur un
téléphone.

Le workflow `check` lance tout cela à chaque pull request.

WebKit de Playwright n’est pas Safari sur un iPhone : la caméra, la photothèque et
la mémoire d’un vrai appareil se vérifient à la main.

## Données

Les tickets et les devis des tests et des exemples sont inventés. N’ajoutez au
dépôt aucun document réel, aucune photo de ticket et aucun texte reconnu sur un
vrai document.

`fixtures/receipts.json` réunit des tickets inventés avec les valeurs attendues.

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
7. Importer `fixtures/ticket-fictif.pdf`, puis `Lecture sur cet appareil` : les
   champs sont proposés et `Voir sur le document` encadre la bonne ligne.
8. Importer `fixtures/ticket-fictif.png`, puis `Lecture sur cet appareil` : la
   progression s’affiche, les champs sont proposés. Comparer chaque valeur et
   vérifier que le cadre tombe sur la bonne ligne.
9. Même image : `Tourner à droite`, rogner le haut, puis lire. Le cadre reste sur
   la bonne ligne de l’image préparée.
10. Pendant une lecture, `Annuler` : l’aperçu reste, aucun champ n’apparaît plus
    tard, une nouvelle lecture fonctionne.
11. Importer un fichier d’un autre format : un message apparaît, le texte déjà
    saisi reste en place.
12. Outils du navigateur, onglet réseau : aucune requête ne part vers un autre
    site et aucune n’envoie de contenu.
13. Thème sombre de l’appareil : textes, champs, marques des résultats et bande du
    haut restent lisibles.
14. Zoom du navigateur à 200 % : rien ne se chevauche, la page ne défile pas de
    côté au-delà de ce qu’impose la largeur.
15. Sur un iPhone : la police du site s’affiche, `Choisir un fichier` propose
    photothèque, appareil photo et fichiers.

Les tests de `npm test` utilisent un moteur de lecture simulé. Les tests dans un
navigateur ne lisent qu’un ticket inventé et très net : la qualité sur de vrais
documents se juge avec les essais 8 à 10.

Les essais à la main du devis dentaire sont dans
[Vérification d’un devis dentaire](DENTAL-QUOTE.md#à-vérifier-à-la-main), ceux du
devis d’optique dans
[Vérification d’un devis d’optique](OPTICAL-QUOTE.md#à-vérifier-à-la-main), ceux du
devis d’aides auditives dans
[Vérification d’un devis d’aides auditives](HEARING-QUOTE.md#à-vérifier-à-la-main), ceux de
la facture dans
[Vérification d’une facture de soins](HEALTH-INVOICE.md#à-vérifier-à-la-main).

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

## Photos sur un iPhone

| Essai | Attendu |
| --- | --- |
| Choisir une photo de la photothèque prise au format HEIC | Elle s’ouvre dans l’aperçu |
| Choisir une photo de 24 ou 48 mégapixels | Elle s’ouvre, sans fermeture de l’onglet |
| `Lecture sur cet appareil` sur cette photo | La lecture se termine, les champs sont proposés |
| Choisir un PDF depuis l’application Fichiers | La première page s’affiche |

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
