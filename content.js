window.hasReadingListContentScriptLoaded = true;

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "showSaveModal") {
    showSaveModal(request);
    sendResponse({ success: true });
  } else if (request.action === "showToast") {
    showToast(request.text, request.type);
    sendResponse({ success: true });
  } else if (request.action === "getScrollPosition") {
    sendResponse({ scrollX: Math.round(window.scrollX || 0), scrollY: Math.round(window.scrollY || 0) });
  }
  return true;
});

// Function to generate the hierarchical category options
function generateCategoryOptions(categories) {
  const map = {};
  const roots = [];

  categories.forEach(cat => {
    map[cat.id] = { ...cat, children: [] };
  });

  categories.forEach(cat => {
    if (cat.parentId && map[cat.parentId]) {
      map[cat.parentId].children.push(map[cat.id]);
    } else {
      roots.push(map[cat.id]);
    }
  });

  let optionsHTML = "";
  function traverse(node, depth) {
    const indent = "&nbsp;&nbsp;".repeat(depth) + (depth > 0 ? "└&nbsp;" : "");
    optionsHTML += `<option value="${node.id}">${indent}${node.name}</option>`;
    node.children.forEach(child => traverse(child, depth + 1));
  }

  roots.forEach(root => traverse(root, 0));
  return optionsHTML;
}

// Scrape page metadata
function scrapeMetadata() {
  const title = document.title || "";
  const url = window.location.href;
  
  // Extract meta description
  const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content') || 
                   document.querySelector('meta[property="og:description"]')?.getAttribute('content') || 
                   "";
                   
  // Extract favicon
  let faviconUrl = document.querySelector('link[rel~="icon"]')?.getAttribute('href') || "";
  if (faviconUrl) {
    if (!faviconUrl.startsWith("http")) {
      try {
        faviconUrl = new URL(faviconUrl, window.location.href).href;
      } catch (e) {
        faviconUrl = "";
      }
    }
  } else {
    faviconUrl = `${window.location.origin}/favicon.ico`;
  }

  // Capture current scroll positions (rounded to avoid float values on high-DPI displays)
  const scrollX = Math.round(window.scrollX || window.pageXOffset || 0);
  const scrollY = Math.round(window.scrollY || window.pageYOffset || 0);
  
  return { title, url, description: metaDesc.trim(), faviconUrl, scrollX, scrollY };
}

// Display the save webpage modal
function showSaveModal(data) {
  // Remove existing modal if any
  const existingModal = document.getElementById("rl-extension-modal-overlay");
  if (existingModal) {
    existingModal.remove();
  }

  // Get current webpage metadata
  const meta = scrapeMetadata();

  // Create overlay
  const overlay = document.createElement("div");
  overlay.id = "rl-extension-modal-overlay";
  overlay.tabIndex = -1;

  // Create modal container
  const container = document.createElement("div");
  container.className = "rl-modal-container";

  // HTML layout
  container.innerHTML = `
    <div class="rl-modal-header">
      <h3>Save to Reading List</h3>
      <button class="rl-modal-close-btn" id="rlCloseBtn">&times;</button>
    </div>

    <div class="rl-form-group">
      <label for="rlInputTitle">Title</label>
      <input type="text" id="rlInputTitle" class="rl-input">
    </div>

    <div class="rl-form-group">
      <label for="rlInputUrl">URL</label>
      <input type="text" id="rlInputUrl" class="rl-input" readonly>
    </div>

    <div class="rl-form-group">
      <label for="rlInputDesc">Description</label>
      <textarea id="rlInputDesc" class="rl-textarea"></textarea>
    </div>

    <div class="rl-form-group">
      <label for="rlSelectCategory">Category</label>
      <div class="rl-category-picker-row">
        <select id="rlSelectCategory" class="rl-select">
          ${generateCategoryOptions(data.categories)}
        </select>
        <button id="rlAddCategoryToggle" class="rl-btn-icon" title="Create new category">+</button>
      </div>

      <!-- Inline Category Creator -->
      <div id="rlInlineCategoryCreator" class="rl-inline-creator">
        <span class="rl-inline-creator-title">Create Category</span>
        <div class="rl-inline-creator-inputs">
          <input type="text" id="rlNewCategoryName" class="rl-input" placeholder="Category name...">
        </div>
        <div class="rl-form-group" style="margin-top: 4px;">
          <label style="font-size: 10px;">Parent Category</label>
          <select id="rlNewCategoryParent" class="rl-select">
            <option value="">(None - Root Category)</option>
            ${generateCategoryOptions(data.categories)}
          </select>
        </div>
        <div class="rl-inline-creator-buttons">
          <button id="rlCancelNewCatBtn" class="rl-btn rl-btn-secondary" style="padding: 6px 12px !important; font-size: 11px !important;">Cancel</button>
          <button id="rlSaveNewCatBtn" class="rl-btn rl-btn-primary" style="padding: 6px 12px !important; font-size: 11px !important;">Create</button>
        </div>
      </div>
    </div>

    <div class="rl-form-group">
      <label for="rlInputNotes">My Notes</label>
      <textarea id="rlInputNotes" class="rl-textarea" placeholder="Add custom tags, thoughts, or reminders..."></textarea>
    </div>

    <div class="rl-modal-actions">
      <button id="rlCancelBtn" class="rl-btn rl-btn-secondary">Cancel</button>
      <button id="rlSaveBtn" class="rl-btn rl-btn-primary">Save Page</button>
    </div>
  `;

  overlay.appendChild(container);
  document.body.appendChild(overlay);
  overlay.focus();

  // Populate field values via DOM to safely handle special characters
  document.getElementById("rlInputTitle").value = meta.title;
  document.getElementById("rlInputUrl").value = meta.url;
  document.getElementById("rlInputDesc").value = meta.description;
  
  // Trigger entry animation
  setTimeout(() => {
    overlay.classList.add("show");
  }, 10);

  // Setup Event Listeners
  const closeBtn = document.getElementById("rlCloseBtn");
  const cancelBtn = document.getElementById("rlCancelBtn");
  const saveBtn = document.getElementById("rlSaveBtn");
  const addCategoryToggle = document.getElementById("rlAddCategoryToggle");
  const inlineCreator = document.getElementById("rlInlineCategoryCreator");
  const cancelNewCatBtn = document.getElementById("rlCancelNewCatBtn");
  const saveNewCatBtn = document.getElementById("rlSaveNewCatBtn");
  
  // Close / Cancel actions
  const closeModal = () => {
    overlay.classList.remove("show");
    setTimeout(() => {
      overlay.remove();
    }, 300);
  };

  closeBtn.onclick = closeModal;
  cancelBtn.onclick = closeModal;
  overlay.onclick = (e) => {
    if (e.target === overlay) {
      closeModal();
    }
  };

  overlay.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (isTyping) return;
    if (e.key === "Enter") {
      e.preventDefault();
      saveBtn.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
    }
  });

  // Toggle category panel
  addCategoryToggle.onclick = () => {
    inlineCreator.classList.toggle("show");
    if (inlineCreator.classList.contains("show")) {
      document.getElementById("rlNewCategoryName").focus();
    }
  };

  cancelNewCatBtn.onclick = () => {
    inlineCreator.classList.remove("show");
    document.getElementById("rlNewCategoryName").value = "";
  };

  // Add Category Handler
  saveNewCatBtn.onclick = () => {
    const nameInput = document.getElementById("rlNewCategoryName");
    const parentSelect = document.getElementById("rlNewCategoryParent");
    const catName = nameInput.value.trim();
    const parentId = parentSelect.value || null;

    if (!catName) {
      alert("Please enter a category name.");
      return;
    }

    chrome.storage.local.get(["categories"], (result) => {
      const categories = result.categories || [{ id: "default", name: "Default", parentId: null }];
      
      // Check for duplicate name under same parent
      const isDuplicate = categories.some(c => c.name.toLowerCase() === catName.toLowerCase() && c.parentId === parentId);
      if (isDuplicate) {
        alert("A category with this name already exists in this folder.");
        return;
      }

      const newId = Date.now().toString();
      const newCategory = { id: newId, name: catName, parentId: parentId };
      const updatedCategories = [...categories, newCategory];

      chrome.storage.local.set({ categories: updatedCategories }, () => {
        // Refresh options in both dropdowns
        const updatedOptionsHTML = generateCategoryOptions(updatedCategories);
        
        document.getElementById("rlSelectCategory").innerHTML = updatedOptionsHTML;
        parentSelect.innerHTML = `<option value="">(None - Root Category)</option>` + updatedOptionsHTML;
        
        // Select the newly created category
        document.getElementById("rlSelectCategory").value = newId;

        // Reset inline creator
        nameInput.value = "";
        inlineCreator.classList.remove("show");
      });
    });
  };

  // Save Page Action
  saveBtn.onclick = () => {
    const title = document.getElementById("rlInputTitle").value.trim();
    const url = document.getElementById("rlInputUrl").value.trim();
    const description = document.getElementById("rlInputDesc").value.trim();
    const categoryId = document.getElementById("rlSelectCategory").value;
    const notes = document.getElementById("rlInputNotes").value.trim();

    if (!title) {
      alert("Page Title cannot be empty.");
      return;
    }

    const pageData = {
      title,
      url,
      description,
      categoryId,
      notes,
      faviconUrl: meta.faviconUrl,
      scrollX: meta.scrollX,
      scrollY: meta.scrollY
    };

    chrome.runtime.sendMessage({
      action: "savePageData",
      pageData: pageData
    }, (response) => {
      closeModal();
    });
  };
}

// Show Toast message
function showToast(message, type = "success") {
  let toast = document.getElementById("rl-extension-toast");
  if (toast) {
    toast.remove();
  }

  toast = document.createElement("div");
  toast.id = "rl-extension-toast";
  toast.className = `${type}`;
  toast.textContent = message;

  document.body.appendChild(toast);

  // Trigger animation
  setTimeout(() => {
    toast.classList.add("show");
  }, 10);

  // Remove toast after 3 seconds
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, 3000);
}

// Restore scroll position if parameters exist in the URL hash
(function restoreScrollPosition() {
  if (window.location.hash.startsWith("#rl-scroll=")) {
    const match = window.location.hash.match(/#rl-scroll=(\d+),(\d+)/);
    if (match) {
      const x = parseInt(match[1], 10);
      const y = parseInt(match[2], 10);
      
      // Clean up the URL hash immediately so user has a clean URL in address bar
      const hashRemover = /#rl-scroll=[\d.]+,[\d.]+/;
      const cleanUrl = window.location.href.replace(hashRemover, "");
      window.history.replaceState(null, null, cleanUrl);

      const performScroll = () => window.scrollTo({ top: y, left: x, behavior: "smooth" });

      if (document.readyState === "complete") {
        performScroll();
      } else {
        window.addEventListener("load", performScroll);
      }
      // Fallback for pages with late async layout shifts
      setTimeout(performScroll, 1200);
    }
  }
})();
