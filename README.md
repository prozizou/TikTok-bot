# Croissance TikTok

Plateforme web (Vite + React + TypeScript, déployable sur Vercel) pour gérer et faire grandir un ou plusieurs comptes TikTok **en respectant les règles de TikTok**.

| Page | Ce qu'elle fait |
|---|---|
| **Tableau de bord** | Abonnés, vues, engagement, prochaines publications, état du moteur, activité en direct |
| **Comptes** | Plusieurs comptes TikTok via la connexion officielle (lecture seule), statut, synchro, profils manuels |
| **Contenu** | Générateur d'idées (IA), brouillons, file de publication, calendrier, créneaux conseillés, performances par vidéo |
| **Audience** | Comptes de ta niche à surveiller (niche, taille, pertinence, statut, filtres) et session d'engagement guidée avec limites de sécurité |
| **Statistiques** | Courbes par compte, comparaison, meilleures vidéos, saisie manuelle, export CSV, rapports hebdomadaires |
| **Réponses** | Brouillons de réponses aux commentaires (IA) |
| **Automatisation** | Moteur de tâches en arrière-plan : synchro des stats, rappels, rapports ; pause, reprise, arrêt, historique, reprise automatique après erreur |
| **Journal** | Journal d'activité structuré en temps réel |
| **Réglages** | Thème clair/sombre, limites de sécurité, notifications, sauvegarde/restauration |

**Ce que l'app ne fait pas, volontairement :** follow/unfollow, likes ou commentaires automatiques, faux comptes, recherche d'utilisateurs non autorisée. TikTok n'a aucune API officielle pour ces actions ; les automatiser fait bannir les comptes. Le moteur n'agit jamais sur TikTok à ta place : il lit tes stats via l'API officielle et t'aide à t'organiser.

## Architecture

```
src/
  App.tsx            coquille : barre latérale, thème, navigation (#page)
  pages/             une page par section
  components/        graphique, cartes, générateur d'idées, réponses
  lib/storage.ts     magasin persistant partagé (localStorage + useSyncExternalStore)
  lib/data.ts        modèle de données, synchro TikTok, migrations
  lib/engine.ts      moteur de tâches (règles, planification, backoff, historique)
  lib/log.ts         journal d'activité
server/              code serveur commun (handlers Web standard Request → Response)
  tiktok.ts          OAuth TikTok, un cookie chiffré par compte, API Display
  ai.ts              IA Claude (idées, réponses)
  app.ts             routeur
  dev.ts             serveur local Node
api/index.ts         fonction Vercel (reçoit /api/* et /auth/* via vercel.json)
```

Les données de l'app (stats, contenus, listes, journal) restent dans le navigateur ; Réglages permet de les exporter. Le moteur tourne tant que l'app est ouverte dans un onglet.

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
