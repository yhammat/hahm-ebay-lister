import { fillMarketplace } from "./fill.js";

const FORM = "https://www.facebook.com/marketplace/create/item";
const ALLOWED_ORIGINS = new Set(
  chrome.runtime.getManifest().externally_connectable.matches.map(
    (pattern) => new URL(pattern).origin,
  ),
);

chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (!ALLOWED_ORIGINS.has(sender.origin) || sender.frameId > 0 ||
      message?.type !== "fill-marketplace-listing") return;

  const draft = message.draft;
  if (!validDraft(draft)) {
    respond({ ok: false });
    return;
  }

  openListing(draft).then(
    () => respond({ ok: true }),
    () => respond({ ok: false }),
  );
  return true;
});

function validDraft(draft) {
  return draft &&
    typeof draft.title === "string" && draft.title.trim().length > 0 &&
    draft.title.length <= 200 &&
    typeof draft.description === "string" && draft.description.trim().length > 0 &&
    draft.description.length <= 10000 &&
    typeof draft.price === "string" && /^\d{1,9}\.\d{2}$/.test(draft.price) &&
    Number(draft.price) > 0;
}

const draftKey = (tabId) => `marketplace:${tabId}`;

async function openListing(draft) {
  const { id: tabId } = await chrome.tabs.create({ url: "about:blank" });
  const key = draftKey(tabId);
  try {
    await chrome.action.setBadgeText({ tabId, text: "…" });
    await chrome.action.setTitle({ tabId, title: "Waiting for the Marketplace form" });
    await chrome.storage.session.set({ [key]: draft });
    await chrome.tabs.update(tabId, { url: FORM });
  } catch (error) {
    await chrome.storage.session.remove(key);
    await chrome.tabs.remove(tabId).catch(() => {});
    throw error;
  }
}

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "complete") void fillTab(tabId).catch(console.error);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove(draftKey(tabId));
});

const filling = new Set();

async function fillTab(tabId) {
  if (filling.has(tabId)) return;
  filling.add(tabId);
  const key = draftKey(tabId);
  try {
    const { [key]: draft } = await chrome.storage.session.get(key);
    if (!draft) return;

    const tab = await chrome.tabs.get(tabId);
    // The initial blank page can finish before the Facebook navigation begins.
    if (tab.pendingUrl || !tab.url || tab.url === "about:blank") return;

    await chrome.storage.session.remove(key);
    let result = { filled: [], remaining: ["Title", "Price", "Description"] };
    if (tab.url.split(/[?#]/)[0].replace(/\/$/, "") === FORM) {
      try {
        const [execution] = await chrome.scripting.executeScript({
          target: { tabId },
          func: fillMarketplace,
          args: [draft],
        });
        if (execution?.result) result = execution.result;
      } catch {
        // Navigation or permissions can prevent the script from running.
      }
    }

    const complete = result.remaining.length === 0;
    await chrome.action.setBadgeText({ tabId, text: complete ? "OK" : "!" });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: complete ? "#216844" : "#9a4e00" });
    await chrome.action.setTitle({
      tabId,
      title: complete
        ? "Title, price, and description filled. Review the listing before publishing."
        : `Review these fields: ${result.remaining.join(", ")}. Make sure you are signed in to Facebook.`,
    });
  } finally {
    filling.delete(tabId);
  }
}
