const DEFAULT_FAVICON = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23777"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>`;

let currentCategoryId = "all";
let searchQuery = "";
let allCategories = [];
let allPages = [];

// DOM Elements
const saveButton = document.getElementById("saveBtn");
const searchInput = document.getElementById("searchInput");
const breadcrumbsContainer = document.getElementById("breadcrumbs");
const newCategoryInput = document.getElementById("newCategoryInput");
const addCategoryBtn = document.getElementById("addCategoryBtn");
const subcategoriesList = document.getElementById("subcategoriesList");
const pagesList = document.getElementById("pagesList");
const statusMessage = document.getElementById("statusMessage");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");

// Initialize popup
init();

async function init() {
  await loadData();
  setupEventListeners();
  render();
}

// Load data from Chrome storage
function loadData() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["categories", "savedPages"], (result) => {
      allCategories = result.categories || [{ id: "default", name: "Default", parentId: null }];
      allPages = result.savedPages || [];
      resolve();
    });
  });
}

// Setup listeners
function setupEventListeners() {
  // Save current page
  saveButton.addEventListener("click", () => {
    chrome.runtime.sendMessage({ action: "triggerSaveFromPopup" }, (response) => {
      // Close the popup so the in-page modal is visible
      window.close();
    });
  });

  // Search input
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    renderPages();
  });

  // Add Category Click
  addCategoryBtn.addEventListener("click", () => {
    handleAddCategory();
  });

  // Add Category Enter Key
  newCategoryInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      handleAddCategory();
    }
  });

  // Listen for changes from background/content script saves
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "pagesUpdated") {
      loadData().then(() => render());
    }
  });

  // Export buttons
  exportJsonBtn.addEventListener("click", () => exportData("json"));
  exportCsvBtn.addEventListener("click", () => exportData("csv"));
}

// Add subcategory under the currently active category
function handleAddCategory() {
  const name = newCategoryInput.value.trim();
  if (!name) return;

  // Set parent to current category if not 'all', else null (root)
  const parentId = currentCategoryId === "all" ? null : currentCategoryId;

  // Check for duplicate name under the same parent
  const isDuplicate = allCategories.some(
    (c) => c.name.toLowerCase() === name.toLowerCase() && c.parentId === parentId
  );

  if (isDuplicate) {
    displayStatus("Category folder already exists here", "error");
    return;
  }

  const newId = Date.now().toString();
  const newCat = { id: newId, name: name, parentId: parentId };
  
  allCategories.push(newCat);

  chrome.storage.local.set({ categories: allCategories }, () => {
    newCategoryInput.value = "";
    displayStatus("Subfolder added", "success");
    render();
  });
}

// Render the entire popup UI
function render() {
  renderBreadcrumbs();
  renderSubcategories();
  renderPages();
}

// Render breadcrumbs navigation path
function renderBreadcrumbs() {
  if (currentCategoryId === "all") {
    breadcrumbsContainer.innerHTML = `<span class="breadcrumb-item active">All Folders</span>`;
    return;
  }

  const crumbs = [];
  let activeId = currentCategoryId;

  while (activeId) {
    const cat = allCategories.find((c) => c.id === activeId);
    if (!cat) break;
    crumbs.push(cat);
    activeId = cat.parentId;
  }

  crumbs.reverse();

  let html = `<span class="breadcrumb-item" data-id="all">All</span>`;
  crumbs.forEach((crumb, index) => {
    const isLast = index === crumbs.length - 1;
    html += ` <span class="breadcrumb-separator">&gt;</span> `;
    if (isLast) {
      html += `<span class="breadcrumb-item active">${crumb.name}</span>`;
    } else {
      html += `<span class="breadcrumb-item" data-id="${crumb.id}">${crumb.name}</span>`;
    }
  });

  breadcrumbsContainer.innerHTML = html;

  // Add click events to breadcrumbs
  breadcrumbsContainer.querySelectorAll(".breadcrumb-item").forEach((item) => {
    item.addEventListener("click", () => {
      const id = item.dataset.id;
      if (id && id !== currentCategoryId) {
        currentCategoryId = id;
        render();
      }
    });
  });
}

// Calculate page count recursively (includes children categories)
function getRecursivePageCount(catId, categories, pages) {
  const descendantIds = new Set([catId]);
  let addedNew;
  
  do {
    addedNew = false;
    categories.forEach((cat) => {
      if (cat.parentId && descendantIds.has(cat.parentId) && !descendantIds.has(cat.id)) {
        descendantIds.add(cat.id);
        addedNew = true;
      }
    });
  } while (addedNew);

  return pages.filter((p) => descendantIds.has(p.categoryId)).length;
}

// Render subcategory chips
function renderSubcategories() {
  // Find subcategories of the active category
  // If 'all', find root categories (parentId === null)
  const targetParentId = currentCategoryId === "all" ? null : currentCategoryId;
  const subs = allCategories.filter((c) => c.parentId === targetParentId);

  if (subs.length === 0) {
    subcategoriesList.innerHTML = `<span class="no-subcategories">No subfolders</span>`;
    return;
  }

  subcategoriesList.innerHTML = subs
    .map((cat) => {
      const count = getRecursivePageCount(cat.id, allCategories, allPages);
      const isDeletable = cat.id !== "default";
      return `
        <div class="category-chip" data-id="${cat.id}">
          <span class="cat-name">${cat.name}</span>
          <span class="cat-count">(${count})</span>
          ${isDeletable ? `<span class="delete-cat-btn" data-id="${cat.id}" title="Delete folder">×</span>` : ""}
        </div>
      `;
    })
    .join("");

  // Chip click handler to navigate down
  subcategoriesList.querySelectorAll(".category-chip").forEach((chip) => {
    chip.addEventListener("click", (e) => {
      // Prevent navigation if they clicked the delete button
      if (e.target.classList.contains("delete-cat-btn")) return;
      currentCategoryId = chip.dataset.id;
      render();
    });
  });

  // Delete category handler
  subcategoriesList.querySelectorAll(".delete-cat-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      if (confirm("Are you sure you want to delete this folder? Subfolders will be moved up, and saved pages will remain safe.")) {
        deleteCategory(id);
      }
    });
  });
}

// Safe delete category
function deleteCategory(catId) {
  if (catId === "default") return;

  const targetCat = allCategories.find((c) => c.id === catId);
  if (!targetCat) return;

  const targetParent = targetCat.parentId;

  // 1. Move children folders up one level
  const updatedCategories = allCategories
    .filter((c) => c.id !== catId)
    .map((c) => {
      if (c.parentId === catId) {
        return { ...c, parentId: targetParent };
      }
      return c;
    });

  // 2. Re-map saved pages to parent category (or 'default' if parent is root/null)
  const fallbackCategoryId = targetParent || "default";
  const updatedPages = allPages.map((p) => {
    if (p.categoryId === catId) {
      return { ...p, categoryId: fallbackCategoryId };
    }
    return p;
  });

  chrome.storage.local.set(
    {
      categories: updatedCategories,
      savedPages: updatedPages,
    },
    () => {
      displayStatus("Folder deleted", "success");
      allCategories = updatedCategories;
      allPages = updatedPages;
      if (currentCategoryId === catId) {
        currentCategoryId = fallbackCategoryId;
      }
      render();
    }
  );
}

// Helper to get all subcategory IDs recursively (including active category)
function getCategoryIdsRecursively(startId) {
  const ids = new Set([startId]);
  let addedNew;
  do {
    addedNew = false;
    allCategories.forEach((cat) => {
      if (cat.parentId && ids.has(cat.parentId) && !ids.has(cat.id)) {
        ids.add(cat.id);
        addedNew = true;
      }
    });
  } while (addedNew);
  return ids;
}

// Format Date helper
function formatDate(dateString) {
  const date = new Date(dateString);
  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = date.getFullYear().toString().slice(-2);
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

// Extract hostname for cleaner display
function getHostname(urlStr) {
  try {
    const url = new URL(urlStr);
    return url.hostname;
  } catch (e) {
    return urlStr;
  }
}

// Render list of pages matching current context and search
function renderPages() {
  let pages = [...allPages];

  // 1. Filter by category
  if (currentCategoryId !== "all") {
    // If a specific category is active, we search within it and its subcategories recursively
    const validCategoryIds = getCategoryIdsRecursively(currentCategoryId);
    pages = pages.filter((p) => validCategoryIds.has(p.categoryId));
  }

  // 2. Filter by search query
  if (searchQuery) {
    pages = pages.filter(
      (p) =>
        p.title.toLowerCase().includes(searchQuery) ||
        p.description.toLowerCase().includes(searchQuery) ||
        p.url.toLowerCase().includes(searchQuery) ||
        (p.notes && p.notes.toLowerCase().includes(searchQuery))
    );
  }

  if (pages.length === 0) {
    pagesList.innerHTML = `<div class="no-pages">${searchQuery ? "No search results" : "No saved pages here"}</div>`;
    return;
  }

  // Sort by date descending
  pages.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));

  pagesList.innerHTML = pages
    .map((page) => {
      const displayDomain = getHostname(page.url);
      const favSrc = page.faviconUrl || DEFAULT_FAVICON;
      const notesHtml = page.notes ? `<div class="page-notes">${escapeHtml(page.notes)}</div>` : "";
      const descHtml = page.description ? `<div class="page-desc">${escapeHtml(page.description)}</div>` : "";

      return `
        <div class="page-item" id="page-card-${page.id}">
          <div class="page-actions">
            <button class="action-btn edit" data-id="${page.id}" title="Edit page">✎</button>
            <button class="action-btn delete" data-id="${page.id}" title="Delete page">×</button>
          </div>
          <img class="page-favicon" src="${favSrc}" onerror="this.src=DEFAULT_FAVICON;this.onerror=null;">
          <div class="page-info">
            <a class="page-title" href="${page.url}" target="_blank" data-url="${page.url}">${escapeHtml(page.title)}</a>
            <div class="page-url">${displayDomain}</div>
            ${descHtml}
            ${notesHtml}
            <div class="page-date">${formatDate(page.savedAt)}</div>
          </div>
        </div>
      `;
    })
    .join("");

  // Event Listeners for pages
  pagesList.querySelectorAll(".page-title").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const pageId = link.closest(".page-item").id.replace("page-card-", "");
      const page = allPages.find((p) => p.id === pageId);
      
      if (page && (page.scrollX > 0 || page.scrollY > 0)) {
        const hash = `#rl-scroll=${page.scrollX},${page.scrollY}`;
        const cleanUrl = page.url.includes("#") ? page.url.split("#")[0] : page.url;
        chrome.tabs.create({ url: cleanUrl + hash });
      } else {
        chrome.tabs.create({ url: link.dataset.url });
      }
    });
  });

  // Delete page
  pagesList.querySelectorAll(".action-btn.delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      if (confirm("Delete this page from your reading list?")) {
        deletePage(id);
      }
    });
  });

  // Edit page (inline swap in popup list!)
  pagesList.querySelectorAll(".action-btn.edit").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      showInlineEditForm(id);
    });
  });
}

// Show inline edit form inside the page card list
function showInlineEditForm(pageId) {
  const page = allPages.find((p) => p.id === pageId);
  if (!page) return;

  const card = document.getElementById(`page-card-${pageId}`);
  if (!card) return;

  // Build category selector choices recursively
  function getCategoryOptions(categories) {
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
      optionsHTML += `<option value="${node.id}" ${node.id === page.categoryId ? 'selected' : ''}>${indent}${node.name}</option>`;
      node.children.forEach(child => traverse(child, depth + 1));
    }

    roots.forEach(root => traverse(root, 0));
    return optionsHTML;
  }

  card.style.background = "#1c1c1c";
  card.style.borderColor = "#3ea6ff";
  
  // Replace card contents with form
  card.innerHTML = `
    <div style="width: 100%; display: flex; flex-direction: column; gap: 8px;">
      <div class="subheader-label" style="margin: 0; color: #3ea6ff;">Edit Page Info</div>
      
      <div style="display:flex; flex-direction:column; gap:2px;">
        <label style="font-size: 10px; color: #888;">Title</label>
        <input type="text" id="edit-title-${page.id}" value="${escapeHtml(page.title)}" 
          style="background:#111; border:1px solid #333; color:#fff; font-size:12px; padding:6px; border-radius:4px; width:100%;">
      </div>

      <div style="display:flex; flex-direction:column; gap:2px;">
        <label style="font-size: 10px; color: #888;">Category</label>
        <select id="edit-category-${page.id}" 
          style="background:#111; border:1px solid #333; color:#fff; font-size:12px; padding:6px; border-radius:4px; width:100%;">
          ${getCategoryOptions(allCategories)}
        </select>
      </div>

      <div style="display:flex; flex-direction:column; gap:2px;">
        <label style="font-size: 10px; color: #888;">Description</label>
        <textarea id="edit-desc-${page.id}" 
          style="background:#111; border:1px solid #333; color:#fff; font-size:11px; padding:6px; border-radius:4px; width:100%; min-height:45px; resize:vertical;">${escapeHtml(page.description || "")}</textarea>
      </div>

      <div style="display:flex; flex-direction:column; gap:2px;">
        <label style="font-size: 10px; color: #888;">My Notes</label>
        <textarea id="edit-notes-${page.id}" 
          style="background:#111; border:1px solid #333; color:#fff; font-size:11px; padding:6px; border-radius:4px; width:100%; min-height:45px; resize:vertical;" placeholder="Add custom notes...">${escapeHtml(page.notes || "")}</textarea>
      </div>

      <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 4px;">
        <button id="edit-cancel-${page.id}" class="secondary-btn" style="padding:4px 8px; font-size:10px; flex:none;">Cancel</button>
        <button id="edit-save-${page.id}" class="secondary-btn" style="padding:4px 8px; font-size:10px; flex:none; background:#3ea6ff; color:#0f0f0f; border-color:#3ea6ff; font-weight:600;">Save</button>
      </div>
    </div>
  `;

  // Attach handlers
  document.getElementById(`edit-cancel-${page.id}`).onclick = () => renderPages();
  document.getElementById(`edit-save-${page.id}`).onclick = () => {
    const updatedTitle = document.getElementById(`edit-title-${page.id}`).value.trim();
    const updatedCategoryId = document.getElementById(`edit-category-${page.id}`).value;
    const updatedDesc = document.getElementById(`edit-desc-${page.id}`).value.trim();
    const updatedNotes = document.getElementById(`edit-notes-${page.id}`).value.trim();

    if (!updatedTitle) {
      alert("Title cannot be empty");
      return;
    }

    // Update in memory and storage
    const index = allPages.findIndex((p) => p.id === pageId);
    if (index !== -1) {
      allPages[index] = {
        ...allPages[index],
        title: updatedTitle,
        categoryId: updatedCategoryId,
        description: updatedDesc,
        notes: updatedNotes,
      };

      chrome.storage.local.set({ savedPages: allPages }, () => {
        displayStatus("Page details updated", "success");
        render();
      });
    }
  };
}

// Delete page
function deletePage(pageId) {
  const updatedPages = allPages.filter((p) => p.id !== pageId);
  chrome.storage.local.set({ savedPages: updatedPages }, () => {
    displayStatus("Page deleted", "success");
    allPages = updatedPages;
    render();
  });
}

// Helper to escape HTML characters
function escapeHtml(text) {
  if (!text) return "";
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

// Helper for status messages
function displayStatus(msg, type) {
  statusMessage.textContent = msg;
  statusMessage.className = "message " + type;
  setTimeout(() => {
    statusMessage.textContent = "";
    statusMessage.className = "message";
  }, 3000);
}

// Export Data (JSON backup / CSV spreadsheet)
function exportData(format) {
  if (allPages.length === 0) {
    displayStatus("No saved pages to export", "error");
    return;
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const baseFileName = `reading_list_backup_${dateStr}`;

  if (format === "json") {
    // Standard backup of both categories and pages so it can be restored
    const backupData = {
      version: 1.0,
      categories: allCategories,
      savedPages: allPages,
    };
    const content = JSON.stringify(backupData, null, 2);
    downloadFile(content, `${baseFileName}.json`, "application/json");
  } else if (format === "csv") {
    // Generate CSV for spreadsheet compatibility
    const headers = ["Title", "URL", "Folder Location", "Description", "My Notes", "Saved Date"];
    
    // Sort pages by date descending
    const sortedPages = [...allPages].sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));

    // Resolve category paths for nice CSV listing (e.g. "Tech > Javascript")
    function getCategoryPathName(catId) {
      if (catId === "default") return "Default";
      const path = [];
      let activeId = catId;
      while (activeId) {
        const cat = allCategories.find(c => c.id === activeId);
        if (!cat) break;
        path.push(cat.name);
        activeId = cat.parentId;
      }
      return path.reverse().join(" > ");
    }

    let csvContent = headers.map(h => `"${h}"`).join(",") + "\n";
    csvContent += sortedPages
      .map((p) => {
        const categoryPath = getCategoryPathName(p.categoryId);
        return [
          p.title || "",
          p.url || "",
          categoryPath,
          p.description || "",
          p.notes || "",
          p.savedAt || "",
        ]
          .map((field) => `"${String(field).replace(/"/g, '""')}"`)
          .join(",");
      })
      .join("\n");

    downloadFile(csvContent, `${baseFileName}.csv`, "text/csv");
  }
}

// Helper to trigger chrome download
function downloadFile(content, fileName, contentType) {
  const blob = new Blob([content], { type: contentType });
  const reader = new FileReader();

  reader.onload = function () {
    chrome.downloads.download(
      {
        url: reader.result,
        filename: fileName,
        saveAs: true,
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError);
          displayStatus("Export failed", "error");
        } else {
          displayStatus(`Exported ${fileName}`, "success");
        }
      }
    );
  };

  reader.readAsDataURL(blob);
}
