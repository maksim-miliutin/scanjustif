# Publication

Le site est statique. Le workflow `deploy` le publie sur GitHub Pages, à l’adresse
`https://scanjustif.org`. Il ne démarre qu’à la main : publier reste une décision.

## Une seule fois

Sur GitHub, dans le dépôt : `Settings`, `Pages`, `Build and deployment`, puis
choisir `GitHub Actions` comme source. Avec un compte gratuit, Pages n’est
disponible que pour un dépôt public.

## Publier

1. Les changements sont sur `main` et le workflow `check` a réussi.
2. `Actions`, `deploy`, `Run workflow`, sur la branche `main`.
3. Le workflow vérifie les types, lance les tests, construit le site pour son
   adresse et l’essaie dans Chromium et WebKit. Il ne publie que si tout réussit.
4. L’adresse est affichée sur l’étape `publish`.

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

Les images ont été dessinées par un outil d’IA à partir d’un cahier des charges,
puis la coche a été recolorée. Elles ne montrent aucune donnée réelle.
Quand la ligne du haut a changé, le texte de `og-image.jpg` a été repeint en Fira
Sans, la police du site, sur le même fond. Il doit rester celui de `brand.summary`.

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
