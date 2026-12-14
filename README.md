# ScanJustif

Scannez vos documents. Vérifiez les montants et les dates.

Application web en français destinée à lire et vérifier des tickets de caisse,
des factures et devis, des documents de santé et des arrêts de travail.

Adresse : `https://scanjustif.org`, publiée par le workflow `deploy`.

## État actuel

Version en cours de développement. Le premier écran liste cinq documents : le
devis dentaire, le devis d’optique, le devis d’aides auditives et la facture de
soins, côté santé, puis le ticket de caisse. Chacun a son adresse, par exemple
`https://scanjustif.org/devis-dentaire/`, et sa page est écrite d’avance avec son titre et
son texte, lisible par un moteur de recherche avant tout script.

Ticket de caisse :

- Un PDF qui contient du texte, ou un texte collé : l’application propose les
  champs, montre leurs sources et compare les montants confirmés.
- Une photo, une image ou un PDF numérisé : après `Lecture sur cet appareil`, le
  texte est reconnu avec Tesseract.js, dans le navigateur. On peut d’abord tourner
  et rogner l’image. La saisie à la main reste toujours possible.
- Quand le document ne donne pas de devise, le formulaire propose l’euro.

La qualité de la reconnaissance n’a pas encore été mesurée sur de vrais tickets :
chaque valeur est à comparer avec le document.

Devis dentaire :

- Un devis en PDF, scanné ou photographié remplit le formulaire, sur l’appareil.
  `Photographier le devis` ouvre la caméra de la page. Chaque valeur est à
  comparer avec le document, surtout sur une image.
- L’application les compare entre elles et avec les listes officielles des
  honoraires limites et des bases de remboursement, puis propose des questions
  à poser au dentiste. Voir
  [Vérification d’un devis dentaire](docs/DENTAL-QUOTE.md).

Devis d’optique :

- La partie « Offre 100 % santé » du devis se saisit à la main, avec si possible
  la correction de l’ordonnance pour chaque verre.
- L’application vérifie la validité du devis, la présence de l’offre 100 % santé,
  les prix limites de la classe A et les totaux. Voir
  [Vérification d’un devis d’optique](docs/OPTICAL-QUOTE.md).

Devis d’aides auditives :

- La partie « Offre 100 % santé » du devis se saisit à la main, oreille par
  oreille, avec l’âge du patient et, pour un renouvellement, la date du précédent
  appareillage.
- L’application vérifie la validité du devis, la date de la prescription, la
  présence de l’offre 100 % santé, les prix limites de la classe I, le délai de
  quatre ans d’un renouvellement et les totaux. Voir
  [Vérification d’un devis d’aides auditives](docs/HEARING-QUOTE.md).

Facture de soins :

- Les dates du séjour et les lignes de la facture se saisissent à la main.
- Les lignes reconnues à leur libellé reçoivent une question : frais hors soins,
  prestations sur demande, forfait journalier, participation forfaitaire, total.
  Voir [Vérification d’une facture de soins](docs/HEALTH-INVOICE.md).

Les autres types de documents ne sont pas encore disponibles. Les documents et les
valeurs saisies ne quittent pas la page et un rechargement efface tout.

## Caméra et photos

Sur ordinateur, la page utilise la webcam ou une caméra branchée en USB. Sur un
téléphone, elle commence par la caméra arrière. Quand l’appareil en a plusieurs,
la liste `Caméra` permet d’en changer.

La caméra de la page demande une adresse sécurisée : `localhost` sur l’ordinateur,
ou HTTPS. Depuis un téléphone, une adresse en `http://` sur le réseau local ne
suffit pas. La page propose alors de choisir ou de prendre une photo avec
l’appareil.

Une photo déjà prise s’importe avec le choix de fichier : JPG, PNG ou WebP
jusqu’à 20 Mio et 64 mégapixels. Les PDF vont jusqu’à 10 pages et 20 Mio.

## Prérequis

Node.js 24 (voir `.nvmrc`) et npm.

## Commandes

À exécuter dans `apps/web`.

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installer les dépendances selon `package-lock.json` |
| `npm run dev` | Serveur de développement, `http://localhost:5173` |
| `npm run typecheck` | Vérification TypeScript |
| `npm test` | Tests |
| `npm run build` | Build de production dans `apps/web/dist` |
| `npm run preview` | Servir le build, `http://localhost:4173` |
| `npm run test:e2e` | Essayer le build dans un navigateur, voir [Tests](docs/TESTING.md) |

L’intégration continue est décrite dans `.github/workflows/check.yml`. La
publication, lancée à la main, est décrite dans [Publication](docs/DEPLOYMENT.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Lecture d’un ticket de caisse](docs/RECEIPT-PARSING.md)
- [Vérification d’un devis dentaire](docs/DENTAL-QUOTE.md)
- [Confidentialité](docs/PRIVACY.md)
- [Tests](docs/TESTING.md)
- [Publication](docs/DEPLOYMENT.md)
- [Exemples inventés](fixtures/README.md)
