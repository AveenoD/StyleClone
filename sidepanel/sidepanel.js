/**
 * StyleClone — Side Panel Script
 * Manages the theme editor UI: tab navigation, theme data rendering,
 * color/font/layout/spacing display, CSS variable editing,
 * export functionality, and saved themes management.
 */

(function () {
  'use strict';

  // ─── State ───────────────────────────────────────────────────────

  let currentThemeData = null;
  let currentTabId = null;
  let activeTab = 'colors';
  let activeExportFormat = 'css-vars';
  let selectedElementData = null;

  // ─── DOM References ──────────────────────────────────────────────

  const els = {
    // Header
    captureBtn: document.getElementById('captureBtn'),
    inspectBtn: document.getElementById('inspectBtn'),

    // Page info
    pageInfo: document.getElementById('pageInfo'),
    pageFavicon: document.getElementById('pageFavicon'),
    pageTitle: document.getElementById('pageTitle'),
    pageUrl: document.getElementById('pageUrl'),
    extractionTime: document.getElementById('extractionTime'),

    // Tabs
    mainTabs: document.getElementById('mainTabs'),

    // Colors
    colorsEmpty: document.getElementById('colorsEmpty'),
    colorsContent: document.getElementById('colorsContent'),
    colorCount: document.getElementById('colorCount'),
    bgColors: document.getElementById('bgColors'),
    textColors: document.getElementById('textColors'),
    accentColors: document.getElementById('accentColors'),
    borderColors: document.getElementById('borderColors'),
    allColors: document.getElementById('allColors'),

    // Fonts
    fontsEmpty: document.getElementById('fontsEmpty'),
    fontsContent: document.getElementById('fontsContent'),
    customFontCount: document.getElementById('customFontCount'),
    systemFontCount: document.getElementById('systemFontCount'),
    customFontList: document.getElementById('customFontList'),
    systemFontList: document.getElementById('systemFontList'),
    customFontsSection: document.getElementById('customFontsSection'),
    systemFontsSection: document.getElementById('systemFontsSection'),
    googleFontsSection: document.getElementById('googleFontsSection'),
    googleFontsList: document.getElementById('googleFontsList'),

    // Layout
    layoutEmpty: document.getElementById('layoutEmpty'),
    layoutContent: document.getElementById('layoutContent'),
    layoutSummary: document.getElementById('layoutSummary'),
    domTree: document.getElementById('domTree'),
    expandAllBtn: document.getElementById('expandAllBtn'),

    // Spacing
    spacingEmpty: document.getElementById('spacingEmpty'),
    spacingContent: document.getElementById('spacingContent'),
    spacingScale: document.getElementById('spacingScale'),

    // Variables
    variablesEmpty: document.getElementById('variablesEmpty'),
    variablesContent: document.getElementById('variablesContent'),
    variableSearch: document.getElementById('variableSearch'),
    variableCount: document.getElementById('variableCount'),
    variablesList: document.getElementById('variablesList'),

    // Screenshot
    screenshotEmpty: document.getElementById('screenshotEmpty'),
    screenshotContent: document.getElementById('screenshotContent'),
    screenshotPreview: document.getElementById('screenshotPreview'),
    downloadScreenshotBtn: document.getElementById('downloadScreenshotBtn'),
    manualCaptureScreenshotBtn: document.getElementById('manualCaptureScreenshotBtn'),

    // Export
    exportEmpty: document.getElementById('exportEmpty'),
    exportContent: document.getElementById('exportContent'),
    exportCode: document.getElementById('exportCode'),
    copyExportBtn: document.getElementById('copyExportBtn'),
    downloadExportBtn: document.getElementById('downloadExportBtn'),
    themeNameInput: document.getElementById('themeNameInput'),
    saveThemeBtn: document.getElementById('saveThemeBtn'),
    savedThemeCount: document.getElementById('savedThemeCount'),
    savedThemesList: document.getElementById('savedThemesList'),

    // Element panel
    elementPanel: document.getElementById('elementPanel'),
    selectedElementTag: document.getElementById('selectedElementTag'),
    selectedElementId: document.getElementById('selectedElementId'),
    closeElementPanel: document.getElementById('closeElementPanel'),
    elementPanelBody: document.getElementById('elementPanelBody'),
  };

  // ─── Initialize ──────────────────────────────────────────────────

  async function init() {
    setupTabNavigation();
    setupEventListeners();
    await getCurrentTab();
    await loadSavedThemes();

    // Try to get existing theme data for the current tab
    const response = await sendMessage({
      type: 'GET_CURRENT_THEME',
      data: { tabId: currentTabId },
    });

    if (response?.success && response.data) {
      updateThemeDisplay(response.data);
    }
  }

  async function getCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      currentTabId = tab?.id;
    } catch (e) {
      console.error('Failed to get current tab:', e);
    }
  }

  // ─── Tab Navigation ──────────────────────────────────────────────

  function setupTabNavigation() {
    els.mainTabs.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('.sc-tab');
      if (!tabBtn) return;

      const tabId = tabBtn.dataset.tab;
      switchTab(tabId);
    });
  }

  function switchTab(tabId) {
    activeTab = tabId;

    // Update tab buttons
    els.mainTabs.querySelectorAll('.sc-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    // Update tab panels
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabId}`);
    });
  }

  // ─── Event Listeners ────────────────────────────────────────────

  function setupEventListeners() {
    // Capture
    els.captureBtn.addEventListener('click', handleCapture);

    // Inspect
    els.inspectBtn.addEventListener('click', handleToggleInspect);

    // Export format selection
    document.querySelectorAll('.export-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.export-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeExportFormat = btn.dataset.format;
        updateExportPreview();
      });
    });

    // Copy export
    els.copyExportBtn.addEventListener('click', handleCopyExport);

    // Download export
    els.downloadExportBtn.addEventListener('click', handleDownloadExport);

    // Save theme
    els.saveThemeBtn.addEventListener('click', handleSaveTheme);

    // Manual screenshot capture
    els.manualCaptureScreenshotBtn?.addEventListener('click', handleManualScreenshotCapture);

    // Close element panel
    els.closeElementPanel.addEventListener('click', () => {
      els.elementPanel.classList.add('hidden');
    });

    // Variable search
    els.variableSearch.addEventListener('input', (e) => {
      filterVariables(e.target.value);
    });

    // Expand all (DOM tree)
    els.expandAllBtn?.addEventListener('click', () => {
      const allChildren = els.domTree.querySelectorAll('.tree-children');
      const allToggles = els.domTree.querySelectorAll('.tree-toggle');
      const shouldExpand = allChildren[0] && !allChildren[0].classList.contains('expanded');

      allChildren.forEach((c) => c.classList.toggle('expanded', shouldExpand));
      allToggles.forEach((t) => {
        if (!t.classList.contains('empty')) {
          t.classList.toggle('expanded', shouldExpand);
        }
      });
      els.expandAllBtn.textContent = shouldExpand ? 'Collapse All' : 'Expand All';
    });
  }

  // ─── Capture Handler ────────────────────────────────────────────

  async function handleCapture() {
    els.captureBtn.disabled = true;
    els.captureBtn.textContent = 'Capturing...';

    try {
      const response = await sendMessage({
        type: 'CAPTURE_PAGE',
        data: { tabId: currentTabId },
      });

      if (response?.success && response.data) {
        updateThemeDisplay(response.data);
      } else {
        console.error('Capture failed:', response?.error);
      }
    } catch (error) {
      console.error('Capture error:', error);
    } finally {
      els.captureBtn.disabled = false;
      els.captureBtn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
          <path d="M2 4.5A2.5 2.5 0 014.5 2H6V3.5H4.5A1 1 0 003.5 4.5V6H2V4.5zM10 2h1.5A2.5 2.5 0 0114 4.5V6h-1.5V4.5a1 1 0 00-1-1H10V2zM2 10v1.5A2.5 2.5 0 004.5 14H6v-1.5H4.5a1 1 0 01-1-1V10H2zM12.5 10v1.5a1 1 0 01-1 1H10V14h1.5a2.5 2.5 0 002.5-2.5V10h-1.5z" fill="currentColor"/>
        </svg> Capture`;
    }
  }

  async function handleManualScreenshotCapture() {
    if (!els.manualCaptureScreenshotBtn) return;
    
    const originalText = els.manualCaptureScreenshotBtn.textContent;
    els.manualCaptureScreenshotBtn.disabled = true;
    els.manualCaptureScreenshotBtn.textContent = 'Capturing... Please wait...';

    try {
      const response = await sendMessage({
        type: 'CAPTURE_FULL_SCREENSHOT',
        data: { tabId: currentTabId },
      });

      if (response?.success && response.data) {
        if (!currentThemeData) {
           currentThemeData = { meta: { title: 'Screenshot', url: '' } };
        }
        currentThemeData.screenshot = response.data;
        renderScreenshot(response.data);
        updateExportPreview(); // Re-generate JSON with screenshot
      } else {
        console.error('Screenshot capture failed:', response?.error);
        alert('Screenshot failed: ' + (response?.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Screenshot capture error:', error);
      alert('Screenshot error: ' + error.message);
    } finally {
      els.manualCaptureScreenshotBtn.disabled = false;
      els.manualCaptureScreenshotBtn.textContent = originalText;
    }
  }

  // ─── Inspector Toggle ───────────────────────────────────────────

  async function handleToggleInspect() {
    const response = await sendMessage({
      type: 'TOGGLE_INSPECTOR',
      data: { tabId: currentTabId },
    });

    if (response?.success) {
      els.inspectBtn.classList.toggle('active', response.active);
      els.inspectBtn.style.color = response.active ? 'var(--sc-accent-primary)' : '';
    }
  }

  // ─── Theme Display Update ──────────────────────────────────────

  function updateThemeDisplay(themeData) {
    currentThemeData = themeData;

    // Page info
    updatePageInfo(themeData.meta);

    // Colors tab
    renderColors(themeData.colors);

    // Fonts tab
    renderFonts(themeData.fonts);

    // Layout tab
    renderLayout(themeData.domTree, themeData);

    // Spacing tab
    renderSpacing(themeData.spacingScale);

    // Variables tab
    renderVariables(themeData.cssVariables);

    // Screenshot tab
    renderScreenshot(themeData.screenshot);

    // Export tab
    showElement(els.exportContent);
    hideElement(els.exportEmpty);
    updateExportPreview();

    // Theme name suggestion
    els.themeNameInput.placeholder = themeData.meta?.title || 'Theme name...';
  }

  // ─── Screenshot Rendering ───────────────────────────────────────

  function renderScreenshot(screenshotBase64) {
    if (!screenshotBase64) {
      hideElement(els.screenshotContent);
      showElement(els.screenshotEmpty);
      return;
    }

    showElement(els.screenshotContent);
    hideElement(els.screenshotEmpty);
    els.screenshotPreview.src = screenshotBase64;

    els.downloadScreenshotBtn.onclick = () => {
      const a = document.createElement('a');
      a.href = screenshotBase64;
      a.download = `styleclone_screenshot_${Date.now()}.jpg`;
      a.click();
    };
  }

  // ─── Page Info ──────────────────────────────────────────────────

  function updatePageInfo(meta) {
    if (!meta) return;

    els.pageInfo.classList.remove('hidden');
    els.pageFavicon.src = meta.favicon || '';
    els.pageFavicon.onerror = () => { els.pageFavicon.style.display = 'none'; };
    els.pageTitle.textContent = meta.title || 'Untitled';
    els.pageUrl.textContent = meta.url || '';
    els.extractionTime.textContent = `${currentThemeData?.stats?.extractionTimeMs || 0}ms`;
  }

  // ─── Colors Rendering ──────────────────────────────────────────

  function renderColors(colorsData) {
    if (!colorsData || !colorsData.all || colorsData.all.length === 0) return;

    showElement(els.colorsContent);
    hideElement(els.colorsEmpty);

    els.colorCount.textContent = colorsData.count;

    // Render categories
    const categories = colorsData.categories || {};
    renderColorSwatches(els.bgColors.querySelector('.color-swatches'), categories.backgrounds || []);
    renderColorSwatches(els.textColors.querySelector('.color-swatches'), categories.texts || []);
    renderColorSwatches(els.accentColors.querySelector('.color-swatches'), categories.accents || []);
    renderColorSwatches(els.borderColors.querySelector('.color-swatches'), categories.borders || []);
    renderColorSwatches(els.allColors.querySelector('.color-swatches'), colorsData.all.slice(0, 30));

    // Hide empty categories
    [els.bgColors, els.textColors, els.accentColors, els.borderColors].forEach((cat) => {
      const swatches = cat.querySelector('.color-swatches');
      cat.style.display = swatches.children.length === 0 ? 'none' : '';
    });
  }

  function renderColorSwatches(container, colors) {
    container.innerHTML = '';

    for (const colorEntry of colors) {
      const hex = colorEntry.hex;
      if (!hex) continue;

      const item = document.createElement('div');
      item.className = 'color-swatch-item';

      const box = document.createElement('div');
      box.className = 'color-swatch-box';
      box.style.backgroundColor = hex;

      const label = document.createElement('span');
      label.className = 'color-swatch-label';
      label.textContent = hex;

      const count = document.createElement('span');
      count.className = 'color-swatch-count';
      count.textContent = `×${colorEntry.count}`;

      item.appendChild(box);
      item.appendChild(label);
      item.appendChild(count);

      // Click to copy
      item.addEventListener('click', () => {
        copyToClipboard(hex);
        label.textContent = 'Copied!';
        setTimeout(() => { label.textContent = hex; }, 1000);
      });

      container.appendChild(item);
    }
  }

  // ─── Fonts Rendering ───────────────────────────────────────────

  function renderFonts(fontsData) {
    if (!fontsData || !fontsData.all || fontsData.all.length === 0) return;

    showElement(els.fontsContent);
    hideElement(els.fontsEmpty);

    const categories = fontsData.categories || {};

    // Custom fonts
    const customFonts = categories.custom || [];
    els.customFontCount.textContent = customFonts.length;
    renderFontList(els.customFontList, customFonts);
    els.customFontsSection.style.display = customFonts.length === 0 ? 'none' : '';

    // System fonts
    const systemFonts = [...(categories.system || []), ...(categories.generic || [])];
    els.systemFontCount.textContent = systemFonts.length;
    renderFontList(els.systemFontList, systemFonts);
    els.systemFontsSection.style.display = systemFonts.length === 0 ? 'none' : '';

    // Google Fonts
    const googleFonts = fontsData.googleFonts || [];
    if (googleFonts.length > 0) {
      els.googleFontsSection.style.display = '';
      renderGoogleFonts(googleFonts);
    } else {
      els.googleFontsSection.style.display = 'none';
    }
  }

  function renderFontList(container, fonts) {
    container.innerHTML = '';

    for (const font of fonts) {
      const card = document.createElement('div');
      card.className = 'font-card';

      const header = document.createElement('div');
      header.className = 'font-card-header';

      const name = document.createElement('span');
      name.className = 'font-family-name';
      name.textContent = font.family;

      const usage = document.createElement('span');
      usage.className = 'font-usage-count';
      usage.textContent = `${font.count} uses`;

      header.appendChild(name);
      header.appendChild(usage);

      const specimen = document.createElement('div');
      specimen.className = 'font-specimen';
      specimen.style.fontFamily = `"${font.family}", sans-serif`;
      specimen.textContent = 'The quick brown fox jumps over the lazy dog';

      const weights = document.createElement('div');
      weights.className = 'font-weights';

      for (const w of font.weights) {
        const badge = document.createElement('span');
        badge.className = 'font-weight-badge';
        badge.textContent = w;
        weights.appendChild(badge);
      }

      card.appendChild(header);
      card.appendChild(specimen);
      card.appendChild(weights);

      // Click to copy font-family
      card.addEventListener('click', () => {
        copyToClipboard(`font-family: "${font.family}";`);
        name.textContent = '✓ Copied!';
        setTimeout(() => { name.textContent = font.family; }, 1000);
      });

      container.appendChild(card);
    }
  }

  function renderGoogleFonts(fonts) {
    els.googleFontsList.innerHTML = '';

    for (const font of fonts) {
      const item = document.createElement('div');
      item.className = 'google-font-item';

      const nameEl = document.createElement('span');
      nameEl.className = 'google-font-name';
      nameEl.textContent = font.family;

      const copyEl = document.createElement('span');
      copyEl.className = 'google-font-copy';
      copyEl.textContent = 'Copy import';
      copyEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const importStr = `@import url('https://fonts.googleapis.com/css2?family=${font.family.replace(/ /g, '+')}${font.weights.length > 0 ? ':wght@' + font.weights.join(';') : ''}&display=swap');`;
        copyToClipboard(importStr);
        copyEl.textContent = '✓ Copied!';
        setTimeout(() => { copyEl.textContent = 'Copy import'; }, 1000);
      });

      item.appendChild(nameEl);
      item.appendChild(copyEl);
      els.googleFontsList.appendChild(item);
    }
  }

  // ─── Layout Rendering ──────────────────────────────────────────

  function renderLayout(domTree, themeData) {
    if (!domTree) return;

    showElement(els.layoutContent);
    hideElement(els.layoutEmpty);

    // Layout summary
    renderLayoutSummary(domTree);

    // DOM tree
    renderDOMTree(domTree);
  }

  function renderLayoutSummary(tree) {
    // Count layout types
    const counts = { flex: 0, grid: 0, absolute: 0, fixed: 0 };

    function countNodes(node) {
      if (!node) return;
      const display = node.styles?.display;
      const position = node.styles?.position;

      if (display?.includes('flex')) counts.flex++;
      if (display?.includes('grid')) counts.grid++;
      if (position === 'absolute') counts.absolute++;
      if (position === 'fixed') counts.fixed++;

      if (node.children) {
        node.children.forEach(countNodes);
      }
    }

    countNodes(tree);

    els.layoutSummary.innerHTML = `
      <div class="layout-stat">
        <span class="layout-stat-value">${counts.flex}</span>
        <span class="layout-stat-label">Flex Containers</span>
      </div>
      <div class="layout-stat">
        <span class="layout-stat-value">${counts.grid}</span>
        <span class="layout-stat-label">Grid Containers</span>
      </div>
      <div class="layout-stat">
        <span class="layout-stat-value">${counts.absolute}</span>
        <span class="layout-stat-label">Absolute Elements</span>
      </div>
      <div class="layout-stat">
        <span class="layout-stat-value">${counts.fixed}</span>
        <span class="layout-stat-label">Fixed Elements</span>
      </div>
    `;
  }

  function renderDOMTree(tree) {
    els.domTree.innerHTML = '';
    if (!tree) return;

    const rootNode = createTreeNode(tree, 0);
    els.domTree.appendChild(rootNode);
  }

  function createTreeNode(node, depth) {
    if (!node || depth > 10) return document.createDocumentFragment();

    const container = document.createElement('div');
    container.className = 'tree-node';
    if (depth === 0) container.style.marginLeft = '0';

    const header = document.createElement('div');
    header.className = 'tree-node-header';

    // Toggle
    const toggle = document.createElement('span');
    toggle.className = `tree-toggle ${(!node.children || node.children.length === 0) ? 'empty' : ''}`;
    toggle.textContent = '▶';

    // Tag
    const tag = document.createElement('span');
    tag.className = 'tree-tag';
    tag.textContent = node.tagName;

    header.appendChild(toggle);
    header.appendChild(tag);

    // ID
    if (node.id) {
      const idEl = document.createElement('span');
      idEl.className = 'tree-id';
      idEl.textContent = `#${node.id}`;
      header.appendChild(idEl);
    }

    // Classes (first 2)
    if (node.classes && node.classes.length > 0) {
      const classEl = document.createElement('span');
      classEl.className = 'tree-class';
      classEl.textContent = '.' + node.classes.slice(0, 2).join('.');
      header.appendChild(classEl);
    }

    // Layout badge
    const display = node.styles?.display;
    if (display?.includes('flex') || display?.includes('grid')) {
      const badge = document.createElement('span');
      badge.className = `tree-layout-badge ${display.includes('flex') ? 'flex' : 'grid'}`;
      badge.textContent = display.includes('flex') ? 'flex' : 'grid';
      header.appendChild(badge);
    }

    // Dimensions
    if (node.rect) {
      const dims = document.createElement('span');
      dims.className = 'tree-dims';
      dims.textContent = `${node.rect.width}×${node.rect.height}`;
      header.appendChild(dims);
    }

    container.appendChild(header);

    // Children
    if (node.children && node.children.length > 0) {
      const children = document.createElement('div');
      children.className = 'tree-children';

      // Only render first 20 children to prevent performance issues
      const childrenToRender = node.children.slice(0, 20);
      for (const child of childrenToRender) {
        children.appendChild(createTreeNode(child, depth + 1));
      }

      if (node.children.length > 20) {
        const more = document.createElement('div');
        more.className = 'tree-node-header';
        more.style.color = 'var(--sc-text-tertiary)';
        more.style.fontStyle = 'italic';
        more.textContent = `... +${node.children.length - 20} more`;
        children.appendChild(more);
      }

      container.appendChild(children);

      // Toggle behavior
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        toggle.classList.toggle('expanded');
        children.classList.toggle('expanded');
      });

      // Expand first level
      if (depth < 1) {
        toggle.classList.add('expanded');
        children.classList.add('expanded');
      }
    }

    // Click to select element
    header.addEventListener('click', () => {
      if (node.selector) {
        sendMessage({
          type: 'GET_ELEMENT_STYLES',
          data: { tabId: currentTabId, selector: node.selector },
        });
      }
    });

    return container;
  }

  // ─── Spacing Rendering ─────────────────────────────────────────

  function renderSpacing(spacingScale) {
    if (!spacingScale || spacingScale.length === 0) return;

    showElement(els.spacingContent);
    hideElement(els.spacingEmpty);

    els.spacingScale.innerHTML = '';

    const maxValue = Math.max(...spacingScale.map((s) => s.pixelValue));

    for (const spacing of spacingScale) {
      const item = document.createElement('div');
      item.className = 'spacing-item';

      const value = document.createElement('span');
      value.className = 'spacing-value';
      value.textContent = spacing.value;

      const barContainer = document.createElement('div');
      barContainer.style.cssText = 'flex: 1; min-width: 0;';

      const bar = document.createElement('div');
      bar.className = 'spacing-bar';
      bar.style.width = `${Math.max(4, (spacing.pixelValue / maxValue) * 100)}%`;

      barContainer.appendChild(bar);

      const count = document.createElement('span');
      count.className = 'spacing-count';
      count.textContent = `×${spacing.count}`;

      const types = document.createElement('div');
      types.className = 'spacing-types';
      for (const t of spacing.types) {
        const badge = document.createElement('span');
        badge.className = `spacing-type-badge ${t}`;
        badge.textContent = t;
        types.appendChild(badge);
      }

      item.appendChild(value);
      item.appendChild(barContainer);
      item.appendChild(count);
      item.appendChild(types);

      // Click to copy
      item.addEventListener('click', () => {
        copyToClipboard(spacing.value);
        value.textContent = '✓';
        setTimeout(() => { value.textContent = spacing.value; }, 1000);
      });

      els.spacingScale.appendChild(item);
    }
  }

  // ─── Variables Rendering ────────────────────────────────────────

  function renderVariables(variables) {
    if (!variables || variables.length === 0) return;

    showElement(els.variablesContent);
    hideElement(els.variablesEmpty);
    els.variableCount.textContent = variables.length;

    renderVariableList(variables);
  }

  function renderVariableList(variables) {
    els.variablesList.innerHTML = '';

    for (const variable of variables) {
      const item = document.createElement('div');
      item.className = 'variable-item';
      item.dataset.name = variable.name.toLowerCase();

      // Color preview if value looks like a color
      const isColor = /^(#|rgb|hsl)/.test(variable.value.trim());
      if (isColor) {
        const colorPreview = document.createElement('div');
        colorPreview.className = 'variable-color-preview';
        colorPreview.style.backgroundColor = variable.value;
        item.appendChild(colorPreview);
      }

      const name = document.createElement('span');
      name.className = 'variable-name';
      name.textContent = variable.name;

      const value = document.createElement('span');
      value.className = 'variable-value';
      value.textContent = variable.value;
      value.title = variable.value;

      item.appendChild(name);
      item.appendChild(value);

      // Click to copy
      item.addEventListener('click', () => {
        copyToClipboard(`var(${variable.name})`);
        name.textContent = '✓ Copied!';
        setTimeout(() => { name.textContent = variable.name; }, 1000);
      });

      // Double-click to edit (for color variables)
      if (isColor) {
        item.addEventListener('dblclick', () => {
          const input = document.createElement('input');
          input.type = 'color';
          input.value = variable.value;
          input.style.cssText = 'position:absolute;opacity:0;pointer-events:none;';
          document.body.appendChild(input);
          input.click();

          input.addEventListener('input', (e) => {
            const newValue = e.target.value;
            value.textContent = newValue;
            item.querySelector('.variable-color-preview').style.backgroundColor = newValue;

            // Apply live override
            sendMessage({
              type: 'OVERRIDE_CSS_VARIABLE',
              data: { tabId: currentTabId, name: variable.name, value: newValue },
            });
          });

          input.addEventListener('change', () => {
            document.body.removeChild(input);
          });
        });
      }

      els.variablesList.appendChild(item);
    }
  }

  function filterVariables(query) {
    const q = query.toLowerCase().trim();
    const items = els.variablesList.querySelectorAll('.variable-item');

    items.forEach((item) => {
      const name = item.dataset.name || '';
      item.style.display = !q || name.includes(q) ? '' : 'none';
    });
  }

  // ─── Export ─────────────────────────────────────────────────────

  function updateExportPreview() {
    if (!currentThemeData) return;

    const code = generateExport(activeExportFormat, currentThemeData);
    els.exportCode.textContent = code;
  }

  function generateExport(format, themeData) {
    switch (format) {
      case 'css-vars':
        return generateCSSVariablesExport(themeData);
      case 'full-css':
        return generateFullCSSExport(themeData);
      case 'html-css':
        return generateHTMLCSSExport(themeData);
      case 'json':
        return generateJSONExport(themeData);
      default:
        return '/* Select a format */';
    }
  }

  function generateCSSVariablesExport(themeData) {
    let css = '/* ═══ StyleClone — CSS Variables Export ═══ */\n';
    css += `/* Source: ${themeData.meta?.url || 'Unknown'} */\n`;
    css += `/* Captured: ${themeData.meta?.capturedAt || new Date().toISOString()} */\n\n`;

    css += ':root {\n';

    // Colors
    css += '  /* ── Colors ──────────────────────────── */\n';
    const colors = themeData.colors?.all || [];
    const topColors = colors.slice(0, 20);

    topColors.forEach((c, i) => {
      const label = i === 0 ? 'primary' : i === 1 ? 'secondary' : i === 2 ? 'accent' : `color-${i + 1}`;
      css += `  --sc-${label}: ${c.hex};\n`;
    });

    css += '\n';

    // Fonts
    css += '  /* ── Typography ────────────────────────── */\n';
    const fonts = themeData.fonts?.all || [];
    if (fonts.length > 0) {
      css += `  --sc-font-primary: "${fonts[0].family}", sans-serif;\n`;
      if (fonts.length > 1) {
        css += `  --sc-font-secondary: "${fonts[1].family}", sans-serif;\n`;
      }
    }

    css += '\n';

    // Spacing
    css += '  /* ── Spacing ──────────────────────────── */\n';
    const spacing = themeData.spacingScale || [];
    spacing.slice(0, 10).forEach((s, i) => {
      css += `  --sc-space-${i + 1}: ${s.value};\n`;
    });

    // Original CSS variables
    const variables = themeData.cssVariables || [];
    if (variables.length > 0) {
      css += '\n  /* ── Original CSS Variables ──────────── */\n';
      variables.forEach((v) => {
        css += `  ${v.name}: ${v.value};\n`;
      });
    }

    css += '}\n';

    // Google Fonts import
    const googleFonts = themeData.fonts?.googleFonts || [];
    if (googleFonts.length > 0) {
      css = `/* Google Fonts */\n@import url('https://fonts.googleapis.com/css2?${googleFonts.map(f => `family=${f.family.replace(/ /g, '+')}${f.weights.length ? ':wght@' + f.weights.join(';') : ''}`).join('&')}&display=swap');\n\n` + css;
    }

    return css;
  }

  function generateFullCSSExport(themeData) {
    let css = '/* ═══ StyleClone — Full CSS Export ═══ */\n';
    css += `/* Source: ${themeData.meta?.url || 'Unknown'} */\n\n`;

    // Walk the DOM tree and generate CSS rules
    const tree = themeData.domTree;
    if (!tree) return css + '/* No DOM tree data */';

    function generateRules(node, rules = []) {
      if (!node || !node.styles) return rules;

      const selector = node.selector || node.tagName;
      const styleEntries = Object.entries(node.styles).filter(
        ([, v]) => v && v !== 'none' && v !== 'normal' && v !== 'auto'
      );

      if (styleEntries.length > 0) {
        let rule = `${selector} {\n`;
        styleEntries.forEach(([prop, value]) => {
          rule += `  ${prop}: ${value};\n`;
        });
        rule += '}\n';
        rules.push(rule);
      }

      if (node.children) {
        // Only include first few children to keep output manageable
        node.children.slice(0, 50).forEach((child) => {
          generateRules(child, rules);
        });
      }

      return rules;
    }

    const rules = generateRules(tree);
    css += rules.join('\n');

    return css;
  }

  function generateHTMLCSSExport(themeData) {
    let output = '<!DOCTYPE html>\n<html lang="en">\n<head>\n';
    output += `  <meta charset="UTF-8">\n`;
    output += `  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n`;
    output += `  <title>${themeData.meta?.title || 'StyleClone Export'}</title>\n`;

    // Google Fonts
    const googleFonts = themeData.fonts?.googleFonts || [];
    if (googleFonts.length > 0) {
      output += `  <link rel="preconnect" href="https://fonts.googleapis.com">\n`;
      output += `  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n`;
      output += `  <link href="https://fonts.googleapis.com/css2?${googleFonts.map(f => `family=${f.family.replace(/ /g, '+')}${f.weights.length ? ':wght@' + f.weights.join(';') : ''}`).join('&')}&display=swap" rel="stylesheet">\n`;
    }

    output += '  <style>\n';
    output += generateCSSVariablesExport(themeData);
    output += '  </style>\n';
    output += '</head>\n<body>\n';
    output += '  <!-- Content here -->\n';
    output += '</body>\n</html>';

    return output;
  }

  function generateJSONExport(themeData) {
    const tokens = {
      $schema: 'https://styleclone.dev/schema/v1',
      meta: {
        source: themeData.meta?.url || '',
        title: themeData.meta?.title || '',
        capturedAt: themeData.meta?.capturedAt || '',
      },
      colors: {},
      typography: {},
      spacing: {},
      cssVariables: {},
    };

    // Colors
    const colors = themeData.colors?.all || [];
    colors.slice(0, 20).forEach((c, i) => {
      const label = i === 0 ? 'primary' : i === 1 ? 'secondary' : i === 2 ? 'accent' : `color-${i + 1}`;
      tokens.colors[label] = {
        value: c.hex,
        usage: c.count,
        properties: c.properties,
      };
    });

    // Typography
    const fonts = themeData.fonts?.all || [];
    fonts.forEach((f, i) => {
      tokens.typography[`font-${i + 1}`] = {
        family: f.family,
        weights: f.weights,
        styles: f.styles,
        usage: f.count,
        isCustom: f.isCustom,
      };
    });

    // Spacing
    const spacing = themeData.spacingScale || [];
    spacing.forEach((s, i) => {
      tokens.spacing[`space-${i + 1}`] = {
        value: s.value,
        pixelValue: s.pixelValue,
        usage: s.count,
        types: s.types,
      };
    });

    // CSS Variables
    const variables = themeData.cssVariables || [];
    variables.forEach((v) => {
      tokens.cssVariables[v.name] = v.value;
    });

    return JSON.stringify(tokens, null, 2);
  }

  async function handleCopyExport() {
    if (!currentThemeData) return;

    const code = generateExport(activeExportFormat, currentThemeData);
    await copyToClipboard(code);

    els.copyExportBtn.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M2 6l3 3 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg> Copied!`;
    setTimeout(() => {
      els.copyExportBtn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.2"/>
          <path d="M8.5 3.5V2a1 1 0 00-1-1H2a1 1 0 00-1 1v5.5a1 1 0 001 1h1.5" stroke="currentColor" stroke-width="1.2"/>
        </svg> Copy to Clipboard`;
    }, 2000);
  }

  function handleDownloadExport() {
    if (!currentThemeData) return;

    const code = generateExport(activeExportFormat, currentThemeData);
    const extensions = {
      'css-vars': 'css',
      'full-css': 'css',
      'html-css': 'html',
      'json': 'json',
    };

    const ext = extensions[activeExportFormat] || 'txt';
    const filename = `styleclone-${(currentThemeData.meta?.title || 'theme').replace(/[^a-z0-9]/gi, '-').toLowerCase()}.${ext}`;

    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Saved Themes ──────────────────────────────────────────────

  async function handleSaveTheme() {
    if (!currentThemeData) return;

    const name = els.themeNameInput.value.trim() || currentThemeData.meta?.title || 'Untitled Theme';

    const themeToSave = { ...currentThemeData };
    themeToSave.meta = { ...themeToSave.meta, customName: name };

    const response = await sendMessage({
      type: 'SAVE_THEME',
      data: { themeData: themeToSave },
    });

    if (response?.success) {
      els.themeNameInput.value = '';
      els.saveThemeBtn.textContent = '✓ Saved';
      setTimeout(() => { els.saveThemeBtn.textContent = 'Save'; }, 1500);
      await loadSavedThemes();
    }
  }

  async function loadSavedThemes() {
    const response = await sendMessage({ type: 'GET_SAVED_THEMES' });
    const themes = response?.data || [];

    els.savedThemeCount.textContent = themes.length;

    if (themes.length === 0) {
      els.savedThemesList.innerHTML = '<div class="empty-state-small">No saved themes</div>';
      return;
    }

    els.savedThemesList.innerHTML = '';

    for (const theme of themes.slice(0, 10)) {
      const item = document.createElement('div');
      item.className = 'saved-theme-item';

      const favicon = document.createElement('img');
      favicon.className = 'saved-theme-favicon';
      favicon.src = theme.favicon || '';
      favicon.onerror = () => { favicon.style.display = 'none'; };

      const info = document.createElement('div');
      info.className = 'saved-theme-info';

      const title = document.createElement('div');
      title.className = 'saved-theme-title';
      title.textContent = theme.data?.meta?.customName || theme.title || 'Untitled';

      const date = document.createElement('div');
      date.className = 'saved-theme-date';
      date.textContent = new Date(theme.savedAt).toLocaleDateString();

      info.appendChild(title);
      info.appendChild(date);

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'saved-theme-delete';
      deleteBtn.textContent = '✕';
      deleteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await sendMessage({ type: 'DELETE_THEME', data: { themeId: theme.id } });
        await loadSavedThemes();
      });

      item.appendChild(favicon);
      item.appendChild(info);
      item.appendChild(deleteBtn);

      // Click to load theme
      item.addEventListener('click', async () => {
        const loadResponse = await sendMessage({
          type: 'LOAD_THEME',
          data: { themeId: theme.id },
        });
        if (loadResponse?.success && loadResponse.data) {
          updateThemeDisplay(loadResponse.data);
          switchTab('colors');
        }
      });

      els.savedThemesList.appendChild(item);
    }
  }

  // ─── Element Panel ──────────────────────────────────────────────

  function showElementPanel(data) {
    if (!data || !data.tree) return;

    selectedElementData = data;
    els.elementPanel.classList.remove('hidden');

    els.selectedElementTag.textContent = `<${data.tree.tagName}>`;
    els.selectedElementId.textContent = data.tree.id ? `#${data.tree.id}` : '';

    // Render properties
    const styles = data.tree.styles || {};
    els.elementPanelBody.innerHTML = '';

    const groups = {
      Layout: ['display', 'position', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'grid-template-columns', 'grid-template-rows'],
      Spacing: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'gap'],
      Typography: ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'color'],
      Background: ['background-color', 'background-image'],
      Border: ['border-top-width', 'border-top-style', 'border-top-color', 'border-radius'],
      Effects: ['box-shadow', 'opacity', 'transform'],
    };

    for (const [groupName, props] of Object.entries(groups)) {
      const relevantProps = props.filter((p) => styles[p]);
      if (relevantProps.length === 0) continue;

      const group = document.createElement('div');
      group.className = 'element-prop-group';

      const title = document.createElement('div');
      title.className = 'element-prop-group-title';
      title.textContent = groupName;
      group.appendChild(title);

      for (const prop of relevantProps) {
        const row = document.createElement('div');
        row.className = 'element-prop';

        const name = document.createElement('span');
        name.className = 'element-prop-name';
        name.textContent = prop;

        const value = document.createElement('span');
        value.className = 'element-prop-value editable';
        value.textContent = styles[prop];
        value.title = styles[prop];

        // Color preview
        if (prop.includes('color') || prop === 'background-color') {
          const preview = document.createElement('span');
          preview.className = 'element-prop-color-preview';
          preview.style.backgroundColor = styles[prop];
          row.appendChild(preview);
        }

        row.appendChild(name);
        row.appendChild(value);

        // Click to edit
        value.addEventListener('click', () => {
          const input = document.createElement('input');
          input.className = 'sc-input';
          input.style.cssText = 'padding: 1px 4px; font-size: 10px; font-family: var(--sc-font-mono);';
          input.value = styles[prop];

          value.replaceWith(input);
          input.focus();
          input.select();

          const applyEdit = () => {
            const newValue = input.value.trim();
            if (newValue && newValue !== styles[prop]) {
              // Apply the override
              sendMessage({
                type: 'APPLY_OVERRIDES',
                data: {
                  tabId: currentTabId,
                  overrides: {
                    [data.selector]: { [prop]: newValue },
                  },
                },
              });
              styles[prop] = newValue;
            }

            const newSpan = document.createElement('span');
            newSpan.className = 'element-prop-value editable';
            newSpan.textContent = newValue || styles[prop];
            input.replaceWith(newSpan);

            // Re-attach click listener
            newSpan.addEventListener('click', () => {
              value.click(); // Not ideal, but keeps it simple
            });
          };

          input.addEventListener('blur', applyEdit);
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') applyEdit();
            if (e.key === 'Escape') {
              const newSpan = document.createElement('span');
              newSpan.className = 'element-prop-value editable';
              newSpan.textContent = styles[prop];
              input.replaceWith(newSpan);
            }
          });
        });

        group.appendChild(row);
      }

      els.elementPanelBody.appendChild(group);
    }
  }

  // ─── Utilities ──────────────────────────────────────────────────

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

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }

  function showElement(el) {
    if (el) el.classList.remove('hidden');
  }

  function hideElement(el) {
    if (el) el.classList.add('hidden');
  }

  // ─── Message Listener ──────────────────────────────────────────

  chrome.runtime.onMessage.addListener((message) => {
    switch (message.type) {
      case 'THEME_CAPTURED':
        if (message.data) {
          updateThemeDisplay(message.data);
        }
        break;

      case 'ELEMENT_SELECTED':
        if (message.data) {
          showElementPanel(message.data);
        }
        break;

      case 'INSPECTOR_STATE_CHANGED':
        els.inspectBtn.style.color = message.data.active ? 'var(--sc-accent-primary)' : '';
        break;
    }
  });

  // ─── Start ──────────────────────────────────────────────────────

  init();

})();
