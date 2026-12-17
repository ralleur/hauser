// SPDX-License-Identifier: AGPL-3.0-only
import { lampPlacement } from '../../room-images/scene/model.ts';
import type { Scene } from '../../room-images/scene/model.ts';
import { appState } from '../../state/app.svelte.ts';
import { roomLightPlacements } from '../../state/immersion-light.svelte.ts';
import { isLamp, tapDevice } from '../../state/device-tap.ts';
import { deviceZoneOutline, nearestDeviceZone } from '../../state/device-zone-hit.ts';
import type { Selection } from '../../room-images/scene/state.svelte.ts';
import type { HeroImageCandidate } from '../room-hero-assets.ts';

// Use the rendered tile's crop, including its overscan. Unlike the large
// image, the grid has no extra touch halo around a lamp.
export function tapRoomLamp(event: MouseEvent, card: HTMLButtonElement, roomId: string,
  tile: Selection | null, painted: Scene | undefined, shownHero: HeroImageCandidate | null): boolean {
  const room = appState.rooms.find(room => room.id === roomId);
  const layer = card.querySelector('.phone-room-hero-layer.is-front');
  if (event.detail && room && layer && (tile || shownHero)) {
    let { left, top, width, height } = layer.getBoundingClientRect();
    if (tile) {
      const image = layer.querySelector('.hero-image-space');
      if (!image) return false;
      ({ left, top, width, height } = image.getBoundingClientRect());
    } else {
      const [x, y] = shownHero!.position.split(' ').map(value => parseFloat(value) / 100);
      const ratio = 106 / 75;
      const w = Math.max(width, height * ratio), h = Math.max(height, width / ratio);
      left += (width - w) * x;
      top += (height - h) * y;
      width = w;
      height = h;
    }
    const placements = roomLightPlacements(roomId);
    const rendered=painted ?? tile?.scene;
    const lamps = rendered ? rendered.lights.map(lamp => ({
      id: tile!.bindings[lamp.id]?.entityId,
      placement: lampPlacement(lamp),
    })) : room.lights.filter(isLamp).map(device => ({
      id: device.entityId, placement: placements[device.entityId],
    }));
    const zones = lamps.flatMap(({ id, placement }) => id && placement
      ? [{ id, outline: deviceZoneOutline(placement, width, height) }] : []);
    const hit = nearestDeviceZone(zones, { x: event.clientX - left, y: event.clientY - top }, 0);
    const device = hit && room.lights.find(item => item.entityId === hit.id);
    if (device && (isLamp(device) || device.category === 'switch')) {
      tapDevice(roomId, device, 'image');
      return true;
    }
  }
  return false;
}
