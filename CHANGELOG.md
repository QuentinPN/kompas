# Changelog

## 0.13.0 — 2026-12-13

### Nouveautés

- un fantôme suit l'onglet glissé hors de la fenêtre (onglets)

### Corrections

- le nom complet du guide s'affiche tant que la place le permet (onglets)
- la barre d'onglets reste visible pendant la lecture d'un guide (app)

## 0.12.1 — 2026-12-12

### Corrections

- les guides suggèrent les donjons au lieu de les cocher (tour-du-monde)
- un lien vers un autre guide ne le fait plus reculer (guides)

## 0.12.0 — 2026-12-12

### Nouveautés

- add Forgemagie calculator based on Assistant Forge's model (tools)
- add Tour du Monde, Ocre and Émeraude checklists with guide sync (tools)

## 0.11.0 — 2026-12-12

### Nouveautés

- use doduapi and drop the DofusDB client (almanax)
- read Boss, Grimoire, Lexique and Compagnons from the dataset (tools)
- download and verify the game dataset (data)
- include world bosses and pin the Node toolchain (data)
- build the game dataset from dofusdude dumps (data)

### Corrections

- cap downloads and retry failed syncs (data)
- read a same-origin dataset with fetch under tauri dev (data)

## 0.10.1 — 2026-12-12

### Corrections

- stop using the DofusDB API (data)

## 0.10.0 — 2026-12-12

### Nouveautés

- add Lexique FR/EN/ES/PT with global shortcut (tools)

## 0.9.0 — 2026-12-12

### Nouveautés

- add Grimoire with spells, variants and effects (tools)

## 0.8.0 — 2026-12-12

### Nouveautés

- rewrite boss memos as tap/warn/forbid blocks (tools)
- add Tools tab and Boss sheet with personal odds (tools)

## 0.7.0 — 2026-12-11

### Nouveautés

- auto-update guides and remap progress by step id (guides)

## 0.6.1 — 2026-12-11

### Corrections

- make the whole Continue card clickable (library)

## 0.6.0 — 2026-12-11

### Nouveautés

- go back to the library when the last tab closes (reader)

## 0.5.0 — 2026-12-11

### Nouveautés

- filter My guides by status (library)

## 0.4.1 — 2026-12-11

### Corrections

- close tabs on forget, serialize rate-limited API requests

## 0.4.0 — 2026-12-11

### Nouveautés

- per-profile My guides and all downloaded view (library)

## 0.3.1 — 2026-12-11

### Corrections

- respect the guide API rate limit (api)
- bound imported Ganymède data (profiles)

## 0.3.0 — 2026-12-11

### Nouveautés

- import profiles and guides from Ganymède (profiles)

## 0.2.1 — 2026-12-11

### Corrections

- drop the Windows frame shadow so transparent windows have no gray border (window)
- do not list the resumed guide twice in My guides (library)

## 0.2.0 — 2026-12-11

### Nouveautés

- fallback for images that fail to load (reader)

## 0.1.0 — 2026-12-11

### Nouveautés

- signed releases, in-app update check and install (updater)
- guide library and settings screens (ui)
- guide tabs, detached windows, single-writer state sync, almanax and treasure hunt views (reader)
- guide and almanax API, local storage, positions, sanitized step rendering (data)
- mouse side buttons hook, global shortcuts, controlled guide and arrow keys (input)
- shared domain types (types)
- scaffold Tauri 2 + Svelte 5 shell, dark glass theme and CI (app)

### Corrections

- grant app version, drop unused permissions (capabilities)
- allow inline style attributes via style-src-attr (csp)
- add serde_json required by plugin config in generate_context (updater)
- satisfy noUncheckedIndexedAccess in sync test (test)
- review findings for window sync, capabilities, settings and shortcuts
