# Architecture

## État actuel

L’application est un site statique React et TypeScript dans `apps/web`. Elle
n’envoie aucun document, n’enregistre rien dans le navigateur et n’écrit rien
dans la console. Un rechargement de la page efface le document.

## Dossiers de `apps/web`

| Dossier | Contenu |
| --- | --- |
| `src/domain/documents` | Format d’un document lu, montants, dates, état d’un champ |
| `src/domain/receipts` | Ticket de caisse : lecture, confirmation, contrôles |
| `src/features/capture` | Import d’un fichier et aperçu avant lecture |
| `src/features/review` | Image de la page et cadre autour d’une ligne |
| `src/features/receipt` | Écran du ticket de caisse et ses textes |
| `src/integrations` | PDF.js et décodeur d’images du navigateur |
| `scripts` | Copie des fichiers de bibliothèques dans `public` |
| `src/examples` | Documents inventés pour la démonstration |
| `tests` | Tests des règles et des textes affichés |

Le dossier `domain` ne dépend ni de React ni du navigateur.

## Chaîne de traitement

1. Le texte collé ou le texte d’un PDF devient une liste de lignes identifiées
   (`DocumentPage`).
2. `parseReceipt` propose des champs, chacun relié à ses lignes sources.
3. La personne corrige le formulaire, puis `confirmReceipt` confirme les champs.
4. `checkReceipt` compare uniquement les champs confirmés.

Les lecteurs prévus (Tesseract.js, PaddleOCR) devront produire le même format de
page. Aucun n’est encore branché.

## Fichiers importés

1. `checkFile` reconnaît le format aux premiers octets, pas à l’extension, et
   applique les limites de taille.
2. Le fichier est ouvert par PDF.js ou par le décodeur du navigateur, qui
   respecte l’orientation EXIF. La limite de pages est vérifiée. Une photo de plus
   de 16 mégapixels est réduite à cette taille ; au-delà de 64, elle est refusée.
3. La page choisie est dessinée dans un canvas. Le texte d’un PDF est utilisé
   s’il contient au moins dix lettres ou chiffres.
4. Les coins d’une ligne vont de 0 à 1 depuis le coin haut gauche de l’image
   affichée, rotation de la page comprise. Le cadre est dessiné par-dessus.

Chaque nouvelle demande et chaque effacement augmentent un compteur. Une réponse
à une demande plus ancienne est ignorée et son fichier est refermé.

## PDF.js

La version `legacy` est utilisée, pour des navigateurs moins récents. Elle n’est
téléchargée qu’au premier PDF choisi. `scripts/copy-assets.mjs` copie ses polices,
tables de caractères et modules wasm dans `public/pdfjs` avant `dev` et `build`.
L’hébergement doit servir les fichiers `.mjs` avec un type JavaScript.

## États d’un champ

| État | Sens |
| --- | --- |
| `missing` | Rien de lu ou de saisi |
| `suggested` | Lu sur le document, à relire |
| `needs-review` | Valeurs concurrentes ou douteuses, la personne choisit |
| `confirmed` | Validé par la personne |

Un montant est un nombre entier de centimes. Un montant inconnu n’est pas zéro.
Une date est un jour civil `AAAA-MM-JJ`, sans fuseau horaire.
