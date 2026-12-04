# Vérification d’une facture de soins

## Ce que fait l’écran

La personne recopie une facture de cabinet, de centre de santé, de clinique ou
d’hôpital : les dates du séjour ou des soins, puis chaque ligne avec son libellé
et son montant. L’application reconnaît certaines lignes à leur libellé et propose
une question à poser avant de payer.

Elle ne dit pas si une ligne est due. Elle ne calcule ni le remboursement ni la
part de la mutuelle, ne vérifie pas les tarifs des soins et ne connaît pas les
exonérations de la personne. Aucun nom ni numéro n’est demandé.

## Saisie

| Champ | Contenu |
| --- | --- |
| Date d’entrée ou des soins | Le premier jour du séjour, ou le jour des soins |
| Date de sortie | Le dernier jour d’un séjour, absent pour une consultation |
| Service de psychiatrie | Oui ou Non, pour le forfait journalier |
| Libellé, Montant | Une ligne de la facture, telle qu’elle est écrite |
| Total indiqué | Le total des lignes recopiées, s’il est écrit |

Une case vide veut dire « pas saisi ». Seules les valeurs saisies entrent dans les
contrôles. Une date de sortie antérieure à l’entrée est refusée.

## Lignes reconnues

Le libellé est lu sans majuscules, accents ni ponctuation. Une ligne n’est lue
que par un contrôle. Une ligne que rien ne reconnaît n’a pas de résultat : son
nombre est donné sous les résultats.

| Lignes | Exemples de libellés |
| --- | --- |
| Forfait journalier | `Forfait journalier`, `Forfait hospitalier`, `FJ` |
| Participation forfaitaire | `Participation forfaitaire`, `PF 24`, `Forfait actes lourds` |
| Frais hors soins | `Frais de dossier`, `Frais administratifs`, `Prise de rendez-vous`, `Annulation`, `Envoi des résultats`, `Remise du compte rendu`, `Archivage`, `Frais de tiers payant` |
| Prestations sur demande | `Chambre particulière`, `Télévision`, `Wi-Fi`, `Téléphone`, `Lit accompagnant`, `Forfait ambulatoire`, `Forfait confort` |

La liste est dans `apps/web/src/domain/invoice/labels.ts`. Un libellé
inhabituel n’est pas reconnu, et un mot peut parfois être pris dans un autre sens :
la question reste prudente.

## Contrôles

| Règle | Point signalé |
| --- | --- |
| F1 | Une ligne ressemble à des frais que la DGCCRF cite comme non facturables en plus des soins |
| F2 | Une prestation n’est facturable qu’à la demande du patient ; une chambre particulière, en plus, seulement sans raison médicale |
| F3 | Le forfait journalier dépasse un forfait par jour de séjour, ou n’est pas un nombre entier de jours |
| F4 | La participation forfaitaire dépasse son plafond |
| F5 | Le total indiqué diffère de la somme des lignes |

F3 : chaque jour du séjour compte, le jour de sortie compris. Le tarif est celui de
chaque jour, en psychiatrie ou non. Moins de jours que le séjour n’est pas une
question : une exonération, un transfert ou une journée sans nuit peuvent
l’expliquer. Pour un séjour qui traverse le 1er mars 2026, seul le maximum est
comparé.

F4 : le plafond retenu est celui du jour de sortie, sinon du jour d’entrée ou des
soins. Un montant inférieur n’est pas une question.

Les montants restent valables tant qu’un nouveau texte ne les change pas. Leur
date de vérification est écrite sous les résultats.

## Sources

Montants vérifiés le 2 décembre 2026.

- [Fiche DGCCRF « Facturation des professionnels et établissements de santé »](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/facturation-des-professionnels-et-etablissements-de-sante-quest-ce-qui-peut-vous-etre-facture)
  (25 mars 2026) : frais qui ne peuvent pas être facturés
- Article R. 162-27 du code de la sécurité sociale : prestations pour exigence
  particulière du patient, sans fondement médical
- [Arrêté du 27 février 2026](https://www.fhf.fr/sites/default/files/2026-03/joe_20260228_0051_0037_1.pdf) :
  forfait journalier de 23 € et de 17 € en psychiatrie au 1er mars 2026 (20 € et
  15 € depuis 2018)
- [Décret n° 2026-228 du 30 mars 2026](https://www.fhf.fr/sites/default/files/2026-04/joe_20260331_0077_0035.pdf) :
  participation forfaitaire plafonnée à 32 € au 1er avril 2026 (24 € depuis le
  1er janvier 2019, décret n° 2018-1257)

## Mettre à jour les montants

1. Ajouter une ligne datée dans `apps/web/src/domain/invoice/rates.ts`, sans
   effacer les anciennes : une facture plus ancienne en a besoin.
2. Changer `INVOICE_RATES_CHECKED_ON` et la date écrite ci-dessus.
3. Adapter `tests/invoice/rates.test.ts`, puis lancer `npm test`.

## À vérifier à la main

1. `Facture de soins`, `Remplir avec un exemple` : le résultat apparaît tout de
   suite, à droite sur un ordinateur, derrière `Voir` sur un téléphone. Quatre
   points `À demander` (forfait journalier, chambre, télévision, frais de dossier),
   la participation forfaitaire et le total `Cohérent`, une ligne non comparée.
2. Changer un libellé en `Frais d’archivage` : le résultat compte un point de plus.
3. Mettre une date de sortie avant l’entrée : un message apparaît sous le champ et
   le résultat dit qu’une valeur illisible n’est pas prise en compte.
4. Sur un téléphone, à la verticale : rien ne déborde sur le côté ; `Voir` ouvre le
   résultat par-dessus le formulaire, `Revenir à la saisie` le referme.
