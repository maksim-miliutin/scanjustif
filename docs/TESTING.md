# Tests

## Commandes

À exécuter dans `apps/web`.

| Commande | Ce qui est vérifié |
| --- | --- |
| `npm run typecheck` | Types de l’application, de la configuration et des tests |
| `npm test` | Règles de lecture et de contrôle, textes affichés, formats et tailles de fichiers, lecture réelle de PDF inventés |
| `npm run build` | Build de production |

Les tests utilisent `node --test`, qui exécute directement le TypeScript avec
Node.js 24.

## Données

Les tickets des tests et des exemples sont inventés. N’ajoutez au dépôt aucun
document réel, aucune photo de ticket et aucun texte reconnu sur un vrai document.

Les PDF des tests sont construits par `tests/support/pdf.ts`. Les fichiers à
essayer à la main sont dans `fixtures`.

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
7. Importer `fixtures/ticket-fictif.pdf`, puis `Lire ce document` : les champs
   sont proposés et `Voir sur le document` encadre la bonne ligne.
8. Importer `fixtures/ticket-fictif.png` : seul `Saisir les informations` est
   proposé et l’image reste visible à côté du formulaire.
9. Importer un fichier d’un autre format : un message apparaît, le texte déjà
   saisi reste en place.
10. Outils du navigateur, onglet réseau : aucune requête ne part vers un autre
    site et aucune n’envoie de contenu.

Les écrans (import, aperçu, cadre) n’ont pas de test automatique dans le dépôt.

Les navigateurs réels sur téléphone ne sont pas couverts par les tests
automatiques.
