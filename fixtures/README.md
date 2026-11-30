# Exemples

Documents inventés. Le commerçant, l’adresse, les articles et les montants
n’existent pas. N’ajoutez ici aucun document réel.

| Fichier | Contenu |
| --- | --- |
| `ticket-fictif.pdf` | Ticket d’une page avec texte |
| `ticket-fictif.png` | Le même ticket en image |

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
