/**
 * StyleClone — Color Utilities
 * Handles color parsing, conversion, contrast ratio calculation, and palette grouping.
 */

const ColorUtils = (() => {

  // ─── Named CSS Colors Map (subset of most common) ────────────────────
  const NAMED_COLORS = {
    transparent: { r: 0, g: 0, b: 0, a: 0 },
    black: { r: 0, g: 0, b: 0, a: 1 },
    white: { r: 255, g: 255, b: 255, a: 1 },
    red: { r: 255, g: 0, b: 0, a: 1 },
    green: { r: 0, g: 128, b: 0, a: 1 },
    blue: { r: 0, g: 0, b: 255, a: 1 },
    yellow: { r: 255, g: 255, b: 0, a: 1 },
    cyan: { r: 0, g: 255, b: 255, a: 1 },
    magenta: { r: 255, g: 0, b: 255, a: 1 },
    gray: { r: 128, g: 128, b: 128, a: 1 },
    grey: { r: 128, g: 128, b: 128, a: 1 },
    orange: { r: 255, g: 165, b: 0, a: 1 },
    purple: { r: 128, g: 0, b: 128, a: 1 },
    pink: { r: 255, g: 192, b: 203, a: 1 },
    brown: { r: 165, g: 42, b: 42, a: 1 },
    navy: { r: 0, g: 0, b: 128, a: 1 },
    teal: { r: 0, g: 128, b: 128, a: 1 },
    olive: { r: 128, g: 128, b: 0, a: 1 },
    maroon: { r: 128, g: 0, b: 0, a: 1 },
    aqua: { r: 0, g: 255, b: 255, a: 1 },
    silver: { r: 192, g: 192, b: 192, a: 1 },
    lime: { r: 0, g: 255, b: 0, a: 1 },
    fuchsia: { r: 255, g: 0, b: 255, a: 1 },
    inherit: null,
    initial: null,
    unset: null,
    currentcolor: null,
    currentColor: null,
  };

  /**
   * Parse any CSS color string into an RGBA object.
   * Supports: #hex, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl(), hsla(), named colors
   * @param {string} colorStr - CSS color value
   * @returns {{ r: number, g: number, b: number, a: number } | null}
   */
  function parseColor(colorStr) {
    if (!colorStr || typeof colorStr !== 'string') return null;

    const trimmed = colorStr.trim().toLowerCase();

    // Named colors
    if (trimmed in NAMED_COLORS) {
      return NAMED_COLORS[trimmed] ? { ...NAMED_COLORS[trimmed] } : null;
    }

    // HEX: #RGB, #RGBA, #RRGGBB, #RRGGBBAA
    if (trimmed.startsWith('#')) {
      return parseHex(trimmed);
    }

    // rgb() / rgba()
    if (trimmed.startsWith('rgb')) {
      return parseRgb(trimmed);
    }

    // hsl() / hsla()
    if (trimmed.startsWith('hsl')) {
      return parseHsl(trimmed);
    }

    return null;
  }

  /**
   * Parse HEX color string.
   */
  function parseHex(hex) {
    hex = hex.replace('#', '');

    let r, g, b, a = 1;

    if (hex.length === 3) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
    } else if (hex.length === 4) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
      a = parseInt(hex[3] + hex[3], 16) / 255;
    } else if (hex.length === 6) {
      r = parseInt(hex.substring(0, 2), 16);
      g = parseInt(hex.substring(2, 4), 16);
      b = parseInt(hex.substring(4, 6), 16);
    } else if (hex.length === 8) {
      r = parseInt(hex.substring(0, 2), 16);
      g = parseInt(hex.substring(2, 4), 16);
      b = parseInt(hex.substring(4, 6), 16);
      a = parseInt(hex.substring(6, 8), 16) / 255;
    } else {
      return null;
    }

    if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a)) return null;
    return { r, g, b, a: Math.round(a * 100) / 100 };
  }

  /**
   * Parse rgb()/rgba() string.
   */
  function parseRgb(str) {
    // Handles both rgb(r, g, b) and rgb(r g b / a) syntax
    const match = str.match(
      /rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/
    );
    if (!match) return null;

    let r = parseColorComponent(match[1], 255);
    let g = parseColorComponent(match[2], 255);
    let b = parseColorComponent(match[3], 255);
    let a = match[4] !== undefined ? parseColorComponent(match[4], 1) : 1;

    return {
      r: Math.round(clamp(r, 0, 255)),
      g: Math.round(clamp(g, 0, 255)),
      b: Math.round(clamp(b, 0, 255)),
      a: Math.round(clamp(a, 0, 1) * 100) / 100,
    };
  }

  /**
   * Parse hsl()/hsla() string.
   */
  function parseHsl(str) {
    const match = str.match(
      /hsla?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%\s*(?:[,/]\s*([\d.]+%?))?\s*\)/
    );
    if (!match) return null;

    const h = parseFloat(match[1]);
    const s = parseFloat(match[2]) / 100;
    const l = parseFloat(match[3]) / 100;
    const a = match[4] !== undefined ? parseColorComponent(match[4], 1) : 1;

    const { r, g, b } = hslToRgb(h, s, l);
    return {
      r: Math.round(r),
      g: Math.round(g),
      b: Math.round(b),
      a: Math.round(clamp(a, 0, 1) * 100) / 100,
    };
  }

  /**
   * Parse a color component value, handling percentages.
   */
  function parseColorComponent(value, maxVal) {
    if (typeof value === 'string' && value.endsWith('%')) {
      return (parseFloat(value) / 100) * maxVal;
    }
    return parseFloat(value);
  }

  // ─── Conversion Functions ────────────────────────────────────────────

  /**
   * Convert RGB to HEX string.
   */
  function rgbToHex(r, g, b, a) {
    const toHex = (n) => {
      const hex = Math.round(clamp(n, 0, 255)).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };

    let hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    if (a !== undefined && a !== 1) {
      hex += toHex(Math.round(a * 255));
    }
    return hex;
  }

  /**
   * Convert HEX to RGB object.
   */
  function hexToRgb(hex) {
    return parseHex(hex.replace('#', ''));
  }

  /**
   * Convert RGB to HSL.
   * @returns {{ h: number, s: number, l: number }}
   */
  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;

    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        case b:
          h = ((r - g) / d + 4) / 6;
          break;
      }
    }

    return {
      h: Math.round(h * 360),
      s: Math.round(s * 100),
      l: Math.round(l * 100),
    };
  }

  /**
   * Convert HSL to RGB.
   * @param {number} h - Hue (0-360)
   * @param {number} s - Saturation (0-1)
   * @param {number} l - Lightness (0-1)
   * @returns {{ r: number, g: number, b: number }}
   */
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    // s and l might already be 0-1 or 0-100, normalize
    if (s > 1) s /= 100;
    if (l > 1) l /= 100;

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;

    let r = 0, g = 0, b = 0;

    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }

    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255),
    };
  }

  /**
   * Format an RGBA object as a CSS color string.
   */
  function formatColor(color, format = 'hex') {
    if (!color) return 'transparent';

    switch (format) {
      case 'hex':
        return rgbToHex(color.r, color.g, color.b, color.a);
      case 'rgb':
        return color.a < 1
          ? `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`
          : `rgb(${color.r}, ${color.g}, ${color.b})`;
      case 'hsl': {
        const { h, s, l } = rgbToHsl(color.r, color.g, color.b);
        return color.a < 1
          ? `hsla(${h}, ${s}%, ${l}%, ${color.a})`
          : `hsl(${h}, ${s}%, ${l}%)`;
      }
      default:
        return rgbToHex(color.r, color.g, color.b, color.a);
    }
  }

  // ─── Analysis Functions ──────────────────────────────────────────────

  /**
   * Calculate relative luminance of a color (for WCAG contrast).
   */
  function getRelativeLuminance(color) {
    const srgb = [color.r / 255, color.g / 255, color.b / 255];
    const linear = srgb.map((c) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    );
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  /**
   * Calculate WCAG contrast ratio between two colors.
   * @returns {number} Contrast ratio (1-21)
   */
  function getContrastRatio(color1, color2) {
    const l1 = getRelativeLuminance(color1);
    const l2 = getRelativeLuminance(color2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  /**
   * Calculate the Euclidean distance between two colors in RGB space.
   */
  function colorDistance(c1, c2) {
    return Math.sqrt(
      Math.pow(c1.r - c2.r, 2) +
      Math.pow(c1.g - c2.g, 2) +
      Math.pow(c1.b - c2.b, 2)
    );
  }

  /**
   * Group similar colors together using simple clustering.
   * @param {Array<{color: object, count: number}>} colorEntries
   * @param {number} threshold - Distance threshold for grouping (0-441, default 30)
   * @returns {Array<{representative: object, colors: Array, totalCount: number}>}
   */
  function groupSimilarColors(colorEntries, threshold = 30) {
    const groups = [];

    for (const entry of colorEntries) {
      let foundGroup = false;

      for (const group of groups) {
        if (colorDistance(entry.color, group.representative) < threshold) {
          group.colors.push(entry);
          group.totalCount += entry.count;
          foundGroup = true;
          break;
        }
      }

      if (!foundGroup) {
        groups.push({
          representative: { ...entry.color },
          colors: [entry],
          totalCount: entry.count,
        });
      }
    }

    // Sort groups by total usage count (most used first)
    groups.sort((a, b) => b.totalCount - a.totalCount);
    return groups;
  }

  /**
   * Categorize colors into semantic groups.
   * Uses heuristics based on luminance, saturation, and usage patterns.
   * @param {Array<{color: object, count: number, properties: string[]}>} colorEntries
   * @returns {{ backgrounds: Array, texts: Array, accents: Array, borders: Array }}
   */
  function categorizeColors(colorEntries) {
    const categories = {
      backgrounds: [],
      texts: [],
      accents: [],
      borders: [],
    };

    for (const entry of colorEntries) {
      const { color, properties } = entry;
      const { s, l } = rgbToHsl(color.r, color.g, color.b);

      const isBg = properties.some((p) => p.includes('background'));
      const isText = properties.some((p) => p === 'color');
      const isBorder = properties.some((p) => p.includes('border'));

      if (isBg) {
        categories.backgrounds.push(entry);
      }
      if (isText) {
        categories.texts.push(entry);
      }
      if (isBorder) {
        categories.borders.push(entry);
      }

      // Accents: saturated colors used in small amounts
      if (s > 40 && l > 20 && l < 80) {
        categories.accents.push(entry);
      }
    }

    return categories;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /**
   * Check if a color is effectively transparent.
   */
  function isTransparent(color) {
    if (!color) return true;
    return color.a === 0;
  }

  /**
   * Check if a color is a shade of gray.
   */
  function isGray(color, tolerance = 10) {
    if (!color) return false;
    return (
      Math.abs(color.r - color.g) <= tolerance &&
      Math.abs(color.g - color.b) <= tolerance &&
      Math.abs(color.r - color.b) <= tolerance
    );
  }

  /**
   * Deduplicate a color array by HEX value.
   */
  function deduplicateColors(colors) {
    const seen = new Map();
    for (const entry of colors) {
      const hex = rgbToHex(entry.color.r, entry.color.g, entry.color.b, entry.color.a);
      if (seen.has(hex)) {
        const existing = seen.get(hex);
        existing.count += entry.count;
        existing.properties = [...new Set([...existing.properties, ...entry.properties])];
      } else {
        seen.set(hex, { ...entry, hex });
      }
    }
    return Array.from(seen.values());
  }

  // ─── Public API ──────────────────────────────────────────────────────

  return {
    parseColor,
    rgbToHex,
    hexToRgb,
    rgbToHsl,
    hslToRgb,
    formatColor,
    getRelativeLuminance,
    getContrastRatio,
    colorDistance,
    groupSimilarColors,
    categorizeColors,
    isTransparent,
    isGray,
    deduplicateColors,
  };

})();

// Export for content script (non-module context)
if (typeof window !== 'undefined') {
  window.StyleCloneColorUtils = ColorUtils;
}
