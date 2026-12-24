/**
 * Delete all Gemini & Google AI Mode chats
 * Suppression en masse des conversations Gemini et Google (Mode IA)
 * Auteur : Alexandre Janacek - Technicien informatique / Développeur
 * https://github.com/aleex-le-dev/delete-all-gemini-chats
 *
 * Un seul script pour les deux sites : il détecte tout seul où il est lancé.
 * One script for both sites: it detects where it is running.
 *   - gemini.google.com       -> conversations Gemini
 *   - google.com, google.fr…  -> historique du Mode IA (panneau de l'historique OUVERT / history panel OPEN)
 *
 * À coller dans la console du navigateur (F12 > Console). / Paste into the browser console (F12 > Console).
 * Pour arrêter : rechargez la page (F5). / To stop: reload the page (F5).
 *
 * Les conversations épinglées sont conservées (option keepPinned) : icône dans la liste, puis menu « ⋮ ».
 * Si le menu ne permet pas de savoir, on NE supprime PAS. / Pinned chats are kept; when in doubt, the chat is kept.
 * ATTENTION : la suppression est définitive. / WARNING: deletion is permanent.
 */
(async () => {
  // ===== RÉGLAGES (communs aux deux sites) / SETTINGS (both sites) =====
  const dryRun = false;        // true = n'efface rien, affiche seulement / true = delete nothing, just log
  const maxDeletes = Infinity; // ex. 5 pour un premier test / e.g. 5 for a first test
  const keepPinned = true;     // false = supprime aussi les épinglées / false = also delete pinned chats
  const keepTitles = [];       // titres à conserver, même partiels / titles to keep, e.g. ["Proxmox", "Robocopy"]
  const MAX_ATTEMPTS = 3;      // tentatives par conversation avant abandon

  // ===== OUTILS COMMUNS =====
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
  const isKeptTitle = (title) =>
    keepTitles.some((t) => norm(t) && norm(title).toLowerCase().includes(norm(t).toLowerCase()));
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

  // ===== GEMINI (gemini.google.com) =====
  const deleteGemini = async () => {
    const PIN_ICON_NAMES = ["push_pin", "keep"];               // "keep" = nom Material Symbols de l'épingle
    const UNPIN_RE = /(désépingler|desepingler|unpin|retirer l['’]épingle)/i;
    const PIN_RE = /(épingler|epingler|\bpin\b)/i;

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

    // Nombre de conversations dans un bloc (un lien imbriqué dans sa ligne ne compte pas deux fois)
    const countConversations = (el) => {
      const sel = '[data-test-id="conversation"], a[href*="/app/"]';
      return Array.from(el.querySelectorAll(sel)).filter((c) => !c.parentElement.closest(sel)).length;
    };

    // Conteneur de la ligne : on remonte tant que le parent ne contient qu'UNE conversation
    // (l'icône d'épingle et le bouton ⋮ sont souvent à côté du lien, pas dedans)
    const getRowZone = (el) => {
      let zone = el.closest('[data-test-id="conversation"]') || el;
      for (let i = 0; i < 3 && zone.parentElement; i++) {
        const p = zone.parentElement;
        if (countConversations(p) > 1) break;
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
        if (countConversations(parent) > 1) break; // le parent contient plusieurs conversations : on arrête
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

        if (isKeptTitle(title)) {
          kept.add(key);
          console.log("Conservée (keepTitles) :", title);
          continue;
        }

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
    if (kept.size) console.log(`Conservées (épinglées, keepTitles ou incertaines) : ${kept.size}`);
    if (failed.length) console.warn("Non supprimées après plusieurs essais :", failed);
  };

  // ===== GOOGLE MODE IA (google.com, google.fr…) =====
  const deleteGoogleAI = async () => {
    const ROW_SEL = "button[data-thread-id]";
    const CLICKABLE_SEL = '[role="menuitem"], [role="option"], button, [role="button"], a, li, [jsaction], [tabindex]';
    // Texte exact : « Supprimer tout l'historique » ne doit jamais correspondre
    const DELETE_RE = /^(supprimer|delete)( (la |cette |this )?(conversation|discussion|fil|thread|chat))?$/i;
    const CONFIRM_RE = /^(supprimer|delete|confirmer|confirm|oui|yes|ok)( (la |cette |this )?(conversation|discussion|fil|thread|chat))?$/i;
    const UNPIN_RE = /(désépingl|desepingl|\bunpin|(ne plus|retirer|enlever|supprimer|remove).*(épingl|\bpin))/i;
    const PIN_RE = /(épingl|epingl|\bpin\b)/i;

    const labels = (el) => [norm(el.innerText), norm(el.getAttribute("aria-label"))];
    const matches = (el, re) => labels(el).some((l) => re.test(l));

    const isVisible = (el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const st = getComputedStyle(el);
      return st.visibility !== "hidden" && st.display !== "none" && st.opacity !== "0";
    };

    const getRows = () => Array.from(document.querySelectorAll(ROW_SEL));
    const getId = (row) => row.getAttribute("data-thread-id");
    const findRow = (id) => document.querySelector(`button[data-thread-id="${CSS.escape(id)}"]`);
    const getTitle = (row) =>
      norm(row.querySelector(".Se0jFd")?.textContent) ||
      norm(row.getAttribute("aria-label")).replace(/, \d+ \S+ \d+$/, "");

    // Bouton « ⋮ » : son conteneur porte l'identifiant exact de la conversation
    const findMenuButton = (row) => {
      const box = document.getElementById(`actions-button-${getId(row)}`);
      return box?.querySelector('button, [role="button"]') ||
        row.closest('[role="listitem"]')?.querySelector('button[aria-label*="options" i]') || null;
    };

    // Vérification 1 : emplacement d'icône à côté du titre (vide pour une conversation normale)
    const hasPinIcon = (row) => {
      const item = row.closest('[role="listitem"]');
      if (!item) return false;
      if (item.querySelector(".Mx0qM")?.childElementCount) return true;
      if (row.querySelector("svg, img")) return true;
      return Array.from(item.querySelectorAll("[aria-label], [title]")).some((el) =>
        el !== row && !el.closest('[id^="actions-button-"]') &&
        /(épinglée?s?|\bpinned\b)/i.test(`${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`));
    };

    // Éléments cliquables visibles, hors titres de conversations et infobulles
    const getClickables = () =>
      Array.from(document.querySelectorAll(CLICKABLE_SEL)).filter((el) =>
        !el.closest(ROW_SEL) && !el.closest('[id^="actions-button-"] > div > button') &&
        !el.closest('[aria-hidden="true"]') && isVisible(el));

    // Ne retient que ce qui est apparu depuis l'instantané, et l'élément le plus précis
    const findNew = (re, before) => {
      const found = getClickables().filter((el) => !before.has(el) && matches(el, re));
      return found.find((el) => !found.some((o) => o !== el && el.contains(o))) || null;
    };

    const click = (el) => {
      const r = el.getBoundingClientRect();
      const o = {
        bubbles: true, cancelable: true, composed: true, view: window, button: 0,
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
      };
      el.dispatchEvent(new PointerEvent("pointerdown", { ...o, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
      el.dispatchEvent(new MouseEvent("mousedown", o));
      el.dispatchEvent(new PointerEvent("pointerup", { ...o, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
      el.dispatchEvent(new MouseEvent("mouseup", o));
      el.click();
    };

    // Échap ferme le menu ; envoyé uniquement si quelque chose est encore ouvert
    const closeMenu = async (before) => {
      if (!getClickables().some((el) => !before.has(el))) return;
      const target = document.activeElement || document.body;
      for (const type of ["keydown", "keyup"]) {
        target.dispatchEvent(new KeyboardEvent(type, { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true }));
      }
      await sleep(250);
      if (getClickables().some((el) => !before.has(el))) {
        click(document.body);
        await sleep(250);
      }
    };

    // Zone défilante de l'historique, même quand il reste trop peu de lignes pour défiler
    const getScrollContainer = (el) => {
      let curr = el?.parentElement;
      while (curr && curr !== document.body) {
        if (/auto|scroll/.test(getComputedStyle(curr).overflowY)) return curr;
        curr = curr.parentElement;
      }
      return document.scrollingElement;
    };
    let listBox = null; // mémorisée : la liste peut être vide entre deux chargements

    const isTodo = (id) => !done.has(id) && (attempts.get(id) || 0) < MAX_ATTEMPTS;
    const hasTodo = () => getRows().map(getId).some(isTodo);

    // Google charge l'historique par morceaux : on remonte puis redescend pour demander la suite
    const loadMore = async () => {
      const rows = getRows();
      if (!listBox?.isConnected) listBox = getScrollContainer(rows[rows.length - 1]);
      if (listBox) {
        listBox.scrollTop = Math.max(0, listBox.scrollTop - 400);
        await sleep(200);
        listBox.scrollTop = listBox.scrollHeight;
        listBox.dispatchEvent(new Event("scroll", { bubbles: true }));
      }
      rows[rows.length - 1]?.scrollIntoView({ block: "end" });
      return waitFor(hasTodo, 5000, 200);
    };

    if (!getRows().length) {
      console.error("Aucune conversation trouvée : ouvrez le panneau de l'historique du Mode IA puis relancez. / No chats found: open the history panel first.");
      return;
    }

    const done = new Set();     // conservées ou déjà listées en mode test
    const attempts = new Map(); // id -> nb d'échecs
    const titles = new Map();
    let count = 0;
    let keptCount = 0;
    let unknownCount = 0;
    let idlePasses = 0;
    let panelClosed = false;
    let retried = false;

    const keep = (id, title, reason) => {
      done.add(id);
      keptCount++;
      console.log(`Conservée (${reason}) :`, title);
    };
    const fail = async (id, title, reason, before) => {
      const n = (attempts.get(id) || 0) + 1;
      attempts.set(id, n);
      console.warn(`Échec (${n}/${MAX_ATTEMPTS}) – ${reason} :`, title);
      if (before) await closeMenu(before);
    };

    while (count < maxDeletes && idlePasses < 3 && !panelClosed) {
      let progressed = false;

      for (const id of getRows().map(getId)) {
        if (count >= maxDeletes) break;
        if (done.has(id) || (attempts.get(id) || 0) >= MAX_ATTEMPTS) continue;
        const row = findRow(id); // relu à chaque fois : Google peut redessiner la liste
        if (!row) continue;

        const title = getTitle(row);
        titles.set(id, title);
        if (isKeptTitle(title)) {
          keep(id, title, "keepTitles");
          continue;
        }

        if (keepPinned && hasPinIcon(row)) {
          keep(id, title, "épinglée, icône");
          continue;
        }

        row.scrollIntoView({ block: "nearest" });
        for (const type of ["mouseover", "mouseenter"]) row.dispatchEvent(new MouseEvent(type, { bubbles: true }));
        await sleep(150);

        const menuBtn = findMenuButton(row);
        if (!menuBtn) { await fail(id, title, "bouton ⋮ introuvable"); continue; }

        const beforeMenu = new Set(getClickables());
        click(menuBtn);
        const deleteOption = await waitFor(() => findNew(DELETE_RE, beforeMenu), 2500);
        if (!deleteOption) { await fail(id, title, "option Supprimer introuvable", beforeMenu); continue; }

        // Vérification 2 : le menu indique si la conversation est épinglée
        if (keepPinned) {
          await sleep(150); // laisse le menu s'afficher en entier
          const pinned = findNew(UNPIN_RE, beforeMenu);
          if (pinned || !findNew(PIN_RE, beforeMenu)) {
            if (!pinned) {
              unknownCount++;
              if (unknownCount === 1) {
                const entries = getClickables().filter((el) => !beforeMenu.has(el)).map((el) => labels(el).find(Boolean)).filter(Boolean);
                console.warn("Ni « Épingler » ni « Désépingler » dans le menu. Options trouvées :", [...new Set(entries)].join(" | "));
              }
            }
            keep(id, title, pinned ? "épinglée, menu" : "état épinglé inconnu");
            await closeMenu(beforeMenu);
            continue;
          }
        }

        if (dryRun) {
          done.add(id);
          count++;
          progressed = true;
          console.log(`[TEST] Serait supprimée (${count}) :`, title);
          await closeMenu(beforeMenu);
          continue;
        }

        const beforeConfirm = new Set(getClickables());
        const rowsBefore = getRows().length;
        click(deleteOption);

        // Selon l'interface : fenêtre de confirmation, ou suppression immédiate
        const next = await waitFor(() => (!findRow(id) ? "gone" : findNew(CONFIRM_RE, beforeConfirm)), 4000);
        if (next && next !== "gone") click(next);
        const gone = next && (next === "gone" || await waitFor(() => !findRow(id), 6000, 150));
        if (!gone) { await fail(id, title, "toujours présente", beforeMenu); continue; }

        // Tout a disparu d'un coup : le panneau s'est fermé, on ne peut plus rien vérifier
        if (rowsBefore > 1 && !(await waitFor(() => getRows().length, 5000))) {
          console.warn("L'historique s'est fermé : ROUVREZ-LE, le script reprendra tout seul (attente 2 min).");
          if (!(await waitFor(() => getRows().length, 120000, 500))) {
            panelClosed = true;
            console.warn("Historique toujours fermé, arrêt. Dernière conversation traitée (à vérifier) :", title);
            break;
          }
          await sleep(1000);
          if (findRow(id)) continue; // elle n'était pas supprimée, on y reviendra
        }

        count++;
        progressed = true;
        console.log(`Supprimée (${count}) :`, title);
        await sleep(400);
      }

      if (count >= maxDeletes) break;
      if (await loadMore()) { idlePasses = 0; continue; }
      idlePasses = progressed ? 0 : idlePasses + 1;

      // Avant d'abandonner : pause, puis une seconde chance pour les échecs (ralentissement de Google)
      if (idlePasses >= 3 && !retried && [...attempts].some(([id, n]) => n >= MAX_ATTEMPTS && findRow(id))) {
        retried = true;
        idlePasses = 0;
        console.log("Pause de 15 s puis nouvel essai des conversations en échec...");
        await sleep(15000);
        attempts.clear();
      }
    }

    const reason = panelClosed ? "historique fermé" : count >= maxDeletes ? `limite maxDeletes (${maxDeletes}) atteinte` : "plus rien à traiter dans la liste";
    const announced = getRows()[0]?.closest("[aria-setsize]")?.getAttribute("aria-setsize") || "?";
    console.log(`Raison de l'arrêt : ${reason}. Encore affichées : ${getRows().length}, annoncées par Google : ${announced}.`);
    console.log(`Terminé. Total ${dryRun ? "qui serait supprimé" : "supprimé"} : ${count}`);
    if (keptCount) console.log(`Conservées : ${keptCount}`);
    if (unknownCount) console.warn(`Dont ${unknownCount} conservées par sécurité (état épinglé inconnu).`);
    const failed = [...attempts].filter(([id, n]) => n >= MAX_ATTEMPTS && findRow(id)).map(([id]) => titles.get(id));
    if (failed.length) console.warn("Non supprimées après plusieurs essais :", failed);
    if (dryRun) console.log("Pour supprimer réellement : passez dryRun à false en haut du script.");
  };

  // ===== DÉTECTION DU SITE =====
  const host = location.hostname;
  const site =
    host === "gemini.google.com" ? { name: "Gemini", run: deleteGemini } :
    /^(www\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(host) ? { name: "Google Mode IA", run: deleteGoogleAI } :
    null;

  if (!site) {
    console.error(`Site non pris en charge (${host}). Lancez le script sur gemini.google.com ou sur le Mode IA de Google. / Unsupported site.`);
    return;
  }
  console.log(`Site détecté : ${site.name}. ${dryRun ? "MODE TEST : aucune conversation ne sera supprimée." : "SUPPRESSION RÉELLE en cours. F5 pour arrêter."}`);
  await site.run();
})();
