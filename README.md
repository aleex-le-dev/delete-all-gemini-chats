# 🗑️ Delete All Gemini Chats — Supprimer toutes les conversations Gemini

**🇬🇧 Delete all your Google Gemini chats at once, while keeping your pinned ones.**
**🇫🇷 Supprimez toutes vos conversations Google Gemini d'un coup, en conservant les épinglées.**

> ⚠️ **Deletion is permanent. / La suppression est définitive.** Pin the chats you want to keep first. / Épinglez d'abord les conversations à garder.

---

## 🇬🇧 English (quick start)

Gemini has no "delete all chats" button. This small JavaScript snippet runs in your browser console and deletes every conversation in the sidebar for you, one by one, skipping pinned chats.

1. Open [gemini.google.com](https://gemini.google.com) and sign in.
2. **Pin** the chats you want to keep.
3. Make sure the sidebar with your chat history is open.
4. Open the developer console: `F12` → **Console** (or `Ctrl + Shift + J`, `Cmd + Option + J` on Mac).
5. Copy the content of [`delete-conversations.js`](delete-conversations.js), paste it into the console and press **Enter**.
   > If Chrome blocks pasting, type `allow pasting` and press Enter first.
6. Let it run without touching the page. Reload the page (`F5`) to stop it.

Tip: set `maxDeletes = 5` at the top of the script for a first test. Set `keepPinned = false` to delete pinned chats too.

Works with the Gemini interface in **English and French**.

---

## 🇫🇷 Français

### ✨ Fonctionnalités

- Suppression automatique de toutes les conversations de la barre latérale
- **Conservation des conversations épinglées** (détection par l'icône `push_pin`), désactivable avec `keepPinned = false`
- Défilement automatique pour charger et traiter tout l'historique
- Compatible interface **française et anglaise** (Supprimer / Delete / Confirmer)
- Vérifie que chaque conversation a réellement disparu avant de la compter, et réessaie jusqu'à 3 fois en cas d'échec
- Attend l'ouverture du menu et de la fenêtre de confirmation au lieu de délais fixes
- Arrêt automatique quand il n'y a plus rien à supprimer
- Journal de progression dans la console

### 🚀 Utilisation

1. Ouvrez [gemini.google.com](https://gemini.google.com) et connectez-vous.
2. **Épinglez** les conversations à conserver.
3. Affichez la barre latérale avec l'historique des conversations.
4. Ouvrez la console développeur :
   - `F12` puis onglet **Console**
   - ou `Ctrl + Maj + J` (Chrome / Edge) — `Cmd + Option + J` sur Mac
5. Copiez le contenu de [`delete-conversations.js`](delete-conversations.js) et collez-le dans la console.
   > Si Chrome bloque le collage, tapez `allow pasting` puis validez avec Entrée.
6. Appuyez sur **Entrée** et laissez le script travailler sans toucher à la page.

Exemple de sortie :

```
Épinglée conservée : Mon projet important
Supprimée (1) : Recette de crêpes
Supprimée (2) : Script PowerShell
...
Terminé. Total supprimé : 42
```

Pour **arrêter** le script en cours : rechargez la page (`F5`).

### ⚙️ Configuration

En haut du script :

| Variable | Défaut | Rôle |
|---|---|---|
| `maxDeletes` | `Infinity` | Nombre maximum de conversations à supprimer. Mettez par ex. `5` pour un premier test. |
| `keepPinned` | `true` | `true` : les conversations épinglées sont conservées. `false` : elles sont supprimées aussi. |

En fin d'exécution, le script affiche les conversations qu'il n'a pas pu supprimer, avec la raison de chaque échec.

### 🔍 Fonctionnement

1. Recherche les éléments de conversation dans la barre latérale (`[data-test-id="conversation"]`, à défaut les liens `/app/…`, ou les `li` de la navigation).
2. Pour chaque conversation non épinglée :
   - survol de l'élément pour afficher le bouton de menu ;
   - clic sur le menu (⋮) puis sur **Supprimer** ;
   - clic sur le bouton de confirmation dans la fenêtre de dialogue ;
   - vérification que la conversation a disparu (sinon nouvel essai, 3 au maximum).
3. Défilement de la liste pour charger les conversations suivantes, puis un dernier passage depuis le haut.
4. Arrêt après 3 passages consécutifs sans suppression ni défilement possible.

### ❗ Limites

- Le script dépend de la structure HTML de la page : **une mise à jour de l'interface Gemini peut le casser**. Les sélecteurs sont alors à adapter.
- La confirmation cherche un bouton dont le texte est exactement `Supprimer`, `Delete` ou `Confirmer`.
- Testez d'abord avec `maxDeletes = 5`.

---

## 📄 Avertissement / Disclaimer

Script fourni tel quel, sans garantie, à utiliser sur votre propre compte et sous votre responsabilité. Aucune donnée n'est envoyée ailleurs : tout s'exécute localement dans votre navigateur.

Provided as is, without warranty. Use on your own account at your own risk. Nothing is sent anywhere: everything runs locally in your browser.

Ce projet n'est pas affilié à Google. / Not affiliated with Google.

---

**Alexandre Janacek** — Technicien informatique / Développeur — [salutalex.fr](https://salutalex.fr)

⭐ Si ce script vous a fait gagner du temps, laissez une étoile ! / If this saved you time, leave a star!
