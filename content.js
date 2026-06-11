/**
 * StyleClone — Content Script
 * Injected into web pages to extract styles, provide element inspection,
 * and apply live style modifications.
 *
 * This script loads the utility modules and communicates with the
 * service worker via chrome.runtime messaging.
 */

(function () {
  'use strict';

  // Prevent double-injection
  if (window.__STYLECLONE_INJECTED__) return;
  window.__STYLECLONE_INJECTED__ = true;

  // ─── State ─────────────────────────────────────────────────────────

  let inspectorActive = false;
  let highlightOverlay = null;
  let tooltipOverlay = null;
  let shadowHost = null;
  let shadowRoot = null;
  let selectedElement = null;
  let lastHoveredElement = null;
  let throttleTimer = null;

  // ─── Shadow DOM Setup ──────────────────────────────────────────────

  /**
   * Create a Shadow DOM host for the inspector overlay.
   * This isolates our UI from the page's styles.
   */
  function createShadowContainer() {
    if (shadowHost) return shadowRoot;

    shadowHost = document.createElement('div');
    shadowHost.id = 'styleclone-shadow-host';
    shadowHost.setAttribute('data-styleclone', 'true');
    shadowHost.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';

    shadowRoot = shadowHost.attachShadow({ mode: 'open' });

    // Inject overlay styles into shadow DOM
    const style = document.createElement('style');
    style.textContent = `
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }

      .sc-highlight-overlay {
        position: fixed;
        pointer-events: none;
        z-index: 2147483646;
        border: 2px solid #6366f1;
        background: rgba(99, 102, 241, 0.08);
        transition: all 0.08s ease-out;
        border-radius: 2px;
        display: none;
      }

      .sc-highlight-overlay.active {
        display: block;
      }

      .sc-highlight-overlay.selected {
        border-color: #f59e0b;
        background: rgba(245, 158, 11, 0.08);
      }

      .sc-highlight-overlay.flex {
        border-color: #3b82f6;
        background: rgba(59, 130, 246, 0.08);
      }

      .sc-highlight-overlay.grid {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.08);
      }

      .sc-tooltip {
        position: fixed;
        pointer-events: none;
        z-index: 2147483647;
        background: rgba(15, 15, 20, 0.95);
        backdrop-filter: blur(12px);
        color: #e2e8f0;
        font-family: 'Inter', 'SF Pro Text', -apple-system, system-ui, sans-serif;
        font-size: 11px;
        line-height: 1.4;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid rgba(99, 102, 241, 0.3);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        max-width: 320px;
        display: none;
        white-space: nowrap;
      }

      .sc-tooltip.active {
        display: block;
      }

      .sc-tooltip-tag {
        color: #a78bfa;
        font-weight: 600;
        font-size: 12px;
      }

      .sc-tooltip-class {
        color: #6ee7b7;
        font-size: 10px;
        margin-top: 2px;
        max-width: 280px;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .sc-tooltip-dims {
        color: #94a3b8;
        font-size: 10px;
        margin-top: 3px;
      }

      .sc-tooltip-layout {
        display: inline-block;
        background: rgba(99, 102, 241, 0.2);
        color: #a78bfa;
        padding: 1px 6px;
        border-radius: 4px;
        font-size: 9px;
        font-weight: 600;
        text-transform: uppercase;
        margin-top: 3px;
      }

      .sc-tooltip-layout.flex { background: rgba(59, 130, 246, 0.2); color: #93c5fd; }
      .sc-tooltip-layout.grid { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; }

      /* Dimension guides on the overlay */
      .sc-dim-label {
        position: absolute;
        background: rgba(99, 102, 241, 0.9);
        color: white;
        font-family: 'SF Mono', 'Fira Code', monospace;
        font-size: 9px;
        padding: 1px 5px;
        border-radius: 3px;
        white-space: nowrap;
      }

      .sc-dim-width {
        bottom: -16px;
        left: 50%;
        transform: translateX(-50%);
      }

      .sc-dim-height {
        right: -8px;
        top: 50%;
        transform: translateY(-50%) rotate(-90deg);
        transform-origin: center;
      }
    `;
    shadowRoot.appendChild(style);

    // Create highlight overlay
    highlightOverlay = document.createElement('div');
    highlightOverlay.className = 'sc-highlight-overlay';

    const widthLabel = document.createElement('div');
    widthLabel.className = 'sc-dim-label sc-dim-width';
    highlightOverlay.appendChild(widthLabel);

    const heightLabel = document.createElement('div');
    heightLabel.className = 'sc-dim-label sc-dim-height';
    highlightOverlay.appendChild(heightLabel);

    shadowRoot.appendChild(highlightOverlay);

    // Create tooltip
    tooltipOverlay = document.createElement('div');
    tooltipOverlay.className = 'sc-tooltip';
    shadowRoot.appendChild(tooltipOverlay);

    document.documentElement.appendChild(shadowHost);
    return shadowRoot;
  }

  /**
   * Remove the shadow container.
   */
  function removeShadowContainer() {
    if (shadowHost && shadowHost.parentNode) {
      shadowHost.parentNode.removeChild(shadowHost);
    }
    shadowHost = null;
    shadowRoot = null;
    highlightOverlay = null;
    tooltipOverlay = null;
  }

  // ─── Inspector Overlay ─────────────────────────────────────────────

  /**
   * Get the layout type of an element.
   */
  function getLayoutType(element) {
    const display = window.getComputedStyle(element).display;
    if (display.includes('flex')) return 'flex';
    if (display.includes('grid')) return 'grid';
    return 'block';
  }

  /**
   * Update the highlight overlay to cover a given element.
   */
  function updateHighlight(element) {
    if (!highlightOverlay || !element) return;

    const rect = element.getBoundingClientRect();
    const layoutType = getLayoutType(element);

    highlightOverlay.style.top = `${rect.top}px`;
    highlightOverlay.style.left = `${rect.left}px`;
    highlightOverlay.style.width = `${rect.width}px`;
    highlightOverlay.style.height = `${rect.height}px`;
    highlightOverlay.className = `sc-highlight-overlay active ${layoutType}`;

    // Update dimension labels
    const widthLabel = highlightOverlay.querySelector('.sc-dim-width');
    const heightLabel = highlightOverlay.querySelector('.sc-dim-height');
    if (widthLabel) widthLabel.textContent = `${Math.round(rect.width)}`;
    if (heightLabel) heightLabel.textContent = `${Math.round(rect.height)}`;
  }

  /**
   * Update the tooltip with element information.
   */
  function updateTooltip(element, mouseX, mouseY) {
    if (!tooltipOverlay || !element) return;

    const rect = element.getBoundingClientRect();
    const layoutType = getLayoutType(element);
    const tag = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : '';
    const classes = element.className && typeof element.className === 'string'
      ? element.className.trim().split(/\s+/).slice(0, 3).map(c => `.${c}`).join('')
      : '';

    tooltipOverlay.innerHTML = `
      <div class="sc-tooltip-tag">&lt;${tag}${id}&gt;</div>
      ${classes ? `<div class="sc-tooltip-class">${classes}</div>` : ''}
      <div class="sc-tooltip-dims">${Math.round(rect.width)} × ${Math.round(rect.height)} px</div>
      ${layoutType !== 'block' ? `<span class="sc-tooltip-layout ${layoutType}">${layoutType}</span>` : ''}
    `;
    tooltipOverlay.classList.add('active');

    // Position tooltip near mouse, but keep it on screen
    let tooltipX = mouseX + 16;
    let tooltipY = mouseY + 16;

    const tooltipRect = tooltipOverlay.getBoundingClientRect();
    if (tooltipX + tooltipRect.width > window.innerWidth - 10) {
      tooltipX = mouseX - tooltipRect.width - 16;
    }
    if (tooltipY + tooltipRect.height > window.innerHeight - 10) {
      tooltipY = mouseY - tooltipRect.height - 16;
    }

    tooltipOverlay.style.left = `${tooltipX}px`;
    tooltipOverlay.style.top = `${tooltipY}px`;
  }

  /**
   * Hide the overlay and tooltip.
   */
  function hideOverlay() {
    if (highlightOverlay) highlightOverlay.classList.remove('active');
    if (tooltipOverlay) tooltipOverlay.classList.remove('active');
  }

  // ─── Event Handlers ────────────────────────────────────────────────

  function onMouseMove(e) {
    if (!inspectorActive) return;

    // Throttle to ~60fps
    if (throttleTimer) return;
    throttleTimer = setTimeout(() => { throttleTimer = null; }, 16);

    const target = e.target;

    // Don't highlight our own elements
    if (target === shadowHost || target.hasAttribute('data-styleclone')) return;

    if (target !== lastHoveredElement) {
      lastHoveredElement = target;
      updateHighlight(target);
    }

    updateTooltip(target, e.clientX, e.clientY);
  }

  function onMouseClick(e) {
    if (!inspectorActive) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const target = e.target;
    if (target === shadowHost || target.hasAttribute('data-styleclone')) return;

    selectedElement = target;

    // Update overlay to show selected state
    if (highlightOverlay) {
      highlightOverlay.classList.add('selected');
    }

    // Extract element data and send to service worker
    const Extractor = window.StyleCloneExtractor;
    if (Extractor) {
      const elementData = Extractor.extractElement(target);
      chrome.runtime.sendMessage({
        type: 'ELEMENT_SELECTED',
        data: elementData,
      });
    }
  }

  function onKeyDown(e) {
    // ESC to deactivate inspector
    if (e.key === 'Escape' && inspectorActive) {
      deactivateInspector();
      chrome.runtime.sendMessage({ type: 'INSPECTOR_DEACTIVATED' });
    }
  }

  // ─── Inspector Control ─────────────────────────────────────────────

  /**
   * Activate the element inspector overlay.
   */
  function activateInspector() {
    if (inspectorActive) return;
    inspectorActive = true;

    createShadowContainer();

    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onMouseClick, true);
    document.addEventListener('keydown', onKeyDown, true);

    // Change cursor
    document.body.style.cursor = 'crosshair';
  }

  /**
   * Deactivate the element inspector overlay.
   */
  function deactivateInspector() {
    inspectorActive = false;
    lastHoveredElement = null;

    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onMouseClick, true);
    document.removeEventListener('keydown', onKeyDown, true);

    hideOverlay();
    document.body.style.cursor = '';
  }

  // ─── Style Injection (for live modifications) ──────────────────────

  let injectedStyleEl = null;
  let styleOverrides = {};

  /**
   * Get or create the injected <style> element for overrides.
   */
  function getInjectedStyleElement() {
    if (injectedStyleEl && document.head.contains(injectedStyleEl)) {
      return injectedStyleEl;
    }
    injectedStyleEl = document.createElement('style');
    injectedStyleEl.setAttribute('data-styleclone', 'overrides');
    injectedStyleEl.setAttribute('id', 'styleclone-overrides');
    document.head.appendChild(injectedStyleEl);
    return injectedStyleEl;
  }

  /**
   * Apply style overrides to the page.
   * @param {Object} overrides - { selector: { property: value, ... }, ... }
   */
  function applyStyleOverrides(overrides) {
    styleOverrides = { ...styleOverrides, ...overrides };
    const styleEl = getInjectedStyleElement();

    let css = '';
    for (const [selector, props] of Object.entries(styleOverrides)) {
      const declarations = Object.entries(props)
        .map(([prop, value]) => `  ${prop}: ${value} !important;`)
        .join('\n');
      css += `${selector} {\n${declarations}\n}\n\n`;
    }

    styleEl.textContent = css;
  }

  /**
   * Override a CSS variable on :root.
   */
  function overrideCSSVariable(name, value) {
    const overrides = styleOverrides[':root'] || {};
    overrides[name] = value;
    applyStyleOverrides({ ':root': overrides });
  }

  /**
   * Clear all style overrides.
   */
  function clearOverrides() {
    styleOverrides = {};
    if (injectedStyleEl) {
      injectedStyleEl.textContent = '';
    }
  }

  /**
   * Remove a specific override.
   */
  function removeOverride(selector, property) {
    if (styleOverrides[selector]) {
      delete styleOverrides[selector][property];
      if (Object.keys(styleOverrides[selector]).length === 0) {
        delete styleOverrides[selector];
      }
      // Re-apply remaining overrides
      applyStyleOverrides({});
    }
  }

  // ─── Message Handling ──────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const { type, data } = message;

    switch (type) {
      case 'EXTRACT_FULL_PAGE': {
        // Run in an async IIFE to allow awaiting the screenshot
        (async () => {
          try {
            const Extractor = window.StyleCloneExtractor;
            if (Extractor) {
              const themeData = Extractor.extractAll(data?.options || {});
              
              // Capture screenshot if utils exist
              const ScreenshotUtils = window.StyleCloneScreenshotUtils;
              if (ScreenshotUtils) {
                const screenshotBase64 = await ScreenshotUtils.captureFullPage();
                if (screenshotBase64) {
                  themeData.screenshot = screenshotBase64;
                }
              }
              
              sendResponse({ success: true, data: themeData });
            } else {
              sendResponse({ success: false, error: 'Style extractor not loaded' });
            }
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
        })();
        return true; // Async response
      }

      case 'EXTRACT_SCREENSHOT_ONLY': {
        (async () => {
          try {
            const ScreenshotUtils = window.StyleCloneScreenshotUtils;
            if (ScreenshotUtils) {
              const screenshotBase64 = await ScreenshotUtils.captureFullPage();
              if (screenshotBase64) {
                sendResponse({ success: true, data: screenshotBase64 });
              } else {
                sendResponse({ success: false, error: 'Screenshot capture returned null' });
              }
            } else {
              sendResponse({ success: false, error: 'ScreenshotUtils not loaded' });
            }
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
        })();
        return true;
      }

      case 'EXTRACT_ELEMENT': {
        if (!selectedElement) {
          sendResponse({ success: false, error: 'No element selected' });
          return;
        }
        try {
          const Extractor = window.StyleCloneExtractor;
          const elementData = Extractor.extractElement(selectedElement);
          sendResponse({ success: true, data: elementData });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
        return true;
      }

      case 'ACTIVATE_INSPECTOR': {
        activateInspector();
        sendResponse({ success: true });
        break;
      }

      case 'DEACTIVATE_INSPECTOR': {
        deactivateInspector();
        sendResponse({ success: true });
        break;
      }

      case 'TOGGLE_INSPECTOR': {
        if (inspectorActive) {
          deactivateInspector();
        } else {
          activateInspector();
        }
        sendResponse({ success: true, active: inspectorActive });
        break;
      }

      case 'APPLY_OVERRIDES': {
        applyStyleOverrides(data.overrides);
        sendResponse({ success: true });
        break;
      }

      case 'OVERRIDE_CSS_VARIABLE': {
        overrideCSSVariable(data.name, data.value);
        sendResponse({ success: true });
        break;
      }

      case 'CLEAR_OVERRIDES': {
        clearOverrides();
        sendResponse({ success: true });
        break;
      }

      case 'REMOVE_OVERRIDE': {
        removeOverride(data.selector, data.property);
        sendResponse({ success: true });
        break;
      }

      case 'GET_ELEMENT_STYLES': {
        try {
          const element = document.querySelector(data.selector);
          if (element) {
            const Extractor = window.StyleCloneExtractor;
            const styles = Extractor.getNonDefaultStyles(element);
            sendResponse({ success: true, data: styles });
          } else {
            sendResponse({ success: false, error: 'Element not found' });
          }
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
        return true;
      }

      case 'PING': {
        sendResponse({ success: true, injected: true });
        break;
      }

      default:
        sendResponse({ success: false, error: `Unknown message type: ${type}` });
    }
  });

  // Notify the service worker that the content script is ready
  chrome.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' });

})();
