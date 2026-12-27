# Life OS

Mon tableau de bord personnel : planning, tâches, thèse, enseignement, budget, envies, films. Une seule application pour le PC, la tablette et le téléphone, en français et en anglais, qui s'ouvre aussi sans connexion.

- **Site** : React, TypeScript et Tailwind, publié gratuitement sur GitHub Pages.
- **Données** : Supabase (offre gratuite), protégées pour que mon compte soit le seul à pouvoir les lire et les modifier.
- **Historique** : copié trois fois par jour dans un dépôt GitHub privé.
- **Sans compte** : l'application marche aussi en mode local, sur un seul appareil.

## Mise en ligne

Il faut seulement Git et un compte GitHub. Les liens Supabase ci-dessous demandent quel projet ouvrir, puis mènent à la bonne page.

### 1. Créer la base de données (Supabase)

1. Crée un compte sur [supabase.com](https://supabase.com), puis **New project**. Choisis une région proche (Francfort ou Paris) et laisse Supabase générer le mot de passe de la base. Garde-le de côté : l'application n'en a pas besoin.
2. Ouvre **SQL Editor** > **New query**. Colle tout le contenu de [`supabase/schema.sql`](supabase/schema.sql), puis **Run**. Le message attendu est « Success ».
3. Vérifie dans **Table Editor** : il y a 23 tables, et aucune n'affiche « Unrestricted ».

### 2. Préparer les liens envoyés par e-mail

Dans [**Authentication** > **URL Configuration**](https://supabase.com/dashboard/project/_/auth/url-configuration) : mets `https://<username>.github.io/life-os/` dans **Site URL**, avec ton nom d'utilisateur GitHub, et ajoute la même adresse dans **Redirect URLs**. La confirmation d'inscription et « Mot de passe oublié » reviennent ainsi vers ton site.

### 3. Noter les deux valeurs de connexion

Le bouton **Connect**, en haut du projet Supabase, affiche les deux :

| Nom dans ce projet | Nom dans Supabase | Exemple |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Project URL | `https://abcdefgh.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable key | `sb_publishable_…` |

La clé se trouve aussi dans [**Settings** > **API Keys**](https://supabase.com/dashboard/project/_/settings/api-keys). Ne prends pas l'ancienne clé `anon` (elle commence par `eyJ`) : Supabase la retire début 2027.

Ces deux valeurs sont publiques par nature : elles se retrouvent dans le site. Ce sont les règles RLS qui protègent les données.

> N'utilise jamais la clé `sb_secret_…` ou `service_role` ici : elle contourne toutes les protections.

### 4. Créer le dépôt GitHub

1. Sur [github.com/new](https://github.com/new), crée un dépôt **public** nommé par exemple `life-os`, vide (sans README ni licence). Avec l'offre gratuite, GitHub Pages demande un dépôt public. Il contient seulement le code, jamais tes données.
2. **Settings** > **Pages** > **Source** : choisis **GitHub Actions**.
3. **Settings** > **Secrets and variables** > **Actions** > onglet **Variables** > **New repository variable** : ajoute `VITE_SUPABASE_URL`, puis `VITE_SUPABASE_ANON_KEY`. L'onglet Secrets marche aussi.

### 5. Envoyer le code

Dans un terminal ouvert dans ce dossier, en remplaçant `<username>` :

```powershell
git init -b main
git add .
git commit -m "Life OS"
git remote add origin https://github.com/<username>/life-os.git
git push -u origin main
```

Dans un dépôt public, l'adresse e-mail des commits est visible. Pour la masquer, active **Keep my email addresses private** dans [GitHub > Settings > Emails](https://github.com/settings/emails), puis, avant le `git commit`, lance `git config user.email` suivi de l'adresse `…@users.noreply.github.com` affichée sur cette page.

L'onglet **Actions** du dépôt montre l'avancement. Quand la coche est verte, le site est en ligne : `https://<username>.github.io/life-os/`.

Ensuite, chaque envoi sur `main` lance les tests et republie le site. Si un test échoue, la version en ligne ne change pas.

### 6. Créer ton compte, puis fermer les inscriptions

1. Ouvre le site, puis **Créer un compte**. Utilise **la même adresse que ton compte Supabase** : l'envoi d'e-mails gratuit de Supabase n'accepte que les adresses de ton équipe, à raison de deux messages par heure.
2. Ouvre le lien reçu, puis connecte-toi.
3. [**Authentication** > **Sign In / Providers**](https://supabase.com/dashboard/project/_/auth/providers) : désactive **Allow new users to sign up**, puis enregistre. L'onglet « Créer un compte » disparaît du site, et plus personne ne peut s'inscrire.

Pour une autre adresse, ou si l'e-mail n'arrive pas : au même endroit, ouvre **Email** et désactive **Confirm email**. Le compte s'ouvre alors tout de suite.

Tu peux aussi laisser les inscriptions ouvertes. Chaque personne a alors son propre espace, et les règles RLS l'empêchent de voir les données des autres. Mais toutes partagent la place gratuite de ton projet.

### 7. Installer l'application

- **iPhone, iPad** : ouvre le site dans Safari, puis Partager > **Sur l'écran d'accueil**.
- **Android** : ouvre le site dans Chrome, puis menu > **Installer l'application**.
- **PC** : dans Chrome ou Edge, clique sur l'icône d'installation dans la barre d'adresse.

Connecte-toi une fois sur chaque appareil avec le même compte.

### 8. Archive automatique : garder tout l'historique pendant des années

L'offre gratuite de Supabase ne fait pas de sauvegarde. Un second dépôt GitHub, **privé**, s'en charge : trois fois par jour, il copie toutes les données et garde chaque version. C'est gratuit, et il n'y a rien à faire ensuite.

1. Sur [github.com/new](https://github.com/new), crée un dépôt **privé** nommé `life-os-archive`, vide.
2. Copie le dossier `archive` à côté du projet, puis envoie-le :

   ```powershell
   Copy-Item -Recurse archive "$HOME\life-os-archive"
   cd "$HOME\life-os-archive"
   git init -b main
   git add .
   git commit -m "Life OS archive"
   git remote add origin https://github.com/<username>/life-os-archive.git
   git push -u origin main
   ```

3. Dans l'application : **Réglages** > **Archive automatique** > **Préparer l'archive**, puis **Copier**.
4. Dans le dépôt `life-os-archive` : **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Nom : `ARCHIVE_CODE`. Valeur : le code copié.
5. Onglet **Actions** > **Archive** > **Run workflow**. Quand la coche est verte, l'application affiche la date de la dernière copie.

Ce que contient le dépôt :

| Fichier | Contenu |
| --- | --- |
| `latest.json` | les données à la dernière copie |
| `months/2026-12.json` | la dernière copie de chaque mois |
| onglet **Commits** | toutes les versions entre les deux |

Pour retrouver des données, télécharge un de ces fichiers, puis **Réglages** > **Sauvegarde** > **Importer**.

L'archive se protège elle-même. Elle refuse de démarrer si le dépôt devient public. Elle refuse aussi une copie qui contiendrait moins de lignes que la précédente. GitHub envoie un e-mail quand une copie échoue, et l'application prévient après quatre jours sans copie.

### 9. Recevoir les rappels sur le téléphone (facultatif)

Un résumé le matin et une alerte avant chaque rendez-vous, même quand l'application est fermée. C'est gratuit : Supabase envoie les messages, sans autre service à créer.

1. **SQL Editor** > **New query** : colle tout le contenu de [`supabase/reminders.sql`](supabase/reminders.sql), puis **Run**.
2. **Edge Functions** > **Deploy a new function** > **Via Editor**. Nomme la fonction exactement `reminders`, remplace le code proposé par celui de [`supabase/functions/reminders/index.ts`](supabase/functions/reminders/index.ts), puis **Deploy function**.
3. Ouvre la fonction `reminders`, puis ses réglages, et désactive la **vérification JWT** (« Verify JWT »). La base de données appelle cette fonction sans compte ; la fonction vérifie elle-même qui l'appelle, avec un secret que personne d'autre ne connaît.
4. Sur le téléphone, ouvre Life OS **depuis son icône**, puis **Réglages** > **Rappels sur le téléphone** > **Activer sur cet appareil**. Sur iPhone, il faut iOS 16.4 ou plus récent et l'application installée sur l'écran d'accueil.
5. Touche **Tester** : la notification arrive en une minute environ. Sinon, le message affiché dit quoi vérifier.

L'heure du résumé et le délai avant un rendez-vous se règlent au même endroit.

## Au quotidien

**Capturer.** Le bouton **+** (ou `Ctrl K`) accepte une phrase et la range :

| Ce que tu écris | Ce que tu obtiens |
| --- | --- |
| `Corriger les copies demain !1 @univ #examen` | une tâche de priorité haute pour demain, domaine Université |
| `Cours de maths jeudi 14h-15h30 @privé` | un événement dans le planning |
| `Idée pour le chapitre 3` | une note dans l'Inbox, à trier plus tard |

L'anglais marche aussi, dans les deux langues de l'application : `Grade the papers tomorrow 2-4pm @univ`.

**Arabe.** Tous les champs acceptent l'arabe : chaque texte s'affiche dans son propre sens, même au milieu d'une page en français. Un texte arabe copié d'un PDF est souvent abîmé ; en le collant, l'application remet les lettres et les parenthèses en ordre, et te prévient quand l'ordre des mots est à relire.

Sur Android, le menu **Partager** d'un article ou d'une page propose aussi Life OS.

**Changer de langue.** **Réglages** > **Préférences** > **Langue sur cet appareil**, ou en haut de la page de connexion. Le choix est propre à chaque appareil. Les domaines et catégories de départ se traduisent ; les noms que tu as choisis restent tels quels.

**Entrer le semestre.** **Planning** > **Semaine type** : une ligne par cours, les dates du semestre et des vacances. Le texte d'un PDF ou d'un message peut être collé, un cours par ligne (`Mardi 8h30-10h TD Algorithmique salle B12`). Une photo ne peut pas être lue : remplis alors la grille.

**Suivre les cours payés.** Note chaque séance faite, sans montant si tu ne le connais pas. Quand tu reçois de l'argent, **Somme reçue** demande le total et les séances qu'il paie. La somme va dans les revenus, et **Enseignement** montre ce que rapporte vraiment une heure selon la matière, le lieu ou l'élève.

**Établissement qui paie par période.** Dans **Enseignement**, clique sur **Nouvelle période** : date de début, paiement estimé, total prévu, jours à travailler. Avec 4 semaines du lundi au vendredi, il y a 20 jours.

- **Coche chaque jour travaillé** dans le tableau, une ligne par semaine. Un jour passé non coché compte comme manqué : un jour de plus s'ajoute à la fin, et la date de paiement recule si besoin. Un jour férié ne compte que si tu le coches. **Cocher les jours jusqu'ici** remplit tout d'un coup.
- **Ajouter un acompte** note chaque somme reçue avant la fin. Le panneau montre le total, ce qui est reçu et ce qui reste.
- **Une nouvelle période peut commencer avant la fin du paiement.** Le reste de l'ancienne s'affiche dans **On te doit**, sur l'accueil et dans **Enseignement**, jusqu'à la dernière somme.
- Si le total n'est pas connu, laisse-le vide. En notant la dernière somme, active **C'est le dernier paiement de cette période** : le total se remplit seul.

**Vacations, surveillances et travail en ligne.** Avec **Séance ou travail**, choisis le type : **Séance**, **Surveillance d'examen** ou **Travail en ligne**. Ce travail attend son paiement à part et ne compte pas dans une période. **Ce que rapporte une heure** > **Type** les compare.

**Santé.** Deux onglets :

- **Poids.** Note une pesée, aujourd'hui ou un autre jour. La courbe suit la moyenne sur 7 jours, plus fiable qu'une pesée seule. **Fixer un objectif** ajoute le chemin parcouru, de petites étapes et une date estimée. La taille, facultative, sert seulement à vérifier que l'objectif reste sain.
- **Règles.** **Mes règles commencent aujourd'hui**, puis **Dernier jour**. Le calendrier montre les jours notés, prévus et possibles ; touche un jour passé pour noter le flux, les symptômes ou quelques mots. Les prévisions suivent tes 6 derniers cycles : plus ils varient, plus la fourchette est large.
- **Me prévenir avant mes règles** est éteint au départ : l'annonce apparaît sinon dans Aujourd'hui et dans le résumé du matin.
- Ce sont des estimations : ni un avis médical, ni un moyen de contraception. Comme tout le reste, ces données ne sont lisibles que par toi, et elles sont copiées dans ton archive privée.

**Tableau de vision.** Dans **Vision**, ajoute **Des images** (plusieurs à la fois, par glisser-déposer ou avec Ctrl+V) et **Des mots**. Pour chaque vision, tu peux écrire pourquoi elle compte, la mettre en premier, en tirer une tâche avec **Noter un premier pas**, puis choisir **C'est réalisé**.

- **Écran de veille.** Quand l'application est ouverte et que tu n'y touches plus pendant 3 minutes, le tableau remplit l'écran. Un geste ou une touche suffit pour revenir. Le délai se choisit dans **Vision**, et **Voir maintenant** (**Voir** sur téléphone) le lance tout de suite et garde l'écran allumé si l'appareil le permet.
- Ce n'est pas l'écran verrouillé du téléphone ni la veille de Windows : un site ne peut pas les remplacer.
- Les images sont réduites sur ton appareil (environ 150 Ko, sans le lieu ni la date de la photo), puis gardées dans ta base, tes exports et ton archive. Le tableau en accepte 60.

**Épargner pour un événement ou une envie.** **Budget** > **Épargne** : crée un objectif avec, si tu veux, une somme et une date. Le bouton tirelire d'une envie, ou celui d'un événement du planning, remplit l'objectif tout seul.

- **Mettre de côté** ajoute la somme que tu veux, quand tu peux. Avec une somme et une date, l'application indique combien mettre par mois ou par semaine.
- L'argent de côté n'est pas une dépense : le mois affiche **Mis de côté** et **Reste disponible**.
- Quand tu reçois une somme pour des cours, tu peux en mettre une partie de côté dans la même fenêtre.
- **Payer** crée la dépense au prix réel, utilise l'épargne et marque l'envie comme réalisée. **Annuler** revient en arrière.

L'application tient seulement les comptes : elle ne déplace pas d'argent.

**Avancer la thèse.** La page **Recherche** contient :

| Rubrique | Contenu |
| --- | --- |
| Semaine | tâches de cette semaine et de la suivante, minuteur, heures par semaine |
| Soumissions | chaque article et toutes les revues essayées, avec dates, réponses et avis |
| Étapes | comité de suivi, réinscription, livrables, conférences |
| Lectures | articles à lire et fiches de lecture |
| Revue de littérature | import BibTeX, tri en deux étapes, décompte PRISMA, export `.bib` |
| Rédaction | plan, mots écrits et objectif par section |
| Expériences | hypothèse, paramètres, résultat, conclusion |
| Réunions | ordre du jour, décisions, et actions transformées en tâches |

**Sauvegarder.** **Réglages** > **Sauvegarde** > **Exporter** crée un fichier JSON avec toutes les données. **Importer** le relit, en complétant les données actuelles ou en les remplaçant. Le fichier n'est pas chiffré : garde-le dans un endroit privé. Pour ne plus y penser, installe l'archive automatique (étape 8).

## Bon à savoir

- **Pause de Supabase.** Un projet gratuit est mis en pause après une semaine sans aucune utilisation. Tes appareils gardent leurs données et continuent de marcher. Pour relancer la synchronisation : tableau de bord Supabase > **Restore project**. Une utilisation normale évite la pause, et l'archive automatique y contribue : elle interroge Supabase trois fois par jour.
- **Mise à jour de la base.** Quand une nouvelle version ajoute des champs, exécute de nouveau tout `supabase/schema.sql` dans **SQL Editor** avant de publier le code. Tes données restent en place.
- **Conflits.** Si la même fiche est modifiée sur deux appareils, la modification la plus récente gagne.
- **Rappels.** L'application prépare les 30 prochains jours à chaque synchronisation. Un changement fait hors connexion ne met donc le rappel à jour qu'au retour du réseau. Les messages sont chiffrés pendant le transport, mais leur texte s'affiche sur l'écran verrouillé : ce réglage se change dans le téléphone.
- **Contenu du résumé du matin.** Rendez-vous, réunions d'encadrement du jour et du lendemain, tâches du jour, tâches en retard, factures à J-7, J-3 et jour J, étapes de thèse à J-14, J-7, J-3, J-1 et jour J. Aucun message un jour où il n'y a rien.
- **Jours fériés.** Les fêtes tunisiennes sont dans le planning. Les fêtes religieuses dépendent de la lune : leur date est calculée, à un ou deux jours près, et marquée « à confirmer ». Tout se désactive dans les Réglages.
- **Archive.** Le code d'accès lit toutes les données de ton compte, mais ne peut rien modifier. Supabase n'en garde qu'une empreinte. En cas de doute, **Nouveau code** rend l'ancien inutilisable. Les fichiers ne sont pas chiffrés : active la double authentification sur GitHub.
- **Déconnexion.** Elle efface la copie locale de l'appareil. Les données restent dans Supabase.
- **Autres pages du même compte GitHub.** Elles partagent la même adresse `<username>.github.io`, donc le même espace de stockage du navigateur. N'y publie que du code de confiance.

## Développement

Il faut Node 22 ou plus récent.

```powershell
npm install
npm run dev
```

L'application s'ouvre sur `http://localhost:5173`. Sans configuration, elle démarre en mode local. Pour la relier à Supabase, copie `.env.example` sous le nom `.env.local` et remplis les deux valeurs.

| Commande | Rôle |
| --- | --- |
| `npm test` | tests (dates, langues, répétitions, capture, paiements, périodes, épargne, tableau de vision, santé, thèse, rappels, synchronisation, schéma SQL) |
| `npm run build` | vérifie les types et construit le site dans `dist/` |
| `npm run preview` | ouvre le site construit |
| `npm run icons` | recrée les icônes |

### Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/pages/` | un fichier par écran, `research/` pour les rubriques de la thèse et `budget/` pour l'épargne |
| `src/components/` | formulaires, listes, graphiques, menus |
| `src/data/` | description des données, stockage local, synchronisation, sauvegarde |
| `src/lib/` | langues, dates, répétitions, capture, emploi du temps, BibTeX, PRISMA, épargne, rappels, jours fériés |
| `supabase/schema.sql` | tables et règles de sécurité |
| `archive/` | modèle du dépôt privé qui copie l'historique |
| `supabase/reminders.sql`, `supabase/functions/reminders/`, `public/push.js` | envoi et affichage des rappels |

### Ajouter un texte

Chaque texte est écrit dans les deux langues, là où il sert : `tr('Tâche', 'Task')`. Les dates, les nombres et les pluriels passent par `src/lib/dates.ts` et `src/lib/text.ts`.

### Ajouter un champ

1. Ajoute-le au type et à `SPECS` dans `src/data/schema.ts`.
2. Ajoute la même colonne au `create table` correspondant dans `supabase/schema.sql`, pour les futures installations.
3. Ajoute aussi la ligne `alter table public.<table> add column if not exists <colonne> <type>;` dans la partie « Upgrades » du même fichier, puis exécute tout le fichier dans SQL Editor, **avant** d'envoyer le code. Il peut être relancé sans rien perdre.
4. Ajoute le champ au formulaire de la page.

`npm test` échoue si le code et le schéma SQL ne correspondent plus.
