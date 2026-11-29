# ScanJustif

Scannez vos documents. Vérifiez les montants et les dates.

Application web en français destinée à lire et vérifier des tickets de caisse,
des factures et devis, des documents de santé et des arrêts de travail.

Adresse prévue : `https://scanjustif.org`.

## État actuel

Version en cours de développement. Un seul type existe : le ticket de caisse.

- Un PDF qui contient du texte, ou un texte collé : l’application propose les
  champs, montre leurs sources et compare les montants confirmés.
- Une image ou un PDF numérisé : le document s’affiche à côté du formulaire, à
  remplir à la main.
- Quand le document ne donne pas de devise, le formulaire propose l’euro.

La prise de photo, la reconnaissance de texte et les autres types de documents ne
sont pas encore disponibles. Les documents ne quittent pas la page et un
rechargement efface tout.

## Prérequis

Node.js 24 (voir `.nvmrc`) et npm.

## Commandes

À exécuter dans `apps/web`.

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installer les dépendances selon `package-lock.json` |
| `npm run dev` | Serveur de développement, `http://localhost:5173` |
| `npm run typecheck` | Vérification TypeScript |
| `npm test` | Tests |
| `npm run build` | Build de production dans `apps/web/dist` |
| `npm run preview` | Servir le build, `http://localhost:4173` |

L’intégration continue est décrite dans `.github/workflows/check.yml`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Lecture d’un ticket de caisse](docs/RECEIPT-PARSING.md)
- [Confidentialité](docs/PRIVACY.md)
- [Tests](docs/TESTING.md)
- [Exemples inventés](fixtures/README.md)
