/**
 * StyleClone — Layout Utilities
 * Detects layout types (flex/grid/block), extracts box model,
 * and analyzes responsive breakpoints.
 */

const LayoutUtils = (() => {

  /**
   * Determine the layout type of an element.
   * @param {Element} element
   * @returns {'flex'|'grid'|'block'|'inline'|'inline-flex'|'inline-grid'|'table'|'none'}
   */
  function getLayoutType(element) {
    const style = window.getComputedStyle(element);
    const display = style.display;

    if (display === 'none') return 'none';
    if (display === 'flex') return 'flex';
    if (display === 'inline-flex') return 'inline-flex';
    if (display === 'grid') return 'grid';
    if (display === 'inline-grid') return 'inline-grid';
    if (display.includes('table')) return 'table';
    if (display === 'inline' || display === 'inline-block') return 'inline';
    return 'block';
  }

  /**
   * Get all flex-related properties for a flex container.
   * @param {Element} element
   * @returns {Object|null}
   */
  function getFlexProperties(element) {
    const style = window.getComputedStyle(element);
    const display = style.display;

    if (!display.includes('flex')) return null;

    return {
      display,
      direction: style.flexDirection,
      wrap: style.flexWrap,
      justifyContent: style.justifyContent,
      alignItems: style.alignItems,
      alignContent: style.alignContent,
      gap: style.gap,
      rowGap: style.rowGap,
      columnGap: style.columnGap,
    };
  }

  /**
   * Get flex item properties for a child of a flex container.
   * @param {Element} element
   * @returns {Object|null}
   */
  function getFlexItemProperties(element) {
    const parent = element.parentElement;
    if (!parent) return null;

    const parentDisplay = window.getComputedStyle(parent).display;
    if (!parentDisplay.includes('flex')) return null;

    const style = window.getComputedStyle(element);
    return {
      order: style.order,
      flexGrow: style.flexGrow,
      flexShrink: style.flexShrink,
      flexBasis: style.flexBasis,
      alignSelf: style.alignSelf,
    };
  }

  /**
   * Get all grid-related properties for a grid container.
   * @param {Element} element
   * @returns {Object|null}
   */
  function getGridProperties(element) {
    const style = window.getComputedStyle(element);
    const display = style.display;

    if (!display.includes('grid')) return null;

    return {
      display,
      templateColumns: style.gridTemplateColumns,
      templateRows: style.gridTemplateRows,
      templateAreas: style.gridTemplateAreas,
      autoColumns: style.gridAutoColumns,
      autoRows: style.gridAutoRows,
      autoFlow: style.gridAutoFlow,
      gap: style.gap,
      rowGap: style.rowGap,
      columnGap: style.columnGap,
      justifyItems: style.justifyItems,
      alignItems: style.alignItems,
      justifyContent: style.justifyContent,
      alignContent: style.alignContent,
    };
  }

  /**
   * Get grid item properties for a child of a grid container.
   * @param {Element} element
   * @returns {Object|null}
   */
  function getGridItemProperties(element) {
    const parent = element.parentElement;
    if (!parent) return null;

    const parentDisplay = window.getComputedStyle(parent).display;
    if (!parentDisplay.includes('grid')) return null;

    const style = window.getComputedStyle(element);
    return {
      column: style.gridColumn,
      row: style.gridRow,
      area: style.gridArea,
      justifySelf: style.justifySelf,
      alignSelf: style.alignSelf,
    };
  }

  /**
   * Get the full box model for an element.
   * @param {Element} element
   * @returns {Object}
   */
  function getBoxModel(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();

    return {
      content: {
        width: rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
               - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth),
        height: rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
                - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth),
      },
      padding: {
        top: parseFloat(style.paddingTop) || 0,
        right: parseFloat(style.paddingRight) || 0,
        bottom: parseFloat(style.paddingBottom) || 0,
        left: parseFloat(style.paddingLeft) || 0,
      },
      border: {
        top: parseFloat(style.borderTopWidth) || 0,
        right: parseFloat(style.borderRightWidth) || 0,
        bottom: parseFloat(style.borderBottomWidth) || 0,
        left: parseFloat(style.borderLeftWidth) || 0,
      },
      margin: {
        top: parseFloat(style.marginTop) || 0,
        right: parseFloat(style.marginRight) || 0,
        bottom: parseFloat(style.marginBottom) || 0,
        left: parseFloat(style.marginLeft) || 0,
      },
      position: {
        type: style.position,
        top: style.top,
        right: style.right,
        bottom: style.bottom,
        left: style.left,
        zIndex: style.zIndex,
      },
      total: {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
    };
  }

  /**
   * Detect responsive breakpoints from stylesheets.
   * @returns {Array<{query: string, minWidth: number|null, maxWidth: number|null}>}
   */
  function detectResponsiveBreakpoints() {
    const breakpoints = new Map();

    for (const styleSheet of document.styleSheets) {
      try {
        for (const rule of styleSheet.cssRules) {
          if (rule instanceof CSSMediaRule) {
            const query = rule.conditionText || rule.media.mediaText;

            // Extract width values
            const minMatch = query.match(/min-width:\s*([\d.]+)(px|em|rem)/);
            const maxMatch = query.match(/max-width:\s*([\d.]+)(px|em|rem)/);

            let minWidth = null;
            let maxWidth = null;

            if (minMatch) {
              minWidth = parseFloat(minMatch[1]);
              if (minMatch[2] === 'em' || minMatch[2] === 'rem') minWidth *= 16;
            }

            if (maxMatch) {
              maxWidth = parseFloat(maxMatch[1]);
              if (maxMatch[2] === 'em' || maxMatch[2] === 'rem') maxWidth *= 16;
            }

            if (minWidth !== null || maxWidth !== null) {
              const key = `${minWidth || ''}-${maxWidth || ''}`;
              if (!breakpoints.has(key)) {
                breakpoints.set(key, {
                  query,
                  minWidth,
                  maxWidth,
                  ruleCount: 1,
                });
              } else {
                breakpoints.get(key).ruleCount++;
              }
            }
          }
        }
      } catch (e) {
        // Cross-origin, skip
      }
    }

    return Array.from(breakpoints.values())
      .sort((a, b) => (a.minWidth || 0) - (b.minWidth || 0));
  }

  /**
   * Get the positioning context (nearest positioned ancestor).
   * @param {Element} element
   * @returns {Object}
   */
  function getPositionContext(element) {
    const style = window.getComputedStyle(element);
    const position = style.position;

    let containingBlock = null;

    if (position === 'absolute' || position === 'fixed') {
      let parent = element.parentElement;
      while (parent && parent !== document.documentElement) {
        const parentPos = window.getComputedStyle(parent).position;
        if (parentPos !== 'static') {
          containingBlock = {
            tagName: parent.tagName.toLowerCase(),
            id: parent.id || null,
            position: parentPos,
          };
          break;
        }
        parent = parent.parentElement;
      }
    }

    return {
      position,
      containingBlock,
      isStacking: style.zIndex !== 'auto',
      zIndex: style.zIndex,
    };
  }

  /**
   * Analyze layout structure and return a summary.
   * @param {Element} root
   * @returns {Object}
   */
  function analyzeLayoutStructure(root) {
    const summary = {
      flexContainers: 0,
      gridContainers: 0,
      absoluteElements: 0,
      fixedElements: 0,
      tableLayouts: 0,
      floatedElements: 0,
      maxNestingDepth: 0,
    };

    function walk(element, depth) {
      if (depth > summary.maxNestingDepth) {
        summary.maxNestingDepth = depth;
      }

      const style = window.getComputedStyle(element);
      const display = style.display;
      const position = style.position;

      if (display.includes('flex')) summary.flexContainers++;
      if (display.includes('grid')) summary.gridContainers++;
      if (display.includes('table')) summary.tableLayouts++;
      if (position === 'absolute') summary.absoluteElements++;
      if (position === 'fixed') summary.fixedElements++;
      if (style.float !== 'none') summary.floatedElements++;

      for (const child of element.children) {
        walk(child, depth + 1);
      }
    }

    walk(root, 0);
    return summary;
  }

  // ─── Public API ──────────────────────────────────────────────────

  return {
    getLayoutType,
    getFlexProperties,
    getFlexItemProperties,
    getGridProperties,
    getGridItemProperties,
    getBoxModel,
    detectResponsiveBreakpoints,
    getPositionContext,
    analyzeLayoutStructure,
  };

})();

if (typeof window !== 'undefined') {
  window.StyleCloneLayoutUtils = LayoutUtils;
}
