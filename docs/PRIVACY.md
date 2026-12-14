# Confidentialité

Ce document décrit la version actuelle. Il n’existe pas encore de mode serveur.

## Ce qui se passe avec un document

- Le fichier choisi est lu dans la page, sur l’appareil. Il n’est envoyé nulle
  part.
- Le texte d’un PDF est lu avec PDF.js. Une image est ouverte par le décodeur du
  navigateur.
- La reconnaissance de texte est faite par Tesseract.js, dans le navigateur. Le
  moteur est arrêté après chaque lecture.
- Le texte collé ou saisi reste lui aussi dans la page.

## Devis dentaire

Les valeurs recopiées restent dans la page. Aucun nom, date de naissance, numéro
de sécurité sociale, numéro de contrat ni identifiant du praticien n’est demandé.

Un devis en PDF est lu par PDF.js dans la page, comme un ticket. Une photo ou un
PDF scanné est lu par Tesseract.js, servi par le site, comme la photo d’un ticket.
Seuls le tableau des actes, ses totaux et deux dates passent dans le formulaire. Le
texte et l’image du fichier, dont l’identité du patient, ne sont ni affichés ni
gardés : ils disparaissent avec la lecture. Pendant la lecture, l’autre type de
document n’est pas proposé ; `Annuler` arrête le moteur.
Les contrôles utilisent une liste incluse dans l’application, sans requête.

`Copier la question` place dans le presse-papiers une question toute faite, sans
valeur du devis.

## Devis d’optique

Les dates, les prix et la correction recopiés restent dans la page. Aucun nom ni
numéro n’est demandé. Les prix limites sont inclus dans l’application, sans
requête. `Copier la question` ne copie aucune valeur du devis.

## Devis d’aides auditives

Les dates, les prix et l’âge recopiés restent dans la page, comme le choix
« moins de 20 ans, ou cécité ». Aucun nom ni numéro n’est demandé. Les prix
limites sont inclus dans l’application, sans requête. `Copier la question` ne
copie aucune valeur du devis.

## Facture de soins

Les dates et les lignes recopiées restent dans la page. Aucun nom ni numéro n’est
demandé. Les contrôles utilisent des montants inclus dans l’application, sans
requête. `Copier la question` ne copie aucune valeur de la facture.

## Questions copiées

`Copier les questions` place dans le presse-papiers les questions à poser,
numérotées, chacune avec le numéro de sa ligne ou le nom de la partie, et le nom
du contrôle. Aucun montant, code, libellé ni date saisis n’y figurent.

## Caméra

La caméra n’est demandée qu’après `Prendre une photo`, ou `Photographier le devis`
sur l’écran du devis. Elle s’éteint à la prise de
vue, à la fermeture, au changement de caméra et quand la page est masquée. Seule
l’image fixe est gardée, dans la page. Le son n’est pas demandé. La liste des
caméras sert au choix à l’écran : ni la liste ni le choix ne sont enregistrés.

L’appareil photo de l’appareil, proposé en repli, est une autre application : elle
peut enregistrer la photo dans la galerie selon ses réglages.

## Requêtes réseau

La page ne télécharge que des fichiers de son propre site : l’application et ses
polices, puis,
au premier PDF choisi, PDF.js et ses fichiers (polices, tables de caractères,
modules wasm), et à la première lecture d’une image, Tesseract.js, ses fichiers de
calcul et le modèle français. Ces requêtes ne contiennent ni le document ni ce qui
y est lu.

L’adresse de la page ne change que pour dire quel document est ouvert, par exemple
`/devis-dentaire/`. Elle ne contient aucune valeur saisie ou lue. Ouvrir un document
depuis la liste ne recharge pas la page : rien n’est demandé au serveur pour cela.

Comme pour tout site, l’hébergeur voit les requêtes de chargement de la page.
Avec GitHub Pages, GitHub enregistre l’adresse IP des visiteurs pour des raisons
de sécurité.

## Conservation

L’application n’écrit dans le navigateur qu’une chose : le thème clair ou sombre
choisi avec le bouton de la barre, sous la clé `scanjustif-theme` du stockage local.
Elle ne l’écrit que si l’on appuie sur ce bouton. Aucun document, aucune valeur
saisie et aucune adresse cherchée n’y vont ; ni cookie, ni base de données. Effacer
les données du site dans le navigateur retire ce choix, et la page suit de nouveau le
thème de l’appareil. Le navigateur peut garder en cache les fichiers du site.

`Effacer ce document`, `Annuler`, `Reprendre la photo` et le rechargement de la
page retirent le document, son image et ses lignes. `Effacer ce devis`, `Effacer cette
facture` et le rechargement retirent les valeurs saisies. La mémoire est ensuite libérée par le
navigateur, à son rythme.

## Hors de portée de l’application

Le fichier d’origine, les captures d’écran et les extensions du navigateur
restent sous la responsabilité de la personne qui utilise l’appareil.
