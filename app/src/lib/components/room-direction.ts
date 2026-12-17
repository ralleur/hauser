// SPDX-License-Identifier: AGPL-3.0-only
/** Follow the shorter arc of the room strip, including the last/first seam. */
export function roomDirection(rooms: readonly {id: string}[], from: string, to: string): 1 | -1 {
  const distance = rooms.findIndex(r => r.id === to) - rooms.findIndex(r => r.id === from);
  return (Math.abs(distance) > rooms.length / 2 ? -distance : distance) < 0 ? -1 : 1;
}
