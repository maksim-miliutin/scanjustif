# ScanJustif

Scannez vos documents. Vérifiez les montants et les dates.

Application web en français destinée à lire et vérifier des tickets de caisse,
des factures et devis, des documents de santé et des arrêts de travail.

Adresse prévue : `https://scanjustif.org`.

## État actuel

Version en cours de développement. Un seul parcours existe : contrôler un ticket
de caisse à partir de son texte, collé ou saisi à la main. L’application propose
les champs, montre leurs lignes sources et compare les montants confirmés.
Quand le document ne donne pas de devise, le formulaire propose l’euro.

La photo, l’import de fichiers, la reconnaissance de texte et les autres types de
documents ne sont pas encore disponibles. Les données restent dans la page : le
code n’envoie aucune requête et un rechargement efface tout.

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
- [Tests](docs/TESTING.md)
