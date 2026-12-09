# Carte des soins, Paris : données

## Ce que contiendra la carte

Les chirurgiens-dentistes, opticiens-lunetiers et audioprothésistes qui soignent à
Paris, les hôpitaux, les cliniques, les centres et maisons de santé. Pour un
professionnel, la carte donne sa profession et l’adresse de son cabinet, jamais son
nom ni celui du cabinet : un point dit « 3 chirurgiens-dentistes » à une adresse.
Un établissement garde son nom, qui est celui d’une structure.

Aucune note, aucun avis, aucun tarif. Les données sont préparées au moment de la
publication du site ; le navigateur de la personne n’interroge aucun service.

Ce document décrit la préparation des données (`src/domain/care`, `scripts`), leur
publication (flux de travail `deploy`), la page qui les liste et la carte qui les dessine
(`src/features/care`).

## Sources

| Source | Éditeur | Licence | Ce qui est lu |
| --- | --- | --- | --- |
| Annuaire Santé, extraction en libre accès RPPS, fichier `ps-libreacces-personne-activite.txt` | Agence du numérique en santé, sur data.gouv.fr | Licence Ouverte 2.0 | Identifiant PP, profession, genre d’activité, adresse de la structure |
| FINESS+, jeu « FINESS - Structures », instantané mensuel JSON | Agence du numérique en santé, sur data.gouv.fr | Licence Ouverte 2.0 | Numéro FINESS, nom, catégorie, état, adresse géographique, coordonnées ; statut juridique de l’entité qui gère le site |
| Géocodeur de la Géoplateforme (`data.geopf.fr/geocodage/search/csv`) | IGN, Base Adresse Nationale | Licence Ouverte 2.0 | Position et libellé d’une adresse |
| Fond de carte Protomaps | Données OpenStreetMap | ODbL, mention « © OpenStreetMap contributors » toujours visible | Plan de Paris |

Le schéma de FINESS+ est publié par l’ANS dans le dépôt `ansforge/finess`
(`schema-structures-v1.json`). Les catégories sont celles de la table TRE_R66 de la
nomenclature NOS, mise à jour le 2 novembre 2026, et les statuts juridiques ceux de la
table TRE_R400 (`smt.esante.gouv.fr/fhir/CodeSystem/tre-r400-finess-statut-juridique`).

## Professionnels (RPPS)

Une ligne du fichier est une activité ; une personne peut en avoir plusieurs. Les
colonnes sont trouvées par leur nom dans l’en-tête : s’il en manque une, la
préparation s’arrête et nomme la colonne. Une ligne plus courte que l’en-tête arrête
aussi la préparation, pour ne jamais lire une adresse dans la mauvaise colonne.

Une ligne est gardée si :

- la profession est 40 (chirurgien-dentiste), 28 (opticien-lunetier) ou
  26 (audioprothésiste), table TRE_G15 ;
- le genre d’activité est `GENR01`, activité standard de soin : les adresses
  d’enseignement ou de direction ne sont pas des lieux de soins ;
- la commune est un arrondissement de Paris, codes INSEE 75101 à 75120 ;
- la voie a un nom.

Seuls sont lus l’identifiant, la profession, le genre d’activité et l’adresse. Le
nom, le prénom, la raison sociale, l’enseigne (souvent « SELARL Docteur … »), le
téléphone et le courriel ne sont pas lus. L’identifiant sert seulement à compter une
personne une fois par adresse et ne sort pas de la préparation.

L’indice de répétition s’écrit en toutes lettres : B, T, Q et C deviennent bis, ter,
quater et quinquies. Le type de voie est souvent vide et l’abréviation se trouve dans
le libellé (« AV GAMBETTA ») : l’adresse est gardée telle quelle pour le géocodeur.

## Établissements (FINESS+)

Le fichier mensuel est trop grand pour être lu d’un bloc par Node. La préparation lit
donc une entité géographique (EGE) par ligne, que `jq` extraira du fichier lors de la
publication. Une ligne qui n’est pas du JSON arrête la préparation.

Une EGE est gardée si elle est en activité (`etatObjet` `A`), si sa catégorie est dans
le tableau ci-dessous et si son adresse géographique (usage `03`, « adresse
géographique du lieu d’exercice », table TRE_R377) est dans Paris. Une adresse
postale ou d’accueil seule ne suffit pas.

| Sur la carte | Catégories | Statut juridique de l’entité |
| --- | --- | --- |
| Hôpitaux | 101, 106, 114, 122, 128, 129, 131, 355, 365 | Public (groupe 1000 : 01 à 08, 10 à 30) ou privé à but non lucratif (groupe 2100 : 40 à 52, 60 à 66, 89) |
| Cliniques | Les mêmes | Privé à caractère commercial (groupe 2200 : 70 à 80, 85 à 88, 91, 93, 95) |
| Centres de santé | 124 centre de santé, 125 centre de santé dentaire, 603 maison de santé | Tous |

Le statut juridique n’est pas sur l’EGE mais sur l’entité juridique qui la gère
(`pmej[].informationsGeneralesPMEJ.statutJuridique`) : `finess-paris.jq` le recopie sur
chaque EGE dans un champ à lui, `statutJuridiqueEj`, vide si l’entité n’en donne pas.
Un hôpital public ou d’une fondation (Hôpital Foch, Institut Curie) est donc un hôpital,
une société (S.A.S., S.A.R.L., S.A.) une clinique. Les espaces autour du code sont
ignorés.

Un site de ces neuf catégories dont le statut ne dit ni l’un ni l’autre (`000` « en
cours de vérification », 90 « organisme de droit étranger », vide, inconnu) n’est pas
sur la carte : il serait faux de l’appeler hôpital ou clinique. Le rapport de
préparation le liste (`unsorted`, avec le statut lu). Un centre de santé reste un centre
de santé, même sans statut connu.

La carte affiche le libellé officiel de la catégorie, suivi de qui gère le site :
« Centre hospitalier, public », « Établissement de soins pluridisciplinaire, privé à but
non lucratif », « Établissement de soins chirurgicaux, privé ». Sans statut connu, le
libellé seul. La catégorie 355 (centre
hospitalier) regroupe à Paris surtout des sites de psychiatrie ; elle est gardée.
Les soins de suite (109), les longs séjours (362), l’imagerie (698), les pharmacies
et les laboratoires ne sont pas sur la carte.

Le nom est `nomEgeLong`, ou `nomEgeCourt` s’il manque. L’adresse est `ligneQuatre`,
où l’indice de répétition est remis après le numéro, ou à défaut le numéro, l’indice,
le type et le libellé de voie.

## Positions

Un point n’est placé que sur un numéro de la Base Adresse Nationale trouvé avec un
score d’au moins 0,8 :

- un établissement garde la position de FINESS+ si son `scoreBAN` atteint 0,8 ;
  sinon il prend celle du géocodeur ;
- un professionnel prend celle du géocodeur, qui ne donne aucune position dans le
  fichier RPPS ;
- le géocodeur doit avoir trouvé le numéro (`result_type` `housenumber`), pas
  seulement la rue ou la ville, dans l’arrondissement envoyé.

Chaque adresse est envoyée une seule fois, sans tenir compte des majuscules, des
accents et des espaces. Les professionnels d’une même profession que la Base Adresse
Nationale place au même numéro forment un seul point, même si le fichier écrit leur
adresse de deux façons. Les coordonnées sont arrondies à cinq décimales, environ un
mètre.

Ce qui n’est pas placé n’est pas montré. `gatherPoints` en rend le compte pour le
rapport de préparation : le nombre d’activités et la liste des établissements.

## Ordre

Les points sont rangés par arrondissement, puis hôpitaux, cliniques, centres de
santé, chirurgiens-dentistes, opticiens, audioprothésistes, puis par adresse, le
numéro 9 avant le numéro 10.

## Préparation des points

`apps/web/scripts/care-points.ts` assemble les points en deux temps, avec le géocodage
entre les deux. Il ne télécharge rien et n’appelle aucun service : les fichiers lui
sont donnés, les réponses du géocodeur aussi. `--rpps` est l’extraction RPPS ;
`--finess` est un fichier qui a une EGE de FINESS+ par ligne.

1. `node scripts/care-points.ts request --rpps FICHIER --finess FICHIER --work DOSSIER`
   lit les deux annuaires et écrit dans le dossier de travail un `request-NN.csv` par
   arrondissement qui a une adresse (colonnes `key`, `street`, `postcode`, `citycode`).
   Le géocodeur ne reçoit que des adresses, ni identifiant ni nom.
2. Chaque requête est envoyée au géocodeur, et sa réponse enregistrée sous
   `answer-NN.csv` dans le même dossier (`node scripts/care-publish.ts geocode`, voir
   « Publication »).
3. `node scripts/care-points.ts build --rpps FICHIER --finess FICHIER --work DOSSIER
   --out DOSSIER --rpps-date AAAA-MM-JJ --finess-date AAAA-MM` relit les annuaires et
   les réponses, puis écrit dans le dossier de sortie :
   - `care-points.json`, le seul fichier destiné au site : `sources` (la date de
     l’extraction RPPS et le mois de l’instantané FINESS+) et `points` ;
   - `care-report.json`, le journal de la publication : lignes lues, adresses envoyées
     et placées, points par type, activités et établissements laissés hors de la
     carte, hôpitaux et cliniques sans statut connu (`unsorted`). Il n’est pas publié.

Un point de professionnel a `kind` (`dentist`, `optician` ou `audiologist`), `count`,
`address`, `district`, `lat` et `lon`. Un point d’établissement a `kind` (`hospital`,
`clinic` ou `health-centre`), `name`, `category` (le libellé et qui gère le site),
`address`, `district`, `lat` et `lon`.

### Arrêts

La préparation s’arrête, sans rien écrire, plutôt que de publier une carte fausse ou
vide :

- une colonne manque à l’en-tête RPPS, ou une ligne est plus courte que lui ; l’erreur
  donne le numéro de la ligne ;
- une ligne de FINESS+ n’est pas du JSON ;
- une réponse du géocodeur manque, ou n’a pas autant de lignes que sa requête ;
- le géocodeur a trouvé moins de la moitié des adresses envoyées ;
- plus d’un hôpital ou d’une clinique sur vingt n’a pas de statut juridique connu : le
  filtre ou le fichier a sans doute changé, le message donne les statuts lus ;
- un type de point (hôpital, clinique, centre de santé, dentiste, opticien,
  audioprothésiste) n’aurait aucun point ;
- une date n’est pas de la forme `2026-12` ou `2026-12-05`.

## Publication

Le flux de travail `deploy` (job `care`, voir `docs/DEPLOYMENT.md`) enchaîne les scripts de
`apps/web/scripts`. Chacun s’essaie sur des fichiers et des services inventés, et aucun ne
garde rien dans git.

| Script | Rôle |
| --- | --- |
| `care-sources.ts` | Trouve dans l’API de data.gouv.fr l’instantané mensuel le plus récent de FINESS+ (`finess-structures-mensuel-AAAAMM.json.gz`, date `AAAA-MM`) et le fichier RPPS (par son identifiant, date de sa dernière modification). Ne prend qu’une adresse de `static.data.gouv.fr`, que le shell ne peut pas lire comme autre chose. Choisit la construction de Protomaps : le jour demandé, sinon le plus récent de la semaine qu’elle garde, en partant d’aujourd’hui. |
| `finess-paris.jq` | Coupe le fichier FINESS+ (un seul document, environ 540 Mo décompressé) en une structure par ligne, celles qui ont une adresse à Paris, chacune avec le statut juridique de son entité (`statutJuridiqueEj`). Le choix des catégories, de l’état et de l’adresse d’usage reste au script de préparation. Mesuré sur un fichier inventé de 540 Mo : 2 Go de mémoire, 8 secondes. |
| `care-geocode.ts` | Envoie chaque `request-NN.csv` au géocodeur (formulaire `data`, `columns=street`, `postcode=postcode`, `citycode=citycode`), reprend après une réponse « occupé » ou « trop de requêtes », s’arrête sur un refus en disant ce que le service a répondu, et refuse une réponse qui n’est pas un CSV géocodé. Les limites du service (UTF-8, moins de 50 Mo ou 200 000 lignes, 50 requêtes par seconde) sont très au-dessus de quelques centaines de lignes par arrondissement, envoyées l’une après l’autre. |
| `care-archive.ts` | Lit l’archive comme le fera la carte (en-tête, métadonnées, tuile du milieu de Paris) et refuse : des tuiles qui ne sont pas vectorielles, une archive vide ou de plus de 150 Mo, un premier zoom au-dessus de 9, un dernier zoom plus bas que demandé, un cadre qui ne couvre pas Paris, une tuile du milieu de Paris sans la terre (`earth`) ou les rues (`roads`). Elle note, sans refuser, les couches du style que les métadonnées ne listent pas. |
| `care-site.ts` | Vérifie le site construit avec `care/` : `care-points.json` lu par le code de la page (`parseCareFile`), l’archive comme ci-dessus, rien d’autre dans `care/` que le fichier, l’archive et les polices, un site de moins de 900 Mo (Pages en accepte 1 Go). |
| `care-live.ts` | Après la publication, demande au site `care/care-points.json` en entier et `care/paris.pmtiles` pour 100 octets : la réponse doit être 206, avec `Content-Range`, et commencer par `PMTiles`. Reprend six fois, à 15 secondes d’écart, le temps que le nouveau site atteigne les serveurs. Se présente sous le nom `scanjustif-deploy-check`. Un refus est suivi de ceux qui ont répondu (`server`, `cf-mitigated`, `cf-ray`, `x-github-request-id`) ; devant un défi de Cloudflare, le message donne la commande à lancer à la main. N’importe rien de `node_modules` : le job qui le lance n’a rien installé. |
| `care-publish.ts` | Ligne de commande de ces étapes : `sources`, `geocode`, `bbox` (le cadre de Paris, `PARIS_BOX`, pour `pmtiles extract`), `archive`, `site`, `live`. |

L’archive est découpée avec `pmtiles extract` (go-pmtiles, version et somme SHA-256 fixées
dans le flux de travail) : seules les tuiles du cadre de Paris sont lues dans la carte du
monde de Protomaps. La construction employée, avec sa date et son adresse, est écrite dans
`archive.json` et dans `sources.txt` (artefact `care-log`), et sa date dans le résumé du
job. Le niveau de zoom maximal se choisit à chaque publication, de 12 à 15 (15 par
défaut, le plus fin que les constructions de Protomaps contiennent).

Limites : la taille réelle de l’archive, la durée du job, la forme exacte de la réponse
du géocodeur et le service des plages d’octets par GitHub Pages ne se connaissent qu’à la
première publication. Les fichiers RPPS et FINESS+ réels, le géocodeur et les tuiles de
Protomaps n’ont pas été essayés avant : les tests le font sur des fichiers et des serveurs
inventés. Le job `care` n’a pas non plus de reprise : un échec relance tout.

## Page

`Carte des soins, Paris` est un document de la liste, dans le groupe santé, à l’adresse
`#carte-des-soins`. Sa page lit `care/care-points.json` à côté du site (le fichier que
produit la préparation, copié dans le dossier publié) à la première ouverture, puis
liste les adresses :

- `domain/care/file.ts` (`parseCareFile`) vérifie le fichier avant tout usage : des
  dates dans `sources`, une liste de points, un type connu, une adresse, un
  arrondissement de 1 à 20, des coordonnées, un nom et une catégorie pour un
  établissement, un nombre d’au moins 1 pour des professionnels. Un point reconstruit
  ne garde que ces champs : un nom ou un numéro glissé dans le fichier n’est pas
  affiché. Un fichier illisible se lit comme un fichier absent.
- `domain/care/filter.ts` (`filterPoints`) garde les points du type et de
  l’arrondissement choisis, dans l’ordre du fichier. « Tous » ne filtre rien.
- `features/care/text.ts` écrit les phrases : « 3 chirurgiens-dentistes »,
  « 11e arrondissement », « 2 513 adresses. », et la ligne des sources avec leurs dates.
- `features/care/CarePage.tsx` montre deux listes de choix (type, arrondissement), le
  nombre d’adresses trouvées, puis les adresses par groupes de 50 ; un bouton affiche
  les suivantes, et un nouveau choix repart du début. Si le fichier manque, répond par
  une erreur ou n’est pas celui d’une carte, la page dit que les adresses ne sont pas
  disponibles et propose de réessayer.

Le résultat d’un devis dentaire, d’optique ou d’aides auditives peut ouvrir la page sur un
type : « Trouver un autre dentiste, opticien ou audioprothésiste à Paris » est un lien vers
`#carte-des-soins` qui, en plus, dit à l’application (`App`, `careWish`) ce que la
personne cherche. Le bloc est écrit une fois, dans `features/care/SecondOpinion.tsx`, avec
ses phrases dans `features/care/text.ts` (`SECOND_OPINION`, `offersSecondOpinion`). `CarePage` reçoit ce souhait (`CareWish`,
un objet neuf à chaque clic) et choisit alors le type, sans arrondissement : ce qui avait
été choisi avant s’efface, et un second clic rouvre les dentistes de tout Paris même si
un autre choix a été fait entre-temps. Ouvrir la page par la liste des documents, ou par
son adresse, ne change aucun choix. Le lien n’est offert que quand le devis pose une
question (voir [Un second avis](DENTAL-QUOTE.md#un-second-avis)) ; il ne porte rien du
devis, et la page n’en sait rien. Seuls les types des trois professions ont un lien.

La page ne garde rien dans le navigateur et n’envoie rien : elle ne lit qu’un fichier du
site. Tant que la publication (étape du flux de travail) n’a pas mis `care-points.json`
dans le dossier publié, la page affiche son message d’indisponibilité : le site ne doit
pas être publié avant.

## Carte

Sous les listes de choix, la page dessine les adresses trouvées sur une carte MapLibre,
les mêmes que celles de la liste. Elle est la lecture rapide ; la liste reste complète.

- Le fichier de la carte (`features/care/CareMap.tsx`, la bibliothèque et sa feuille de
  style) n’est téléchargé qu’à l’ouverture de la page, quand les adresses sont là et que
  le navigateur offre WebGL 2. Sinon, la liste seule reste, avec une phrase qui le dit.
  Voir « MapLibre » dans `ARCHITECTURE.md`.
- `domain/care/area.ts` donne le cadre de Paris, `PARIS_BOX` : la carte ne sort pas de ce
  cadre, et les tuiles seront découpées au même cadre. La vue s’ajuste aux adresses
  trouvées (`boxOf`), jamais plus près que le niveau 15.
- `features/care/mapStyle.ts` : le fond de carte de Protomaps, en français et très pâle,
  puis un cercle par adresse. La couleur dit le type (palette d’Okabe et Ito, lisible pour
  les yeux daltoniens) ; la taille dit le nombre de professionnels à l’adresse (1, 2 ou 3,
  4 ou plus) ; hôpitaux, cliniques et centres de santé sont plus grands, dessinés
  au-dessus, et un contour sombre cerne chaque cercle. Les hôpitaux (#D55E00, vermillon) et
  les cliniques (#56B4E9, bleu ciel), cercles de même taille, ont deux couleurs éloignées de
  la palette, pas deux nuances d’une même. `features/care/mapData.ts` fait des
  points les objets que la carte lit, avec le titre, l’adresse et la catégorie, sans autre
  champ.
- Le fond de carte (`features/care/mapFlavor.ts`) part de la déclinaison la plus claire du
  paquet `@protomaps/basemaps` : papier de la page, routes blanches cernées de gris froid,
  eau gris bleu, textes assez foncés pour être lus (au moins 4,5 contre 1). Rien n’y est
  vert, orange, rose ni bleu vif : ce sont les couleurs des cercles. Les couches à icône
  (points d’intérêt, sens uniques, écussons) sont retirées : les cercles sont les seuls
  symboles de la carte, et aucune planche d’icônes n’est servie.
- Les tuiles viennent d’une seule archive du site, `care/paris.pmtiles`, lue par plages
  d’octets (protocole `pmtiles://` de la bibliothèque `pmtiles`, enregistré dans
  `integrations/map/maplibre.ts`). L’hébergement doit donc répondre aux requêtes `Range`
  (code 206). La publication la découpe dans la carte du monde de Protomaps au cadre de
  Paris (voir « Publication »).
- Les noms des lieux sont écrits avec trois polices Noto Sans (régulière, moyenne,
  italique), servies par le site dans `public/care/fonts` : les plages de glyphes du latin
  (0-255, 256-511) et de la ponctuation (8192-8447, où se trouve l’apostrophe courbe). Un
  nom dans une autre écriture n’aura pas de glyphes : la plage manquante n’est pas une
  erreur de la carte, le nom reste simplement absent. Les polices viennent de
  `protomaps/basemaps-assets` (licence SIL OFL, copiée à côté : `OFL-noto-sans.txt`).
- Le crédit « © OpenStreetMap contributors, Protomaps » est écrit sur la carte, jamais
  derrière un bouton : la licence d’OpenStreetMap l’exige.
- Si l’archive manque ou n’en est pas une, la carte garde les cercles sur la feuille unie
  et la page dit : « Le fond de carte n’est pas disponible : les adresses restent
  affichées. »
- Toucher un cercle ouvre une fenêtre : le titre (« 3 chirurgiens-dentistes » ou le nom
  d’un site), la catégorie d’un site, l’adresse. Elle est écrite comme du texte : un nom
  ne peut pas y mettre de balise. Un nouveau choix la ferme.
- Une carte dans une page qui défile prend les gestes : ici, deux doigts (ou Ctrl et la
  molette) la déplacent, un seul doigt fait défiler la page. Deux boutons zooment, la carte
  ne tourne pas. Les textes de la bibliothèque sont en français.
- La région de la carte porte « Carte des adresses, N adresses. » une fois dessinée.

Limites : sur la carte, la couleur seule distingue les trois professions, et les fenêtres
ne s’ouvrent pas au clavier. La liste dit tout cela en toutes lettres, avec le clavier et
le lecteur d’écran. Le fichier de la carte pèse environ 1,15 Mo (315 Ko compressés), plus
0,5 Mo de worker ; les polices pèsent 0,8 Mo en tout, lues à la demande. Tant que la
publication n’a pas déposé l’archive sur le site, la carte montre les cercles sur la
feuille unie, avec la phrase ci-dessus.

## Tests

Les tests de `tests/care` et de `tests/scripts` n’utilisent que des lignes inventées :
noms, numéros RPPS et FINESS, adresses, réponses du géocodeur. Aucun extrait des vrais
fichiers n’est dans le dépôt.
Les tests du navigateur (`e2e/app.test.ts`) servent à la page un fichier inventé par
`page.route` : le dépôt ne contient aucun `care-points.json`. L’un d’eux suit le lien du
devis dentaire (ordinateur et téléphone) : rien n’est offert sur un formulaire vide, le
lien ouvre la page sur les trois adresses de dentistes, et un second clic, après un autre
choix, les rouvre. L’archive de tuiles est
inventée de la même façon : `tests/support/tiles.ts` écrit, au format PMTiles 3, une ville
imaginaire (de la terre, une bande d’eau, une route et une seule étiquette,
« Cœur d’essai », qui demande les trois plages de glyphes), et `page.route` la sert par
plages d’octets, comme le ferait l’hébergement. `tests/care/tiles.test.ts` la relit avec la
vraie bibliothèque `pmtiles`.

Les tests de la publication (`tests/scripts/care-*.test.ts`, `tests/config/deploy.test.ts`)
ne touchent aucun service : un petit serveur local joue le géocodeur et l’hébergement
(avec les plages d’octets), `fetch` est remplacé par des réponses inventées, et la ville
imaginaire sert d’archive. `care-publish.test.ts` rejoue toute la chaîne : coupe `jq`,
requêtes, géocodage, points, archive, site, puis la vérification du site « publié ». Le
test du filtre `jq` est ignoré si `jq` n’est pas installé (il l’est sur les machines de
GitHub). `deploy.test.ts` lit le flux de travail comme du texte : déclenchement à la main
seulement, ordre des jobs, aucune expression `${{ }}` dans une commande, actions et
go-pmtiles fixés, fichiers qui sortent du job, options des scripts qui existent.
