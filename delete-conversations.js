/**
 * Delete all Gemini chats / Suppression en masse des conversations Gemini
 * Auteur : Alexandre Janacek - Technicien informatique / Développeur
 * https://github.com/aleex-le-dev/delete-all-gemini-chats
 *
 * À coller dans la console du navigateur (F12 > Console) sur gemini.google.com.
 * Paste into the browser console (F12 > Console) on gemini.google.com.
 * Les conversations épinglées sont conservées (option keepPinned). / Pinned chats are kept (keepPinned option).
 * ATTENTION : la suppression est définitive. / WARNING: deletion is permanent.
 */
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const maxDeletes = Infinity; // ex. 5 pour un premier test / e.g. 5 for a first test
  const keepPinned = true;     // false = supprime aussi les épinglées / false = also delete pinned chats
  const MAX_ATTEMPTS = 3; // tentatives par conversation avant abandon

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
  const kept = new Set();          // épinglées
  const attempts = new Map();      // clé -> nb de tentatives ratées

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
    (el.querySelector(".title-text")?.textContent ||
      (el.innerText || el.textContent || "").split("\n").map((s) => s.trim()).find((s) => s && s !== "push_pin") ||
      "").trim();
  const getItemKey = (el) => getHref(el) || `title::${getTitle(el).toLowerCase()}`;

  // Détection stricte : icône push_pin ou mot entier, jamais une sous-chaîne du titre
  // (sinon « Sapin », « Alpine », « ping-pong »... passaient pour des épinglées)
  const isPinned = (el) => {
    const row = el.closest('[data-test-id="conversation"]');
    const zone = row || (el.parentElement && el.parentElement.querySelectorAll('a[href*="/app/"]').length <= 1
      ? el.parentElement
      : el);
    const hasPinIcon = zone.querySelector('.conversation-pin-icon, mat-icon[fonticon="push_pin"], [data-mat-icon-name="push_pin"], [data-testid="pin-icon"]');
    const iconText = Array.from(zone.querySelectorAll("mat-icon, .material-symbols-outlined, .google-symbols"))
      .some((i) => (i.textContent || "").trim() === "push_pin");
    const aria = el.getAttribute("aria-label") || "";
    return Boolean(hasPinIcon) || iconText || /\b(pinned|épinglée?s?)\b/i.test(aria);
  };

  // Bouton "⋮" : dans l'élément, sinon dans le parent s'il ne contient qu'une conversation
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
      if (kept.has(key)) continue;
      if ((attempts.get(key) || 0) >= MAX_ATTEMPTS) continue;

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
        Array.from(document.querySelectorAll('.cdk-overlay-container [role="menuitem"], [role="menu"] [role="menuitem"], [role="menuitem"]'))
          .find((el) => /supprimer|delete/i.test(el.textContent || ""))
      , 2000);
      if (!deleteOption) { await fail(key, title, "option Supprimer introuvable"); continue; }
      deleteOption.click();

      const confirmBtn = await waitFor(() =>
        Array.from(document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button, mat-dialog-container button'))
          .find((el) => /^(supprimer|delete|confirmer)$/i.test((el.textContent || "").trim()))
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
  console.log(`Terminé. Total supprimé : ${deletedCount}`);
  if (kept.size) console.log(`Épinglées conservées : ${kept.size}`);
  if (failed.length) console.warn("Non supprimées après plusieurs essais :", failed);
})();
