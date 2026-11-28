# ScanJustif

Scannez vos documents. Vérifiez les montants et les dates.

Application web en français destinée à lire et vérifier des tickets de caisse,
des factures et devis, des documents de santé et des arrêts de travail.

Adresse prévue : `https://scanjustif.org`.

## État actuel

Seul le socle React, TypeScript et Vite est en place. L’application affiche une
page d’accueil. La lecture des documents n’est pas encore disponible.

## Prérequis

Node.js 24 (voir `.nvmrc`) et npm.

## Commandes

À exécuter dans `apps/web`.

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installer les dépendances selon `package-lock.json` |
| `npm run dev` | Serveur de développement, `http://localhost:5173` |
| `npm run typecheck` | Vérification TypeScript |
| `npm run build` | Build de production dans `apps/web/dist` |
| `npm run preview` | Servir le build, `http://localhost:4173` |

L’intégration continue est décrite dans `.github/workflows/check.yml`.
