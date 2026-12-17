# Guide WAARI : du fichier ZIP à votre téléphone

Suivez les étapes dans l’ordre. Collez **une seule commande à la fois**, puis appuyez sur Entrée.

**Il vous faut :** un compte GitHub, un compte Cloudflare (l’offre gratuite), de préférence un ordinateur
(c’est possible sur téléphone, mais le terminal y est pénible), et vos numéros qui recevront l’argent.

> **Ne tapez jamais votre code secret Orange Money, Wave ou Moov, nulle part.** Seul le numéro est utile.

---

## Étape 1. Créer le dépôt GitHub

1. Sur github.com, touchez **+** puis **New repository**.
2. Nom : `waari`
3. Choisissez **Private**.
4. Activez **Add a README file**.
5. Touchez **Create repository**.

## Étape 2. Envoyer le ZIP

1. Dans le dépôt : **Add file** puis **Upload files**.
2. Choisissez `waari.zip` **sans le décompresser**.
3. Touchez **Commit changes**.

## Étape 3. Ouvrir le terminal

Bouton vert **Code**, onglet **Codespaces**, puis **Create codespace on main**.
Attendez que le terminal apparaisse en bas de l’écran.

## Étape 4. Créer l’application (commandes une par une)

**1.** Décompresser :
```bash
unzip -o waari.zip
```

**2.** Supprimer le ZIP devenu inutile :
```bash
rm waari.zip
```

**3.** Vérifier les fichiers :
```bash
ls
```
Vous devez voir : `GUIDE-WAARI.md  README.md  package.json  public  scripts  tests`

**4.** Vérifier les calculs :
```bash
npm test
```
Vers la fin, vous devez lire `pass 15` et `fail 0`.

**5.** Configurer vos numéros et vos prix :
```bash
npm run configurer
```
Répondez à chaque question puis Entrée. Entrée seule garde la valeur proposée.
À la fin, une **clé secrète** s’affiche.

**6.** Revoir la clé secrète pour la copier :
```bash
cat secret/cle-secrete.txt
```
Copiez-la **en entier** et gardez-la dans un endroit que vous seul contrôlez.
Elle sert à fabriquer les codes d’abonnement. Si quelqu’un la prend, il peut fabriquer des codes gratuits.
Si vous la perdez, vous ne pourrez plus en créer.

> Après cette étape, ne décompressez plus le ZIP : cela effacerait vos réglages.

**7.** Préparer l’enregistrement :
```bash
git add -A
```

**8.** Contrôler :
```bash
git status
```
Le dossier `secret` **ne doit pas** apparaître dans la liste.

**9.** Enregistrer :
```bash
git commit -m "Application WAARI"
```

**10.** Envoyer sur GitHub :
```bash
git push
```

## Étape 5. Essayer tout de suite sur votre téléphone

**1.** Démarrer l’application (laissez ce terminal ouvert) :
```bash
npm start
```

**2.** Ouvrez un **deuxième terminal** (bouton **+** à droite du terminal), puis :
```bash
gh codespace ports visibility 8000:public -c "$CODESPACE_NAME"
```
Si cela échoue : onglet **Ports**, clic droit sur `8000`, **Port Visibility**, **Public**.

**3.** Afficher l’adresse :
```bash
echo "https://$CODESPACE_NAME-8000.$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
```
Ouvrez cette adresse sur votre téléphone (acceptez l’avertissement de GitHub avec **Continue**).

C’est une adresse **d’essai** : n’y mettez pas vos vraies données, et toute personne qui a le lien peut l’ouvrir.
Pour arrêter, revenez au premier terminal et faites **Ctrl + C**.

## Étape 6. Publier pour tout le monde (Cloudflare Pages)

1. Créez un compte sur dash.cloudflare.com.
2. Ouvrez **Workers & Pages**, puis **Create application**.
3. En bas de la page, choisissez le lien pour continuer avec **Pages** (**Get started**).
4. **Import an existing Git repository**, puis **GitHub**. Autorisez l’accès au dépôt `waari`.
5. Sélectionnez `waari`, puis **Begin setup**.
6. Remplissez exactement :

| Champ | Valeur |
|---|---|
| Production branch | `main` |
| Framework preset | `None` |
| Build command | `exit 0` |
| Build output directory | `public` |

7. Touchez **Save and Deploy**.

Vous recevez une adresse du type `https://waari.pages.dev` (le nom peut varier).
**C’est votre lien à partager.** Les noms des boutons Cloudflare peuvent changer légèrement.

## Étape 7. Installer sur un téléphone

- **Android (Chrome)** : ouvrez le lien, menu **⋮**, **Installer l’application** ou **Ajouter à l’écran d’accueil**.
- **iPhone (Safari)** : ouvrez le lien, bouton **Partager**, **Sur l’écran d’accueil**.

**À vérifier sur votre téléphone :**
- [ ] Ajouter un produit, faire une vente, envoyer le reçu par WhatsApp
- [ ] Mettre le **mode avion**, fermer puis rouvrir WAARI, vendre encore
- [ ] Faire une vente à crédit, puis enregistrer le paiement
- [ ] Envoyer une sauvegarde, puis la restaurer
- [ ] Scanner un code-barres (le bouton n’apparaît que sur les téléphones compatibles)

## Étape 8. Gagner de l’argent

**Une seule fois**, sur **votre** téléphone, ouvrez `https://VOTRE-ADRESSE/admin.html`,
collez la clé secrète et touchez **Enregistrer la clé**.

**Pour chaque client :**
1. Après 30 jours d’essai, il paie et vous envoie sur WhatsApp son identifiant (`WR-XXXX-XXXX`).
2. **Vérifiez dans votre propre compte que l’argent est arrivé.** Une capture d’écran peut être fausse.
3. Sur la page `admin.html` : identifiant, nom, numéro, durée, puis **Créer le code d’activation**.
4. Envoyez le code. Le client le colle dans **Abonnement**, puis touche **Activer**.

Pour un réabonnement, touchez **Renouveler** : la durée s’ajoute aux jours restants.
**Code patron oublié :** vérifiez d’abord que la personne est bien le propriétaire, puis **débloquer**.

## Étape 9. Changer vos prix ou vos numéros plus tard

Rouvrez votre Codespace, puis une commande à la fois :
```bash
git pull
```
```bash
npm run configurer
```
```bash
git add -A
```
```bash
git commit -m "Mise à jour"
```
```bash
git push
```
Cloudflare republie tout seul. Les clients voient « Nouvelle version prête ».
La clé déjà créée est conservée : les codes vendus restent valables.

## En cas de problème

| Problème | Solution |
|---|---|
| Cloudflare affiche « 404 » | Vérifiez que *Build output directory* est `public` |
| « L’application n’est pas encore configurée » | Refaites l’étape 4, commandes 5 à 10 |
| « Code incorrect » | Le code doit être complet, et fait pour ce téléphone |
| Les nouveaux prix n’apparaissent pas | Fermez complètement WAARI puis rouvrez-la avec Internet |
| Le lien d’essai ne s’ouvre pas | Vérifiez que `npm start` tourne et que le port est **Public** |
| Une commande affiche une erreur | Copiez tout le message et envoyez-le à Claude |

## Ce que cette première version ne fait pas

- Les données restent **sur un seul téléphone** : pas de partage entre le patron et ses vendeurs à distance.
- Le paiement n’est **pas automatique** : c’est vous qui envoyez le code.
- Le blocage après l’essai n’est pas inviolable : une personne qui s’y connaît peut le contourner.
- Pas encore de bambara.

**Pour la suite :** faites d’abord essayer à quelques commerçants. Le paiement automatique (PayDunya, Wave Business)
demandera un compte marchand et un petit serveur, avec les documents de votre entreprise.
Si vous publiez un jour sur Google Play, vérifiez leurs règles : Google impose en général son propre paiement
pour les abonnements numériques.
