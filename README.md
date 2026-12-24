# 🗑️ Delete All Gemini & Google AI Mode Chats — Supprimer toutes les conversations Gemini et Google Mode IA

**🇬🇧 Delete all your Google Gemini chats or your Google AI Mode history at once, while keeping your pinned ones. One script, it detects the site by itself.**
**🇫🇷 Supprimez d'un coup toutes vos conversations Google Gemini ou l'historique du Mode IA de Google, en conservant les épinglées. Un seul script, qui détecte le site tout seul.**

| Site | |
|---|---|
| [gemini.google.com](https://gemini.google.com) | Gemini chats / Conversations Gemini |
| [google.com/ai](https://www.google.com/ai) (google.com, google.fr…) | AI Mode history / Historique du Mode IA |

> ⚠️ **Deletion is permanent. / La suppression est définitive.** Pin the chats you want to keep first. / Épinglez d'abord les conversations à garder.

---

## 🇬🇧 English (quick start)

This JavaScript snippet runs in your browser console and deletes the conversations in the sidebar for you, one by one, skipping pinned chats.

1. Open [Gemini](https://gemini.google.com) or [Google AI Mode](https://www.google.com/ai) and sign in.
2. **Pin** the chats you want to keep, or list their titles in `keepTitles`.
3. Make sure the panel with your chat history is **open**.
4. Open the developer console: `F12` → **Console** (or `Ctrl + Shift + J`, `Cmd + Option + J` on Mac).
5. Copy the content of [`delete-conversations.js`](delete-conversations.js), paste it into the console and press **Enter**.
   > If Chrome blocks pasting, type `allow pasting` and press Enter first.
6. Let it run without touching the page. Reload the page (`F5`) to stop it.

Settings, at the top of the script (shared by both sites):

| Variable | Default | Purpose |
|---|---|---|
| `dryRun` | `false` | `true`: deletes nothing, only lists what would be deleted. **Recommended for a first run.** |
| `maxDeletes` | `Infinity` | Maximum number of chats to delete, e.g. `5` for a first test. |
| `keepPinned` | `true` | `false`: also deletes pinned chats. |
| `keepTitles` | `[]` | Titles to keep, full or partial, e.g. `["Proxmox", "Robocopy"]`. |

When the script cannot tell whether a chat is pinned, it **keeps** it. If your AI Mode "⋮" menu has no **Pin** option, every chat is therefore kept: set `keepPinned = false` and use `keepTitles` instead.

Works with the interface in **English and French**.

---

## 🇫🇷 Français

### ✨ Fonctionnalités

- **Un seul script pour Gemini et le Mode IA de Google** : il détecte le site et ne fait rien ailleurs
- Suppression automatique de toutes les conversations de la barre latérale
- **Conservation des conversations épinglées** (icône dans la liste, puis vérification dans le menu ⋮), désactivable avec `keepPinned = false`
- **En cas de doute, la conversation est conservée**
- Conservation par titre avec `keepTitles`
- Mode test `dryRun` : affiche ce qui serait supprimé, sans rien effacer
- Défilement automatique pour charger et traiter tout l'historique
- Compatible interface **française et anglaise** (Supprimer / Delete / Confirmer)
- Vérifie que chaque conversation a réellement disparu avant de la compter, et réessaie jusqu'à 3 fois en cas d'échec
- Attend l'ouverture du menu et de la fenêtre de confirmation au lieu de délais fixes
- Arrêt automatique quand il n'y a plus rien à supprimer
- Journal de progression dans la console

### 🚀 Utilisation

1. Ouvrez [Gemini](https://gemini.google.com) ou le [Mode IA de Google](https://www.google.com/ai) et connectez-vous.
2. **Épinglez** les conversations à conserver, ou indiquez leurs titres dans `keepTitles`.
3. Affichez la barre latérale avec l'historique des conversations, et laissez-la **ouverte**.
4. Ouvrez la console développeur :
   - `F12` puis onglet **Console**
   - ou `Ctrl + Maj + J` (Chrome / Edge) — `Cmd + Option + J` sur Mac
5. Copiez le contenu de [`delete-conversations.js`](delete-conversations.js) et collez-le dans la console.
   > Si Chrome bloque le collage, tapez `allow pasting` puis validez avec Entrée.
6. Appuyez sur **Entrée** et laissez le script travailler sans toucher à la page.

Exemple de sortie :

```
Site détecté : Gemini. SUPPRESSION RÉELLE en cours. F5 pour arrêter.
Épinglée conservée : Mon projet important
Supprimée (1) : Recette de crêpes
Supprimée (2) : Script PowerShell
...
Terminé. Total supprimé : 42
```

Pour **arrêter** le script en cours : rechargez la page (`F5`).

### ⚙️ Configuration

En haut du script, communs aux deux sites :

| Variable | Défaut | Rôle |
|---|---|---|
| `dryRun` | `false` | `true` : n'efface rien, affiche seulement ce qui serait supprimé. **Conseillé pour un premier essai.** |
| `maxDeletes` | `Infinity` | Nombre maximum de conversations à supprimer. Mettez par ex. `5` pour un premier test. |
| `keepPinned` | `true` | `true` : les conversations épinglées sont conservées. `false` : elles sont supprimées aussi. |
| `keepTitles` | `[]` | Titres à conserver, complets ou partiels. Ex. `["Proxmox", "Robocopy"]`. |

> **Mode IA :** si le menu ⋮ ne propose pas « Épingler », le script ne peut pas savoir ce qui est épinglé et conserve tout. Mettez alors `keepPinned = false` et utilisez `keepTitles`.

En fin d'exécution, le script affiche les conversations qu'il n'a pas pu supprimer. La raison de chaque échec est indiquée au fur et à mesure dans la console.

### 🔍 Fonctionnement

1. Détection du site d'après l'adresse (`gemini.google.com` ou `google.*`).
2. Recherche des conversations dans la barre latérale (Gemini : `[data-test-id="conversation"]`, à défaut les liens `/app/…` ; Mode IA : `button[data-thread-id]`).
3. Pour chaque conversation :
   - conservée si son titre est dans `keepTitles` ou si une icône d'épingle est visible ;
   - ouverture du menu (⋮) : conservée si « Désépingler » est présent, ou si l'état est impossible à déterminer ;
   - sinon clic sur **Supprimer**, puis confirmation ;
   - vérification que la conversation a disparu (sinon nouvel essai, 3 au maximum).
4. Défilement de la liste pour charger les conversations suivantes.
5. Arrêt après plusieurs passages sans rien de nouveau à traiter.

### ❗ Limites

- Le script dépend de la structure HTML de la page : **une mise à jour de l'interface de Gemini ou du Mode IA peut le casser**. Les sélecteurs sont alors à adapter.
- Interface en français ou en anglais uniquement : le script cherche les boutons `Supprimer`, `Delete` ou `Confirmer`.
- Si la page se recharge pendant l'exécution, le script s'arrête : recollez-le pour continuer.
- Testez d'abord avec `dryRun = true`, puis `maxDeletes = 5`.

---

## 📄 Avertissement / Disclaimer

Script fourni tel quel, sans garantie, à utiliser sur votre propre compte et sous votre responsabilité. Aucune donnée n'est envoyée ailleurs : tout s'exécute localement dans votre navigateur.

Provided as is, without warranty. Use on your own account at your own risk. Nothing is sent anywhere: everything runs locally in your browser.

Ce projet n'est pas affilié à Google. / Not affiliated with Google.

---

**Alexandre Janacek** — Technicien informatique / Développeur — [salutalex.fr](https://salutalex.fr)

⭐ Si ce script vous a fait gagner du temps, laissez une étoile ! / If this saved you time, leave a star!
