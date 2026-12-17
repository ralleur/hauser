// SPDX-License-Identifier: AGPL-3.0-only
import { editMode, noteBlockedConfigAttempt } from '../../state/edit-mode.svelte.ts';

export const upgrade=$state({open:false,room:'',minimized:false});

export function exploreDesigns(room=''){
  if(!editMode.active){noteBlockedConfigAttempt(true);return;}
  if(!upgrade.open)upgrade.room=room;
  upgrade.open=true;
  upgrade.minimized=false;
}
