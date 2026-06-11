/**
 * StyleClone — Font Utilities
 * Handles font family parsing, Google Fonts detection, font categorization,
 * and import statement generation.
 */

const FontUtils = (() => {

  // ─── Common System / Generic Font Families ───────────────────────────
  const GENERIC_FAMILIES = new Set([
    'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
    'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
    'emoji', 'math', 'fangsong',
  ]);

  const SYSTEM_FONTS = new Set([
    'arial', 'helvetica', 'helvetica neue', 'times', 'times new roman',
    'courier', 'courier new', 'georgia', 'verdana', 'tahoma',
    'trebuchet ms', 'impact', 'comic sans ms', 'lucida console',
    'lucida sans unicode', 'palatino linotype', 'book antiqua',
    'segoe ui', 'roboto', 'open sans', 'sf pro', 'sf pro display',
    'sf pro text', '-apple-system', 'blinkmacsystemfont',
    'noto sans', 'noto serif', 'liberation sans', 'liberation serif',
    'dejavu sans', 'dejavu serif', 'cantarell', 'ubuntu',
  ]);

  // ─── Font Family Parsing ─────────────────────────────────────────────

  /**
   * Parse a CSS font-family value into an array of individual font names.
   * Handles quoted and unquoted font names.
   * @param {string} cssValue - The font-family CSS value
   * @returns {string[]} Array of font family names (cleaned)
   */
  function parseFontFamily(cssValue) {
    if (!cssValue || typeof cssValue !== 'string') return [];

    const fonts = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < cssValue.length; i++) {
      const char = cssValue[i];

      if (!inQuotes && (char === '"' || char === "'")) {
        inQuotes = true;
        quoteChar = char;
        continue;
      }

      if (inQuotes && char === quoteChar) {
        inQuotes = false;
        continue;
      }

      if (!inQuotes && char === ',') {
        const trimmed = current.trim();
        if (trimmed) fonts.push(trimmed);
        current = '';
        continue;
      }

      current += char;
    }

    const trimmed = current.trim();
    if (trimmed) fonts.push(trimmed);

    return fonts;
  }

  /**
   * Clean up a font family name by removing quotes and extra whitespace.
   */
  function cleanFontName(name) {
    if (!name) return '';
    return name.replace(/['"]/g, '').trim();
  }

  /**
   * Check if a font name is a generic CSS family.
   */
  function isGenericFamily(name) {
    return GENERIC_FAMILIES.has(name.toLowerCase());
  }

  /**
   * Check if a font name is a common system font.
   */
  function isSystemFont(name) {
    return SYSTEM_FONTS.has(name.toLowerCase());
  }

  // ─── Font Categorization ─────────────────────────────────────────────

  /**
   * Categorize fonts into groups based on their type.
   * @param {Array<{family: string, weights: Set, styles: Set, count: number}>} fonts
   * @returns {{ custom: Array, system: Array, generic: Array }}
   */
  function categorizeFonts(fonts) {
    const categories = {
      custom: [],    // Web fonts (Google Fonts, @font-face, etc.)
      system: [],    // System/OS fonts
      generic: [],   // CSS generic families (sans-serif, serif, etc.)
    };

    for (const font of fonts) {
      const lowerName = font.family.toLowerCase();

      if (isGenericFamily(lowerName)) {
        categories.generic.push(font);
      } else if (isSystemFont(lowerName)) {
        categories.system.push(font);
      } else {
        categories.custom.push(font);
      }
    }

    return categories;
  }

  // ─── Google Fonts Detection ──────────────────────────────────────────

  /**
   * Detect Google Fonts loaded on the page by inspecting <link> elements.
   * @param {NodeList|Array} linkElements - The link elements from the page
   * @returns {Array<{family: string, weights: string[], url: string}>}
   */
  function detectGoogleFonts(linkElements) {
    const googleFonts = [];

    for (const link of linkElements) {
      const href = link.href || link.getAttribute('href') || '';

      if (href.includes('fonts.googleapis.com') || href.includes('fonts.gstatic.com')) {
        const parsed = parseGoogleFontsUrl(href);
        googleFonts.push(...parsed);
      }
    }

    return googleFonts;
  }

  /**
   * Parse a Google Fonts URL to extract font families and weights.
   * Handles both the old (?family=) and new (CSS2 API) URL formats.
   * @param {string} url
   * @returns {Array<{family: string, weights: string[], url: string}>}
   */
  function parseGoogleFontsUrl(url) {
    const results = [];

    try {
      const urlObj = new URL(url);

      // New CSS2 API: /css2?family=Inter:wght@400;700&family=...
      if (url.includes('/css2')) {
        const familyParams = urlObj.searchParams.getAll('family');
        for (const param of familyParams) {
          const [name, weightSpec] = param.split(':');
          const family = name.replace(/\+/g, ' ');
          const weights = [];

          if (weightSpec) {
            const weightPart = weightSpec.split('@')[1] || '';
            weights.push(...weightPart.split(';').filter(Boolean));
          }

          results.push({ family, weights, url });
        }
      }
      // Old API: /css?family=Open+Sans:400,700|Roboto:300,400
      else if (url.includes('/css')) {
        const familyParam = urlObj.searchParams.get('family') || '';
        const families = familyParam.split('|');

        for (const fam of families) {
          const [name, weightStr] = fam.split(':');
          const family = name.replace(/\+/g, ' ');
          const weights = weightStr ? weightStr.split(',') : [];

          results.push({ family, weights, url });
        }
      }
    } catch (e) {
      // URL parsing failed, skip
    }

    return results;
  }

  /**
   * Detect @font-face rules from accessible stylesheets.
   * @returns {Array<{family: string, src: string, weight: string, style: string, cssText: string}>}
   */
  function extractFontFaceRules() {
    const fontFaces = [];

    for (const styleSheet of document.styleSheets) {
      try {
        for (const rule of styleSheet.cssRules) {
          if (rule instanceof CSSFontFaceRule) {
            fontFaces.push({
              family: cleanFontName(rule.style.getPropertyValue('font-family')),
              src: rule.style.getPropertyValue('src'),
              weight: rule.style.getPropertyValue('font-weight') || '400',
              style: rule.style.getPropertyValue('font-style') || 'normal',
              display: rule.style.getPropertyValue('font-display') || 'auto',
              cssText: rule.cssText,
            });
          }
        }
      } catch (e) {
        // Cross-origin stylesheet, skip
      }
    }

    return fontFaces;
  }

  // ─── Font Import Generation ──────────────────────────────────────────

  /**
   * Build a Google Fonts <link> tag for the given font families.
   * @param {Array<{family: string, weights: string[]}>} fonts
   * @returns {string} HTML <link> tag
   */
  function buildGoogleFontsLink(fonts) {
    if (!fonts || fonts.length === 0) return '';

    const families = fonts.map((f) => {
      const name = f.family.replace(/ /g, '+');
      if (f.weights && f.weights.length > 0) {
        return `family=${name}:wght@${f.weights.join(';')}`;
      }
      return `family=${name}`;
    });

    return `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${families.join('&')}&display=swap" rel="stylesheet">`;
  }

  /**
   * Build a CSS @import statement for Google Fonts.
   * @param {Array<{family: string, weights: string[]}>} fonts
   * @returns {string} CSS @import rule
   */
  function buildGoogleFontsImport(fonts) {
    if (!fonts || fonts.length === 0) return '';

    const families = fonts.map((f) => {
      const name = f.family.replace(/ /g, '+');
      if (f.weights && f.weights.length > 0) {
        return `family=${name}:wght@${f.weights.join(';')}`;
      }
      return `family=${name}`;
    });

    return `@import url('https://fonts.googleapis.com/css2?${families.join('&')}&display=swap');`;
  }

  // ─── Font Weight Utilities ───────────────────────────────────────────

  const WEIGHT_NAMES = {
    100: 'Thin',
    200: 'Extra Light',
    300: 'Light',
    400: 'Regular',
    500: 'Medium',
    600: 'Semi Bold',
    700: 'Bold',
    800: 'Extra Bold',
    900: 'Black',
  };

  /**
   * Convert a numeric font weight to its name.
   */
  function weightToName(weight) {
    const numWeight = parseInt(weight);
    return WEIGHT_NAMES[numWeight] || `Weight ${weight}`;
  }

  /**
   * Normalize font weight value to a number.
   */
  function normalizeWeight(weight) {
    if (typeof weight === 'number') return weight;
    const str = String(weight).toLowerCase();
    const map = {
      thin: 100, hairline: 100,
      'extra light': 200, 'ultra light': 200,
      light: 300,
      normal: 400, regular: 400,
      medium: 500,
      'semi bold': 600, 'demi bold': 600,
      bold: 700,
      'extra bold': 800, 'ultra bold': 800,
      black: 900, heavy: 900,
    };
    return map[str] || parseInt(str) || 400;
  }

  // ─── Public API ──────────────────────────────────────────────────────

  return {
    parseFontFamily,
    cleanFontName,
    isGenericFamily,
    isSystemFont,
    categorizeFonts,
    detectGoogleFonts,
    parseGoogleFontsUrl,
    extractFontFaceRules,
    buildGoogleFontsLink,
    buildGoogleFontsImport,
    weightToName,
    normalizeWeight,
  };

})();

// Export for content script
if (typeof window !== 'undefined') {
  window.StyleCloneFontUtils = FontUtils;
}
