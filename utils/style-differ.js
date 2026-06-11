/**
 * StyleClone — Style Differ
 * Compares style snapshots, generates override CSS, and merges override layers.
 */

const StyleDiffer = (() => {

  /**
   * Compare two style objects and return only changed properties.
   * @param {Object} original - Original styles { property: value }
   * @param {Object} modified - Modified styles { property: value }
   * @returns {Object} Only the properties that differ { property: newValue }
   */
  function computeDiff(original, modified) {
    const diff = {};

    // Properties changed or added in modified
    for (const [prop, value] of Object.entries(modified)) {
      if (original[prop] !== value) {
        diff[prop] = value;
      }
    }

    // Properties removed in modified (set to initial/unset)
    for (const prop of Object.keys(original)) {
      if (!(prop in modified)) {
        diff[prop] = 'unset';
      }
    }

    return diff;
  }

  /**
   * Compare two complete theme snapshots.
   * @param {Object} theme1 - First theme (baseline)
   * @param {Object} theme2 - Second theme (modified)
   * @returns {Object} Diff report
   */
  function compareThemes(theme1, theme2) {
    const report = {
      colors: {
        added: [],
        removed: [],
        changed: [],
      },
      fonts: {
        added: [],
        removed: [],
      },
      variables: {
        added: [],
        removed: [],
        changed: [],
      },
    };

    // Colors comparison
    const colors1 = new Map((theme1.colors?.all || []).map((c) => [c.hex, c]));
    const colors2 = new Map((theme2.colors?.all || []).map((c) => [c.hex, c]));

    for (const [hex, data] of colors2) {
      if (!colors1.has(hex)) {
        report.colors.added.push(data);
      }
    }
    for (const [hex, data] of colors1) {
      if (!colors2.has(hex)) {
        report.colors.removed.push(data);
      }
    }

    // Variables comparison
    const vars1 = new Map((theme1.cssVariables || []).map((v) => [v.name, v]));
    const vars2 = new Map((theme2.cssVariables || []).map((v) => [v.name, v]));

    for (const [name, data] of vars2) {
      if (!vars1.has(name)) {
        report.variables.added.push(data);
      } else if (vars1.get(name).value !== data.value) {
        report.variables.changed.push({
          name,
          oldValue: vars1.get(name).value,
          newValue: data.value,
        });
      }
    }
    for (const [name, data] of vars1) {
      if (!vars2.has(name)) {
        report.variables.removed.push(data);
      }
    }

    return report;
  }

  /**
   * Generate CSS override rules from a diff.
   * @param {Object} diff - { selector: { property: value, ... }, ... }
   * @returns {string} CSS string
   */
  function generateOverrideCSS(diff) {
    let css = '/* StyleClone — Overrides */\n\n';

    for (const [selector, props] of Object.entries(diff)) {
      const declarations = Object.entries(props)
        .map(([prop, value]) => `  ${prop}: ${value} !important;`)
        .join('\n');

      css += `${selector} {\n${declarations}\n}\n\n`;
    }

    return css;
  }

  /**
   * Merge multiple override layers into a single override object.
   * Later layers take priority.
   * @param  {...Object} layers - Override objects to merge
   * @returns {Object} Merged overrides
   */
  function mergeOverrides(...layers) {
    const merged = {};

    for (const layer of layers) {
      for (const [selector, props] of Object.entries(layer)) {
        if (!merged[selector]) {
          merged[selector] = {};
        }
        Object.assign(merged[selector], props);
      }
    }

    return merged;
  }

  /**
   * Flatten a nested override object into a flat CSS declarations map.
   * @param {Object} overrides
   * @returns {Array<{selector: string, property: string, value: string}>}
   */
  function flattenOverrides(overrides) {
    const flat = [];
    for (const [selector, props] of Object.entries(overrides)) {
      for (const [property, value] of Object.entries(props)) {
        flat.push({ selector, property, value });
      }
    }
    return flat;
  }

  /**
   * Count total number of property overrides.
   * @param {Object} overrides
   * @returns {number}
   */
  function countOverrides(overrides) {
    let count = 0;
    for (const props of Object.values(overrides)) {
      count += Object.keys(props).length;
    }
    return count;
  }

  // ─── Public API ──────────────────────────────────────────────

  return {
    computeDiff,
    compareThemes,
    generateOverrideCSS,
    mergeOverrides,
    flattenOverrides,
    countOverrides,
  };

})();

if (typeof window !== 'undefined') {
  window.StyleCloneStyleDiffer = StyleDiffer;
}
