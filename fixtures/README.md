# Exemples

Documents inventés. Le commerçant, l’adresse, les articles et les montants
n’existent pas. N’ajoutez ici aucun document réel.

| Fichier | Contenu |
| --- | --- |
| `ticket-fictif.pdf` | Ticket d’une page avec texte |
| `ticket-fictif.png` | Le même ticket en image |
| `devis-fictif.pdf` | Devis dentaire de deux pages avec texte |
| `devis-fictif.png` | La page 2 du même devis en image, 1600 px de large, 16 niveaux de gris |

## Valeurs attendues

| Champ | Valeur |
| --- | --- |
| Commerçant | `ÉPICERIE DES TILLEULS` |
| Date d’achat | 28/11/2026 |
| Total TTC | 24,90 € (2490 centimes) |
| Montant remis | 30,00 € |
| Monnaie rendue | 5,10 € |
| Devise | `EUR` |

Le test `apps/web/tests/pdf/fixture.test.ts` vérifie ces valeurs sur le PDF. Sur
l’image, elles dépendent de la reconnaissance de texte et sont à comparer avec le
document.

## Tickets en lignes de texte

`receipts.json` contient 28 tickets de caisse et 2 tickets de carte. La ligne
`Fictif` marque chaque exemple ; le test la retire avant la lecture.

| Champ | Contenu |
| --- | --- |
| `kind` | `receipt` ou `card-slip` |
| `traits` | Les cas couverts par l’exemple |
| `lines` | Les lignes du ticket, de haut en bas |
| `expected` | Ce qu’une personne lit : montants en centimes, `null` si la valeur n’est pas imprimée, `candidates` si elle ne peut pas choisir |

Pour un ticket de carte, les valeurs attendues sont celles de l’opération.
L’application ne les lit pas encore : le test vérifie seulement qu’aucun total
d’achat n’est proposé.

Le test `apps/web/tests/receipts/samples.test.ts` compare chaque valeur. Il tient
la liste des champs à confirmer et des valeurs non trouvées : la modifier
volontairement quand une règle change.

Aucun de ces tickets ne porte d’adresse, de numéro SIRET, de téléphone ni de
site. La recherche du commerçant y est donc plus facile que sur un vrai ticket.

## Devis en PDF

`devis-fictif.pdf` suit la mise en page du modèle d’ameli : une première page avec
les dates, puis le tableau des actes, son total et une alternative. Le patient,
la mutuelle et les actes sont inventés. Il est construit par
`apps/web/tests/support/quote-pdf.ts` ; le test
`apps/web/tests/pdf/quote-fixture.test.ts` vérifie qu’il n’a pas changé et ce
qu’on en lit :

| Champ | Valeur |
| --- | --- |
| Date du devis | 20/11/2026 |
| Valable jusqu’au | 20/02/2027 |
| Lignes | `HBLD491`, `HBLD745`, `HN` (page 2) |
| Totaux | 850,00 €, 210,00 €, 126,00 €, 724,00 € |

L’alternative sous le total n’est pas lue.
