# Croissance TikTok

Application web (Vite + React + TypeScript) pour aider un créateur à gagner des abonnés, des j'aime et des commentaires **de façon légitime** :

- 💡 **Idées** : accroches, formats, légendes avec appel à l'action et hashtags ciblés (IA si le serveur tourne).
- 📅 **Planning** : calendrier de publication avec créneaux conseillés par jour.
- 📈 **Stats** : connexion officielle TikTok pour importer abonnés, j'aime et stats de chaque vidéo (ou saisie manuelle).
- 💬 **Réponses** : brouillons de réponses aux commentaires (amical, pro, drôle).
- 🤝 **Session** : liste de comptes de ta niche, minuteur et suivi des j'aime, commentaires et abonnements que tu fais toi-même.

Pas de follow/like/commentaire automatique ni de faux comptes : c'est interdit par les conditions de TikTok et fait bannir les comptes.

## Lancer en local

```bash
npm install
npm run server   # terminal 1 : serveur (TikTok + IA), port 8787
npm run dev      # terminal 2 : l'app, http://localhost:5173
```

Sans serveur, l'app marche quand même (saisie manuelle, idées par modèles). Les données restent dans le navigateur.

## Déployer sur Vercel

Le projet est prêt pour Vercel : l'interface est servie en statique et `api/index.ts` est une fonction Vercel
qui reçoit `/api/*` et `/auth/*` (voir `vercel.json`). Le même code tourne en local via `server/dev.ts`.

Dans Vercel → ton projet → **Settings → Environment Variables**, ajoute :

| Variable | Valeur |
|---|---|
| `TIKTOK_CLIENT_KEY` | Client key de ton app TikTok |
| `TIKTOK_CLIENT_SECRET` | Client secret de ton app TikTok |
| `SESSION_SECRET` | Une longue chaîne aléatoire (`openssl rand -hex 32`) |
| `ANTHROPIC_API_KEY` | Facultatif, pour l'IA (Idées et Réponses) |

Puis **Deployments → Redeploy** pour que les variables soient prises en compte.

## Connecter TikTok (stats automatiques)

L'app utilise les API officielles : **Login Kit for Web** et **Display API** (lecture seule).

1. **Crée un compte développeur** sur <https://developers.tiktok.com> puis **Manage apps → Connect an app**.
2. Dans l'app, ajoute les produits **Login Kit** et **Display API**.
3. Dans **Scopes**, coche `user.info.basic`, `user.info.stats` et `video.list`.
4. Dans **Login Kit → Redirect URI**, enregistre l'adresse HTTPS de ton site suivie de `/auth/tiktok/callback`,
   par exemple `https://tiktok-mu-steel.vercel.app/auth/tiktok/callback`.
   (En local, TikTok exige aussi du HTTPS : passe par un tunnel, `npx cloudflared tunnel --url http://localhost:5173`,
   et mets `TIKTOK_REDIRECT_URI` dans `.env`.)
5. Ajoute ton compte TikTok comme **testeur** (Sandbox → Target users) : tant que TikTok n'a pas validé l'app,
   seuls les testeurs peuvent se connecter. Pour la validation, TikTok demande une politique de confidentialité,
   des conditions d'utilisation et une vidéo de démo.
6. Ouvre le site, onglet **Stats → Connecter mon compte TikTok**.

Il n'y a pas de base de données : le jeton TikTok de chaque personne est gardé dans un cookie chiffré
(AES-256-GCM, HttpOnly), renouvelé automatiquement. Le bouton « Déconnecter » le révoque.

À chaque synchronisation, l'app enregistre une ligne pour le jour : abonnés, et totaux de vues, j'aime, commentaires
et partages sur tes 60 vidéos les plus récentes. Elle affiche aussi tes 10 meilleures vidéos avec leur taux d'engagement.

## IA (facultatif)

Les onglets Idées et Réponses utilisent Claude si le serveur a des identifiants Anthropic :
`ANTHROPIC_API_KEY` (variable Vercel ou `.env`), ou `ant auth login` en local. Sinon ils retombent sur des modèles hors ligne.
