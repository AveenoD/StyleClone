/**
 * StyleClone — Popup Script
 * Handles UI interactions in the popup: capture, inspect mode, stats display.
 */

(function () {
  'use strict';

  // ─── DOM References ──────────────────────────────────────────────

  const captureBtn = document.getElementById('captureBtn');
  const inspectorBtn = document.getElementById('inspectorBtn');
  const inspectorBadge = document.getElementById('inspectorBadge');
  const statusBar = document.getElementById('statusBar');
  const statusText = statusBar.querySelector('.status-text');
  const quickStats = document.getElementById('quickStats');
  const loadingState = document.getElementById('loadingState');
  const loadingText = document.getElementById('loadingText');
  const errorState = document.getElementById('errorState');
  const errorText = document.getElementById('errorText');
  const retryBtn = document.getElementById('retryBtn');
  const openEditorBtn = document.getElementById('openEditorBtn');
  const colorPreview = document.getElementById('colorPreview');

  const statColors = document.getElementById('statColors');
  const statFonts = document.getElementById('statFonts');
  const statVars = document.getElementById('statVars');

  // ─── State ───────────────────────────────────────────────────────

  let currentTabId = null;
  let isCapturing = false;

  // ─── Initialize ──────────────────────────────────────────────────

  async function init() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      currentTabId = tab?.id;

      if (!currentTabId) {
        showError('No active tab found');
        return;
      }

      // Check if we can access this tab
      if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://') || tab.url?.startsWith('about:')) {
        showError('Cannot access Chrome internal pages');
        captureBtn.disabled = true;
        inspectorBtn.disabled = true;
        return;
      }

      // Check current tab state
      const response = await sendMessage({
        type: 'GET_TAB_STATE',
        data: { tabId: currentTabId },
      });

      if (response?.success) {
        updateInspectorBadge(response.data.inspectorActive);
        if (response.data.hasTheme) {
          // Load and display existing theme data
          const themeResponse = await sendMessage({
            type: 'GET_CURRENT_THEME',
            data: { tabId: currentTabId },
          });
          if (themeResponse?.success && themeResponse.data) {
            showStats(themeResponse.data);
          }
        }
      }
    } catch (e) {
      console.error('Init error:', e);
    }
  }

  // ─── Capture Page ────────────────────────────────────────────────

  async function capturePage() {
    if (isCapturing || !currentTabId) return;
    isCapturing = true;

    showLoading('Extracting styles...');
    captureBtn.disabled = true;

    try {
      const response = await sendMessage({
        type: 'CAPTURE_PAGE',
        data: { tabId: currentTabId },
      });

      if (response?.success) {
        showStats(response.data);
        setStatus('captured', `Captured ${response.data.stats?.totalColors || 0} colors, ${response.data.stats?.totalFonts || 0} fonts`);
      } else {
        showError(response?.error || 'Extraction failed. Try refreshing the page.');
      }
    } catch (error) {
      showError(error.message || 'Failed to capture page styles');
    } finally {
      isCapturing = false;
      captureBtn.disabled = false;
      hideLoading();
    }
  }

  // ─── Toggle Inspector ────────────────────────────────────────────

  async function toggleInspector() {
    if (!currentTabId) return;

    try {
      const response = await sendMessage({
        type: 'TOGGLE_INSPECTOR',
        data: { tabId: currentTabId },
      });

      if (response?.success) {
        updateInspectorBadge(response.active);
      }
    } catch (error) {
      console.error('Toggle inspector error:', error);
    }
  }

  // ─── Open Side Panel ────────────────────────────────────────────

  async function openEditor() {
    if (!currentTabId) return;

    try {
      await sendMessage({
        type: 'OPEN_SIDE_PANEL',
        data: { tabId: currentTabId },
      });
      // Close popup after opening side panel
      window.close();
    } catch (error) {
      console.error('Open editor error:', error);
    }
  }

  // ─── UI Updates ──────────────────────────────────────────────────

  function showStats(themeData) {
    hideLoading();
    hideError();

    const stats = themeData.stats || {};
    statColors.textContent = stats.totalColors || 0;
    statFonts.textContent = stats.totalFonts || 0;
    statVars.textContent = stats.totalCSSVariables || 0;

    // Show color preview swatches
    renderColorPreview(themeData.colors?.all || []);

    quickStats.classList.remove('hidden');
  }

  function renderColorPreview(colors) {
    colorPreview.innerHTML = '';

    // Show top 12 most used colors
    const topColors = colors.slice(0, 12);

    for (const colorEntry of topColors) {
      const swatch = document.createElement('div');
      swatch.className = 'color-preview-swatch sc-tooltip-wrap';
      swatch.style.backgroundColor = colorEntry.hex;
      swatch.setAttribute('data-tooltip', colorEntry.hex);

      swatch.addEventListener('click', () => {
        navigator.clipboard.writeText(colorEntry.hex).then(() => {
          swatch.style.transform = 'scale(1.3)';
          setTimeout(() => { swatch.style.transform = ''; }, 200);
        });
      });

      colorPreview.appendChild(swatch);
    }
  }

  function showLoading(text) {
    loadingText.textContent = text;
    loadingState.classList.remove('hidden');
    quickStats.classList.add('hidden');
    hideError();
    setStatus('capturing', 'Capturing...');
  }

  function hideLoading() {
    loadingState.classList.add('hidden');
  }

  function showError(message) {
    hideLoading();
    errorText.textContent = message;
    errorState.classList.remove('hidden');
    setStatus('error', 'Error occurred');
  }

  function hideError() {
    errorState.classList.add('hidden');
  }

  function setStatus(type, text) {
    statusBar.className = `status-bar ${type}`;
    statusText.textContent = text;
  }

  function updateInspectorBadge(active) {
    inspectorBadge.textContent = active ? 'ON' : 'OFF';
    inspectorBadge.className = `inspector-badge${active ? ' active' : ''}`;
  }

  // ─── Messaging ───────────────────────────────────────────────────

  function sendMessage(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(response);
        }
      });
    });
  }

  // Listen for messages from background (e.g., inspector state changes)
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'INSPECTOR_STATE_CHANGED') {
      updateInspectorBadge(message.data.active);
    }
    if (message.type === 'THEME_CAPTURED' && message.data) {
      showStats(message.data);
    }
  });

  // ─── Event Listeners ────────────────────────────────────────────

  captureBtn.addEventListener('click', capturePage);
  inspectorBtn.addEventListener('click', toggleInspector);
  openEditorBtn.addEventListener('click', openEditor);
  retryBtn.addEventListener('click', capturePage);

  // ─── Start ───────────────────────────────────────────────────────

  init();

})();
