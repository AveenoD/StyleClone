# StyleClone

<img src="icons/icon128.png" alt="StyleClone" width="100" />

**StyleClone** is a powerful Chrome Extension that allows you to capture, inspect, modify, and export any website's complete visual theme. From colors and fonts to layout and spacing, StyleClone provides an intuitive interface to extract and manipulate web styles seamlessly.

## ✨ Features

- 🔍 **Inspect Mode**: Hover over any element on a webpage to instantly view its computed styles, colors, and typography.
- 📸 **Capture Page Theme**: Extract the entire theme of a page with a single click, including global colors, font families, and CSS variables.
- 🎨 **Theme Editor (Side Panel)**: A built-in editor that opens in your browser's side panel, allowing you to preview, modify, and tweak the extracted styles in real-time.
- 📊 **Quick Stats**: Get a quick overview of the total number of colors, fonts, and CSS variables used on the current page directly from the extension popup.
- ⌨️ **Keyboard Shortcuts**: Built-in hotkeys for a fast, frictionless workflow.

## 🚀 Installation

Currently, StyleClone is available to be loaded as an unpacked extension for development and manual use.

1. Clone or download this repository to your local machine.
2. Open Google Chrome and navigate to the Extensions page: `chrome://extensions/`.
3. Enable **Developer mode** using the toggle switch in the top right corner.
4. Click on the **Load unpacked** button in the top left.
5. Select the `styleclone` directory (the folder containing the `manifest.json` file).
6. The extension is now installed and ready to use! Pin it to your toolbar for easy access.

## 💡 Usage

### General Workflow
1. Click the StyleClone icon in your Chrome toolbar to open the popup.
2. Click **Inspect Mode** to start selecting elements on the page, or click **Capture Page Theme** to extract the entire page's theme.
3. Open the **Theme Editor** to review the extracted colors, fonts, and variables in the side panel.

### Keyboard Shortcuts
You can use the following default shortcuts for quick actions:
- **Toggle Inspect Mode**: <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>I</kbd> (Mac: <kbd>Option</kbd> + <kbd>Shift</kbd> + <kbd>I</kbd>)
- **Capture Full Page Theme**: <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> (Mac: <kbd>Option</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>)

*(Note: Shortcuts can be modified in Chrome's extension keyboard shortcuts menu at `chrome://extensions/shortcuts`)*

## 📂 Project Structure

```
styleclone/
├── manifest.json       # Extension configuration and metadata
├── background.js       # Service worker for background processes
├── content.js          # Injected script to interact with web pages
├── popup/              # Extension popup interface (HTML/CSS/JS)
├── sidepanel/          # Theme Editor side panel interface
├── styles/             # Shared CSS styles
├── utils/              # Helper functions and utilities
└── icons/              # Extension icons in various sizes
```

## 🔒 Permissions

StyleClone requires the following permissions to function correctly:
- `activeTab`: To inspect and capture styles from the currently active tab.
- `scripting`: To inject the element inspector into the webpage.
- `storage`: To save your captured themes and editor preferences.
- `sidePanel`: To display the Theme Editor alongside your browser window.
- `<all_urls>` (Host Permission): To allow the extension to work on any webpage you visit.

## 🛠️ Development

To modify or contribute to the extension:
1. Make your changes to the codebase.
2. Go to `chrome://extensions/`.
3. Find StyleClone and click the refresh icon (🔄) to reload your changes.

## 📝 License

[MIT License](LICENSE) (or whichever license you choose to apply).
