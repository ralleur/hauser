// SPDX-License-Identifier: AGPL-3.0-only
import { PreviewFiles } from '../room-images/scene/assets.ts';
import { validScene, type Scene } from '../room-images/scene/model.ts';

export const lampIds = ['read', 'table', 'tv', 'globe'] as const;

/** The example has a static plate and four precomputed passes. No room API. */
export async function loadExercise(signal: AbortSignal): Promise<{scene: Scene; release: () => void}> {
  const base = new URL('../media/first-light/', location.href);
  const get = async (name: string) => {
    const response = await fetch(new URL(name, base), { signal, credentials: 'omit' });
    if (!response.ok) throw Error('Missing example image');
    return response;
  };
  const scene: unknown = await (await get('scene.json')).json();
  if (!validScene(scene) || scene.version !== 2 || scene.source !== 'local'
      || scene.lights.length !== lampIds.length
      || !lampIds.every(id => scene.lights.some(lamp => lamp.id === id))) {
    throw Error('Invalid example scene');
  }
  const files = new PreviewFiles();
  const release = () => files.release();
  try {
    const entries = [[scene.master, 'day.webp'], ...scene.lights.map(lamp => [lamp.pass, lamp.id + '.png'])];
    // Finish all reads before registering any object URL, even on cancellation.
    const images = await Promise.all(entries.map(async ([id, name]) =>
      ({ id, bytes: await (await get(name)).arrayBuffer() })));
    for (const { id, bytes } of images) await files.add(id, bytes, signal);
    return { scene, release };
  } catch (error) {
    release();
    throw error;
  }
}
