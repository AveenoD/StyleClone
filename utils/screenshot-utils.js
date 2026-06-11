/**
 * StyleClone — Screenshot Utilities
 * Handles scrolling the page and capturing a stitched full-page screenshot.
 */

const ScreenshotUtils = (() => {

  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  /**
   * Request a screenshot of the currently visible tab from the background script.
   */
  function captureVisibleTab() {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }, (response) => {
        if (response && response.success) {
          resolve(response.dataUrl);
        } else {
          reject(new Error(response?.error || 'Capture failed'));
        }
      });
    });
  }

  /**
   * Loads a base64 image data URL into an HTMLImageElement.
   */
  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  /**
   * Captures the entire page by scrolling down and stitching images.
   * Note: This attempts to capture the full scroll height, but complex
   * layouts (like internal scroll containers) might not render perfectly.
   */
  async function captureFullPage() {
    // 1. Get total dimensions
    const totalWidth = document.documentElement.scrollWidth;
    const totalHeight = document.documentElement.scrollHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Save original scroll state
    const originalScrollY = window.scrollY;
    const originalScrollX = window.scrollX;
    const originalOverflow = document.body.style.overflow;
    
    // Hide scrollbars to avoid capturing them in the middle of the stitched image
    document.body.style.overflow = 'hidden';

    // Hide StyleClone inspector overlay so it doesn't appear in the screenshot
    const shadowHost = document.getElementById('styleclone-shadow-host');
    const originalShadowDisplay = shadowHost ? shadowHost.style.display : '';
    if (shadowHost) {
      shadowHost.style.display = 'none';
    }

    // Limit maximum height to avoid memory crashes on infinite scroll pages
    const MAX_HEIGHT = 15000; 
    const captureHeight = Math.min(totalHeight, MAX_HEIGHT);

    // 2. Prepare off-screen canvas
    const canvas = document.createElement('canvas');
    canvas.width = viewportWidth;
    canvas.height = captureHeight;
    const ctx = canvas.getContext('2d');

    const scrollPositions = [];
    for (let y = 0; y < captureHeight; y += viewportHeight) {
      // Avoid overscrolling past the bottom
      const yPos = Math.min(y, captureHeight - viewportHeight);
      scrollPositions.push(yPos);
      if (yPos + viewportHeight >= captureHeight) break;
    }

    try {
      // 3. Scroll and capture
      for (const y of scrollPositions) {
        window.scrollTo(0, y);
        // Wait for rendering, lazy loaded images, and sticky headers to settle
        // Chrome restricts captureVisibleTab to 2 calls per second, so we must wait > 500ms
        await wait(600);

        const dataUrl = await captureVisibleTab();
        const img = await loadImage(dataUrl);

        // Calculate device pixel ratio scaling if needed
        const scaleX = img.width / viewportWidth;
        const scaleY = img.height / viewportHeight;

        // Draw image onto canvas
        ctx.drawImage(
          img,
          0, 0, img.width, img.height,    // Source
          0, y, viewportWidth, viewportHeight // Destination
        );
      }

      // 4. Export as compressed JPEG
      const finalImageBase64 = canvas.toDataURL('image/jpeg', 0.8);
      return finalImageBase64;

    } catch (error) {
      console.error('StyleClone: Full page screenshot failed:', error);
      return null;
    } finally {
      // 5. Restore state
      if (shadowHost) {
        shadowHost.style.display = originalShadowDisplay;
      }
      document.body.style.overflow = originalOverflow;
      window.scrollTo(originalScrollX, originalScrollY);
    }
  }

  return {
    captureFullPage
  };

})();

if (typeof window !== 'undefined') {
  window.StyleCloneScreenshotUtils = ScreenshotUtils;
}
