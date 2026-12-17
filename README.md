# WAARI

Gestion de stock pour les commerçants du Mali : produits, ventes, crédits, achats, inventaire,
dépenses, rapports et sauvegarde. Application web installable (PWA), en français, en FCFA,
utilisable sans Internet.

Pour installer et publier : suivez **GUIDE-WAARI.md**.

| Commande | Rôle |
|---|---|
| `npm test` | Vérifie les calculs |
| `npm run configurer` | Vos numéros de paiement, vos prix, vos clés |
| `npm start` | Essai sur le port 8000 |
| `npm run preparer` | À lancer après toute modification dans `public/`, avant `git push` |

Dossiers : `public/` (l’application), `scripts/`, `tests/`, `secret/` (votre clé, jamais envoyée sur GitHub).
