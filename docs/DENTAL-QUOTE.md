# Vérification d’un devis dentaire

## Ce que fait l’écran

La personne lit le PDF ou la photo d’un devis de soins et prothèses dentaires,
ou recopie ses valeurs à la main. L’application compare ces valeurs entre elles
et avec les listes officielles des honoraires limites et des bases de
remboursement, puis propose des questions à poser au dentiste.

Les rubriques suivent le devis conventionnel : l’en-tête utile, les lignes
d’actes et la ligne des totaux. Aucun nom, date de naissance, numéro de sécurité
sociale, numéro de contrat ni identifiant du praticien n’est demandé.

L’application ne juge ni les soins, ni leur nécessité, ni le dentiste. Elle ne
calcule pas le remboursement et ne connaît ni la mutuelle ni les droits de la
personne. L’orthodontie et les autres formulaires ne sont pas pris en charge.

## Lecture d’un PDF ou d’une photo

`readQuoteFile` (`features/dental/readQuoteFile.ts`) lit le fichier sur
l’appareil, et `readQuotePicture` l’image prise par `Photographier le devis`.
La caméra de la page demande une image de 1920 px de large : l’appareil photo du
téléphone, proposé par `Lire un devis (PDF ou photo)`, en donne souvent une plus
grande. Un PDF avec du texte donne ce texte. Un PDF sans texte, comme un devis
scanné, et une photo sont lus par Tesseract.js : chaque image est d’abord mise à
3000 px de large, puis lue en un seul bloc. Les lignes sont refaites à partir des
mots et redressées (`linesFromWords`, voir [Architecture](ARCHITECTURE.md)).

Une photo sans tableau est relue tournée d’un quart de tour, dans un sens puis
dans l’autre (`features/dental/turns.ts`). Le tableau est sur une page posée en
largeur : une photo plus haute que large est donc d’abord tournée. Chaque essai
relit toute l’image, l’attente peut tripler. Une page scannée n’est pas tournée.

`readQuote` (`domain/dental/read.ts`) remplit ensuite le formulaire. Rien n’est
confirmé : chaque valeur reste à comparer avec le devis.

1. Sur chaque page, les lignes faites pour moitié au moins de mots d’en-tête
   (`Cotation`, `Panier`, `Base de remboursement`…) forment l’en-tête du tableau.
   Trois lignes illisibles au plus peuvent s’y glisser, comme sur une photo.
   L’en-tête s’arrête au premier montant : une note plus bas, écrite avec les
   mêmes mots, n’en fait pas partie. Les mots empilés dans une même case se
   recouvrent de gauche à droite : chaque groupe devient une colonne, nommée par
   ses mots.
2. Sans colonne `Panier`, `Cotation`, `Nature`, honoraires, base, remboursé ou
   non remboursé, la page n’a pas de tableau lu. Un en-tête avec `Réalisé par
   votre praticien` est celui d’une alternative : il est ignoré.
3. La limite entre deux colonnes est au milieu de l’espace qui sépare leurs
   en-têtes. La colonne `Nature de l’acte` prend tout l’espace à ses côtés, car
   son texte part de la gauche de sa case.
4. Une ligne qui porte un code, un panier ou un montant est un acte. Une ligne
   sans eux, comme la suite d’un nom d’acte ou un `€` passé à la ligne, rejoint
   l’acte le plus proche en hauteur, s’il est à moins de deux lignes et demie.
5. La lecture s’arrête à `TOTAL`, dont les quatre montants deviennent les totaux,
   ou au début des alternatives ou des signatures. Le total retenu est celui de
   la dernière page qui en imprime un.
6. La date du devis et la fin de validité sont prises après `Date du devis` et
   `Valable jusqu’au`.

Un montant lisible est écrit sans le signe `€`. `NR`, `Aucun` et tout autre
texte sont repris tels quels ; un `€` seul compte pour une case vide. Le panier
n’est repris que s’il vaut 1, 2, 3 ou 4. Le nom du patient, ses numéros, le lieu
de fabrication, la sous-traitance et les alternatives ne sont pas lus.

Une page de tableau sans en-tête n’est pas lue. Il manque alors des lignes, et le
contrôle des totaux le montre.

### Mesure sur des images inventées

`fixtures/devis-fictif.png`, dégradée de dix façons, a été lue par Tesseract 5.3
avec les données françaises « fast », comme le site lit une image. Chaque image
compte 24 valeurs : 7 par ligne d’acte et 3 totaux.

| Image | Lecture automatique de Tesseract | En un seul bloc |
| --- | --- | --- |
| Droite | 24/24 | 24/24 |
| Tournée de 1°, de −1°, de −3° | 24, 23, 24 | 24/24 chacune |
| Tournée de 2°, de 5° | aucun tableau, 9/24 avec une ligne de trop | 24/24 chacune |
| Floue, ou 1200 px de large agrandie | aucun tableau | 24/24 chacune |
| JPEG de qualité 30 | 24/24 | 24/24 |
| Tournée de 2°, JPEG 50, floue | aucun tableau | 24/24 |
| Ombre d’un côté | aucun tableau | aucun tableau |

En lecture automatique, Tesseract laisse souvent de côté les petits chiffres
seuls dans leur case, comme le panier ; sans panier, la page n’a pas de tableau.
Sans agrandissement, en un seul bloc, l’image n’a pas de tableau à 1200 ou
1600 px de large, perd une limite de facturation à 2000 px (23/24) et donne tout
à 2400 px. D’où les 3000 px.

Ce ne sont pas des photos de téléphone : une page photographiée de biais ou une
ombre ne sont pas lues. Le message demande
alors une photo de la page entière, à plat, droite, nette et sans ombre. Le site
utilise les données « best_int », qui peuvent lire certains mots autrement.

Les tests (`tests/dental/read.test.ts`) construisent des pages inventées avec
l’en-tête du modèle d’ameli à sa place exacte, puis avec celui du guide de 2019.
Aucun devis réel n’a servi : la mise en page d’un logiciel de cabinet peut
différer.

`tests/dental/read-photo.test.ts` lit des réponses de Tesseract enregistrées
(`tests/support/ocr/`) : `fixtures/devis-fictif.png` agrandie à 3000 px de large,
droite puis tournée de 2°, lue en bloc unique. Elles viennent de Tesseract 5.3
avec les données françaises « fast » ; le site utilise les données « best_int »,
qui peuvent lire certains mots autrement.

## Résultats

| Résultat | Sens |
| --- | --- |
| `À demander` | Un point est à éclaircir avec le dentiste, une question est proposée |
| `Non vérifié` | Une valeur manque, ou rien ne permet de comparer |
| `Cohérent` | Les valeurs saisies ne montrent pas d’écart pour ce contrôle |

Dans la marge de chaque contrôle, une marque redit le résultat : un point
d’interrogation entouré pour `À demander`, des points entourés pour
`Non vérifié`, une coche pour `Cohérent`. Le mot du résultat reste écrit à côté.
La question à poser au dentiste est encadrée. Le résultat d’un ticket porte les
mêmes marques.

Une case vide veut dire « pas encore saisi ». La case `Absent du devis` veut dire
que le devis ne donne pas la valeur. Seules les valeurs saisies et ces cases
entrent dans les contrôles. Un résultat disparaît dès qu’une valeur change.

### Un second avis

Quand au moins un contrôle est `À demander`, une carte « Un second avis ? » suit les
contrôles, avec le lien « Trouver un autre dentiste à Paris » et une phrase qui rappelle
que la carte donne des adresses d’annuaires publics, sans classement ni recommandation.
Un résultat qui n’a que des points `Cohérent` ou `Non vérifié` ne propose rien : une
valeur qui manque n’est pas un doute sur le dentiste. Le lien ouvre
[la carte des soins](CARE-MAP.md#page) sur `Chirurgiens-dentistes`, dans tous les
arrondissements. Le devis reste tel qu’il était : le bouton de retour du navigateur
ramène à la saisie. Le même bloc suit les devis d’[optique](OPTICAL-QUOTE.md#un-second-avis)
et d’[aides auditives](HEARING-QUOTE.md#un-second-avis), avec le même texte et le lien de leur
profession ; il est écrit une fois (`features/care/SecondOpinion.tsx`).

## Contrôles

| Règle | Point signalé |
| --- | --- |
| D1 | La date de validité est dépassée ou absente |
| D2 | Une ligne ne donne pas le panier, les honoraires limites, les honoraires, la base ou un montant |
| D3a | En panier 1, 2 ou 4, les honoraires dépassent la limite écrite sur le devis, ou le devis écrit « Aucun » |
| D3b | Pour ce code, le panier ou la limite diffèrent de la liste officielle, ou le devis n’écrit pas cette limite et les honoraires la dépassent |
| D4 | Le montant remboursé dépasse la base, un acte `NR` est remboursé, le dispositif coûte plus que les honoraires, ou le montant non remboursé ne concorde pas |
| D4, totaux | Un total diffère de la somme des lignes, un acte `NR` comptant pour zéro dans les bases et les montants remboursés |
| D5 | Des actes sont en panier 2 ou 3 et le devis ne propose pas d’alternative |
| D6 | Le lieu de fabrication ou la sous-traitance ne sont pas indiqués, ou la sous-traitance est sans lieu |
| D7 | Le matériau d’un dispositif n’est pas indiqué |
| D8, remboursement | Un devis de 2026 encore valable en 2027 contient des actes en panier 2 ou 3 |
| D8, limite | Un devis de 2026 encore valable en 2027 a des honoraires supérieurs à la limite de 2027, plus basse que celle de 2026 |
| D9 | La base de remboursement d’une ligne diffère de la base officielle du code, ou un acte hors nomenclature (`HN`) a une base |

D2 : les honoraires limites ne sont pas attendus en panier 3, ni le montant
remboursé d’un acte `NR`. Une limite imprimée « Aucun » se saisit telle quelle.

D3b : la limite retenue est celle de l’année du devis. En panier 3, un code
absent de la liste est `Cohérent` : ses honoraires sont libres. Dans les autres
paniers, un code absent de la liste donne `Non vérifié`, comme un devis antérieur
à 2026. La limite de la Complémentaire santé solidaire n’est comparée que si le
devis indique le panier 4 ; le droit à cette aide n’est pas vérifié.

D4 : le montant non remboursé est égal aux honoraires moins le montant
remboursé. Le guide du devis publié en 2019 par Les Chirurgiens-Dentistes de
France le définit ainsi, et ses exemples chiffrés le suivent. Les textes
officiels consultés ne l’écrivent pas. Un acte `NR` compte pour zéro remboursé,
que le devis écrive `0,00 €` ou rien. Les montants sont comparés au centime.

D5 : la question reste ouverte. Une alternative n’est due que si une solution
adaptée existe, ce que l’application ne peut pas savoir.

D8 : au 1er janvier 2027, la part que l’Assurance Maladie ne rembourse pas
augmente pour des soins dentaires, avec des exceptions. L’application ne donne
ni taux ni montant. La baisse de limite concerne les codes `HBLD090` et
`HBLD745`.

D9 : la base retenue est celle de l’année du devis, dans l’annexe II de la
convention. Ce sont les bases de la métropole : outre-mer, un coefficient les
augmente, et l’écart est alors signalé à tort. Un acte `HN` sans base ou avec
`NR` est `Cohérent`. Donnent `Non vérifié` : un code absent de l’annexe, un
devis antérieur à 2026, les actes que l’annexe marque d’astérisques (leur base
dépend d’une inscription, d’un avis de la HAS ou de l’ALD), et un acte de la
liste marqué `NR`, car certains actes ne sont remboursés que pour certains
patients ou certaines indications, un implant par exemple. Les majorations
(modificateurs) ne sont pas appliquées : elles concernent surtout des soins à
tarif opposable, que ce devis ne contient pas.

## Sources

Liste des honoraires limites vérifiée le 30 novembre 2026, liste des bases de
remboursement le 2 décembre 2026.

- [Annexes de la convention dentaire, avec l’avenant 2](https://www.ameli.fr/sites/default/files/Documents/annexes-convention-dentaires-avenant2.pdf) :
  paniers 1 et 2, deux codes de la Complémentaire santé solidaire (annexe V),
  bases de remboursement des actes CCAM (annexe II)
- [Arrêté du 23 février 2024](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049190970) :
  limites de la Complémentaire santé solidaire
- [Convention dentaire consolidée](https://www.ameli.fr/sites/default/files/Documents/CONVENTION-NATIONALE-DENTAIRE-CONSOLIDEE-AVENANT2.pdf) :
  information due au patient
- [Modèle de devis](https://www.ameli.fr/sites/default/files/Documents/633031/document/devis_bucco-dentaire-entente-directe.pdf) :
  rubriques du formulaire
- [Décret n° 2026-809](https://www.legifrance.gouv.fr/eli/decret/2026/8/21/SFHS2619775D/jo/texte) :
  changement de 2027
- [Guide du devis, Les Chirurgiens-Dentistes de France, 2019](https://cdf54.fr/wp-content/uploads/2019/12/191219_Convention2020-02.pdf) :
  définition du montant non remboursé (page 85) et exemples chiffrés (pages 101 à
  117). Document syndical, pas un texte officiel.

## Mettre à jour les listes

Honoraires limites :

1. Comparer les sources avec `apps/web/src/domain/dental/limits.ts`.
2. Corriger les lignes. Les montants sont en centimes : code, panier, 2026, 2027,
   à partir de 2028. La seconde liste n’a pas de panier.
3. Changer `LIMITS_CHECKED_ON`, qui est affichée sous les résultats, et la date
   écrite ci-dessus.
4. Adapter les valeurs de contrôle de `tests/dental/limits.test.ts`, puis lancer
   `npm test`.

Bases de remboursement :

1. Comparer l’annexe II avec `apps/web/src/domain/dental/bases.ts`. Seuls les
   actes de l’activité 1, phase 0, y figurent.
2. Corriger les lignes : code, puis base en centimes pour 2026, 2027 et à partir
   de 2028. Un acte sans base pour ces années est retiré.
3. Tenir à jour `CONDITIONAL` : les actes marqués d’astérisques dans l’annexe,
   dont la base dépend d’une inscription, d’un avis de la HAS ou de l’ALD.
4. Changer `BASES_CHECKED_ON` et la date écrite ci-dessus.
5. Adapter `tests/dental/bases.test.ts`, puis lancer `npm test`.

## À vérifier à la main

1. `Devis dentaire`, `Remplir avec un exemple` : le résultat apparaît tout de
   suite (à droite sur un ordinateur, derrière `Voir` sur un téléphone). Des points
   `À demander`, dont la base de 90,00 € de la ligne 2 (base officielle 70,00 €),
   et la ligne 3, en panier 3 avec « Aucun », est `Cohérent` pour la liste
   officielle.
2. Changer une valeur : le résultat suit.
3. Sous `Valable jusqu’au`, cocher `Absent du devis` : la validité est
   `À demander`.
4. Écrire des lettres dans un montant, puis quitter le champ : un message apparaît
   sous le champ, et le résultat dit qu’une valeur illisible n’est pas prise en
   compte.
5. Passer à `Ticket de caisse` puis revenir : les valeurs sont encore là.
6. `Copier la question`, puis coller dans une autre application. Si le navigateur
   refuse, un message invite à sélectionner le texte.
7. `Effacer ce devis` : le formulaire est vide.
8. Au clavier seul : tous les champs et boutons sont atteignables.
9. Sur un téléphone et à 320 px de large : aucun défilement horizontal, et le
   champ actif n’est pas caché par la barre du bas.
10. `Lire un devis (PDF ou photo)` avec `fixtures/devis-fictif.pdf` : trois lignes
   et les totaux sont remplis, le message cite la page 2. Avec
   `fixtures/devis-fictif.png` : la barre de progression avance, puis les mêmes
   valeurs sont remplies et le message prévient des erreurs de lecture.
   `Annuler` pendant la lecture laisse le formulaire vide. Après une lecture, le
   résultat demande `J’ai comparé les valeurs` avant de s’afficher.
11. Avec un devis personnel, sans l’ajouter au dépôt : chaque rubrique utile a une
   place dans le formulaire, le montant non remboursé suit bien la formule de D4,
   et le PDF d’un logiciel de cabinet est lu valeur par valeur sans écart.
12. Photographier ce devis imprimé avec un téléphone, à plat et bien éclairé,
   une fois avec `Photographier le devis` et une fois avec l’appareil photo par
   `Lire un devis (PDF ou photo)` : noter les valeurs mal lues et le temps de
   lecture, téléphone tenu droit puis en largeur.
13. `Remplir avec un exemple`, puis `Trouver un autre dentiste à Paris` (en bas du
   résultat) : la carte s’ouvre sur `Chirurgiens-dentistes` et `Tous les
   arrondissements`. Choisir un autre type et un arrondissement, revenir au devis
   avec le bouton de retour du navigateur : les valeurs sont encore là ; suivre le
   lien une seconde fois rouvre les dentistes de tout Paris.
