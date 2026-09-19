# Webpage Reading List Browser Extension

A premium Chrome browser extension for saving and organizing webpages into a nested, categorized reading list. Features a modern dark-mode design, in-page save forms, keyboard shortcuts, and full data portability.

---

## Key Features

1. **In-Page Save Modal**: Press `Alt+Z` or click "SAVE CURRENT PAGE" in the popup to open a premium, isolated modal on the webpage. Edit the page title, category folder, extracted description, and write personal notes without leaving the tab.
2. **Infinite Category Nesting**: Organize your bookmarks into complex directory structures (e.g., `Tech > Javascript > React`). Create folders and subfolders inline directly from the save modal or the popup dashboard.
3. **Advanced Search**: Instantly find saved pages by searching through titles, descriptions, custom notes, or URLs.
4. **Smart Folder Navigation**: Explore directories using clean navigation breadcrumbs and animated subfolder chips with page counts.
5. **Robust Deletion**: Safely delete folders. Subfolders are automatically promoted up a level, and pages are transferred to parent folders to prevent data loss.
6. **Data Backups**: Export your entire reading list as a portable JSON backup (which can be imported/restored) or a CSV file for spreadsheets.
7. **Scroll Position Resume**: Automatically saves your horizontal and vertical scroll coordinates when bookmarked. Reopening the page from the Reading List instantly restores your reading position, scrolling you back to exactly where you left off. It dynamically handles asynchronous layout loads and cleans up the address bar URL instantly.

---

## Files Created

- [manifest.json](file:///D:/Projects/reading-list/manifest.json): Extension configuration with standard Manifest V3 permissions.
- [background.js](file:///D:/Projects/reading-list/background.js): Coordinates keyboard shortcuts, handles injection of script styles, and performs database actions.
- [content.js](file:///D:/Projects/reading-list/content.js) & [content.css](file:///D:/Projects/reading-list/content.css): Scrapes metadata and renders the inline modal overlay on the webpage.
- [popup.html](file:///D:/Projects/reading-list/popup.html), [popup.js](file:///D:/Projects/reading-list/popup.js), & [styles.css](file:///D:/Projects/reading-list/styles.css): Provides the dashboard interface, search filters, and directory manager.

---

## Installation Instructions

To load and use this extension in Google Chrome or any Chromium-based browser (Edge, Brave, Opera, etc.):

### 1. Download the Repository

1. Click the green **Code** button at the top of this repository page.
2. Select **Download ZIP** and extract the files to a folder on your computer.
   - Alternatively, if you have Git installed, run:

```bash
git clone https://github.com/Strohy/reading-list.git
```

### 2. Install in Chrome

1. Open Google Chrome.
2. Navigate to the Extensions page by entering `chrome://extensions/` in the address bar.
3. Enable **Developer mode** by toggling the switch in the top-right corner.
4. Click the **Load unpacked** button in the top-left corner.
5. Select the extension directory: the folder containing `manifest.json` (for example, `D:\Projects\reading-list`).
6. Pin the "Webpage Reading List Manager" extension to your toolbar for quick access!

---

## How to Use

- **Save Current Tab**: Press `Alt+Z` on any webpage, or click the extension icon and select `SAVE CURRENT PAGE`. An inline modal will slide into view on the webpage.
- **Filter and Search**: Open the extension popup, use the search bar to query bookmarks, and click on subfolder chips or breadcrumbs to navigate your directories.
- **Inline Editing**: Click the pencil icon next to any bookmark in the popup list to edit its title, notes, description, or move it to a different category.
