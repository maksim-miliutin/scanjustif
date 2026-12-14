# Architecture

## État actuel

L’application est un site statique React et TypeScript dans `apps/web`. Elle
n’envoie aucun document et n’écrit rien dans la console. Dans le navigateur, elle
ne garde que le thème clair ou sombre choisi avec le bouton de la barre. Un
rechargement de la page efface le document.

## Dossiers de `apps/web`

| Dossier | Contenu |
| --- | --- |
| `src/domain/documents` | Format d’un document lu, montants, dates, état d’un champ |
| `src/domain/receipts` | Ticket de caisse : lecture, confirmation, contrôles |
| `src/domain/dental` | Devis dentaire : confirmation, liste des limites, contrôles |
| `src/domain/optical` | Devis d’optique : confirmation, prix limites de la classe A, contrôles |
| `src/domain/hearing` | Devis d’aides auditives : confirmation, prix limites de la classe I, contrôles |
| `src/domain/invoice` | Facture de soins : confirmation, libellés, montants officiels, contrôles |
| `src/domain/care` | Points de la carte des soins : lecture du RPPS et de FINESS+, géocodage, regroupement par adresse, vérification du fichier publié et filtres ([détail](CARE-MAP.md)) |
| `src/features/capture` | Caméra, import d’un fichier et aperçu avant lecture |
| `src/features/review` | Image de la page et cadre autour d’une ligne |
| `src/features/receipt` | Écran du ticket de caisse et ses textes |
| `src/features/dental` | Écran du devis dentaire et ses textes |
| `src/features/optical` | Écran du devis d’optique et ses textes |
| `src/features/hearing` | Écran du devis d’aides auditives et ses textes |
| `src/features/invoice` | Écran de la facture de soins et ses textes |
| `src/features/care` | Page de la carte des soins : liste des adresses, filtres, carte et ses textes ([détail](CARE-MAP.md)) |
| `src/features/form` | Champ de formulaire, ligne de résultat, tête du résultat et groupes repliés communs aux devis et à la facture |
| `src/features/theme` | Bouton du thème clair ou sombre, dans la barre du haut, et le choix gardé |
| `src/integrations` | PDF.js, Tesseract.js, MapLibre et le protocole pmtiles, images et caméra du navigateur |
| `scripts` | Copie des fichiers de bibliothèques dans `public` ; préparation des points de la carte des soins (`care-points.ts`) et étapes de leur publication : fichiers du jour, géocodeur, archive de tuiles, vérification du site (`care-publish.ts`, [détail](CARE-MAP.md)) |
| `src/examples` | Documents inventés pour la démonstration |
| `src/fonts` | Police Atkinson Hyperlegible Next, servie par le site |
| `tests` | Tests des règles et des textes affichés |

Le dossier `domain` ne dépend ni de React ni du navigateur.

## Chaîne de traitement

1. Le texte collé ou le texte d’un PDF devient une liste de lignes identifiées
   (`DocumentPage`).
2. `parseReceipt` propose des champs, chacun relié à ses lignes sources.
3. La personne corrige le formulaire, puis `confirmReceipt` confirme les champs.
4. `checkReceipt` compare uniquement les champs confirmés.

Le texte reconnu sur une image par Tesseract.js suit le même format de page. Le
lecteur prévu côté serveur (PaddleOCR) devra le produire aussi.

## Devis dentaire

1. Le formulaire garde du texte et des cases `Absent du devis` (`QuoteEntry`).
2. `confirmQuote` en fait des valeurs confirmées, absentes ou manquantes, et
   signale celles qui sont illisibles.
3. `checkQuote` applique les [contrôles](DENTAL-QUOTE.md) avec la date du jour.
4. `features/dental/text.ts` écrit les phrases et les questions.
5. Quand un contrôle est `À demander`, le résultat propose un lien vers la carte des
   soins, ouverte sur les dentistes (`App` garde le souhait, `CarePage` le reçoit).
   Le bloc est `features/care/SecondOpinion.tsx`, le même pour les trois devis.

Après la lecture d’un PDF ou d’une photo, le résultat attend : la lecture peut se
tromper, et aucun point ne doit être dit `Cohérent` sur une valeur que la
personne n’a pas comparée au devis. Il apparaît après `J’ai comparé les valeurs`.
Une valeur tapée à la main, ou l’exemple, ne demande pas cette étape.

Les listes des honoraires limites, des bases de remboursement et des prix limites
de l’optique et des aides auditives font partie du code de l’application. Les consulter ne demande aucune requête.

Le premier écran, `DocumentList`, liste les documents par groupe : santé, puis achats.
La liste est dans `features/choice/documents.ts`, un document y est une ligne, avec un
dessin sur une tuile pour le reconnaître d’un coup d’œil. Les signes des résultats
(question, point non vérifié, accord) sont trois dessins SVG définis une fois dans
`styles.css` ; en mode de contraste élevé, ils prennent la couleur du texte. Chaque
document a sa propre adresse (`/devis-dentaire/`, `/devis-optique/`, `/devis-auditif/`,
`/facture-de-soins/`, `/carte-des-soins/`, `/ticket-de-caisse/`), la liste étant la racine
du site : un lien l’ouvre directement, et le bouton Retour du navigateur revient à la liste.
L’adresse ne contient rien d’autre que le type de document. Un lien de la liste ouvre la
page sans la recharger (`history.pushState`), ce qui garde ce qui a été saisi ailleurs ;
avec une touche tenue, il s’ouvre dans un nouvel onglet comme tout lien
(`features/choice/click.ts`). Une adresse plus ancienne, en `#devis-dentaire`, ouvre encore
son document et prend sa nouvelle adresse. Sous 360 pixels de large, la ligne qui décrit
chaque document est masquée pour que tous tiennent sur le premier écran ; le lien la
garde comme description pour un lecteur d’écran.

`Tous les documents`, en haut de chaque document, ramène à la liste. Ce lien est masqué
tant qu’un ticket est ouvert, ou qu’un devis est photographié ou lu ; le bouton
Retour du navigateur laisse alors la page où elle est. Ainsi aucune caméra ni
lecture ne reste en marche hors de la vue. À l’ouverture d’un document, le curseur
va sur son titre, et au retour sur celui de la liste. Les écrans sont créés à leur
première ouverture, puis seulement masqués : la saisie reste en place.

## Résultats des documents de santé

Un résultat commence par `Verdict` : le nombre de questions à poser, le compte de
chaque issue et `Copier les questions`. Dans chaque groupe, `CheckGroup` montre
d’abord ce qu’il faut demander et ce qui n’a pas pu être vérifié, puis replie les
points cohérents sous une ligne qui s’ouvre. Les phrases de la tête sont dans
`features/form/questions.ts`.

Les devis et la facture n’ont pas de bouton pour vérifier : le résultat
est recalculé à chaque changement du formulaire. `Workspace` place le formulaire
et le résultat côte à côte à partir de 64rem, le résultat restant en vue. Plus
étroit, une barre en bas dit le résultat en une ligne, et `Voir` l’ouvre en
fenêtre par-dessus le formulaire (`role="dialog"`), refermée par Échap ou
`Revenir à la saisie`. Un résumé est lu une fois à chaque changement de résultat
(`aria-live="polite"`). Une valeur illisible n’est signalée qu’une fois son champ
quitté (`useLeftFields`), tout de suite après l’exemple, et le résultat la laisse
de côté.

Le champ dont parle une question `À demander` est marqué dans le formulaire :
contour de la couleur de la question et signe `?` à côté de son libellé, avec
`À demander : voir le résultat.` pour un lecteur d’écran. `marks.ts`, dans le
dossier de chaque document, relie chaque contrôle ou constat à son champ ; ce qui
n’a pas de champ (le changement de remboursement en 2027) n’en marque aucun.

## Devis d’optique

1. Le formulaire garde du texte (`OpticalEntry`).
2. `confirmOpticalQuote` en fait des valeurs, ou rien pour une case vide, et
   signale celles qui sont illisibles. Une offre cochée vide n’est pas lue.
3. `checkOpticalQuote` applique les [contrôles](OPTICAL-QUOTE.md). `lensLimit`
   retrouve le prix limite d’un verre par son type et sa correction.
4. `features/optical/text.ts` écrit les phrases et les questions.
5. Comme pour le devis dentaire, un contrôle `À demander` ajoute le lien vers la carte des
   soins, ouverte sur les opticiens.

## Devis d’aides auditives

1. Le formulaire garde du texte (`HearingEntry`).
2. `confirmHearingQuote` en fait des valeurs, ou rien pour une case vide, et
   signale celles qui sont illisibles. Une offre cochée vide n’est pas lue ; la
   date du précédent appareillage n’est lue que pour un renouvellement.
3. `checkHearingQuote` applique les [contrôles](HEARING-QUOTE.md), oreille par
   oreille. `monthsAfter` compte les deux mois de validité et les quatre ans du
   renouvellement.
4. `features/hearing/text.ts` écrit les phrases et les questions.
5. Comme pour le devis dentaire, un contrôle `À demander` ajoute le lien vers la carte des
   soins, ouverte sur les audioprothésistes.

## Facture de soins

1. Le formulaire garde du texte (`InvoiceEntry`).
2. `confirmInvoice` en fait des valeurs, ou rien pour une case vide, et signale
   celles qui sont illisibles.
3. `checkInvoice` lit chaque ligne selon son libellé (`kindOfLabel`) et applique
   les [contrôles](HEALTH-INVOICE.md).
4. `features/invoice/text.ts` écrit les phrases et les questions.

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
5. Pour une ligne horizontale d’un PDF, chaque morceau de texte garde aussi sa
   place de gauche à droite, de 0 à 1 (`parts`). Un tableau se lit avec elle.
6. Sur une photo, Tesseract lit souvent un tableau colonne par colonne.
   `linesFromWords` reprend alors ses mots, corrige la pente de la photo, et
   recompose les lignes imprimées avec la place de chaque mot, comme pour un PDF.
   `readPicture` reçoit la façon de lire : `TEXT_LAYOUT` pour un ticket,
   `TABLE_LAYOUT` pour un devis, lu en un seul bloc puis recomposé ainsi.

Chaque nouvelle demande et chaque effacement augmentent un compteur. Une réponse
à une demande plus ancienne est ignorée et son fichier est refermé.

## Pages construites d’avance

Chaque adresse a sa page, écrite à la construction : la tête (titre de l’onglet,
description, adresse canonique, aperçu d’un lien partagé, données JSON-LD) et le texte
de la page sont dans le HTML, avant tout script. Un moteur de recherche, une messagerie
qui lit un lien ou un navigateur sans JavaScript lisent donc la même page que la personne.

`npm run build` fait trois choses :

1. `vite build` construit le site dans `dist`, avec la tête de la liste dans `index.html`.
2. `vite build --ssr src/entry-server.tsx --outDir build-server` construit pour Node le
   même `App`, que `render(kind)` dessine en texte (`react-dom/server`).
3. `node scripts/prerender.ts` écrit avec lui `dist/index.html` (la liste) et
   `dist/<document>/index.html` pour chaque document, puis `dist/sitemap.xml` et
   `dist/robots.txt`. Une page dont le modèle n’a pas exactement une balise attendue
   arrête la construction.

Le titre et la description de chaque page sont dans `features/choice/documents.ts`
(`headOf`). Le JSON-LD ne dit que ce que le site dit de lui-même : `WebSite` et
`WebApplication` sur la liste, `WebApplication` sur la page d’un document, sans note, prix,
auteur ni nombre. `robots.txt` laisse tout lire et donne le plan du site ; Cloudflare
ajoute devant ses propres lignes (les robots d’entraînement des IA qu’il bloque).

Dans le navigateur, `main.tsx` reprend la page telle quelle (`hydrateRoot`) quand
`<div id="root" data-page="…">` nomme la page de l’adresse. Sinon il la dessine à neuf :
la liste servie pour une adresse en `#`, une adresse inconnue du serveur, ou la page vide
du serveur de développement. Pour que la reprise trouve exactement le même HTML, rien ne
lit le navigateur pendant le premier dessin : le bouton du thème et la largeur de l’écran
(`Workspace`) passent par `useSyncExternalStore`. Le bouton est dessiné pour le thème
clair, puis corrigé dès que la page tourne. Avant de connaître la largeur, la page garde la
réponse et la barre du bas, et la feuille de style ne montre que celle qui convient
(`.unsure`), sans décalage. Une ouverture depuis un lien de la page met à jour la tête
(`features/choice/head.ts`).

Le titre de chaque page est son seul `h1` ; le nom du site, dans la barre, est un texte.

## Apparence

Toute l’apparence est dans `src/styles.css`. Les couleurs y sont des variables
(`--text`, `--paper`, `--field`…), chacune avec sa valeur claire puis sombre par
`light-dark()`. Le thème clair est de l’encre sur du papier blanc ; le sombre est fait
de gris sans teinte, pour que seules les couleurs qui ont un sens ressortent.
`tests/config/colors.test.ts` vérifie leur contraste : 4,5 pour 1 au moins pour un
texte, 3 pour 1 pour le bord d’un champ ; le bord d’un bouton (`--edge`) est plus
léger que celui d’un champ, puisque le bouton dit en mots ce qu’il fait. Le même test
vérifie que les fonds du thème sombre restent des gris neutres.

Le thème suit celui de l’appareil tant qu’on ne l’a pas choisi. Le bouton rond au
bout de la barre (une lune dans le thème clair, un soleil dans le sombre) passe de
l’un à l’autre : il pose `data-theme` sur `<html>`, qui fixe `color-scheme`, et garde
le choix sous la clé `scanjustif-theme` du stockage local. Un petit script de
`index.html` relit cette clé avant que la page ne s’affiche, pour qu’elle ne
s’allume pas dans l’autre thème. Un navigateur qui refuse le stockage garde le thème
choisi jusqu’à la fermeture de la page. `tests/theme/theme.test.ts` fait tourner ce
script sur des valeurs gardées, bonnes ou non.

Chaque document a sa couleur (`--dental`, `--optical`, `--hearing`, `--invoice`,
`--care`, `--receipt`, et leur fond `-tint`), de la famille de celle des cercles de
sa profession sur la carte des soins : bleu pour les dents, ambre pour les lunettes,
rose pour l’audition, vert pour la carte. Elle n’est que dans le dessin du document
sur la liste : l’attribut `data-document` d’une ligne en fait `--doc` et `--doc-tint`.
La page d’un document a les couleurs du site, et un sens (à demander, cohérent)
garde ses propres couleurs et ses signes. `colors.test.ts` vérifie que chaque
couleur se lit sur le papier et sur son fond, et que chaque document a sa règle.

La barre du haut, soulignée d’un trait, porte l’icône, le nom, la promesse
`Tout reste sur votre appareil` en gris avec sa coche verte, et le bouton du thème.
Sur un petit téléphone, la promesse passe sous le nom. Le premier écran est une seule
liste, comme dans les réglages d’un téléphone : une ligne par document, entière
cliquable, avec le dessin du document sur une tuile de son fond, son titre, une ligne
qui le décrit et un chevron ; la ligne s’éclaire sous le pointeur. Sur un ordinateur
(48rem et plus), la liste se tient dans une colonne au milieu de l’écran, et une
phrase sous le titre dit ce que fait le site. Le titre d’une page qui s’ouvre reçoit
le curseur pour le lecteur d’écran, sans cadre autour : on n’a rien à y presser. Sur
un ordinateur, le résultat d’un devis ou d’une facture repose sur un fond gris clair,
bordé d’un trait.

Sur la carte des soins, les types sont une rangée de boutons, chacun avec la couleur
de ses cercles, et les trois zones trois boutons accolés : de vrais boutons radio
dessous, pour le clavier et le lecteur d’écran. Sur un ordinateur (64rem et plus), la
carte occupe la droite, de la hauteur de l’écran, et reste en vue quand la liste
défile. Les parties d’un formulaire
sont des sections titrées, sans cadre. Les champs sont remplis de gris clair et
soulignés d’un trait (`--line`) ; un montant se lit à droite, `€` dans le champ.
La question à poser est surlignée en jaune (`--mark`), comme au marqueur sur le
papier. Le bouton principal d’un écran, qui envoie le formulaire ou ouvre l’étape
suivante, est plein ; les autres sont sur le papier, bordés d’un trait fin.

## Polices

Les titres, le texte, les champs et les chiffres sont en Atkinson Hyperlegible
Next, dessinée pour les lecteurs qui voient mal : elle distingue 0 de O (son zéro est
barré) et 1 de l. Les titres n’ont que plus de graisse. Une police sous licence SIL
Open Font License 1.1 (`public/fonts/OFL-atkinson-hyperlegible-next.txt`, publiée avec
le site). Les fichiers de `src/fonts` ne gardent que l’alphabet latin et la
ponctuation française, au format WOFF2 : 400, 400 italique et 700. Avant leur
chargement, le texte s’affiche avec une police de l’appareil (`font-display: swap`).
Ils viennent du paquet `@fontsource/atkinson-hyperlegible-next` 5.3.1 (fichiers
`latin-…-normal.woff2` et `latin-400-italic.woff2`), renommés ; leur licence est le
fichier `LICENSE` du paquet. `tests/config/fonts.test.ts` vérifie qu’ils viennent du
site, qu’aucun ne dépasse 80 Ko, que le dossier ne garde que ceux de la feuille de
style et que la famille a sa licence.

## Caméra

`startCamera` demande sans son, après un clic, la caméra choisie ou à défaut la
caméra arrière, et rend une fonction qui l’éteint. Après cet appel, plus rien
n’est signalé et un flux accordé trop tard est arrêté aussitôt. L’écran l’appelle
quand on le quitte, quand la photo est prise, quand une piste s’arrête, quand la
page est masquée et avant de passer à une autre caméra.

La liste des caméras n’est montrée que s’il y en a plusieurs. Elle est relue une
fois l’accès autorisé, car le navigateur ne donne les noms qu’ensuite, et quand
une webcam est branchée ou retirée. Si la caméra choisie a disparu, `Réessayer`
revient au choix par défaut.

La photo est un canvas aux dimensions réelles de la vidéo, ramené sous la limite
de pixels. Elle suit ensuite le même chemin qu’une image importée. Aucun fichier
n’est créé.

## PDF.js

La version `legacy` est utilisée, pour des navigateurs moins récents. Elle n’est
téléchargée qu’au premier PDF choisi. `scripts/copy-assets.mjs` copie ses polices,
tables de caractères et modules wasm dans `public/pdfjs` avant `dev` et `build`.
L’hébergement doit servir les fichiers `.mjs` avec un type JavaScript.

## MapLibre

La carte de la page « Carte des soins, Île-de-France » est dessinée par MapLibre GL JS 6, qui
demande WebGL 2. La bibliothèque, sa feuille de style et la page de la carte forment un
fichier à part, téléchargé à l’ouverture de cette page seulement et seulement si le
navigateur offre WebGL 2 (`integrations/map/webgl.ts`). Le worker de la bibliothèque
(`maplibre-gl-worker.mjs`) est un fichier du site, que `integrations/map/maplibre.ts`
indique avec `setWorkerUrl` : par défaut, la bibliothèque le cherche à côté de son module
principal, que la construction déplace. Comme pour PDF.js, l’hébergement doit servir les
fichiers `.mjs` avec un type JavaScript.

Le fond de carte vient d’une archive PMTiles du site (`care/region.pmtiles`), que le
protocole `pmtiles://` de la bibliothèque `pmtiles` lit par plages d’octets : l’hébergement
doit répondre aux requêtes `Range`, et ne le fait pas sur un serveur qui renvoie tout le
fichier. Le style est celui du paquet `@protomaps/basemaps`, avec les polices de
`public/care/fonts` ; aucune requête ne quitte le site.

## Reconnaissance sur l’appareil

1. Une page sans texte enregistré peut être tournée par quarts et rognée. Les
   parts coupées sont comptées sur l’image affichée, et au moins un dixième reste.
2. L’image préparée est à la fois celle qu’on montre et celle qu’on lit. Les
   cadres des lignes se rapportent donc à ce que la personne voit. Une page de PDF
   numérisée est dessinée sur 2000 pixels de large.
3. `readPicture` crée un moteur pour cette lecture et l’arrête dès la réponse,
   l’échec ou l’annulation. Une réponse arrivée trop tard est ignorée.
4. Le modèle français est utilisé avec le seul réseau LSTM. Le score de chaque
   ligne est gardé entre 0 et 1, mais il n’est pas calibré : aucune valeur n’est
   acceptée sur sa seule base.

Tesseract.js n’est téléchargé qu’à la première lecture. Son script de travail,
toutes les versions de ses fichiers de calcul et le modèle français sont copiés
dans `public/tesseract` par `scripts/copy-assets.mjs`. Le navigateur ne télécharge
que la version qui convient à son processeur. Rien n’est pris sur un autre site, et le modèle n’est
pas écrit dans la base de données du navigateur.

## États d’un champ

| État | Sens |
| --- | --- |
| `missing` | Rien de lu ou de saisi |
| `suggested` | Lu sur le document, à relire |
| `needs-review` | Valeurs concurrentes ou douteuses, la personne choisit |
| `confirmed` | Validé par la personne |

Un montant est un nombre entier de centimes. Un montant inconnu n’est pas zéro.
Une date est un jour civil `AAAA-MM-JJ`, sans fuseau horaire.
