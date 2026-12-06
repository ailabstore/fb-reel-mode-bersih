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

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
const optionsList = document.getElementById("optionsList");
const statusMsg = document.getElementById("statusMsg");
const hiddenCountEl = document.getElementById("hiddenCount");
const resetBtn = document.getElementById("resetBtn");

let statusTimer = null;

function showSavedStatus() {
  statusMsg.classList.add("show");
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusMsg.classList.remove("show");
  }, 1200);
}

function updateMasterState(enabled) {
  optionsList.classList.toggle("disabled", !enabled);
}

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    SETTING_KEYS.forEach((key) => {
      const el = document.getElementById(key);
      if (el) {
        el.checked = Boolean(items[key]);
      }
    });
    updateMasterState(Boolean(items.enabled));
  });
}

function attachListeners() {
  SETTING_KEYS.forEach((key) => {
    const el = document.getElementById(key);
    if (!el) return;

    el.addEventListener("change", () => {
      const value = el.checked;
      chrome.storage.sync.set({ [key]: value }, () => {
        if (key === "enabled") {
          updateMasterState(value);
        }
        showSavedStatus();
      });
    });
  });

  resetBtn.addEventListener("click", () => {
    chrome.storage.sync.set(DEFAULT_SETTINGS, () => {
      loadSettings();
      showSavedStatus();
    });
  });
}

function fetchTabStats() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab?.id) return;

    chrome.tabs.sendMessage(activeTab.id, { type: "GET_STATS" }, (response) => {
      if (chrome.runtime.lastError || !response) {
        hiddenCountEl.textContent = "0";
        return;
      }
      hiddenCountEl.textContent = String(response.hiddenCount ?? 0);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  attachListeners();
  fetchTabStats();
});
