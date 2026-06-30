// Initialize storage on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["categories", "savedPages"], (result) => {
    if (!result.categories) {
      chrome.storage.local.set({
        categories: [{ id: "default", name: "Default", parentId: null }]
      });
    }
    if (!result.savedPages) {
      chrome.storage.local.set({ savedPages: [] });
    }
  });
});

// Listen for keyboard commands
chrome.commands.onCommand.addListener((command) => {
  if (command === "save-page") {
    triggerSavePage();
  }
});

// Listen for messages from popup or content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "triggerSaveFromPopup") {
    triggerSavePage();
    sendResponse({ status: "initiated" });
  } else if (request.action === "savePageData") {
    savePageToStorage(request.pageData, sender.tab?.id);
    sendResponse({ success: true });
  }
  return true;
});

// Main function to trigger the page save workflow
async function triggerSavePage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url) {
      console.warn("No active tab found or cannot access the tab.");
      return;
    }

    // Do not attempt to inject on internal chrome:// pages
    if (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://") || tab.url.startsWith("edge://")) {
      console.warn("Cannot save internal browser pages.");
      return;
    }

    // Get categories first
    chrome.storage.local.get(["categories", "savedPages"], async (result) => {
      const categories = result.categories || [{ id: "default", name: "Default", parentId: null }];
      const savedPages = result.savedPages || [];
      const existingPage = savedPages.find(p => p.url === tab.url) || null;

      // Ensure content script is injected
      await ensureContentScriptInjected(tab.id);

      if (existingPage) {
        // Page already saved — silently update scroll position only
        chrome.tabs.sendMessage(tab.id, { action: "getScrollPosition" }, (response) => {
          if (chrome.runtime.lastError || !response) return;
          const index = savedPages.findIndex(p => p.url === tab.url);
          if (index === -1) return;
          savedPages[index] = { ...savedPages[index], scrollX: response.scrollX, scrollY: response.scrollY };
          chrome.storage.local.set({ savedPages }, () => {
            chrome.tabs.sendMessage(tab.id, { action: "showToast", text: "Page updated", type: "success" });
            chrome.runtime.sendMessage({ action: "pagesUpdated" }).catch(() => {});
          });
        });
        return;
      }

      // New page — show save modal
      chrome.tabs.sendMessage(
        tab.id,
        {
          action: "showSaveModal",
          categories: categories,
          currentUrl: tab.url,
          currentTitle: tab.title,
          favIconUrl: tab.favIconUrl || ""
        },
        (response) => {
          if (chrome.runtime.lastError) {
            console.error("Error messaging content script:", chrome.runtime.lastError);
          }
        }
      );
    });
  } catch (error) {
    console.error("Error in triggerSavePage:", error);
  }
}

// Check if content script is loaded; if not, inject it
async function ensureContentScriptInjected(tabId) {
  try {
    const [results] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => window.hasReadingListContentScriptLoaded === true
    });

    if (results && results.result) {
      return; // Already injected
    }

    // Inject CSS
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ["content.css"]
    });

    // Inject JS
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"]
    });

    // Mark as injected
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => { window.hasReadingListContentScriptLoaded = true; }
    });
  } catch (error) {
    console.error("Failed to inject content script dynamically:", error);
  }
}

// Save webpage data to local storage
function savePageToStorage(pageData, tabId) {
  chrome.storage.local.get(["savedPages"], (result) => {
    const savedPages = result.savedPages || [];
    
    // Check if URL is already saved
    const existingIndex = savedPages.findIndex(p => p.url === pageData.url);
    const isUpdate = existingIndex !== -1;

    let updatedPages;
    const pageEntry = {
      ...pageData,
      id: isUpdate ? savedPages[existingIndex].id : Date.now().toString(),
      savedAt: new Date().toISOString()
    };

    if (isUpdate) {
      updatedPages = [...savedPages];
      updatedPages[existingIndex] = pageEntry;
    } else {
      updatedPages = [...savedPages, pageEntry];
    }

    chrome.storage.local.set({ savedPages: updatedPages }, () => {
      if (chrome.runtime.lastError) {
        console.error("Error saving page:", chrome.runtime.lastError);
        if (tabId) {
          chrome.tabs.sendMessage(tabId, {
            action: "showToast",
            text: "Failed to save page",
            type: "error"
          });
        }
      } else {
        const msg = isUpdate ? "Page details updated!" : "Page saved";
        if (tabId) {
          chrome.tabs.sendMessage(tabId, {
            action: "showToast",
            text: msg,
            type: "success"
          });
        }
        // Notify popup to refresh if open
        chrome.runtime.sendMessage({ action: "pagesUpdated" }).catch(() => {
          // Ignore if popup is not open
        });
      }
    });
  });
}
