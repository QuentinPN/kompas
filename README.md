# Kompas

Compagnon de guides pour Dofus — overlay léger (Tauri 2 + Svelte 5).

## Développement

```sh
pnpm install
pnpm tauri dev      # application complète (nécessite Rust)
pnpm dev            # interface seule dans un navigateur
pnpm check && pnpm test && pnpm lint
```

## Données du jeu

Boss, Grimoire, Compagnons et Lexique lisent un jeu de données construit par `scripts/data`
(`pnpm data:build`, sortie dans `dist-data/`) et publié sur la release `data` du dépôt.
L'application le télécharge au démarrage puis le vérifie toutes les 24 h. L'Almanax vient de
l'API [doduapi](https://docs.dofusdu.de).

Pour développer sur un jeu de données local :

```sh
pnpm data:build
VITE_KOMPAS_DATA_URL=/dist-data/ pnpm dev   # ignoré dans un build de production
```

Données du jeu © Ankama Games, extraites par [dofusdude](https://github.com/dofusdude).
Kompas n'est pas affilié à Ankama.
