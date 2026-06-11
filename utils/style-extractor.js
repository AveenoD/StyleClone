/**
 * StyleClone — Style Extractor
 * Core extraction engine that orchestrates DOM traversal, style capture,
 * and the assembly of a complete theme data object.
 */

const StyleExtractor = (() => {

  // ─── Configuration ───────────────────────────────────────────────────

  /**
   * CSS properties to capture for each element.
   * Organized by category for clean output.
   */
  const STYLE_PROPERTIES = {
    typography: [
      'font-family', 'font-size', 'font-weight', 'font-style',
      'line-height', 'letter-spacing', 'word-spacing', 'text-align',
      'text-transform', 'text-decoration', 'text-decoration-color',
      'text-decoration-style', 'text-indent', 'white-space',
      'text-overflow', 'text-shadow',
    ],
    colors: [
      'color', 'background-color', 'border-color',
      'border-top-color', 'border-right-color',
      'border-bottom-color', 'border-left-color',
      'outline-color', 'caret-color',
      'text-decoration-color', 'column-rule-color',
    ],
    spacing: [
      'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
      'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
      'gap', 'row-gap', 'column-gap',
    ],
    sizing: [
      'width', 'height', 'min-width', 'min-height',
      'max-width', 'max-height',
    ],
    borders: [
      'border-top-width', 'border-right-width',
      'border-bottom-width', 'border-left-width',
      'border-top-style', 'border-right-style',
      'border-bottom-style', 'border-left-style',
      'border-top-color', 'border-right-color',
      'border-bottom-color', 'border-left-color',
      'border-top-left-radius', 'border-top-right-radius',
      'border-bottom-right-radius', 'border-bottom-left-radius',
    ],
    layout: [
      'display', 'position', 'top', 'right', 'bottom', 'left',
      'z-index', 'float', 'clear',
      'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis',
      'justify-content', 'align-items', 'align-self', 'align-content',
      'order',
      'grid-template-columns', 'grid-template-rows',
      'grid-column', 'grid-row', 'grid-auto-flow',
      'grid-auto-columns', 'grid-auto-rows',
      'overflow', 'overflow-x', 'overflow-y',
    ],
    background: [
      'background-color', 'background-image', 'background-size',
      'background-position', 'background-repeat', 'background-attachment',
      'background-clip', 'background-origin',
    ],
    effects: [
      'box-shadow', 'opacity', 'cursor',
      'transform', 'transition', 'animation',
      'filter', 'backdrop-filter', 'mix-blend-mode',
    ],
  };

  /**
   * All properties flattened (deduplicated).
   */
  const ALL_PROPERTIES = [...new Set(Object.values(STYLE_PROPERTIES).flat())];

  /**
   * Tags to skip during extraction (non-visual or extension-injected).
   */
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'BR', 'WBR',
    'NOSCRIPT', 'TEMPLATE',
  ]);

  /**
   * Maximum depth to traverse the DOM tree.
   */
  const MAX_DEPTH = 15;

  /**
   * Maximum number of elements to process (performance safety).
   */
  const MAX_ELEMENTS = 5000;

  // ─── Default Style Filtering ─────────────────────────────────────────

  // Cache for default styles per tag name
  let _defaultStyleCache = {};
  let _defaultIframe = null;

  /**
   * Create a hidden iframe to compute default browser styles for each tag.
   * This is critical for filtering out browser defaults and keeping only meaningful styles.
   */
  function _createDefaultStyleIframe() {
    if (_defaultIframe && document.body.contains(_defaultIframe)) {
      return _defaultIframe;
    }
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;width:0;height:0;border:none;opacity:0;pointer-events:none;';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('data-styleclone', 'defaults');
    document.body.appendChild(iframe);
    _defaultIframe = iframe;
    return iframe;
  }

  /**
   * Get default computed styles for a given tag name.
   * Uses the hidden iframe to get a "clean" element's styles.
   * @param {string} tagName
   * @returns {Object} Map of property → default value
   */
  function _getDefaultStyles(tagName) {
    if (_defaultStyleCache[tagName]) {
      return _defaultStyleCache[tagName];
    }

    const iframe = _createDefaultStyleIframe();
    const doc = iframe.contentDocument || iframe.contentWindow.document;

    // Create a clean element inside the iframe
    const el = doc.createElement(tagName);
    doc.body.appendChild(el);

    const computed = iframe.contentWindow.getComputedStyle(el);
    const defaults = {};

    for (const prop of ALL_PROPERTIES) {
      try {
        defaults[prop] = computed.getPropertyValue(prop);
      } catch (e) {
        defaults[prop] = '';
      }
    }

    doc.body.removeChild(el);
    _defaultStyleCache[tagName] = defaults;
    return defaults;
  }

  /**
   * Clean up the default style iframe.
   */
  function _cleanupDefaultStyleIframe() {
    if (_defaultIframe && _defaultIframe.parentNode) {
      _defaultIframe.parentNode.removeChild(_defaultIframe);
    }
    _defaultIframe = null;
    _defaultStyleCache = {};
  }

  // ─── Element Data Extraction ─────────────────────────────────────────

  /**
   * Generate a CSS selector that uniquely identifies an element.
   * @param {Element} element
   * @returns {string}
   */
  function getElementSelector(element) {
    if (element.id) {
      return `#${CSS.escape(element.id)}`;
    }

    const parts = [];
    let el = element;
    let depth = 0;

    while (el && el !== document.documentElement && depth < 5) {
      let selector = el.tagName.toLowerCase();

      if (el.id) {
        selector = `#${CSS.escape(el.id)}`;
        parts.unshift(selector);
        break;
      }

      if (el.className && typeof el.className === 'string') {
        const classes = el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
        if (classes.length > 0) {
          selector += '.' + classes.map(c => CSS.escape(c)).join('.');
        }
      }

      // Add nth-child if needed for specificity
      const parent = el.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          (s) => s.tagName === el.tagName
        );
        if (siblings.length > 1) {
          const index = siblings.indexOf(el) + 1;
          selector += `:nth-child(${index})`;
        }
      }

      parts.unshift(selector);
      el = el.parentElement;
      depth++;
    }

    return parts.join(' > ');
  }

  /**
   * Extract non-default computed styles for a single element.
   * @param {Element} element
   * @returns {Object} Only the properties that differ from browser defaults
   */
  function getNonDefaultStyles(element) {
    const computed = window.getComputedStyle(element);
    const defaults = _getDefaultStyles(element.tagName);
    const styles = {};

    for (const prop of ALL_PROPERTIES) {
      try {
        const value = computed.getPropertyValue(prop);
        const defaultValue = defaults[prop] || '';

        // Keep only non-default, non-empty values
        if (value && value !== defaultValue && value !== 'none' && value !== 'normal' && value !== 'auto') {
          // Skip zero values for spacing/sizing (usually default)
          if (['0px', '0', '0%'].includes(value) && !prop.includes('border-radius')) {
            continue;
          }
          styles[prop] = value;
        }
      } catch (e) {
        // Property not accessible, skip
      }
    }

    return styles;
  }

  /**
   * Extract all computed styles for a single element (including defaults).
   * Used when full fidelity is needed.
   * @param {Element} element
   * @returns {Object}
   */
  function getAllStyles(element) {
    const computed = window.getComputedStyle(element);
    const styles = {};

    for (const prop of ALL_PROPERTIES) {
      try {
        const value = computed.getPropertyValue(prop);
        if (value) {
          styles[prop] = value;
        }
      } catch (e) {
        // Skip
      }
    }

    return styles;
  }

  /**
   * Get element metadata (tag, id, classes, text content preview).
   * @param {Element} element
   * @returns {Object}
   */
  function getElementMeta(element) {
    const rect = element.getBoundingClientRect();

    // Get direct text content (not from children)
    let textContent = '';
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.trim();
        if (text) {
          textContent += text + ' ';
        }
      }
    }
    textContent = textContent.trim().substring(0, 100);

    return {
      tagName: element.tagName.toLowerCase(),
      id: element.id || null,
      classes: element.className && typeof element.className === 'string'
        ? element.className.trim().split(/\s+/).filter(Boolean)
        : [],
      selector: getElementSelector(element),
      textContent: textContent || null,
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      isVisible: rect.width > 0 && rect.height > 0,
    };
  }

  // ─── DOM Tree Building ───────────────────────────────────────────────

  /**
   * Build a hierarchical style tree from the DOM.
   * @param {Element} root - Root element to start from
   * @param {Object} options
   * @returns {Object} Tree structure with styles
   */
  function buildStyleTree(root, options = {}) {
    const {
      maxDepth = MAX_DEPTH,
      maxElements = MAX_ELEMENTS,
      includeDefaults = false,
    } = options;

    let elementCount = 0;

    function walk(element, depth) {
      if (depth > maxDepth || elementCount >= maxElements) return null;
      if (SKIP_TAGS.has(element.tagName)) return null;
      if (element.hasAttribute('data-styleclone')) return null;

      const meta = getElementMeta(element);

      // Skip invisible elements (unless they're structural)
      if (!meta.isVisible && !['HTML', 'BODY'].includes(element.tagName)) {
        return null;
      }

      elementCount++;

      const styles = includeDefaults
        ? getAllStyles(element)
        : getNonDefaultStyles(element);

      const node = {
        ...meta,
        styles,
        children: [],
      };

      for (const child of element.children) {
        const childNode = walk(child, depth + 1);
        if (childNode) {
          node.children.push(childNode);
        }
      }

      return node;
    }

    return walk(root, 0);
  }

  // ─── Page-Level Extraction ───────────────────────────────────────────

  /**
   * Extract all unique colors used on the page.
   * @returns {Array<{color: object, hex: string, count: number, properties: string[], elements: string[]}>}
   */
  function extractColors() {
    const colorMap = new Map();
    const colorProps = STYLE_PROPERTIES.colors;
    const elements = document.body.querySelectorAll('*');

    for (const el of elements) {
      if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-styleclone')) continue;

      const computed = window.getComputedStyle(el);

      for (const prop of colorProps) {
        const value = computed.getPropertyValue(prop);
        if (!value) continue;

        const color = window.StyleCloneColorUtils?.parseColor(value);
        if (!color || window.StyleCloneColorUtils?.isTransparent(color)) continue;

        const hex = window.StyleCloneColorUtils?.rgbToHex(color.r, color.g, color.b, color.a);
        if (!hex) continue;

        if (colorMap.has(hex)) {
          const entry = colorMap.get(hex);
          entry.count++;
          entry.properties.add(prop);
        } else {
          colorMap.set(hex, {
            color,
            hex,
            count: 1,
            properties: new Set([prop]),
          });
        }
      }
    }

    // Convert sets to arrays and sort by usage count
    return Array.from(colorMap.values())
      .map((entry) => ({
        ...entry,
        properties: Array.from(entry.properties),
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Extract all unique fonts used on the page.
   * @returns {Array<{family: string, weights: Set<string>, styles: Set<string>, count: number, isCustom: boolean}>}
   */
  function extractFonts() {
    const fontMap = new Map();
    const elements = document.body.querySelectorAll('*');
    const FontUtilsRef = window.StyleCloneFontUtils;

    for (const el of elements) {
      if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-styleclone')) continue;

      const computed = window.getComputedStyle(el);
      const familyStr = computed.getPropertyValue('font-family');
      const weight = computed.getPropertyValue('font-weight');
      const style = computed.getPropertyValue('font-style');

      if (!familyStr) continue;

      const families = FontUtilsRef?.parseFontFamily(familyStr) || [familyStr];

      // Only track the first (primary) font in the stack
      const primaryFont = families[0];
      if (!primaryFont) continue;

      const cleanName = FontUtilsRef?.cleanFontName(primaryFont) || primaryFont;

      if (fontMap.has(cleanName)) {
        const entry = fontMap.get(cleanName);
        entry.count++;
        entry.weights.add(weight);
        entry.styles.add(style);
        entry.fullStack = familyStr;
      } else {
        fontMap.set(cleanName, {
          family: cleanName,
          weights: new Set([weight]),
          styles: new Set([style]),
          count: 1,
          fullStack: familyStr,
          isCustom: !(FontUtilsRef?.isGenericFamily(cleanName) || FontUtilsRef?.isSystemFont(cleanName)),
        });
      }
    }

    return Array.from(fontMap.values())
      .map((entry) => ({
        ...entry,
        weights: Array.from(entry.weights).sort(),
        styles: Array.from(entry.styles),
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Extract CSS custom properties (variables) defined on the page.
   * @returns {Array<{name: string, value: string, selector: string}>}
   */
  function extractCSSVariables() {
    const variables = new Map();
    const rootStyle = getComputedStyle(document.documentElement);

    // Method 1: Scan stylesheets for declared custom properties
    for (const styleSheet of document.styleSheets) {
      try {
        for (const rule of styleSheet.cssRules) {
          if (rule.style) {
            for (let i = 0; i < rule.style.length; i++) {
              const propName = rule.style[i];
              if (propName.startsWith('--')) {
                const declaredValue = rule.style.getPropertyValue(propName).trim();
                const selectorText = rule.selectorText || ':root';

                if (!variables.has(propName)) {
                  // Try to get the computed (resolved) value from :root
                  let computedValue = declaredValue;
                  try {
                    const computed = rootStyle.getPropertyValue(propName).trim();
                    if (computed) computedValue = computed;
                  } catch (e) { /* use declared value */ }

                  variables.set(propName, {
                    name: propName,
                    value: computedValue,
                    declaredValue,
                    selector: selectorText,
                  });
                }
              }
            }
          }
        }
      } catch (e) {
        // Cross-origin stylesheet, skip
      }
    }

    return Array.from(variables.values());
  }

  /**
   * Extract all unique spacing values (margins and paddings) used.
   * @returns {Array<{value: string, pixelValue: number, count: number, type: string}>}
   */
  function extractSpacingScale() {
    const spacingMap = new Map();
    const spacingProps = STYLE_PROPERTIES.spacing;
    const elements = document.body.querySelectorAll('*');

    for (const el of elements) {
      if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-styleclone')) continue;

      const computed = window.getComputedStyle(el);

      for (const prop of spacingProps) {
        const value = computed.getPropertyValue(prop);
        if (!value || value === '0px') continue;

        const pixelValue = parseFloat(value);
        if (isNaN(pixelValue) || pixelValue === 0) continue;

        const key = `${Math.round(pixelValue)}px`;
        const type = prop.includes('margin') ? 'margin' : prop.includes('padding') ? 'padding' : 'gap';

        if (spacingMap.has(key)) {
          const entry = spacingMap.get(key);
          entry.count++;
          entry.types.add(type);
        } else {
          spacingMap.set(key, {
            value: key,
            pixelValue: Math.round(pixelValue),
            count: 1,
            types: new Set([type]),
          });
        }
      }
    }

    return Array.from(spacingMap.values())
      .map((entry) => ({
        ...entry,
        types: Array.from(entry.types),
      }))
      .sort((a, b) => a.pixelValue - b.pixelValue);
  }

  // ─── Master Extraction Function ──────────────────────────────────────

  /**
   * Extract the complete theme from the current page.
   * This is the main entry point for theme capture.
   * @param {Object} options
   * @returns {Object} Complete theme data object
   */
  function extractAll(options = {}) {
    const startTime = performance.now();

    // Build the hidden iframe for default style comparison
    _createDefaultStyleIframe();

    const FontUtilsRef = window.StyleCloneFontUtils;

    // Core extractions
    const colors = extractColors();
    const fonts = extractFonts();
    const cssVariables = extractCSSVariables();
    const spacingScale = extractSpacingScale();

    // Google Fonts detection
    const linkElements = document.querySelectorAll('link[rel*="stylesheet"], link[rel*="preconnect"]');
    const googleFonts = FontUtilsRef?.detectGoogleFonts(linkElements) || [];

    // @font-face rules
    const fontFaceRules = FontUtilsRef?.extractFontFaceRules() || [];

    // DOM structure tree
    const domTree = buildStyleTree(document.body, options);

    // Page metadata
    const meta = {
      url: window.location.href,
      title: document.title,
      favicon: getFavicon(),
      capturedAt: new Date().toISOString(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      documentSize: {
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      },
    };

    // Color palette analysis
    const ColorUtilsRef = window.StyleCloneColorUtils;
    const colorGroups = ColorUtilsRef?.groupSimilarColors(colors) || [];
    const colorCategories = ColorUtilsRef?.categorizeColors(colors) || {};

    // Font categorization
    const fontCategories = FontUtilsRef?.categorizeFonts(fonts) || {};

    // Cleanup
    _cleanupDefaultStyleIframe();

    const endTime = performance.now();

    return {
      meta,
      colors: {
        all: colors,
        groups: colorGroups,
        categories: colorCategories,
        count: colors.length,
      },
      fonts: {
        all: fonts,
        categories: fontCategories,
        googleFonts,
        fontFaceRules,
        count: fonts.length,
      },
      cssVariables,
      spacingScale,
      domTree,
      stats: {
        extractionTimeMs: Math.round(endTime - startTime),
        totalColors: colors.length,
        totalFonts: fonts.length,
        totalCSSVariables: cssVariables.length,
        totalSpacingValues: spacingScale.length,
      },
    };
  }

  /**
   * Extract styles for a single element and its children.
   * Used for component-level capture.
   * @param {Element} element
   * @returns {Object} Component theme data
   */
  function extractElement(element) {
    _createDefaultStyleIframe();

    const tree = buildStyleTree(element, { maxDepth: 10 });
    const colors = [];
    const fonts = new Set();

    // Walk the tree to collect colors and fonts
    function collectFromTree(node) {
      if (!node) return;

      const style = node.styles;
      const ColorUtilsRef = window.StyleCloneColorUtils;

      // Collect colors
      for (const prop of STYLE_PROPERTIES.colors) {
        if (style[prop]) {
          const color = ColorUtilsRef?.parseColor(style[prop]);
          if (color && !ColorUtilsRef?.isTransparent(color)) {
            colors.push({
              color,
              hex: ColorUtilsRef?.rgbToHex(color.r, color.g, color.b, color.a),
              property: prop,
            });
          }
        }
      }

      // Collect fonts
      if (style['font-family']) {
        fonts.add(style['font-family']);
      }

      for (const child of node.children) {
        collectFromTree(child);
      }
    }

    collectFromTree(tree);
    _cleanupDefaultStyleIframe();

    return {
      tree,
      colors: [...new Map(colors.map(c => [c.hex, c])).values()],
      fonts: Array.from(fonts),
      selector: getElementSelector(element),
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────

  /**
   * Get the page's favicon URL.
   */
  function getFavicon() {
    const link = document.querySelector('link[rel*="icon"]');
    if (link) return link.href;
    return `${window.location.origin}/favicon.ico`;
  }

  // ─── Public API ──────────────────────────────────────────────────────

  return {
    extractAll,
    extractElement,
    extractColors,
    extractFonts,
    extractCSSVariables,
    extractSpacingScale,
    buildStyleTree,
    getNonDefaultStyles,
    getAllStyles,
    getElementSelector,
    getElementMeta,
    STYLE_PROPERTIES,
    ALL_PROPERTIES,
  };

})();

// Export for content script
if (typeof window !== 'undefined') {
  window.StyleCloneExtractor = StyleExtractor;
}
