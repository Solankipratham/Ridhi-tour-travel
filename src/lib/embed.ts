/**
 * The hero mockup embeds this same app in iframes. Framed instances render the
 * real site but skip the mockup itself, which prevents recursive nesting.
 */
export function isEmbeddedFrame(): boolean {
  // Explicit host mode is used by responsive audits: the outer frame renders
  // the hero, while the site frames it opens still use the normal guard.
  if (new URLSearchParams(window.location.search).get('showcaseHost') === '1') {
    return false;
  }

  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin parents cannot be inspected; treat them as embedded too.
    return true;
  }
}

/** Applied before React renders so scrollbar/scroll-chaining styles are early. */
export function markEmbeddedFrame(): void {
  if (isEmbeddedFrame()) {
    document.documentElement.classList.add('embedded-site-frame');
  }
}
