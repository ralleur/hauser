import { afterEach, describe, expect, it, vi } from 'vitest';
import { longpress } from './longpress.ts';

type Handler = (event: any) => void;

class TestNode {
  private listeners = new Map<string, { handler: Handler; capture: boolean }[]>();

  addEventListener(type: string, handler: Handler, options?: AddEventListenerOptions | boolean) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), { handler, capture }]);
  }

  removeEventListener(type: string, handler: Handler, options?: EventListenerOptions | boolean) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((l) => l.handler !== handler || l.capture !== capture),
    );
  }

  dispatch(type: string, init: Record<string, unknown> = {}) {
    let defaultPrevented = false;
    let propagationStopped = false;
    let immediateStopped = false;
    const event = {
      button: 0,
      clientX: 0,
      clientY: 0,
      type,
      ...init,
      preventDefault: () => { defaultPrevented = true; },
      stopPropagation: () => { propagationStopped = true; },
      stopImmediatePropagation: () => { immediateStopped = true; propagationStopped = true; },
      get defaultPrevented() { return defaultPrevented; },
      get propagationStopped() { return propagationStopped; },
      get immediateStopped() { return immediateStopped; },
    };
    const listeners = this.listeners.get(type) ?? [];
    for (const { handler } of listeners.filter((l) => l.capture)) {
      if (immediateStopped) break;
      handler(event);
    }
    // Same-target bubble listeners still run after stopPropagation(); only
    // stopImmediatePropagation() suppresses the Svelte onclick on the same node.
    for (const { handler } of listeners.filter((l) => !l.capture)) {
      if (immediateStopped) break;
      handler(event);
    }
    return event;
  }
}

afterEach(() => vi.useRealTimers());

describe('longpress action', () => {
  it('feuert nach dem konfigurierten Delay', () => {
    vi.useFakeTimers();
    const fired = vi.fn();
    const node = new TestNode();
    longpress(node as unknown as HTMLElement, { onLongPress: fired, ms: 120 });

    node.dispatch('pointerdown');
    vi.advanceTimersByTime(119);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledOnce();
  });

  it('bricht bei Bewegung über der Toleranz ab', () => {
    vi.useFakeTimers();
    const fired = vi.fn();
    const node = new TestNode();
    longpress(node as unknown as HTMLElement, { onLongPress: fired, ms: 120 });

    node.dispatch('pointerdown', { clientX: 10, clientY: 10 });
    node.dispatch('pointermove', { clientX: 21, clientY: 10 });
    vi.advanceTimersByTime(120);

    expect(fired).not.toHaveBeenCalled();
  });

  it('unterbindet nach dem Halten nur den Touch-Folgeklick, auch wenn das Detail das Ziel überdeckt', () => {
    vi.useFakeTimers();
    const node = new TestNode();
    const detail = new TestNode();
    const close = vi.fn();
    const open = vi.fn();
    longpress(node as unknown as HTMLElement, { onLongPress: open });
    detail.addEventListener('click', close);
    const touch = (target: TestNode, ms: number) => {
      target.dispatch('pointerdown', { pointerType: 'touch' });
      vi.advanceTimersByTime(ms);
      target.dispatch('pointerup', { pointerType: 'touch' });
      // Touch-Ende am ursprünglichen Ziel, Browser-Klick auf der obersten Ebene.
      if (!target.dispatch('touchend').defaultPrevented) detail.dispatch('click', { detail: 1 });
    };

    touch(node, 670);
    expect(open).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    touch(detail, 30);
    expect(close).toHaveBeenCalledOnce();
  });

  it('behält kurze Tipps und abgebrochene Gesten bei', () => {
    vi.useFakeTimers();
    const fired = vi.fn();
    const node = new TestNode();
    longpress(node as unknown as HTMLElement, { onLongPress: fired });
    node.dispatch('pointerdown');
    node.dispatch('pointercancel');
    vi.advanceTimersByTime(670);
    expect(fired).not.toHaveBeenCalled();
    expect(node.dispatch('contextmenu').defaultPrevented).toBe(false);

    node.dispatch('pointerdown');
    node.dispatch('pointerup');
    expect(node.dispatch('touchend').defaultPrevented).toBe(false);
    expect(node.dispatch('click', { detail: 1 }).defaultPrevented).toBe(false);
  });

  it('schluckt nach einem Long-Press nur den Mausklick und lässt die Tastatur zu', () => {
    vi.useFakeTimers();
    const fired = vi.fn();
    const click = vi.fn();
    const node = new TestNode();
    longpress(node as unknown as HTMLElement, { onLongPress: fired, ms: 50 });
    node.addEventListener('click', click);

    node.dispatch('pointerdown');
    vi.advanceTimersByTime(50);
    node.dispatch('pointerup');
    expect(node.dispatch('contextmenu').defaultPrevented).toBe(true);
    node.dispatch('click', { detail: 0 });
    expect(click).toHaveBeenCalledOnce();
    click.mockClear();
    const event = node.dispatch('click', { detail: 1 });

    expect(fired).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
    expect(click).not.toHaveBeenCalled();
  });
});
