/**
 * StyleClone — CSS Generator
 * Generates clean, production-ready CSS, HTML, and JSON exports
 * from captured theme data.
 */

const CSSGenerator = (() => {

  /**
   * Generate a CSS Variables (:root) block from theme data.
   * @param {Object} themeData
   * @param {Object} options
   * @returns {string}
   */
  function generateCSSVariables(themeData, options = {}) {
    const {
      prefix = 'sc',
      includeComments = true,
      includeOriginalVars = true,
    } = options;

    const lines = [];

    if (includeComments) {
      lines.push('/* ═══════════════════════════════════════════════════════ */');
      lines.push(`/*  StyleClone — CSS Variables Export                      */`);
      lines.push(`/*  Source: ${themeData.meta?.url || 'Unknown'}  */`);
      lines.push(`/*  Captured: ${themeData.meta?.capturedAt || new Date().toISOString()} */`);
      lines.push('/* ═══════════════════════════════════════════════════════ */');
      lines.push('');
    }

    // Google Fonts import
    const googleFonts = themeData.fonts?.googleFonts || [];
    if (googleFonts.length > 0) {
      const families = googleFonts.map((f) => {
        const name = f.family.replace(/ /g, '+');
        return `family=${name}${f.weights?.length ? ':wght@' + f.weights.join(';') : ''}`;
      });
      lines.push(`@import url('https://fonts.googleapis.com/css2?${families.join('&')}&display=swap');`);
      lines.push('');
    }

    lines.push(':root {');

    // ── Colors
    const colors = themeData.colors?.all || [];
    if (colors.length > 0) {
      if (includeComments) lines.push('  /* ── Colors ───────────────────────────────── */');

      const colorLabels = generateColorLabels(colors, themeData.colors?.categories);
      for (const { name, hex } of colorLabels) {
        lines.push(`  --${prefix}-${name}: ${hex};`);
      }
      lines.push('');
    }

    // ── Typography
    const fonts = themeData.fonts?.all || [];
    if (fonts.length > 0) {
      if (includeComments) lines.push('  /* ── Typography ──────────────────────────── */');

      const mainFont = fonts[0];
      lines.push(`  --${prefix}-font-primary: "${mainFont.family}", ${getGenericFallback(mainFont.family)};`);

      if (fonts.length > 1) {
        const secondFont = fonts[1];
        lines.push(`  --${prefix}-font-secondary: "${secondFont.family}", ${getGenericFallback(secondFont.family)};`);
      }

      // Font sizes from the page
      const fontSizes = extractFontSizes(themeData);
      if (fontSizes.length > 0) {
        lines.push('');
        if (includeComments) lines.push('  /* ── Font Sizes ─────────────────────────── */');
        fontSizes.forEach((size, i) => {
          const sizeName = getSizeName(i, fontSizes.length);
          lines.push(`  --${prefix}-text-${sizeName}: ${size};`);
        });
      }

      lines.push('');
    }

    // ── Spacing
    const spacing = themeData.spacingScale || [];
    if (spacing.length > 0) {
      if (includeComments) lines.push('  /* ── Spacing ────────────────────────────── */');

      spacing.slice(0, 12).forEach((s, i) => {
        lines.push(`  --${prefix}-space-${i + 1}: ${s.value};`);
      });
      lines.push('');
    }

    // ── Border Radius
    const radii = extractBorderRadii(themeData);
    if (radii.length > 0) {
      if (includeComments) lines.push('  /* ── Border Radius ──────────────────────── */');
      radii.forEach((r, i) => {
        const name = i === 0 ? 'sm' : i === 1 ? 'md' : i === 2 ? 'lg' : `${i + 1}`;
        lines.push(`  --${prefix}-radius-${name}: ${r};`);
      });
      lines.push('');
    }

    // ── Original CSS Variables
    if (includeOriginalVars) {
      const variables = themeData.cssVariables || [];
      if (variables.length > 0) {
        if (includeComments) lines.push('  /* ── Original Page Variables ────────────── */');
        for (const v of variables) {
          lines.push(`  ${v.name}: ${v.value};`);
        }
      }
    }

    lines.push('}');

    return lines.join('\n');
  }

  /**
   * Generate full CSS for the captured page structure.
   * @param {Object} themeData
   * @param {Object} options
   * @returns {string}
   */
  function generateFullCSS(themeData, options = {}) {
    const { maxRules = 200, includeReset = true } = options;

    const lines = [];
    lines.push('/* ═══ StyleClone — Full CSS Export ═══ */');
    lines.push(`/* Source: ${themeData.meta?.url || 'Unknown'} */`);
    lines.push('');

    // Include CSS variables
    lines.push(generateCSSVariables(themeData, { includeOriginalVars: false }));
    lines.push('');

    // Optional reset
    if (includeReset) {
      lines.push('/* ── Reset ─────────────────────────────── */');
      lines.push('*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }');
      lines.push('');
    }

    // Walk the DOM tree and generate rules
    const tree = themeData.domTree;
    if (tree) {
      let ruleCount = 0;

      function generateRules(node) {
        if (!node || !node.styles || ruleCount >= maxRules) return;

        const selector = cleanSelector(node.selector || node.tagName);
        const entries = Object.entries(node.styles).filter(
          ([, v]) => v && v !== 'none' && v !== 'normal' && v !== 'auto' && v !== '0px'
        );

        if (entries.length > 0 && selector) {
          lines.push(`${selector} {`);
          entries.forEach(([prop, value]) => {
            lines.push(`  ${prop}: ${value};`);
          });
          lines.push('}');
          lines.push('');
          ruleCount++;
        }

        if (node.children) {
          node.children.forEach(generateRules);
        }
      }

      generateRules(tree);
    }

    return lines.join('\n');
  }

  /**
   * Generate a complete HTML template with CSS.
   * @param {Object} themeData
   * @param {Object} options
   * @returns {string}
   */
  function generateHTMLTemplate(themeData, options = {}) {
    const lines = [];

    lines.push('<!DOCTYPE html>');
    lines.push('<html lang="en">');
    lines.push('<head>');
    lines.push('  <meta charset="UTF-8">');
    lines.push('  <meta name="viewport" content="width=device-width, initial-scale=1.0">');
    lines.push(`  <title>${escapeHtml(themeData.meta?.title || 'StyleClone Export')}</title>`);

    // Google Fonts
    const googleFonts = themeData.fonts?.googleFonts || [];
    if (googleFonts.length > 0) {
      lines.push('  <link rel="preconnect" href="https://fonts.googleapis.com">');
      lines.push('  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
      const families = googleFonts.map((f) => {
        const name = f.family.replace(/ /g, '+');
        return `family=${name}${f.weights?.length ? ':wght@' + f.weights.join(';') : ''}`;
      });
      lines.push(`  <link href="https://fonts.googleapis.com/css2?${families.join('&')}&display=swap" rel="stylesheet">`);
    }

    lines.push('  <style>');
    lines.push(generateCSSVariables(themeData, { includeComments: false }));
    lines.push('');
    lines.push('    body {');

    // Apply page-level styles
    const fonts = themeData.fonts?.all || [];
    if (fonts.length > 0) {
      lines.push(`      font-family: var(--sc-font-primary);`);
    }

    const bgColors = themeData.colors?.categories?.backgrounds || [];
    if (bgColors.length > 0) {
      lines.push(`      background-color: ${bgColors[0].hex};`);
    }

    const textColors = themeData.colors?.categories?.texts || [];
    if (textColors.length > 0) {
      lines.push(`      color: ${textColors[0].hex};`);
    }

    lines.push('    }');
    lines.push('  </style>');
    lines.push('</head>');
    lines.push('<body>');
    lines.push('');

    // Generate simplified HTML structure
    if (themeData.domTree) {
      lines.push(generateHTMLStructure(themeData.domTree, 1, 3));
    }

    lines.push('');
    lines.push('</body>');
    lines.push('</html>');

    return lines.join('\n');
  }

  /**
   * Generate JSON design tokens from theme data.
   * @param {Object} themeData
   * @returns {string} JSON string
   */
  function generateThemeTokens(themeData) {
    const tokens = {
      $schema: 'https://styleclone.dev/schema/tokens.json',
      meta: {
        website: themeData.meta?.url,
        capturedAt: themeData.meta?.timestamp,
        generator: 'StyleClone Chrome Extension'
      },
      colors: generateColorTokens(themeData.colors),
      typography: generateTypographyTokens(themeData.fonts),
      spacing: generateSpacingTokens(themeData.spacingScale),
      layout: generateLayoutSummary(themeData.domTree),
      screenshot: themeData.screenshot || null
    };

    // Colors
    const colors = themeData.colors?.all || [];
    const colorLabels = generateColorLabels(colors, themeData.colors?.categories);
    for (const { name, hex, count, properties } of colorLabels) {
      tokens.color[name] = {
        $value: hex,
        $usage: count,
        $properties: properties,
      };
    }

    // Typography
    const fonts = themeData.fonts?.all || [];
    fonts.forEach((f, i) => {
      const key = i === 0 ? 'primary' : i === 1 ? 'secondary' : `font-${i + 1}`;
      tokens.typography.fontFamily[key] = {
        $value: f.family,
        $weights: f.weights,
        $styles: f.styles,
        $usage: f.count,
        $isCustom: f.isCustom,
      };
    });

    const fontSizes = extractFontSizes(themeData);
    fontSizes.forEach((size, i) => {
      const name = getSizeName(i, fontSizes.length);
      tokens.typography.fontSize[name] = { $value: size };
    });

    // Spacing
    const spacing = themeData.spacingScale || [];
    spacing.forEach((s, i) => {
      tokens.spacing[`space-${i + 1}`] = {
        $value: s.value,
        $pixelValue: s.pixelValue,
        $usage: s.count,
        $types: s.types,
      };
    });

    // Border Radius
    const radii = extractBorderRadii(themeData);
    radii.forEach((r, i) => {
      const name = i === 0 ? 'sm' : i === 1 ? 'md' : i === 2 ? 'lg' : `radius-${i + 1}`;
      tokens.borderRadius[name] = { $value: r };
    });

    // CSS Variables
    const variables = themeData.cssVariables || [];
    for (const v of variables) {
      tokens.cssVariables[v.name] = v.value;
    }
    
    // Add Screenshot
    if (themeData.screenshot) {
      tokens.screenshot = themeData.screenshot;
    }

    return JSON.stringify(tokens, null, 2);
  }

  /**
   * Generate code for a single component (element + children).
   * @param {Object} elementData - From extractElement()
   * @returns {{ html: string, css: string }}
   */
  function generateComponentCode(elementData) {
    if (!elementData || !elementData.tree) {
      return { html: '', css: '' };
    }

    const tree = elementData.tree;

    // Generate HTML
    const html = generateHTMLStructure(tree, 0, 5);

    // Generate CSS
    let css = '';
    function generateCSS(node) {
      if (!node || !node.styles) return;

      const selector = cleanSelector(node.selector || node.tagName);
      const entries = Object.entries(node.styles).filter(
        ([, v]) => v && v !== 'none' && v !== 'normal' && v !== 'auto'
      );

      if (entries.length > 0) {
        css += `${selector} {\n`;
        entries.forEach(([prop, value]) => {
          css += `  ${prop}: ${value};\n`;
        });
        css += '}\n\n';
      }

      if (node.children) {
        node.children.forEach(generateCSS);
      }
    }

    generateCSS(tree);

    return { html, css };
  }

  // ─── Helpers ─────────────────────────────────────────────────

  function generateColorLabels(colors, categories) {
    const labeled = [];
    const usedHexes = new Set();

    // Priority labels for categorized colors
    const catMap = [
      { key: 'backgrounds', prefix: 'bg' },
      { key: 'texts', prefix: 'text' },
      { key: 'accents', prefix: 'accent' },
      { key: 'borders', prefix: 'border' },
    ];

    if (categories) {
      for (const { key, prefix } of catMap) {
        const catColors = categories[key] || [];
        catColors.slice(0, 5).forEach((c, i) => {
          if (!usedHexes.has(c.hex)) {
            labeled.push({
              name: `${prefix}${i > 0 ? '-' + (i + 1) : ''}`,
              hex: c.hex,
              count: c.count,
              properties: c.properties,
            });
            usedHexes.add(c.hex);
          }
        });
      }
    }

    // Fill remaining with generic names
    for (const c of colors) {
      if (usedHexes.has(c.hex)) continue;
      labeled.push({
        name: `color-${labeled.length + 1}`,
        hex: c.hex,
        count: c.count,
        properties: c.properties,
      });
      usedHexes.add(c.hex);
      if (labeled.length >= 25) break;
    }

    return labeled;
  }

  function extractFontSizes(themeData) {
    const sizes = new Set();

    function walk(node) {
      if (!node) return;
      if (node.styles?.['font-size']) {
        sizes.add(node.styles['font-size']);
      }
      if (node.children) node.children.forEach(walk);
    }

    if (themeData.domTree) walk(themeData.domTree);

    return Array.from(sizes)
      .sort((a, b) => parseFloat(a) - parseFloat(b))
      .slice(0, 10);
  }

  function extractBorderRadii(themeData) {
    const radii = new Set();

    function walk(node) {
      if (!node) return;
      const props = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'];
      for (const p of props) {
        if (node.styles?.[p] && node.styles[p] !== '0px') {
          radii.add(node.styles[p]);
        }
      }
      if (node.children) node.children.forEach(walk);
    }

    if (themeData.domTree) walk(themeData.domTree);

    return Array.from(radii).sort((a, b) => parseFloat(a) - parseFloat(b)).slice(0, 6);
  }

  function getSizeName(index, total) {
    const names = ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
    return names[index] || `size-${index + 1}`;
  }

  function getGenericFallback(fontName) {
    const lower = fontName.toLowerCase();
    if (/mono|code|consola|courier/i.test(lower)) return 'monospace';
    if (/serif|georgia|times|garamond|palatino/i.test(lower)) return 'serif';
    return 'sans-serif';
  }

  function cleanSelector(selector) {
    if (!selector) return '';
    // Remove overly specific selectors
    return selector
      .replace(/:nth-child\(\d+\)/g, '')
      .replace(/\s*>\s*/g, ' > ')
      .trim();
  }

  function generateHTMLStructure(node, indent = 0, maxDepth = 3) {
    if (!node || indent > maxDepth) return '';

    const pad = '  '.repeat(indent);
    const tag = node.tagName;

    // Skip script, style, etc.
    if (['script', 'style', 'link', 'meta', 'noscript'].includes(tag)) return '';

    let attrs = '';
    if (node.id) attrs += ` id="${escapeHtml(node.id)}"`;
    if (node.classes && node.classes.length > 0) {
      attrs += ` class="${escapeHtml(node.classes.join(' '))}"`;
    }

    const selfClosing = ['img', 'br', 'hr', 'input', 'meta', 'link'].includes(tag);

    if (selfClosing) {
      return `${pad}<${tag}${attrs} />\n`;
    }

    let html = `${pad}<${tag}${attrs}>`;

    if (node.textContent) {
      html += escapeHtml(node.textContent);
    }

    const childrenHTML = (node.children || [])
      .slice(0, 10)
      .map((c) => generateHTMLStructure(c, indent + 1, maxDepth))
      .filter(Boolean)
      .join('');

    if (childrenHTML) {
      html += '\n' + childrenHTML + pad;
    }

    html += `</${tag}>\n`;

    return html;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ─── Public API ──────────────────────────────────────────────

  return {
    generateCSSVariables,
    generateFullCSS,
    generateHTMLTemplate,
    generateThemeTokens,
    generateComponentCode,
  };

})();

if (typeof window !== 'undefined') {
  window.StyleCloneCSSGenerator = CSSGenerator;
}
