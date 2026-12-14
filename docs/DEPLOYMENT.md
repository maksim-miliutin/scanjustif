# Publication

Le site est statique. Le workflow `deploy` le publie sur GitHub Pages, à l’adresse
`https://scanjustif.org`. Il ne démarre qu’à la main : publier reste une décision.

## Une seule fois

Sur GitHub, dans le dépôt : `Settings`, `Pages`, `Build and deployment`, puis
choisir `GitHub Actions` comme source. Avec un compte gratuit, Pages n’est
disponible que pour un dépôt public.

## Publier

1. Les changements sont sur `main` et le workflow `check` a réussi.
2. `Actions`, `deploy`, `Run workflow`, sur la branche `main`. Deux choix, qu’on laisse
   d’ordinaire tels quels :
   - `protomaps_build` : le jour (`AAAAMMJJ`) de la carte du monde de Protomaps d’où
     l’Île-de-France est découpée. Vide, c’est la plus récente de la semaine. Protomaps ne garde ses
     constructions qu’une semaine : un jour plus ancien est refusé.
   - `max_zoom` : le dernier niveau de zoom de l’archive de tuiles, 14 par défaut. Plus
     bas, l’archive est plus légère ; 15 est le plus fin, mais la région entière risque
     alors de dépasser les 500 Mo admis.
3. Le job `care` prépare les données de la carte (voir plus bas). Le job `build` vérifie
   les types, lance les tests, construit le site pour son adresse et l’essaie dans
   Chromium et WebKit, puis y ajoute les deux fichiers de la carte et vérifie le site
   ainsi complété. Il ne publie que si tout réussit.
4. L’adresse est affichée sur l’étape `publish`.
5. Le job `live` demande ensuite au site publié ses deux fichiers de carte, comme le fait
   un navigateur. S’il échoue, le site est déjà publié, mais la carte n’aura pas son fond
   (voir « Si le job live échoue »).

## Les données de la carte

Le job `care` refait les données à chaque publication, à partir des fichiers ouverts du
jour. Rien n’en est gardé dans git. Le rythme conseillé est une publication par mois,
après le 1er, quand FINESS+ publie son instantané.

| Étape | Source | Ce qui est pris |
| --- | --- | --- |
| `find the files to download` | API de data.gouv.fr, Protomaps | L’instantané mensuel le plus récent de FINESS+, le fichier des activités RPPS, la construction de Protomaps (celle du jour, sinon la veille, jusqu’à une semaine) |
| `download FINESS+…` | static.data.gouv.fr | Environ 50 Mo compressés, coupés par `jq` en une structure par ligne, Île-de-France seulement (avec le statut juridique de l’entité) |
| `download RPPS` | static.data.gouv.fr | Environ 830 Mo ; moins de 300 Mo arrête le job |
| `look the addresses up…` | Géocodeur de la Géoplateforme | Une requête par département, des adresses seulement |
| `build the points…` | | `care-points.json` et `care-report.json` |
| `install pmtiles`, `cut Île-de-France…` | GitHub (go-pmtiles 1.31.2, somme SHA-256 vérifiée), Protomaps | Seules les tuiles du cadre de l’Île-de-France sont lues, par plages d’octets |
| `check the archive…` | | Type, zooms, cadre, couches, poids (500 Mo au plus) |

Rien de personnel ne sort du job : le fichier RPPS reste sur la machine, et seuls
`care-points.json` et `region.pmtiles` vont au site. Le dépôt étant public, l’artefact
`care-log` (30 jours : `care-report.json`, `archive.json`, `sources.txt`) peut être lu par
tout compte GitHub ; les tests s’assurent qu’aucun nom ni numéro RPPS n’est dans ce que le
job écrit. Le résumé du job donne les dates des sources, le nombre de points, la part des
adresses placées et le poids de l’archive.

### Si une étape s’arrête

Le site reste alors celui d’avant : `publish` ne démarre pas.

| Étape | Cause probable | Que faire |
| --- | --- | --- |
| `find the files…` | data.gouv.fr ne répond pas, ou le jeu a changé de forme (« no monthly snapshot », « no longer in its dataset ») | Relancer ; si le message persiste, corriger `scripts/care-sources.ts` |
| `download RPPS` | Fichier coupé ou page d’erreur | Relancer |
| `look the addresses up…` | Le service a refusé le formulaire (le texte de sa réponse est dans l’erreur), ou il est en panne | Relancer ; si le refus est le même, vérifier les paramètres dans `scripts/care-geocode.ts` |
| `build the points…` | Un arrêt de la préparation (voir CARE-MAP.md, « Arrêts ») | Lire le message : il dit la ligne ou le type en cause. « hospitals and clinics have no known legal status » : comparer `scripts/finess-region.jq` au schéma de FINESS+ (le statut juridique de l’entité a peut-être changé de place) |
| `cut Paris…` | Construction de Protomaps absente ou plus vieille d’une semaine | Relancer sans `protomaps_build` |
| `check the archive…` | Archive trop lourde, zoom trop bas, couches absentes | Choisir un `max_zoom` plus bas, ou lire le problème nommé |
| `check the site…` | Fichier de trop dans `care/`, site de plus de 900 Mo | Lire le problème nommé |
| `install the browsers` | Le téléchargement des paquets de la machine s’est arrêté (limite de 10 minutes) | Relancer le job (`Re-run failed jobs`) : ce n’est pas une erreur du code |

### Si le job `live` échoue

Il dit lequel des deux fichiers manque, ou que l’hébergement ne sert pas les plages
d’octets (réponse 200 au lieu de 206). Dans ce dernier cas, la carte garde ses cercles sur
une feuille unie et la page le dit : il faut alors héberger `region.pmtiles` ailleurs. À la
main, `curl -r 0-99 -I https://scanjustif.org/care/region.pmtiles` doit répondre 206.

Chaque réponse refusée est suivie de ceux qui ont répondu, tirés de ses en-têtes :
`server`, `cf-mitigated`, `cf-ray`, `x-github-request-id`. Le job se présente sous le nom
`scanjustif-deploy-check`.

| Ce que dit le job | Ce que cela veut dire | Que faire |
| --- | --- | --- |
| `answers 404` | Le nouveau site n’a pas encore atteint les serveurs, ou le fichier n’a pas été publié | Le job reprend six fois, à 15 secondes d’écart ; sinon relancer `live` (`Re-run failed jobs`) |
| `answers 403 (server: cloudflare, cf-mitigated: challenge, …)` | Cloudflare, qui est devant le site, prend la machine de GitHub pour un robot et lui demande une épreuve. Les fichiers, eux, sont publiés | Voir ci-dessous |
| `answers 403 (server: GitHub.com, …)` | Le refus vient de GitHub Pages | Lire `x-github-request-id` et regarder la page d’état de GitHub |
| `answers 403` sans rien entre parenthèses | Un intermédiaire sans en-tête connu | Faire la demande à la main, depuis un autre ordinateur |

#### Le refus de Cloudflare

Un visiteur normal n’a pas d’épreuve : on le voit en demandant à la main, depuis son
ordinateur, `curl.exe -s -D - -o NUL -r 0-99 https://scanjustif.org/care/region.pmtiles`.
La première ligne doit être `HTTP/1.1 206`. Si l’ordinateur obtient 206 et le job 403, la
carte marche pour les visiteurs et c’est seulement la vérification qui est refusée.

Cloudflare propose, dans le tableau de bord du domaine, `Security`, `Settings`, filtre
`Bot traffic`, le réglage `Bot fight mode`. Sur l’offre gratuite, une règle personnalisée
ne peut pas le contourner : il faut l’éteindre pour tout le domaine, ou passer à une offre
payante (`Super Bot Fight Mode`), ou encore passer les enregistrements `A` et `CNAME` de la
page « Le domaine » en `DNS only` (nuage gris), ce qui retire Cloudflare du chemin : GitHub
Pages sert déjà le site par son propre réseau. Ce choix revient au propriétaire du
domaine : le job ne le fait pas.

### À la première publication

Les tailles ne sont pas mesurées avant : lire le résumé du job (poids de l’archive, nombre
d’adresses, durée du géocodage), regarder la carte sur un téléphone, et ajuster
`features/care/mapFlavor.ts` ou `max_zoom` si besoin. Si `check the archive…` dit que
l’archive pèse plus de 500 Mo, relancer avec `max_zoom` 13. Les paramètres du formulaire du géocodeur (`data`, `columns`,
`postcode`, `citycode`) viennent de la description d’Addok, le moteur du service : le
swagger du service n’a pas pu être lu, la première publication le confirmera.

## Le domaine scanjustif.org

Tant que le domaine n’est pas relié, le site est servi à l’adresse
`https://maksim-miliutin.github.io/scanjustif/`. Après l’achat du domaine, suivre
ces étapes dans l’ordre.

État au 2 décembre 2026 : le domaine est vérifié sur le compte GitHub (étape 1).
Restent les étapes 2 à 7.

1. Vérifier le domaine, pour qu’un autre compte GitHub ne puisse pas le prendre :
   réglages du compte GitHub (pas du dépôt), `Pages`, `Add a domain`. GitHub donne
   la valeur d’un enregistrement `TXT` nommé
   `_github-pages-challenge-maksim-miliutin`, à créer chez le vendeur du domaine.
   Le garder ensuite.
2. Dans le dépôt : `Settings`, `Pages`, `Custom domain`, saisir `scanjustif.org`,
   puis `Save`. Avec un workflow, aucun fichier `CNAME` n’est nécessaire : celui
   de la racine du dépôt ne fait pas partie du site publié, construit dans
   `apps/web/dist`. Pour scanjustif.org, les DNS sont gérés chez Cloudflare.
3. Chez le vendeur du domaine, supprimer les enregistrements mis par défaut sur
   `@` et `www`, comme une page d’attente, puis créer ceux-ci :

| Type | Nom | Valeur |
| --- | --- | --- |
| `A` | `@` | `185.199.108.153` |
| `A` | `@` | `185.199.109.153` |
| `A` | `@` | `185.199.110.153` |
| `A` | `@` | `185.199.111.153` |
| `AAAA` | `@` | `2606:50c0:8000::153` |
| `AAAA` | `@` | `2606:50c0:8001::153` |
| `AAAA` | `@` | `2606:50c0:8002::153` |
| `AAAA` | `@` | `2606:50c0:8003::153` |
| `CNAME` | `www` | `maksim-miliutin.github.io` |

4. Ne pas créer d’enregistrement générique `*`.
5. Attendre : la prise en compte peut demander jusqu’à 24 heures. Dans PowerShell,
   `Resolve-DnsName scanjustif.org` doit montrer les adresses ci-dessus.
6. Dans `Settings`, `Pages`, cocher `Enforce HTTPS` dès que la case est
   disponible. La caméra a besoin de HTTPS.
7. Relancer `deploy`. Le site est construit pour son adresse du moment : une
   version publiée avant le domaine chercherait ses fichiers au mauvais endroit.

## Icônes et aperçu des liens

Les fichiers sont dans `apps/web/public` : `favicon.svg` et ses versions PNG,
`apple-touch-icon.png` pour l’écran d’accueil d’un iPhone, `site.webmanifest`
pour Android, et `og-image.jpg`, l’image affichée sous un lien partagé. Couleurs :
fond `#002654`, document blanc, coche `#1E8E4E`.

Une messagerie lit l’image à une adresse complète. `vite.config.ts` la construit
avec `SITE_ORIGIN`, et `https://scanjustif.org` par défaut. `deploy` le compose
avec `https://` et le domaine que donne Pages (`host`), plutôt que de prendre
l’adresse complète (`origin`), pour que l’aperçu mène toujours en HTTPS. Une
adresse sans `https://` arrête la construction. Le texte sous le lien et celui de l’image sont dans `src/config/brand.ts`.

La même adresse complète sert aux pages construites d’avance (voir
[ARCHITECTURE.md](ARCHITECTURE.md), « Pages construites d’avance ») : chaque page porte
son adresse canonique, et `sitemap.xml` et `robots.txt` sont écrits à la racine du site.
Après la publication, `https://scanjustif.org/robots.txt` doit montrer les lignes de
Cloudflare puis `Sitemap: https://scanjustif.org/sitemap.xml`. Le plan du site se
déclare une fois dans Google Search Console et Bing Webmaster Tools.

Les images ont été dessinées par un outil d’IA à partir d’un cahier des charges,
puis la coche a été recolorée. Elles ne montrent aucune donnée réelle.
Quand la ligne du haut a changé, le texte de `og-image.jpg` a été repeint en Fira
Sans, alors la police du site, sur le même fond. Il doit rester celui de
`brand.summary`. Depuis, le site est en Atkinson Hyperlegible Next : l’image n’a
pas été refaite.

Après une publication, coller l’adresse du site dans une messagerie : l’aperçu
doit montrer l’image. Une messagerie peut garder un ancien aperçu plusieurs jours.

## Après la publication

Les mêmes tests peuvent viser le site publié. Depuis `apps/web`, dans PowerShell,
avec l’adresse du moment :

```powershell
npm ci
npx playwright install chromium webkit
$env:E2E_URL = "https://scanjustif.org/"
npm run test:e2e
Remove-Item Env:E2E_URL
```

Faire ensuite les essais à la main de [Tests](TESTING.md) sur un iPhone et sur un
ordinateur.

## Revenir en arrière

Annuler le commit fautif sur `main` avec `git revert` et une pull request, puis
relancer `deploy`.

## À savoir

- Le site publié est visible de tous.
- Pages le sert en HTTPS, ce que la caméra demande.
- GitHub enregistre l’adresse IP des visiteurs d’un site Pages, pour des raisons
  de sécurité.
- Sans domaine propre, les sites `github.io` d’un même compte partagent la même
  origine : une autorisation de caméra donnée à l’un vaut pour les autres.
- GitHub n’autorise pas Pages pour héberger un service commercial. Il faudra un
  autre hébergement avant un lancement.
