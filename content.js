// Facebook Mode Bersih - Content Script

const DEFAULT_SETTINGS = {
  enabled: true,
  hideSponsored: true,
  hideReels: false,
  cleanVideoOnly: true,
  hideStories: true,
  hideSuggestions: true,
  hideRightSidebar: true,
  hideLeftSidebar: false,
  centerFeed: true
};

let currentSettings = { ...DEFAULT_SETTINGS };
let hiddenCount = 0;

// Pola teks untuk mendeteksi postingan bersponsor & saran (ID & EN)
const SPONSORED_PATTERNS = [
  /^sponsored$/i,
  /^bersponsor$/i,
  /^paid partnership$/i,
  /^kemitraan berbayar$/i
];

const SUGGESTION_PATTERNS = [
  /suggested for you/i,
  /disarankan untuk anda/i,
  /people you may know/i,
  /orang yang mungkin anda kenal/i,
  /reels and short videos/i,
  /reels dan video singkat/i,
  /groups you might like/i,
  /grup yang mungkin anda sukai/i,
  /follow$/i
];

const VOLUME_SELECTOR = [
  '[role="button"][aria-label*="mute" i]',
  '[role="button"][aria-label*="volume" i]',
  '[role="button"][aria-label*="bisukan" i]',
  '[role="button"][aria-label*="suara" i]',
  '[role="button"][aria-label*="bunyikan" i]',
  'button[aria-label*="mute" i]',
  'button[aria-label*="volume" i]',
  'button[aria-label*="bisukan" i]',
  'button[aria-label*="suara" i]',
  'button[aria-label*="bunyikan" i]',
  '[role="slider"][aria-label*="volume" i]',
  '[role="slider"][aria-label*="suara" i]',
  'input[type="range"]'
].join(", ");

function applyRootClasses() {
  const root = document.documentElement;
  if (!root) return;

  root.classList.toggle("fb-clean-enabled", Boolean(currentSettings.enabled));
  root.classList.toggle("fb-clean-stories", Boolean(currentSettings.hideStories));
  root.classList.toggle("fb-clean-reels", Boolean(currentSettings.hideReels));
  root.classList.toggle("fb-clean-right-sidebar", Boolean(currentSettings.hideRightSidebar));
  root.classList.toggle("fb-clean-left-sidebar", Boolean(currentSettings.hideLeftSidebar));
  root.classList.toggle("fb-clean-center-feed", Boolean(currentSettings.centerFeed));
}

function getVisibleText(el) {
  if (!el) return "";
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return "";
  }
  return (el.textContent || "").trim();
}

function findFeedUnitContainer(el) {
  let node = el;
  while (node && node !== document.body) {
    if (
      node.getAttribute("data-pagelet")?.startsWith("FeedUnit") ||
      node.getAttribute("role") === "article"
    ) {
      return node;
    }
    if (node.parentElement && node.parentElement.getAttribute("role") === "feed") {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function isSponsoredUnit(unit) {
  const ariaNodes = unit.querySelectorAll("a[aria-label], span[aria-label]");
  for (const node of ariaNodes) {
    const label = (node.getAttribute("aria-label") || "").trim();
    if (SPONSORED_PATTERNS.some((rx) => rx.test(label))) {
      return true;
    }
  }

  const adLinks = unit.querySelectorAll('a[href*="/ads/"], a[href*="ad_id="]');
  if (adLinks.length > 0) {
    return true;
  }

  const spans = unit.querySelectorAll("span, a");
  for (const span of spans) {
    if (span.children.length > 3) continue;
    const text = getVisibleText(span);
    if (text.length > 0 && text.length <= 25) {
      if (SPONSORED_PATTERNS.some((rx) => rx.test(text))) {
        return true;
      }
    }
  }

  return false;
}

function isSuggestionUnit(unit) {
  const headings = unit.querySelectorAll("span, h2, h3, h4");
  for (const el of headings) {
    if (el.children.length > 2) continue;
    const text = (el.textContent || "").trim();
    if (text.length > 0 && text.length <= 60) {
      if (SUGGESTION_PATTERNS.some((rx) => rx.test(text))) {
        return true;
      }
    }
  }
  return false;
}

function isReelsUnit(unit) {
  const hasReelLink = unit.querySelector('a[href*="/reel/"]');
  if (!hasReelLink) return false;

  const text = (unit.textContent || "").slice(0, 200);
  return /reels/i.test(text);
}

function hasVisibleUiContent(el) {
  if (!el) return false;
  if ((el.textContent || "").trim().length > 0) return true;
  return Boolean(
    el.querySelector(
      'svg, img, a, button, input, textarea, [role="button"], [role="textbox"], [contenteditable="true"]'
    )
  );
}

function isOrContainsVolumeControl(el) {
  if (!el) return false;
  if (el.matches?.(VOLUME_SELECTOR) || el.closest?.(VOLUME_SELECTOR)) {
    return true;
  }
  return Boolean(el.querySelector?.(VOLUME_SELECTOR));
}

function hideOverlayElement(el) {
  if (!el || el.classList.contains("fb-clean-video-overlay-hidden")) return;
  if (el.tagName === "VIDEO" || el.querySelector("video")) return;
  if (isOrContainsVolumeControl(el)) return;
  el.classList.add("fb-clean-video-overlay-hidden");
  el.dataset.fbCleanVideoOverlayHidden = "true";
  hiddenCount += 1;
}

function cleanOverlayBranch(el, video) {
  if (!el || el.classList.contains("fb-clean-video-overlay-hidden")) return;
  if (el === video || el.contains(video)) return;
  if (el.getAttribute("role") === "banner") return;

  // Pertahankan kontrol volume/mute/slider
  if (el.matches?.(VOLUME_SELECTOR) || el.closest?.(VOLUME_SELECTOR)) {
    return;
  }

  // Jika container ini membungkus kontrol volume bersama elemen lain,
  // telusuri anaknya satu per satu agar hanya elemen non-volume yang disembunyikan
  if (el.querySelector?.(VOLUME_SELECTOR)) {
    for (const child of Array.from(el.children)) {
      cleanOverlayBranch(child, video);
    }
    return;
  }

  if (hasVisibleUiContent(el)) {
    hideOverlayElement(el);
  }
}

function cleanVideoOnlyMode() {
  if (!currentSettings.enabled || !currentSettings.cleanVideoOnly) {
    document.querySelectorAll(".fb-clean-video-overlay-hidden").forEach((el) => {
      el.classList.remove("fb-clean-video-overlay-hidden");
      delete el.dataset.fbCleanVideoOverlayHidden;
    });
    return;
  }

  const isVideoPage =
    location.pathname.includes("/reel") ||
    location.pathname.includes("/watch") ||
    location.pathname.includes("/videos");

  const videos = document.querySelectorAll("video");

  videos.forEach((video) => {
    const playerRoot =
      video.closest('[role="dialog"]') ||
      video.closest('[aria-label*="Reel" i]') ||
      video.closest('[data-pagelet*="Reel" i]') ||
      (isVideoPage ? video.closest('[role="main"]') : null);

    if (!playerRoot) return;

    // Telusuri dari elemen <video> ke atas hingga playerRoot,
    // sembunyikan overlay selain kontrol volume
    let current = video;
    while (current && current !== playerRoot) {
      const parent = current.parentElement;
      if (!parent) break;

      for (const sibling of Array.from(parent.children)) {
        if (sibling === current) continue;
        cleanOverlayBranch(sibling, video);
      }

      current = parent;
    }

    // Pastikan panel komentar & bilah aksi di dalam playerRoot ikut bersih
    const extraSelectors = [
      "form",
      '[contenteditable="true"]',
      '[role="textbox"]',
      '[role="complementary"]',
      '[aria-label="Like"]',
      '[aria-label="Suka"]',
      '[aria-label="Comment"]',
      '[aria-label="Komentar"]',
      '[aria-label="Share"]',
      '[aria-label="Bagikan"]'
    ];
    playerRoot.querySelectorAll(extraSelectors.join(", ")).forEach((el) => {
      hideOverlayElement(el);
    });
  });
}

function scanAndClean() {
  if (!currentSettings.enabled) {
    document.querySelectorAll(".fb-clean-hidden").forEach((el) => {
      el.classList.remove("fb-clean-hidden");
    });
    document.querySelectorAll(".fb-clean-video-overlay-hidden").forEach((el) => {
      el.classList.remove("fb-clean-video-overlay-hidden");
    });
    return;
  }

  const candidates = document.querySelectorAll(
    '[role="feed"] > div, [data-pagelet^="FeedUnit"], [role="article"]'
  );

  candidates.forEach((el) => {
    const unit = findFeedUnitContainer(el) || el;
    if (!unit || unit.dataset.fbCleanChecked === "true") return;

    let shouldHide = false;

    if (currentSettings.hideSponsored && isSponsoredUnit(unit)) {
      shouldHide = true;
    } else if (currentSettings.hideSuggestions && isSuggestionUnit(unit)) {
      shouldHide = true;
    } else if (currentSettings.hideReels && isReelsUnit(unit)) {
      shouldHide = true;
    }

    if (shouldHide) {
      unit.classList.add("fb-clean-hidden");
      unit.dataset.fbCleanHidden = "true";
      hiddenCount += 1;
    }

    unit.dataset.fbCleanChecked = "true";
  });

  cleanVideoOnlyMode();
}

function resetAndRescan() {
  document.querySelectorAll("[data-fb-clean-checked]").forEach((el) => {
    delete el.dataset.fbCleanChecked;
    if (el.dataset.fbCleanHidden === "true") {
      el.classList.remove("fb-clean-hidden");
      delete el.dataset.fbCleanHidden;
    }
  });
  document.querySelectorAll("[data-fb-clean-video-overlay-hidden]").forEach((el) => {
    el.classList.remove("fb-clean-video-overlay-hidden");
    delete el.dataset.fbCleanVideoOverlayHidden;
  });
  hiddenCount = 0;
  scanAndClean();
}

// Inisialisasi pengaturan dari chrome.storage
chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
  currentSettings = { ...DEFAULT_SETTINGS, ...items };
  applyRootClasses();
  if (document.body) {
    scanAndClean();
  }
});

// Dengarkan perubahan pengaturan dari popup
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    currentSettings[key] = newValue;
  }
  applyRootClasses();
  resetAndRescan();
});

// Balas permintaan statistik dari popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "GET_STATS") {
    sendResponse({ hiddenCount });
  }
});

// Pantau perubahan DOM Facebook (SPA / infinite scroll)
let scanTimer = null;
const observer = new MutationObserver(() => {
  if (scanTimer) return;
  scanTimer = setTimeout(() => {
    scanTimer = null;
    applyRootClasses();
    scanAndClean();
  }, 200);
});

if (document.documentElement) {
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
}

document.addEventListener("DOMContentLoaded", () => {
  applyRootClasses();
  scanAndClean();
});
