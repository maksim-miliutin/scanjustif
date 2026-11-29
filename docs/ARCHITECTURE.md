# Architecture

## État actuel

L’application est un site statique React et TypeScript dans `apps/web`. Son code
n’envoie aucune requête, n’enregistre rien dans le navigateur et n’écrit rien
dans la console. Un rechargement de la page efface le document.

## Dossiers de `apps/web`

| Dossier | Contenu |
| --- | --- |
| `src/domain/documents` | Format d’un document lu, montants, dates, état d’un champ |
| `src/domain/receipts` | Ticket de caisse : lecture, confirmation, contrôles |
| `src/features/receipt` | Écran du ticket de caisse et ses textes |
| `src/examples` | Documents inventés pour la démonstration |
| `tests` | Tests des règles et des textes affichés |

Le dossier `domain` ne dépend ni de React ni du navigateur.

## Chaîne de traitement

1. Le texte devient une liste de lignes identifiées (`DocumentPage`).
2. `parseReceipt` propose des champs, chacun relié à ses lignes sources.
3. La personne corrige le formulaire, puis `confirmReceipt` confirme les champs.
4. `checkReceipt` compare uniquement les champs confirmés.

Les lecteurs prévus (texte d’un PDF, Tesseract.js, PaddleOCR) devront produire
le même format de page. Aucun n’est encore branché.

## États d’un champ

| État | Sens |
| --- | --- |
| `missing` | Rien de lu ou de saisi |
| `suggested` | Lu sur le document, à relire |
| `needs-review` | Valeurs concurrentes ou douteuses, la personne choisit |
| `confirmed` | Validé par la personne |

Un montant est un nombre entier de centimes. Un montant inconnu n’est pas zéro.
Une date est un jour civil `AAAA-MM-JJ`, sans fuseau horaire.
