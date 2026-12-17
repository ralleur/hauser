// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../paraglide/messages.js';

// The scene owns the contours. Each motor reports how far its pane is open.
export const DEMO_COVERS = {
  left: { entityId: 'cover.demo_rollo_wohnzimmer', type: 'roll', position: 20, label: m.demo_blind_left },
  middle: { entityId: 'cover.demo_sonnenblende_wohnzimmer', type: 'screen', position: 0, label: m.demo_screen_center },
  right: { entityId: 'cover.demo_rollo_wohnzimmer_rechts', type: 'roll', position: 65, label: m.demo_blind_right },
} as const;

export const ROOM_COVERS = {
  wohnzimmer: DEMO_COVERS,
  kinderzimmer: {
    left: { entityId: 'cover.demo_rollo_kinderzimmer', type: 'roll', position: 58, label: m.cat_cover },
  },
  flur: { left: { entityId: 'cover.demo_rollo_flur', type: 'roll', position: 47, label: m.cat_cover } },
  schlafzimmer: { left: { entityId: 'cover.demo_rollo_schlafzimmer', type: 'roll', position: 45, label: m.cat_cover } },
  kueche: { left: { entityId: 'cover.demo_rollo_kueche', type: 'roll', position: 72, label: m.cat_cover } },
} as const;

export const DEMO_MOTORS = Object.entries(ROOM_COVERS).flatMap(([roomId, panes]) =>
  Object.entries(panes).map(([pane, cover]) => ({ roomId, pane, ...cover })),
);

export const DEMO_COVER_BINDINGS = Object.fromEntries(
  Object.entries(DEMO_COVERS).map(([pane, { entityId, type }]) => [pane, { entityId, type }]),
);
