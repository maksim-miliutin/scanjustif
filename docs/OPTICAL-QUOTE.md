# Vérification d’un devis d’optique

## Ce que fait l’écran

La personne recopie la partie « Offre 100 % santé » du devis normalisé d’un
opticien (annexe II.1 de l’arrêté du 28 avril 2017, modèle du 29 août 2019) : les
dates, le prix de chaque ligne et les totaux. Pour chaque verre, elle peut ajouter
la correction de son ordonnance. L’application compare les prix aux prix limites
de la classe A et refait les calculs.

Elle ne calcule ni le remboursement ni la part de la mutuelle, ne lit pas la partie
« Autre offre » et ne juge pas l’équipement. Aucun nom ni numéro n’est demandé.

## Saisie

| Champ | Contenu |
| --- | --- |
| Date du devis | La date d’émission |
| Valable jusqu’au | La date écrite, ou la case « Absent du devis » |
| Offre 100 % santé vide | À cocher si cette partie du devis n’est pas remplie |
| Monture, adaptation, appairage, suppléments | Le prix TTC de la ligne |
| Verre droit, verre gauche | Le type de verre, le prix TTC et, si possible, la sphère et le cylindre de l’ordonnance |
| Sous-total, Sécurité sociale, complémentaire, reste à charge | Les totaux de l’offre 100 % santé |

Une case vide veut dire « pas saisi ». Une ligne sans prix n’est pas comparée.
Une date de validité antérieure à la date du devis est refusée. La sphère et le
cylindre s’écrivent comme sur l’ordonnance, par quarts de dioptrie : `-2,25`,
`+0,75`, `plan` pour zéro. Un cylindre sans valeur s’écrit `0`. Les boutons `−` et
`+` de chaque champ ôtent ou ajoutent un quart de dioptrie, à partir de zéro si le
champ est vide, sans dépasser 30 dioptries.

## Contrôles

| Règle | Point signalé |
| --- | --- |
| O1 | Le devis est valable moins de deux mois, sa date est passée, ou elle n’est pas écrite |
| O2 | La partie « Offre 100 % santé » est vide |
| O3 | Un prix de l’offre 100 % santé dépasse le prix limite de la classe A |
| O4 | Le sous-total diffère de la somme des prix saisis |
| O5 | Le reste à charge diffère du sous-total moins les deux remboursements |

O1 : le modèle de devis impose une validité d’au moins deux mois. Deux mois après
le 31 décembre, c’est le dernier jour de février.

O2 : l’opticien doit toujours proposer un équipement 100 % santé. Quand cette
partie est cochée vide, rien d’autre de l’offre n’est comparé.

O3 : monture 30 €, adaptation 10 €, appairage 15 € au plus (niveau 3). Le prix
limite d’un verre dépend de son type et de sa correction, comme dans la LPP : un
cylindre négatif est d’abord écrit en positif, une sphère positive avec un cylindre
est classée par la somme des deux. Sans la correction, un prix au-dessus du plus
haut prix limite du type est signalé, un prix sous le plus bas est cohérent, et
entre les deux le verre n’est pas vérifié. Les suppléments ne sont pas comparés :
leur prix limite dépend de leur nature. Un devis antérieur au 1er janvier 2020
n’est pas comparé.

O4 et O5 : comparaison exacte, au centime.

## Un second avis

Quand au moins un contrôle est `À demander`, une carte « Un second avis ? » suit les
contrôles, avec le lien « Trouver un autre opticien à Paris » et une phrase qui rappelle
que la carte donne des adresses d’annuaires publics, sans classement ni recommandation.
Un résultat qui n’a que des points `Cohérent` ou `Non vérifié` ne propose rien. Le lien
ouvre [la carte des soins](CARE-MAP.md#page) sur `Opticiens-lunetiers`, dans tous les
arrondissements ; le devis reste tel qu’il était, et le bouton de retour du navigateur
ramène à la saisie. Le bloc est le même que celui du [devis dentaire](DENTAL-QUOTE.md#un-second-avis).

## Limites

Le devis ne porte plus de code LPP : le verre est retrouvé par sa correction,
recopiée de l’ordonnance. Une erreur de saisie de la correction change le prix
limite comparé. Les prix limites sont ceux que la LPP associe aux codes de groupe ;
les codes individuels qui les remplacent depuis 2025 n’ont pas été comparés un à
un.

## Sources

Prix limites vérifiés le 3 décembre 2026.

- [Liste des produits et prestations (LPP), version du 2 décembre 2026](https://www.ameli.fr/sites/default/files/Documents/LPP%2002-12-26.pdf),
  titre II, chapitre 2, section 1 : verres, montures et prestations de classe A
- [Avis du 16 avril 2019](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000038377017)
  relatif à la tarification des dispositifs et des prestations d’optique médicale
- [Arrêté du 29 août 2019](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000039050692) :
  modèle du devis normalisé, validité d’au moins deux mois

## Mettre à jour les prix limites

1. Changer les lignes dans `apps/web/src/domain/optical/limits.ts`. Un changement
   daté demande de garder les anciens montants pour les devis plus anciens.
2. Changer `OPTICAL_LIMITS_CHECKED_ON` et la date écrite ci-dessus.
3. Adapter `tests/optical/limits.test.ts`, puis lancer `npm test`.

## À vérifier à la main

1. `Devis d’optique`, `Remplir avec un exemple` : le résultat apparaît tout de
   suite, à droite sur un ordinateur, derrière `Voir` sur un téléphone. Le verre
   gauche `À demander` (105 € pour 95 €), tout le reste `Cohérent`.
2. Trois fois `−` sur la sphère du verre gauche : elle passe à `-3,75`, le prix
   limite à 105 € et le verre n’est plus `À demander`. Effacer cette sphère : le
   verre passe en `Non vérifié` et demande la sphère.
3. Cocher `Cette partie du devis est vide` : les champs de l’offre disparaissent et
   l’offre reçoit sa question. Décocher : les valeurs reviennent.
4. `Effacer ce devis`, écrire `+0,80` dans un cylindre, puis quitter le champ : un
   message apparaît sous le champ, pas avant.
5. Sur un téléphone, à la verticale : rien ne déborde sur le côté ; `Voir` ouvre le
   résultat par-dessus le formulaire, Échap ou `Revenir à la saisie` le referme.
6. Avec l’exemple, le résultat finit par « Un second avis ? » et le lien « Trouver un
   autre opticien à Paris » : il ouvre la carte des soins sur `Opticiens-lunetiers`,
   sans arrondissement, et le retour ramène au devis. Après trois `−` sur la sphère du
   verre gauche, plus aucun contrôle n’est `À demander` et le lien a disparu.
