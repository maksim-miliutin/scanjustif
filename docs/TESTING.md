# Tests

## Commandes

À exécuter dans `apps/web`.

| Commande | Ce qui est vérifié |
| --- | --- |
| `npm run typecheck` | Types de l’application, de la configuration et des tests |
| `npm test` | Règles de lecture, de confirmation, de contrôle et textes affichés |
| `npm run build` | Build de production |

Les tests utilisent `node --test`, qui exécute directement le TypeScript avec
Node.js 24.

## Données

Les tickets des tests et des exemples sont inventés. N’ajoutez au dépôt aucun
document réel, aucune photo de ticket et aucun texte reconnu sur un vrai document.

## Parcours à vérifier à la main

1. `Essayer avec un exemple`, puis `Vérifier le document` : le paiement est
   `cohérent`.
2. Remplacer le total par `21,90` : l’ancien résultat disparaît, puis l’écart de
   `3,00 €` est affiché avec la mention `Corrigé par vous`.
3. `Saisir les informations` sans total : le total est signalé manquant. Avec `0`,
   il est affiché comme saisi.
4. `Effacer ce document` : le formulaire de départ est vide.
5. À 320 px de large : aucun défilement horizontal, et le champ actif n’est pas
   caché par le bouton principal.
6. Au clavier seul : tous les champs et boutons sont atteignables.

Les navigateurs réels sur téléphone ne sont pas couverts par les tests
automatiques.
