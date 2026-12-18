// SPDX-License-Identifier: AGPL-3.0-only
import { createSpring, prefersReducedMotion } from '../motion/index.ts';
import { deviceOperable, setLightBrightness } from './commands.ts';
import { dimming } from './immersion-light.svelte.ts';

// The visual follows every sample. The device gets the first change, the
// latest value per interval and the exact endpoint, even on a short flick.
const commandIntervalMs = 120;

export function brightnessDrag(id: string, initial: number) {
  const preview = createSpring(initial, 'touch');
  const instant = prefersReducedMotion();
  let lastSent = initial, nextSend = 0;
  let trailing: ReturnType<typeof setTimeout> | undefined;

  function clearPreview() {
    if (dimming.get(id) === preview) dimming.delete(id);
  }

  function send(target: number, intermediate: boolean) {
    if (target === lastSent || !deviceOperable(id)) return;
    setLightBrightness(id, target, intermediate);
    lastSent = target;
    nextSend = performance.now() + commandIntervalMs;
  }

  function move(level: number) {
    dimming.set(id, preview);
    void preview.set(level, { instant });
    clearTimeout(trailing);
    const delay = nextSend - performance.now();
    if (delay <= 0) send(level, true);
    else trailing = setTimeout(() => send(level, true), delay);
  }

  function finish(level: number) {
    clearTimeout(trailing);
    send(level, false);
    if (dimming.get(id) === preview) void preview.set(level, { instant }).then(clearPreview);
  }

  function cancel() {
    clearTimeout(trailing);
    clearPreview();
    send(initial, true);
  }

  return { move, finish, cancel };
}
