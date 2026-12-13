# Croissance TikTok

Application web (Vite + React + TypeScript) pour aider un créateur à gagner des abonnés, des j'aime et des commentaires **de façon légitime** :

- 💡 **Idées** : accroches, formats, légendes avec appel à l'action et hashtags ciblés (IA si le serveur tourne).
- 📅 **Planning** : calendrier de publication avec créneaux conseillés par jour.
- 📈 **Stats** : connexion officielle TikTok pour importer abonnés, j'aime et stats de chaque vidéo (ou saisie manuelle).
- 💬 **Réponses** : brouillons de réponses aux commentaires (amical, pro, drôle).
- 🤝 **Session** : liste de comptes de ta niche, minuteur et suivi des j'aime, commentaires et abonnements que tu fais toi-même.

Pas de follow/like/commentaire automatique ni de faux comptes : c'est interdit par les conditions de TikTok et fait bannir les comptes.

## Lancer

```bash
npm install
npm run server   # terminal 1 : serveur (TikTok + IA), port 8787
npm run dev      # terminal 2 : l'app, http://localhost:5173
```

Sans serveur, l'app marche quand même (saisie manuelle, idées par modèles). Les données restent dans le navigateur.

## Connecter TikTok (stats automatiques)

L'app utilise les API officielles : **Login Kit for Web** et **Display API** (lecture seule).

1. **Crée un compte développeur** sur <https://developers.tiktok.com> puis **Manage apps → Connect an app**.
2. Dans l'app, ajoute les produits **Login Kit** et **Display API**.
3. Dans **Scopes**, coche `user.info.basic`, `user.info.stats` et `video.list`.
4. TikTok exige une adresse **HTTPS** pour la redirection. En local, ouvre un tunnel vers l'app :
   ```bash
   npx cloudflared tunnel --url http://localhost:5173
   # ou : ngrok http 5173
   ```
   Tu obtiens une adresse du type `https://xxxx.trycloudflare.com`.
5. Dans **Login Kit → Redirect URI**, enregistre `https://xxxx.trycloudflare.com/auth/tiktok/callback`.
6. Copie `.env.example` en `.env` et remplis :
   ```
   TIKTOK_CLIENT_KEY=...            # page de ton app
   TIKTOK_CLIENT_SECRET=...
   TIKTOK_REDIRECT_URI=https://xxxx.trycloudflare.com/auth/tiktok/callback
   APP_URL=https://xxxx.trycloudflare.com
   ```
7. Relance `npm run server`, ouvre `APP_URL`, onglet **Stats → Connecter mon compte TikTok**.

Tant que l'app TikTok n'est pas validée (« in review »), seuls les comptes ajoutés comme **testeurs** (Sandbox → Target users) peuvent se connecter : ajoute le tien. Pour la soumettre à validation, TikTok demande une politique de confidentialité, des conditions d'utilisation et une vidéo de démo.

Le jeton TikTok est stocké uniquement sur le serveur (`.tiktok-token.json`, ignoré par git) et renouvelé automatiquement. Le bouton « Déconnecter » le révoque.

À chaque synchronisation, l'app enregistre une ligne pour le jour : abonnés, et totaux de vues, j'aime, commentaires et partages sur tes 60 vidéos les plus récentes. Elle affiche aussi tes 10 meilleures vidéos avec leur taux d'engagement.

## IA (facultatif)

Les onglets Idées et Réponses utilisent Claude si le serveur a des identifiants Anthropic :
`ant auth login` (ou `ANTHROPIC_API_KEY=...` dans `.env`). Sinon ils retombent sur des modèles hors ligne.
