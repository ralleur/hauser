// SPDX-License-Identifier: AGPL-3.0-only
// Safari can resize its visible area without resizing the layout viewport.
// Leave pinch zoom to the browser.
export function followWindow(): () => void {
  const view = window.visualViewport;
  const root = document.documentElement;
  const properties = ['--window-height', '--window-width', '--window-top', '--window-left'];
  let frame = 0;
  function measure() {
    frame = 0;
    const visible = view && view.scale === 1 ? view : null;
    const height = Math.min(window.innerHeight, visible?.height || window.innerHeight);
    const width = Math.min(window.innerWidth, visible?.width || window.innerWidth);
    if (!height || !width) return;
    const values = [height, width, visible?.offsetTop ?? 0, visible?.offsetLeft ?? 0];
    properties.forEach((key, index) => root.style.setProperty(key, values[index] + 'px'));
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  measure();
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  view?.addEventListener('resize', schedule);
  view?.addEventListener('scroll', schedule);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('pageshow', schedule);
    view?.removeEventListener('resize', schedule);
    view?.removeEventListener('scroll', schedule);
    properties.forEach(key => root.style.removeProperty(key));
  };
}
