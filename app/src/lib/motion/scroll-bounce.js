// SPDX-License-Identifier: AGPL-3.0-only
// Shared by the web client and the launcher's offline WebView. Leave scrolling,
// momentum, snap points and gesture arbitration to the browser. Only the part
// of a gesture that goes beyond the content moves the visible rows.
function installScrollBounce() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const passive = { passive: true };
  let finger, scroll, timer;

  // The production CSS minifier can turn 300ms into .3s.
  function milliseconds(style, token) {
    const text = style.getPropertyValue(token).trim();
    return parseFloat(text) * (text.endsWith('ms') ? 1 : 1000);
  }

  function findScroll(event, horizontal, delta) {
    let first;
    for (const node of event.composedPath()) {
      if (!(node instanceof HTMLElement)) continue;
      const style = getComputedStyle(node);
      // Older panel clients drag the rail themselves (pan-y) but clamp it
      // at both ends. Newer clients already spring inside a room viewport.
      const bareRail = horizontal && node.matches('.tab-nav > .room-rail') && node.childElementCount > 1;
      if (event.type === 'touchmove' && (style.touchAction === 'none' ||
          (!bareRail && style.touchAction.includes(horizontal ? 'pan-y' : 'pan-x')) ||
          node.matches('input, select, [role="slider"], [contenteditable="true"]'))) return;
      const overflow = horizontal ? style.overflowX : style.overflowY;
      if (overflow !== 'auto' && overflow !== 'scroll') continue;
      const max = horizontal ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight;
      if (max <= 1 && !bareRail) continue;
      const position = () => horizontal ? node.scrollLeft : node.scrollTop;
      const at = position();
      const candidate = { node, horizontal, max, position, at };
      // Respect nested scrolling. A parent that can still scroll gets the gesture.
      first ??= candidate;
      if ((delta > 0 ? at > 0 : at < max) ||
          (horizontal ? style.overscrollBehaviorX : style.overscrollBehaviorY) !== 'auto') {
        first = candidate;
        break;
      }
    }
    if (!first) return;
    const style = getComputedStyle(first.node);
    return {
      ...first, pull: 0, rows: [], last: performance.now(),
      limit: parseFloat(style.getPropertyValue('--touch-preferred')),
      fast: milliseconds(style, '--duration-fast'),
      duration: milliseconds(style, '--duration-enter'),
      easing: style.getPropertyValue('--ease-glider').trim(),
    };
  }

  // Additive translations preserve press feedback, drag transforms and the
  // fixed glass frame. Only animate visible children, even in a large grid.
  function rows(s) {
    const box = s.node.getBoundingClientRect();
    const children = [...s.node.children].filter(child => {
      const rect = child.getBoundingClientRect();
      if (rect.bottom <= box.top || rect.top >= box.bottom || rect.right <= box.left || rect.left >= box.right) return false;
      const position = getComputedStyle(child).position;
      return position !== 'fixed' && position !== 'sticky';
    });
    return s.node.childElementCount ? children : [s.node];
  }

  function translation(s, shift) {
    return s.horizontal ? shift + 'px 0' : '0 ' + shift + 'px';
  }

  function resistance(s, extra) {
    return extra / (2 + Math.abs(extra) / s.limit);
  }

  function pull(s, delta) {
    const at = s.position();
    if (at < 0 || at > s.max + 1) return; // Native rubber band.
    const extra = at <= 1 && delta > 0 || at >= s.max - 1 && delta < 0;
    if (!extra) { release(s); return; }
    s.pull += delta;
    if (!s.rows.length) {
      const range = [translation(s, -s.limit), translation(s, s.limit)];
      s.rows = rows(s).map(child => {
        const animation = child.animate({ translate: range }, { duration: 2 * s.limit, fill: 'both', composite: 'add' });
        animation.pause();
        return animation;
      });
    }
    const shift = resistance(s, s.pull);
    for (const animation of s.rows) animation.currentTime = s.limit + shift;
  }

  function release(s) {
    if (!s?.pull) return;
    const from = translation(s, resistance(s, s.pull));
    for (const animation of s.rows) {
      animation.cancel();
      if (!reduced.matches) animation.effect.target.animate({ translate: [from, '0px 0px'] },
        { duration: s.duration, easing: s.easing, composite: 'add' });
    }
    s.rows = [];
    s.pull = 0;
  }

  function reset() {
    clearTimeout(timer);
    release(scroll);
    scroll = finger = undefined;
  }

  document.addEventListener('touchstart', event => {
    reset();
    if (!reduced.matches && event.touches.length === 1) finger = event.touches[0];
  }, passive);

  document.addEventListener('touchmove', event => {
    if (!finger || event.touches.length !== 1 || event.defaultPrevented) return reset();
    const next = event.touches[0];
    const dx = next.clientX - finger.clientX, dy = next.clientY - finger.clientY;
    finger = next;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    scroll ??= findScroll(event, horizontal, horizontal ? dx : dy);
    if (!scroll) return reset();
    pull(scroll, scroll.horizontal ? dx : dy);
  }, passive);

  document.addEventListener('touchcancel', reset, passive);
  document.addEventListener('touchend', () => {
    finger = undefined;
    if (!scroll || scroll.pull) return reset();
    // A flick can reach the edge after the finger has already lifted.
    timer = setTimeout(reset, scroll.duration);
  }, passive);

  document.addEventListener('scroll', event => {
    const s = scroll;
    if (event.target !== s?.node) return;
    const at = s.position(), now = performance.now();
    if (!finger && !s.pull && ((at === 0 && s.at > 0) || (at >= s.max - 1 && s.at < s.max - 1))) {
      const shift = resistance(s, (s.at - at) * s.fast / Math.max(1, now - s.last));
      for (const row of rows(s)) row.animate([
        { translate: '0px 0px' },
        { translate: translation(s, shift), offset: s.fast / (s.fast + s.duration), easing: s.easing },
        { translate: '0px 0px' },
      ], { duration: s.fast + s.duration, composite: 'add' });
      return reset();
    }
    s.at = at;
    s.last = now;
    if (!finger) { clearTimeout(timer); timer = setTimeout(reset, s.duration); }
  }, { capture: true, passive: true });

  document.addEventListener('wheel', event => {
    if (event.ctrlKey || event.defaultPrevented || reduced.matches || finger) return;
    const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = -(horizontal && event.deltaX ? event.deltaX : event.deltaY);
    const next = findScroll(event, horizontal, delta);
    if (!next) return;
    if (scroll?.node !== next.node || scroll.horizontal !== horizontal) { reset(); scroll = next; }
    pull(scroll, event.deltaMode ? Math.sign(delta) * scroll.limit : delta);
    clearTimeout(timer);
    timer = setTimeout(reset, scroll.fast);
  }, passive);

  window.addEventListener('blur', reset);
  reduced.addEventListener('change', reset);
}

// WebKit on iOS already supplies native elastic scrolling.
if (!CSS.supports('-webkit-touch-callout', 'none')) installScrollBounce();
