/**
 * Delete all Gemini chats / Suppression en masse des conversations Gemini
 * Auteur : Alexandre Janacek - Technicien informatique / Développeur
 * https://github.com/aleex-le-dev/delete-all-gemini-chats
 *
 * À coller dans la console du navigateur (F12 > Console) sur gemini.google.com.
 * Paste into the browser console (F12 > Console) on gemini.google.com.
 * Les conversations épinglées sont conservées. / Pinned chats are kept.
 * ATTENTION : la suppression est définitive. / WARNING: deletion is permanent.
 */
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const maxDeletes = Infinity;

  let deletedCount = 0;
  const processedKeys = new Set();

  const getConversationElements = () => {
    const specific = Array.from(
      document.querySelectorAll('[data-test-id="conversation"], [data-testid*="conversation"], a[href*="/app/"]')
    );
    if (specific.length > 0) return specific;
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

  const getItemKey = (el) => {
    const href = el.getAttribute("href") || el.querySelector("a")?.getAttribute("href") || "";
    const firstLine = (el.innerText || "").split("\n")[0]?.trim().toLowerCase() || "";
    return `${href}::${firstLine}`;
  };

  const isPinned = (el) => {
    const text = (el.innerText || "").toLowerCase();
    const aria = (el.getAttribute("aria-label") || "").toLowerCase();
    const hasPinIcon = el.querySelector('[data-testid*="pin"], [aria-label*="épingl" i], [aria-label*="pin" i]');
    return Boolean(hasPinIcon) || aria.includes("épingl") || aria.includes("pinned") || text.includes("épinglée");
  };

  let idlePasses = 0;

  while (deletedCount < maxDeletes && idlePasses < 3) {
    const items = getConversationElements();
    let deletedInThisPass = 0;

    for (const item of items) {
      if (deletedCount >= maxDeletes) break;
      if (!item.isConnected) continue;

      const key = getItemKey(item);
      if (processedKeys.has(key)) continue;

      if (isPinned(item)) {
        processedKeys.add(key);
        console.log("Épinglée conservée :", (item.innerText || "").split("\n")[0]?.trim());
        continue;
      }

      item.scrollIntoView({ block: "nearest" });
      item.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      await sleep(200);

      const menuBtn = item.querySelector(
        'button[aria-haspopup="menu"], button[aria-label*="options" i], button[aria-label*="plus" i], button[aria-label*="menu" i]'
      );
      if (!menuBtn) continue;

      menuBtn.click();
      await sleep(300);

      const deleteOption = Array.from(document.querySelectorAll('[role="menuitem"], button')).find((el) =>
        /supprimer|delete/i.test(el.textContent || "")
      );

      if (!deleteOption) {
        document.body.click();
        await sleep(150);
        continue;
      }

      deleteOption.click();
      await sleep(300);

      const confirmBtn = Array.from(document.querySelectorAll('[role="dialog"] button, button')).find((el) =>
        /^(supprimer|delete|confirmer)$/i.test((el.textContent || "").trim())
      );

      if (confirmBtn) {
        confirmBtn.click();
        await sleep(450);
      }

      processedKeys.add(key);
      deletedCount++;
      deletedInThisPass++;
      console.log(`Supprimée (${deletedCount}) :`, (item.innerText || "").split("\n")[0]?.trim());
      await sleep(400);
    }

    const currentItems = getConversationElements();
    const scrollBox = getScrollContainer(currentItems[0]);
    const prevScrollTop = scrollBox ? scrollBox.scrollTop : 0;

    if (scrollBox) {
      scrollBox.scrollTop += Math.max(300, scrollBox.clientHeight * 0.8);
      await sleep(700);
    }

    const newScrollTop = scrollBox ? scrollBox.scrollTop : 0;
    if (deletedInThisPass === 0 && newScrollTop === prevScrollTop) {
      idlePasses++;
      await sleep(500);
    } else {
      idlePasses = 0;
    }
  }

  console.log(`Terminé. Total supprimé : ${deletedCount}`);
})();
