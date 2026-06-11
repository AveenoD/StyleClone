/**
 * StyleClone — Service Worker (Background Script)
 * Handles message routing between content script, popup, and side panel.
 * Manages storage, script injection, and tab state.
 */

// ─── State Management ────────────────────────────────────────────────

const tabStates = new Map();

/**
 * Get or create state for a tab.
 */
function getTabState(tabId) {
  if (!tabStates.has(tabId)) {
    tabStates.set(tabId, {
      inspectorActive: false,
      themeData: null,
      overrides: {},
      undoStack: [],
      redoStack: [],
      contentScriptReady: false,
    });
  }
  return tabStates.get(tabId);
}

// ─── Side Panel Behavior ─────────────────────────────────────────────

// Open side panel when the extension icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
  .catch((error) => console.error('Side panel behavior error:', error));

// ─── Content Script Injection ────────────────────────────────────────

/**
 * Ensure content scripts are injected into a tab.
 * Injects the utility modules and the main content script.
 */
async function ensureContentScriptInjected(tabId) {
  const state = getTabState(tabId);

  // Check if content script is already injected
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    if (response?.success) {
      state.contentScriptReady = true;
      return true;
    }
  } catch (e) {
    // Not injected yet, proceed
  }

  try {
    // Inject utility scripts first (order matters)
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [
        'utils/color-utils.js',
        'utils/font-utils.js',
        'utils/style-extractor.js',
        'utils/screenshot-utils.js',
        'content.js',
      ],
    });

    state.contentScriptReady = true;
    return true;
  } catch (error) {
    console.error('Failed to inject content scripts:', error);
    state.contentScriptReady = false;
    return false;
  }
}

// ─── Theme Storage ───────────────────────────────────────────────────

/**
 * Save captured theme data to storage.
 */
async function saveTheme(themeData) {
  const key = `theme_${Date.now()}`;
  const savedTheme = {
    id: key,
    data: themeData,
    savedAt: new Date().toISOString(),
    url: themeData.meta?.url || '',
    title: themeData.meta?.title || 'Untitled',
    favicon: themeData.meta?.favicon || '',
  };

  // Get existing saved themes list
  const result = await chrome.storage.local.get('savedThemes');
  const savedThemes = result.savedThemes || [];

  // Add new theme (keep last 50)
  savedThemes.unshift(savedTheme);
  if (savedThemes.length > 50) {
    const removed = savedThemes.splice(50);
    // Clean up removed theme data
    for (const theme of removed) {
      await chrome.storage.local.remove(theme.id);
    }
  }

  // Save theme data and updated list
  await chrome.storage.local.set({
    [key]: themeData,
    savedThemes,
    lastCapturedTheme: key,
  });

  return savedTheme;
}

/**
 * Load a saved theme from storage.
 */
async function loadTheme(themeId) {
  const result = await chrome.storage.local.get(themeId);
  return result[themeId] || null;
}

/**
 * Delete a saved theme.
 */
async function deleteTheme(themeId) {
  const result = await chrome.storage.local.get('savedThemes');
  const savedThemes = (result.savedThemes || []).filter((t) => t.id !== themeId);

  await chrome.storage.local.set({ savedThemes });
  await chrome.storage.local.remove(themeId);
}

/**
 * Get list of all saved themes (metadata only).
 */
async function getSavedThemes() {
  const result = await chrome.storage.local.get('savedThemes');
  return result.savedThemes || [];
}

// ─── Undo/Redo ───────────────────────────────────────────────────────

function pushUndo(tabId, action) {
  const state = getTabState(tabId);
  state.undoStack.push(action);
  state.redoStack = []; // Clear redo on new action
  if (state.undoStack.length > 100) {
    state.undoStack.shift();
  }
}

// ─── Message Handling ────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type, data } = message;
  const tabId = sender.tab?.id;

  switch (type) {
    // ── Content Script Messages ──────────────────────────────────────

    case 'CONTENT_SCRIPT_READY': {
      if (tabId) {
        const state = getTabState(tabId);
        state.contentScriptReady = true;
      }
      sendResponse({ success: true });
      break;
    }

    case 'ELEMENT_SELECTED': {
      // Forward to side panel
      broadcastToExtensionPages({
        type: 'ELEMENT_SELECTED',
        data,
        tabId,
      });
      sendResponse({ success: true });
      break;
    }

    case 'INSPECTOR_DEACTIVATED': {
      if (tabId) {
        const state = getTabState(tabId);
        state.inspectorActive = false;
      }
      broadcastToExtensionPages({
        type: 'INSPECTOR_STATE_CHANGED',
        data: { active: false },
        tabId,
      });
      sendResponse({ success: true });
      break;
    }

    // ── Popup / Side Panel Messages ──────────────────────────────────

    case 'CAPTURE_PAGE': {
      handleCapturePage(data?.tabId || tabId, data?.options)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true; // Async
    }

    case 'CAPTURE_FULL_SCREENSHOT': {
      handleCaptureScreenshot(data?.tabId || tabId)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true; // Async
    }

    case 'TOGGLE_INSPECTOR': {
      handleToggleInspector(data?.tabId)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'ACTIVATE_INSPECTOR': {
      handleSetInspector(data?.tabId, true)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'DEACTIVATE_INSPECTOR': {
      handleSetInspector(data?.tabId, false)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'APPLY_OVERRIDES': {
      handleApplyOverrides(data.tabId, data.overrides)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'OVERRIDE_CSS_VARIABLE': {
      handleOverrideCSSVariable(data.tabId, data.name, data.value)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'CLEAR_OVERRIDES': {
      handleClearOverrides(data?.tabId)
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'SAVE_THEME': {
      saveTheme(data.themeData)
        .then((saved) => sendResponse({ success: true, data: saved }))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'LOAD_THEME': {
      loadTheme(data.themeId)
        .then((theme) => sendResponse({ success: true, data: theme }))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'DELETE_THEME': {
      deleteTheme(data.themeId)
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'GET_SAVED_THEMES': {
      getSavedThemes()
        .then((themes) => sendResponse({ success: true, data: themes }))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'GET_CURRENT_THEME': {
      const targetTabId = data?.tabId;
      if (targetTabId && tabStates.has(targetTabId)) {
        const state = getTabState(targetTabId);
        sendResponse({ success: true, data: state.themeData });
      } else {
        sendResponse({ success: false, error: 'No theme captured for this tab' });
      }
      break;
    }

    case 'CAPTURE_VISIBLE_TAB': {
      chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 80 }, (dataUrl) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, dataUrl });
        }
      });
      return true; // async
    }

    case 'OPEN_SIDE_PANEL': {
      handleOpenSidePanel(data?.tabId)
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    }

    case 'GET_TAB_STATE': {
      const tid = data?.tabId;
      if (tid) {
        const state = getTabState(tid);
        sendResponse({
          success: true,
          data: {
            inspectorActive: state.inspectorActive,
            hasTheme: !!state.themeData,
            hasOverrides: Object.keys(state.overrides).length > 0,
          },
        });
      } else {
        sendResponse({ success: false, error: 'No tabId provided' });
      }
      break;
    }

    default:
      sendResponse({ success: false, error: `Unknown message type: ${type}` });
  }
});

// ─── Action Handlers ─────────────────────────────────────────────────

async function handleCapturePage(tabId, options = {}) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const injected = await ensureContentScriptInjected(tabId);
  if (!injected) {
    return { success: false, error: 'Failed to inject content scripts. Cannot access this page.' };
  }

  try {
    const response = await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_FULL_PAGE',
      data: { options },
    });

    if (response.success) {
      const state = getTabState(tabId);
      state.themeData = response.data;

      // Broadcast to side panel
      broadcastToExtensionPages({
        type: 'THEME_CAPTURED',
        data: response.data,
        tabId,
      });

      return { success: true, data: response.data };
    } else {
      return { success: false, error: response.error };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleCaptureScreenshot(tabId) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const injected = await ensureContentScriptInjected(tabId);
  if (!injected) {
    return { success: false, error: 'Failed to inject content scripts. Cannot access this page.' };
  }

  try {
    const response = await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_SCREENSHOT_ONLY'
    });

    if (response && response.success) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: response?.error || 'Unknown error during screenshot' };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleToggleInspector(tabId) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const injected = await ensureContentScriptInjected(tabId);
  if (!injected) {
    return { success: false, error: 'Failed to inject content scripts' };
  }

  const state = getTabState(tabId);

  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: 'TOGGLE_INSPECTOR' });
    if (response.success) {
      state.inspectorActive = response.active;

      broadcastToExtensionPages({
        type: 'INSPECTOR_STATE_CHANGED',
        data: { active: response.active },
        tabId,
      });

      return { success: true, active: response.active };
    }
    return response;
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleSetInspector(tabId, activate) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const injected = await ensureContentScriptInjected(tabId);
  if (!injected) {
    return { success: false, error: 'Failed to inject content scripts' };
  }

  const state = getTabState(tabId);
  const msgType = activate ? 'ACTIVATE_INSPECTOR' : 'DEACTIVATE_INSPECTOR';

  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: msgType });
    state.inspectorActive = activate;

    broadcastToExtensionPages({
      type: 'INSPECTOR_STATE_CHANGED',
      data: { active: activate },
      tabId,
    });

    return response;
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleApplyOverrides(tabId, overrides) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const state = getTabState(tabId);
  const previousOverrides = { ...state.overrides };

  // Merge overrides
  state.overrides = { ...state.overrides, ...overrides };

  // Push undo
  pushUndo(tabId, {
    type: 'APPLY_OVERRIDES',
    before: previousOverrides,
    after: state.overrides,
  });

  try {
    return await chrome.tabs.sendMessage(tabId, {
      type: 'APPLY_OVERRIDES',
      data: { overrides },
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleOverrideCSSVariable(tabId, name, value) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  try {
    return await chrome.tabs.sendMessage(tabId, {
      type: 'OVERRIDE_CSS_VARIABLE',
      data: { name, value },
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleClearOverrides(tabId) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  const state = getTabState(tabId);
  state.overrides = {};

  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'CLEAR_OVERRIDES' });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleOpenSidePanel(tabId) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  await chrome.sidePanel.open({ tabId });
}

// ─── Broadcast Utility ───────────────────────────────────────────────

/**
 * Broadcast a message to all extension pages (popup, side panel).
 */
function broadcastToExtensionPages(message) {
  chrome.runtime.sendMessage(message).catch(() => {
    // No listeners, that's fine
  });
}

// ─── Tab Lifecycle ───────────────────────────────────────────────────

chrome.tabs.onRemoved.addListener((tabId) => {
  tabStates.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    // Reset state when page navigates
    const state = getTabState(tabId);
    state.contentScriptReady = false;
    state.inspectorActive = false;
    // Keep themeData and overrides for re-application
  }
});

// ─── Keyboard Shortcuts ──────────────────────────────────────────────

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  switch (command) {
    case 'toggle-inspector':
      await handleToggleInspector(tab.id);
      break;
    case 'capture-page':
      await handleCapturePage(tab.id);
      break;
  }
});
