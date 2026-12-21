/**
 * Delete all Gemini chats / Suppression en masse des conversations Gemini
 * Auteur : Alexandre Janacek - Technicien informatique / Développeur
 * https://github.com/aleex-le-dev/delete-all-gemini-chats
 *
 * À coller dans la console du navigateur (F12 > Console) sur gemini.google.com.
 * Paste into the browser console (F12 > Console) on gemini.google.com.
 * Les conversations épinglées sont conservées (option keepPinned). / Pinned chats are kept (keepPinned option).
 * ATTENTION : la suppression est définitive. / WARNING: deletion is permanent.
 *
 * Protection des épinglées en 2 niveaux :
 *  1. Détection visuelle (icône push_pin OU keep — nom actuel de l'icône Material Symbols)
 *  2. Vérification dans le menu "⋮" : si l'option « Désépingler / Unpin » est présente,
 *     la conversation est conservée. Si le menu ne permet pas de savoir, on NE supprime PAS.
 */
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const maxDeletes = Infinity; // ex. 5 pour un premier test / e.g. 5 for a first test
  const keepPinned = true;     // false = supprime aussi les épinglées / false = also delete pinned chats
  const dryRun = false;        // true = n'efface rien, affiche seulement ce qui serait supprimé / true = delete nothing, just log
  const MAX_ATTEMPTS = 3;      // tentatives par conversation avant abandon

  const PIN_ICON_NAMES = ["push_pin", "keep"];               // "keep" = nom Material Symbols de l'épingle
  const UNPIN_RE = /(désépingler|desepingler|unpin|retirer l['’]épingle)/i;
  const PIN_RE = /(épingler|epingler|\bpin\b)/i;

  // Attend qu'une condition soit vraie (au lieu de délais fixes)
  const waitFor = async (fn, timeout = 4000, step = 100) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const res = fn();
      if (res) return res;
      await sleep(step);
    }
    return null;
  };

  let deletedCount = 0;
  const kept = new Set();          // épinglées (ou incertaines)
  const attempts = new Map();      // clé -> nb de tentatives ratées
  const planned = new Set();       // mode test : déjà listées

  const txt = (el) => (el.textContent || "").replace(/\s+/g, " ").trim();

  // Une seule entrée par conversation : la ligne Gemini, sinon les liens /app/, sinon les li
  const getConversationElements = () => {
    const rows = Array.from(document.querySelectorAll('[data-test-id="conversation"]'));
    if (rows.length > 0) return rows;
    const links = Array.from(document.querySelectorAll('a[href*="/app/"]'));
    if (links.length > 0) return links;
    return Array.from(document.querySelectorAll('nav li, aside li, [role="navigation"] li'));
  };

  const getScrollContainer = (el) => {
    let curr = el ? el.parentElement : null;
    while (curr && curr !== document.body) {
      const style = getComputedStyle(curr);
      if ((style.overflowY === "auto" || style.overflowY === "scroll") && curr.scrollHeight > curr.clientHeight) {
        return curr;
      }
      curr = curr.parentElement;
    }
    return document.querySelector('nav, aside, [role="navigation"]') || document.scrollingElement;
  };

  const getHref = (el) => el.getAttribute("href") || el.querySelector("a")?.getAttribute("href") || "";
  const getTitle = (el) =>
    (el.querySelector(".title-text, .conversation-title")?.textContent ||
      (el.innerText || el.textContent || "").split("\n").map((s) => s.trim())
        .find((s) => s && !PIN_ICON_NAMES.includes(s)) ||
      "").trim();
  const getItemKey = (el) => getHref(el) || `title::${getTitle(el).toLowerCase()}`;

  // Conteneur de la ligne : on remonte tant que le parent ne contient qu'UNE conversation
  // (l'icône d'épingle et le bouton ⋮ sont souvent à côté du lien, pas dedans)
  const getRowZone = (el) => {
    let zone = el.closest('[data-test-id="conversation"]') || el;
    for (let i = 0; i < 3 && zone.parentElement; i++) {
      const p = zone.parentElement;
      if (p.querySelectorAll('[data-test-id="conversation"], a[href*="/app/"]').length > 1) break;
      zone = p;
    }
    return zone;
  };

  // Niveau 1 : détection visuelle stricte (icône ou mot entier, jamais une sous-chaîne du titre)
  const isPinned = (el) => {
    const zone = getRowZone(el);
    const iconSel = PIN_ICON_NAMES.flatMap((n) => [`mat-icon[fonticon="${n}"]`, `[data-mat-icon-name="${n}"]`]).join(", ");
    const hasPinIcon = zone.querySelector(`.conversation-pin-icon, [data-testid="pin-icon"], ${iconSel}`);
    const iconText = Array.from(zone.querySelectorAll("mat-icon, .material-symbols-outlined, .google-symbols"))
      .some((i) => PIN_ICON_NAMES.includes((i.textContent || "").trim()));
    const aria = (el.getAttribute("aria-label") || "") + " " + (zone.getAttribute?.("aria-label") || "");
    return Boolean(hasPinIcon) || iconText || /\b(pinned|épinglée?s?)\b/i.test(aria);
  };

  // Bouton "⋮" : dans la ligne, sinon dans le parent s'il ne contient qu'une conversation
  const findMenuButton = (item) => {
    const sel = '[data-test-id="actions-menu-button"] button, button[aria-haspopup="menu"], button[data-test-id*="actions-menu"], button[aria-label*="options" i], button[aria-label*="plus" i], button[aria-label*="menu" i]';
    let btn = item.querySelector(sel);
    if (btn) return btn;
    let parent = item.parentElement;
    for (let i = 0; i < 2 && parent; i++, parent = parent.parentElement) {
      const convs = parent.querySelectorAll('[data-test-id="conversation"], a[href*="/app/"]');
      if (convs.length > 1) break; // le parent contient plusieurs conversations : on arrête
      btn = parent.querySelector(sel);
      if (btn) return btn;
    }
    return null;
  };

  const getMenuItems = () =>
    Array.from(document.querySelectorAll('.cdk-overlay-container [role="menuitem"], [role="menu"] [role="menuitem"], [role="menuitem"]'));

  const closeOverlays = async () => {
    document.querySelector(".cdk-overlay-backdrop")?.click();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    await sleep(200);
  };

  const fail = async (key, title, reason) => {
    const n = (attempts.get(key) || 0) + 1;
    attempts.set(key, n);
    console.warn(`Échec (${n}/${MAX_ATTEMPTS}) – ${reason} :`, title);
    await closeOverlays();
  };

  const isGone = (item, key, href) => {
    if (!item.isConnected) return true;
    if (href && !document.querySelector(`a[href="${CSS.escape(href)}"]`)) return true;
    return getItemKey(item) !== key; // élément recyclé par Angular pour une autre conversation
  };

  if (dryRun) console.log("MODE TEST : aucune conversation ne sera supprimée.");

  let idlePasses = 0;
  let triedFromTop = false;

  while (deletedCount < maxDeletes && idlePasses < 3) {
    const items = getConversationElements();
    let progressed = false;

    for (const item of items) {
      if (deletedCount >= maxDeletes) break;
      if (!item.isConnected) continue;

      const key = getItemKey(item);
      const href = getHref(item);
      const title = getTitle(item);
      if (kept.has(key) || planned.has(key)) continue;
      if ((attempts.get(key) || 0) >= MAX_ATTEMPTS) continue;

      // Niveau 1 : icône visible
      if (keepPinned && isPinned(item)) {
        kept.add(key);
        console.log("Épinglée conservée :", title);
        continue;
      }

      item.scrollIntoView({ block: "nearest" });
      item.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      item.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      await sleep(200);

      const menuBtn = findMenuButton(item);
      if (!menuBtn) { await fail(key, title, "bouton menu introuvable"); continue; }
      menuBtn.click();

      const deleteOption = await waitFor(() =>
        getMenuItems().find((el) => /supprimer|delete/i.test(txt(el)))
      , 2000);
      if (!deleteOption) { await fail(key, title, "option Supprimer introuvable"); continue; }

      // Niveau 2 : le menu dit la vérité sur l'état épinglé
      if (keepPinned) {
        const menuItems = getMenuItems();
        if (menuItems.some((el) => UNPIN_RE.test(txt(el)))) {
          kept.add(key);
          console.log("Épinglée conservée (vérif. menu) :", title);
          await closeOverlays();
          continue;
        }
        if (!menuItems.some((el) => PIN_RE.test(txt(el)))) {
          // Ni « Épingler » ni « Désépingler » : impossible de savoir -> on ne touche pas
          kept.add(key);
          console.warn("État épinglé inconnu, conversation conservée par sécurité :", title);
          await closeOverlays();
          continue;
        }
      }

      if (dryRun) {
        planned.add(key);
        deletedCount++;
        progressed = true;
        console.log(`[TEST] Serait supprimée (${deletedCount}) :`, title);
        await closeOverlays();
        continue;
      }

      deleteOption.click();

      const confirmBtn = await waitFor(() =>
        Array.from(document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button, mat-dialog-container button'))
          .find((el) => /^(supprimer|delete|confirmer)$/i.test(txt(el)))
      );
      if (!confirmBtn) { await fail(key, title, "bouton de confirmation introuvable"); continue; }
      confirmBtn.click();

      // On ne compte la suppression que si la conversation a réellement disparu
      const gone = await waitFor(() => isGone(item, key, href), 5000, 150);
      if (!gone) { await fail(key, title, "toujours présente après confirmation"); continue; }

      deletedCount++;
      progressed = true;
      console.log(`Supprimée (${deletedCount}) :`, title);
      await sleep(300);
    }

    const currentItems = getConversationElements();
    const scrollBox = getScrollContainer(currentItems[0]);
    const prevScrollTop = scrollBox ? scrollBox.scrollTop : 0;

    if (scrollBox) {
      scrollBox.scrollTop += Math.max(300, scrollBox.clientHeight * 0.8);
      await sleep(700);
    }

    const newScrollTop = scrollBox ? scrollBox.scrollTop : 0;
    const atBottom = !scrollBox || scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 2;
    if (!progressed && (newScrollTop === prevScrollTop || atBottom)) {
      // Une fois en fin de liste, on remonte en haut pour un dernier passage
      if (!triedFromTop && scrollBox) {
        triedFromTop = true;
        scrollBox.scrollTop = 0;
        await sleep(700);
        continue;
      }
      idlePasses++;
      await sleep(500);
    } else {
      idlePasses = 0;
      if (progressed) triedFromTop = false;
    }
  }

  const failed = [...attempts.entries()].filter(([, n]) => n >= MAX_ATTEMPTS).map(([k]) => k);
  console.log(`Terminé. Total ${dryRun ? "qui serait supprimé" : "supprimé"} : ${deletedCount}`);
  if (kept.size) console.log(`Conservées (épinglées ou incertaines) : ${kept.size}`);
  if (failed.length) console.warn("Non supprimées après plusieurs essais :", failed);
})();
