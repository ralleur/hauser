/* ── Overlay-Zustandsmaschine des Szenen-Editors ──
   hidden → open → closing, analog roomEdit (overlay.svelte.ts).

   Bewusst getrennt vom scene-manager: die Shells (Phone und Panel) müssen nur
   wissen, OB das Overlay offen ist, um den lazy geladenen Editor zu rendern.
   Läge der Zustand weiter im Manager, zöge dieser Blick die komplette
   Szenen-Logik in den Startup-Chunk — gemessen 4 KiB gzip, die den kombinierten
   Phone-Startup über sein Budget hoben (docs/03).

   Der Manager verwirft den lokalen Entwurf beim Verlassen. */

import { m } from '../../paraglide/messages.js';
import type { SceneId } from './scene-config.ts';

export const sceneEdit = $state({
  mode: 'hidden' as 'hidden' | 'open' | 'closing',
  roomId: '',
  advanced: false,
  sceneId: 'gemuetlich' as SceneId,
});

let onLeave: (() => void) | null = null;

/** Der Szenen-Manager hängt hier das Verwerfen des Entwurfs ein. */
export function setSceneEditLeaveHook(hook: () => void): void {
  onLeave = hook;
}

export function openSceneEdit(roomId: string, sceneId: SceneId, advanced = false): void {
  sceneEdit.advanced = advanced;
  sceneEdit.roomId = roomId;
  sceneEdit.sceneId = sceneId;
  sceneEdit.mode = 'open';
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('hauser:scene-edit-open', { detail: { label: m.scene_scenes() } }));
}

export function closeSceneEdit(instant = false): void {
  if (sceneEdit.mode === 'hidden' || sceneEdit.mode === 'closing') return;
  onLeave?.();
  sceneEdit.mode = instant ? 'hidden' : 'closing';
}

export function finishSceneEditClose(): void {
  if (sceneEdit.mode === 'closing') sceneEdit.mode = 'hidden';
}
