# Lecture d’un ticket de caisse

Les règles travaillent sur des lignes de texte. Les libellés sont comparés en
majuscules et sans accents. Le texte affiché reste celui du document.

## Montants

- Un montant imprimé a deux décimales, après une virgule ou un point. Une espace
  peut séparer les milliers.
- Les dates, numéros de téléphone, taux et poids ne sont pas des montants.
- Une lettre qui ressemble à un chiffre (`O`, `B`, `I`, `l`) rend le montant
  douteux : il est montré à la personne, jamais retenu seul.
- Un libellé sans montant est relié à la ligne suivante si celle-ci ne contient
  qu’un montant.

## Rôle d’une ligne

Une ligne prend le premier rôle qui correspond, dans cet ordre.

| Ordre | Rôle | Libellés |
| --- | --- | --- |
| 1 | Fidélité, ignorée | FIDELITE, CAGNOTTE, BONUS, POINTS |
| 2 | Préautorisation, ignorée | PRE-AUTORISATION, PREAUTORISATION |
| 3 | Monnaie rendue | RENDU, RENDUES, A RENDRE, MONNAIE |
| 4 | Sous-total | SOUS-TOTAL, TOTAL AVANT REMISE |
| 5 | Remise | REMISE, REDUCTION, RABAIS, sauf avec APRES |
| 6 | Montant remis | ESPECES, CHEQUE, TITRE RESTAURANT, TICKET RESTAURANT |
| 7 | Total | TOTAL TTC, MONTANT TTC, TOTAL APRES REMISE ; TOTAL, NET ou MONTANT suivi de A PAYER ou A REGLER ; A PAYER ou A REGLER en début de ligne |
| 8 | Carte | CB, CARTE, VISA, MASTERCARD, SANS CONTACT |
| 9 | Taxes, ignorées | TVA, HT, TAXE |
| 10 | Total simple | TOTAL |

## Choix du total

1. Les lignes au rôle « Total ». Des valeurs différentes sont toutes montrées.
2. Sinon le `TOTAL` simple, proposé seulement s’il égale la somme payée (montant
   remis et carte, moins la monnaie) ou le sous-total moins la remise.
3. Sinon le montant payé par carte, à vérifier.
4. Sinon le total est inconnu.

Sous-total, remise, montant remis, carte et monnaie ne sont proposés que s’ils
figurent sur une seule ligne.

## Commerçant

Cherché dans les six premières lignes, au-dessus du premier prix. Sont écartés :
formules de politesse, numéros de caisse ou de ticket, SIRET et TVA, téléphone et
site, adresse, paiement par carte, titres de colonnes au-dessus des articles et
mention `VENTE AU COMPTOIR`. Proposé seulement s’il reste une seule ligne.
`TOTAL` seul n’écarte pas une ligne : c’est aussi une enseigne de stations-service.

## Date

Formats `JJ/MM/AAAA` avec `/`, `.` ou `-`, ou mois en lettres, entier ou abrégé
(`janv.`, `fév.`, `sept.`…). Les lignes de validité, de retour, d’échange, de
réimpression et d’offre sont écartées. Une ligne qui porte `DATE` ou une heure est
préférée. Une année à deux chiffres reste à vérifier.

## Devise

L’euro est proposé quand `€` ou `EUR` est imprimé sans autre devise. CHF, GBP et
USD restent à vérifier. Sans indication, la lecture laisse la devise inconnue : le
formulaire propose alors `EUR`, marqué `Euro par défaut`, à confirmer comme les
autres valeurs. Une devise disputée reste vide.

## Contrôles

| Identifiant | Calcul | Déclenché par |
| --- | --- | --- |
| `cash-change` | montant remis + carte − monnaie rendue = total | montant remis ou monnaie |
| `subtotal-discount` | sous-total − remise = total | sous-total ou remise |

Le résultat est `consistent`, `needs-review` avec l’écart, ou `incomplete` avec
les champs manquants. Un champ resté à vérifier rend le contrôle incomplet. Quand
rien ne peut être comparé au total, aucune cohérence n’est annoncée.

## Limites

- Les règles n’ont été essayées que sur des textes inventés, dont les tickets de
  `fixtures/receipts.json`. Ceux-ci n’ont ni adresse, ni SIRET, ni téléphone.
- Un nom d’article imprimé sans prix, en haut du ticket, est proposé avec le nom
  du magasin : la personne choisit.
- La somme des articles et la TVA ne sont pas vérifiées.
- Plusieurs remises ou plusieurs lignes de paiement ne sont pas additionnées.
- Une quantité placée juste avant un prix à trois chiffres (`2 100,00`) est lue
  comme un seul montant, `2 100,00`.
- Un nom de magasin imprimé seulement en logo reste inconnu.
