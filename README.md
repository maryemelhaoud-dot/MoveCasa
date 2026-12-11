# MoveCasa

Site de déménagement (React + Node/Express) connecté à Odoo CRM.

```
client/   React (Vite) : accueil, choix des biens, adresses, devis, suivi
server/   API Express : calcul du prix, dialogue avec Odoo (clé API jamais exposée au navigateur)
```

## Démarrage rapide (mode démo, sans Odoo)

Prérequis : Node.js 20 ou plus.

```bash
npm run install:all
npm run build
npm start            # → http://localhost:4000
```

En développement (deux terminaux) : `npm run dev:server` puis `npm run dev:client` → http://localhost:5173

En mode démo, Odoo est simulé en mémoire. Pour faire avancer un dossier comme le ferait un employé dans Odoo :

```bash
curl -X POST localhost:4000/api/dev/advance -H "Content-Type: application/json" -d '{"reference":"MC-XXXXXX"}'
```

Tests : `npm test` (calcul du prix, parcours complet, appels Odoo JSON-2 et JSON-RPC simulés).

## Comptes clients (facultatifs)

On peut commander sans compte. Avec un compte (nom, e-mail, mot de passe), le client retrouve tous ses
déménagements dans « Mon compte ». Les comptes sont enregistrés dans `server/data/accounts.json`
(mot de passe chiffré avec scrypt, jamais en clair) ; le contact est aussi créé dans Odoo.
Ne supprimez pas le dossier `server/data/` : il contient les comptes et le secret de session.
L'e-mail n'est pas vérifié à l'inscription (pas d'envoi d'e-mails dans cette version) : c'est pourquoi un
compte ne voit que les dossiers créés depuis ce compte, ou rattachés avec leur référence + e-mail.

## Calcul du prix

Voir `server/src/pricing.js` (constantes en haut du fichier, montants en **dirhams**) : frais de dossier 300 DH +
équipe (150 DH par déménageur, selon le volume) + distance (3 DH/km) + volume (80 DH/m³) + étages sans ascenseur
(60 DH/étage), arrondi à 50 DH, minimum 800 DH. Le détail s'affiche sur la page du devis.
Chaque objet saisi à la main compte pour 1 m³ (à vérifier avec le client).

## Ce qui est créé dans Odoo

| Action sur le site | Dans Odoo |
|---|---|
| Demande de devis | Contact (`res.partner`) + opportunité CRM (`crm.lead`) nommée `[MC-XXXXXX] Départ → Arrivée`, avec prix, date, adresses |
| « Confirmer mon déménagement » | L'opportunité passe à l'étape **Confirmé** |
| Demande de devis (suite) | Un **devis** (`sale.order`) lié à l'opportunité, une ligne par poste du détail du prix (total = prix du site, en DH, sans taxe ajoutée), référence `MC-XXXXXX` |
| « Confirmer mon déménagement » (suite) | Le devis est **confirmé** (devient bon de commande) |
| Dossier à l'étape **Livré** | La **facture** est générée et validée (au plus 1 min après, ou tout de suite en mode démo) |
| Page Suivi | Lecture de l'étape de l'opportunité (rafraîchie toutes les 20 s) |

Le serveur resynchronise toutes les minutes les commandes avec le pipeline CRM : si l'équipe déplace une carte
dans Odoo (sans passer par le site), le devis est confirmé / la facture créée quand même, une seule fois.
Il faut l'application **Ventes** (et Facturation) installée. Sans elle, ou avec `ODOO_SALES=off` dans `.env`, seul le CRM est utilisé.
Vérification : `http://localhost:4000/api/odoo/status` affiche aussi `"sales": {"ok": true}`.

L'équipe fait avancer le dossier en déplaçant la carte dans le pipeline CRM :
**Devis envoyé → Confirmé → Équipe en route → Chargement → Livré**.

## Connexion à Odoo

1. Odoo 19 ou plus (dont 20) : `ODOO_API=json2`. Odoo 14–18 : `ODOO_API=jsonrpc` et `ODOO_LOGIN`.
2. Installer l'application **CRM**.
3. Dans CRM, créer les 5 étapes ci-dessus (noms exacts, ou adaptez `STAGE_*` dans `.env`).
4. Créer une clé API : Mon profil → Sécurité du compte → Nouvelle clé API.
5. Copier `.env.example` en `.env` et le remplir, puis redémarrer le serveur.
6. Vérifier : ouvrir `http://localhost:4000/api/odoo/status` → `"mode":"odoo"` et `"ok": true`.
   Si le terminal dit « Fichier .env INTROUVABLE » ou « ODOO_URL vide », le fichier est mal nommé, mal placé ou non enregistré.

Note : sur Odoo Online, l'accès à l'API externe dépend de l'offre (Custom).

## Où modifier quoi

- Prix : constantes en haut de `server/src/pricing.js`
- Pièces et objets : `server/src/catalog.js` et `client/src/data.js` (mêmes identifiants)
- Images des pièces et objets : `client/public/img/` et `client/public/img/items/` (remplacez un fichier par un autre du même nom)
- Villes connues (distance) : `server/src/catalog.js`
