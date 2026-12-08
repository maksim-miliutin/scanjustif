# Vérification d’un devis d’aides auditives

## Ce que fait l’écran

La personne recopie la partie « Offre 100 % santé » du devis normalisé d’un
audioprothésiste (annexe I de l’arrêté du 28 avril 2017, modèle du 29 août 2019) :
les dates, le prix de l’aide auditive de chaque oreille, les consommables et les
totaux. L’application compare chaque aide au prix limite de la classe I, vérifie le
délai de renouvellement oreille par oreille et refait les calculs.

Elle ne calcule ni le remboursement ni la part de la mutuelle, ne lit pas la partie
« Autre offre » et ne juge pas l’appareil. Aucun nom ni numéro n’est demandé.

## Saisie

| Champ | Contenu |
| --- | --- |
| Date du devis | La date d’émission |
| Valable jusqu’au | La date écrite, ou la case « Absent du devis » |
| Date de la prescription | La date de l’ordonnance écrite sur le devis, ou la case « Absent du devis » |
| Âge du patient | 20 ans et plus, ou moins de 20 ans (aussi pour une personne aveugle, à tout âge) |
| Offre 100 % santé vide | À cocher si cette partie du devis n’est pas remplie |
| Oreille droite, oreille gauche | Premier appareillage ou renouvellement, la date du précédent appareillage pour un renouvellement, le prix TTC |
| Consommables, piles et accessoires | Le prix TTC de la ligne |
| Total, Sécurité sociale, complémentaire, reste à charge | Les totaux de l’offre 100 % santé |

Une case vide veut dire « pas saisi ». Une oreille sans prix ni type d’appareillage
n’est pas vérifiée : une seule oreille peut avoir besoin d’un appareil. Une date de
validité antérieure à la date du devis est refusée, comme une date de précédent
appareillage postérieure.

## Contrôles

| Règle | Point signalé |
| --- | --- |
| A1 | Le devis est valable moins de deux mois, sa date est passée, ou elle n’est pas écrite |
| A2 | La date de la prescription manque sur le devis, ou elle est postérieure au devis |
| A3 | La partie « Offre 100 % santé » est vide |
| A4 | Le prix de l’aide d’une oreille dépasse le prix limite de la classe I |
| A5 | Un renouvellement arrive moins de quatre ans après le précédent appareil de cette oreille |
| A6 | Le total diffère de la somme des prix saisis |
| A7 | Le reste à charge diffère du total moins les deux remboursements |

A1 : le modèle de devis impose une validité d’au moins deux mois.

A2 : une aide auditive n’est remboursée que sur prescription médicale préalable,
dont le devis indique la date.

A3 : l’audioprothésiste doit toujours proposer une aide auditive 100 % santé. Quand
cette partie est cochée vide, rien d’autre de l’offre n’est comparé.

A4 : 950 € par oreille à partir de 20 ans, 1 400 € avant le 20e anniversaire ou
pour une personne aveugle. Sans l’âge, un prix au-dessus de 1 400 € est signalé,
un prix jusqu’à 950 € est cohérent, et entre les deux l’oreille n’est pas vérifiée.
Les consommables, piles et accessoires comptent dans le total mais ne sont pas
comparés : leur prix de vente n’est limité que pour certains patients. Un devis
antérieur au 1er janvier 2021 n’est pas comparé.

A5 : l’Assurance Maladie ne prend en charge un renouvellement qu’après quatre ans,
comptés entre les dates de facturation de l’ancien et du nouvel appareil. Le nouvel
appareil n’étant pas facturé avant le devis, la date du devis sert de repère. Quatre
ans après un 29 février, c’est le 29 février suivant.

A6 et A7 : comparaison exacte, au centime.

## Un second avis

Quand au moins un contrôle est `À demander`, une carte « Un second avis ? » suit les
contrôles, avec le lien « Trouver un autre audioprothésiste à Paris » et une phrase qui
rappelle que la carte donne des adresses d’annuaires publics, sans classement ni
recommandation. Un résultat qui n’a que des points `Cohérent` ou `Non vérifié` ne propose
rien. Le lien ouvre [la carte des soins](CARE-MAP.md#page) sur `Audioprothésistes`, dans
tous les arrondissements ; le devis reste tel qu’il était, et le bouton de retour du
navigateur ramène à la saisie. Le bloc est le même que celui du
[devis dentaire](DENTAL-QUOTE.md#un-second-avis).

## Limites

Le devis porte des codes de regroupement, pas les codes LPP : rien n’est comparé
par code. La partie « Autre offre » (classe II) n’est pas lue. La LPP du
2 décembre 2026 affiche une date de fin de prise en charge au 16 novembre 2023 pour
les codes des aides auditives, alors que les pages de l’Assurance Maladie de 2026
donnent les mêmes montants : ce sont elles qui servent de référence.

## Sources

Prix limites vérifiés le 5 décembre 2026.

- [Aides auditives : quelle prise en charge ?](https://www.ameli.fr/assure/remboursements/rembourse/soins-protheses-dentaires-optique-audition/protheses-auditives),
  Assurance Maladie, 20 février 2026 : prix limites, prescription, renouvellement
  après quatre ans
- [Aide auditive dans le cadre du 100 % Santé](https://www.ameli.fr/professionnel-de-la-lpplatm/exercice-professionnel/facturation/aide-auditive-dans-le-cadre-du-100-sante),
  Assurance Maladie, 4 octobre 2023 : prix limites et bases de remboursement depuis
  le 1er janvier 2021
- [Liste des produits et prestations (LPP), version du 2 décembre 2026](https://www.ameli.fr/sites/default/files/Documents/LPP%2002-12-26.pdf) :
  aides auditives de classe I, jusqu’au 20e anniversaire et après
- [Arrêté du 29 août 2019](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000039050692) :
  modèle du devis normalisé, validité d’au moins deux mois

## Mettre à jour les prix limites

1. Changer les montants dans `apps/web/src/domain/hearing/limits.ts`. Un changement
   daté demande de garder les anciens montants pour les devis plus anciens.
2. Changer `HEARING_LIMITS_CHECKED_ON` et la date écrite ci-dessus.
3. Adapter `tests/hearing/limits.test.ts`, puis lancer `npm test`.

## À vérifier à la main

1. `Devis d’aides auditives`, `Remplir avec un exemple` : le résultat apparaît
   tout de suite, à droite sur un ordinateur, derrière `Voir` sur un téléphone.
   L’oreille gauche `À demander` (990 € pour 950 €), tout le reste `Cohérent`.
2. `Âge du patient` sur `Non saisi` : l’oreille gauche passe en `Non vérifié` et
   demande l’âge. Revenir à `20 ans et plus`.
3. Oreille droite, `Premier appareillage` : la date du précédent appareillage
   disparaît. `Renouvellement` : elle revient. La changer pour une date de moins
   de quatre ans avant le devis : l’oreille droite reçoit sa question et le champ
   est marqué.
4. Cocher `Cette partie du devis est vide` : les champs de l’offre disparaissent et
   l’offre reçoit sa question. Décocher : les valeurs reviennent.
5. Sur un téléphone de 320 pixels de large : la liste montre les cinq documents
   sans leur ligne de description, et rien ne déborde sur le côté du formulaire.
6. Avec l’exemple, le résultat finit par « Un second avis ? » et le lien « Trouver un
   autre audioprothésiste à Paris » : il ouvre la carte des soins sur `Audioprothésistes`,
   sans arrondissement, et le retour ramène au devis. Avec `Âge du patient` sur
   `Non saisi`, plus aucun contrôle n’est `À demander` et le lien a disparu.
