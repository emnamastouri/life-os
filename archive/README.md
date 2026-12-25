# Archive de Life OS

Ce dossier est le modèle d'un second dépôt GitHub, **privé**, qui copie tout seul l'historique de l'application, trois fois par jour.

- `latest.json` : les données au moment de la dernière copie.
- `months/2026-12.json` : la dernière copie de chaque mois.
- L'historique du dépôt (« Commits ») garde toutes les versions entre les deux.

## Mise en place

Voir l'étape « Archive automatique » du README principal.

## Retrouver des données

1. Ouvre `latest.json`, ou le mois voulu dans `months`, puis télécharge le fichier (bouton « Download raw file »).
2. Dans l'application : Réglages, Sauvegarde, Importer.
3. « Ajouter à mes données » récupère ce qui manque ; « Tout remplacer » revient exactement au contenu du fichier.

## Bon à savoir

- Ce dépôt doit rester privé : les fichiers ne sont pas chiffrés. Sinon, la copie refuse de démarrer.
- GitHub envoie un e-mail quand une copie échoue. L'application prévient aussi après quatre jours sans copie.
- Une copie qui contiendrait moins de lignes que la précédente est refusée : l'archive ne peut pas être vidée par erreur.
