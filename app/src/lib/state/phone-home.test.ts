import { describe, expect, it } from 'vitest';
import phoneShell from '../shells/PhoneAppShell.svelte?raw';
import phoneHome from '../components/phone/PhoneHomeFeed.svelte?raw';
import phoneQuickActions from '../components/phone/PhoneQuickActions.svelte?raw';
import phoneHomeExtras from '../components/phone/PhoneHomeExtras.svelte?raw';
import climatePill from '../components/ClimatePill.svelte?raw';
import roomCard from '../components/phone/RoomSummaryCard.svelte?raw';
import roomSheet from '../components/phone/RoomControlSheet.svelte?raw';
import roomControls from '../components/RoomControls.svelte?raw';
import phoneHomeState from './phone-home.ts?raw';
import type { Room } from './app.svelte.ts';
import {
  accessibleRoomSummary,
  phoneHeroVariantForRoom,
  phoneHeroUrl,
  projectPhoneRooms,
  reconcilePhoneRoomLayer,
  validPhoneRoom,
  type PhoneHomeReaders,
} from './phone-home.ts';

const rooms: Room[] = [
  {
    id: 'living', name: 'Wohnzimmer', presence: true, windowOpen: true,
    lights: [
      { id: 'ceiling', entityId: 'light.ceiling', name: 'Decke', dimmable: true },
      { id: 'lamp', entityId: 'light.lamp', name: 'Lampe', dimmable: false },
    ],
  },
  { id: 'empty', name: 'Flur', presence: false, windowOpen: false, lights: [] },
];

function readers(overrides: Partial<PhoneHomeReaders> = {}): PhoneHomeReaders {
  return {
    temperature: (roomId) => roomId === 'living' ? 21.4 : null,
    light: (_roomId, lightId) => lightId === 'ceiling' ? { on: true, brightness: 70 } : undefined,
    climate: () => null,
    ...overrides,
  };
}

describe('phone home room projection', () => {
  it('builds the visible day/night card asset and falls back to the living room', async () => {
    // B-27 D6: Phone laedt die Ableitung, nicht die Vollfassung.
    await expect(phoneHeroUrl('/', 'wohnzimmer', 'light')).resolves.toBe('/hero/wohnzimmer-light-phone.avif');
    await expect(phoneHeroUrl('/app', 'bad', 'dark')).resolves.toBe('/app/hero/bad-dark-phone.avif');
    /* Owner-Entscheidung 2026-09-06: Wo kein Bild passt, gilt das Wohnzimmer —
       eine leere Kachel ist die schlechtere Antwort. */
    await expect(phoneHeroUrl('/', 'garage', 'light')).resolves.toBe('/hero/wohnzimmer-light-phone.avif');
  });

  it('preserves room order and projects merged temperature/light/security values', () => {
    expect(projectPhoneRooms(rooms, readers())).toEqual([
      {
        id: 'living', name: 'Wohnzimmer', temperature: 21.4,
        lightsOn: 1, lightsKnown: 1, lightsTotal: 2,
        windowOpen: true, doorOpen: false, presence: true, camera: false, climateAvailable: false,
      },
      {
        id: 'empty', name: 'Flur', temperature: null,
        lightsOn: 0, lightsKnown: 0, lightsTotal: 0,
        windowOpen: false, doorOpen: false, presence: false, camera: false, climateAvailable: false,
      },
    ]);
  });

  it('uses evening and night images in rooms without lights and live state elsewhere', () => {
    const [living, empty] = projectPhoneRooms(rooms, readers());
    expect(phoneHeroVariantForRoom(empty, 'light', false)).toBe('light');
    expect(phoneHeroVariantForRoom(empty, 'dark', true)).toBe('dark');
    expect(phoneHeroVariantForRoom(empty, 'dark', false)).toBe('dark-off');
    expect(phoneHeroVariantForRoom(living, 'dark', false)).toBe('dark');
    expect(phoneHeroVariantForRoom({ ...living, lightsOn: 0 }, 'dark', true)).toBe('dark-off');
  });

  it('shows target and measured temperature in the shared climate pill', () => {
    expect(phoneQuickActions).toContain('<ClimatePill');
    expect(climatePill).toContain('m.climate_current()');
    expect(climatePill).toContain('centralClimate.currentValue');
  });

  it('tolerates missing readers and values without inventing room state', () => {
    const missing = projectPhoneRooms(rooms, readers({
      temperature: () => { throw new Error('not delivered'); },
      light: () => undefined,
      climate: () => undefined,
    }));
    expect(missing[0]).toMatchObject({ temperature: null, lightsOn: 0, lightsKnown: 0, lightsTotal: 2 });
    expect(accessibleRoomSummary(missing[0])).toContain('Keine Temperaturdaten');
    expect(accessibleRoomSummary(missing[0])).toContain('1 Fenster offen');
    expect(accessibleRoomSummary(missing[1])).toContain('Keine Lichter');
  });

  it('projects open doors apart from open windows', () => {
    const [living, empty] = projectPhoneRooms(rooms, readers({
      windowOpen: () => false,
      doorOpen: (roomId) => roomId === 'living',
    }));
    expect(living).toMatchObject({ windowOpen: false, doorOpen: true });
    expect(empty).toMatchObject({ windowOpen: false, doorOpen: false });
    expect(accessibleRoomSummary(living)).toContain('1 Tür offen');
    expect(accessibleRoomSummary(living)).not.toContain('Fenster');
    expect(accessibleRoomSummary({ ...living, windowOpen: true })).toContain('1 Fenster offen, 1 Tür offen');
    expect(accessibleRoomSummary(empty)).toContain('Fenster geschlossen');
  });

  it('accepts only configured room ids for the canonical room context', () => {
    expect(validPhoneRoom(rooms, 'living')?.name).toBe('Wohnzimmer');
    expect(validPhoneRoom(rooms, 'missing')).toBeUndefined();
    expect(validPhoneRoom(rooms, null)).toBeUndefined();
  });
});

describe('phone home source, command and modal boundaries', () => {
  it('branches the real feed through the canonical reactive phone projection', () => {
    expect(phoneShell).toMatch(/\{#if\s+target\.area\s*===\s*'home'\}/);
    expect(phoneShell).not.toMatch(/\{#if\s+nav\.screen\s*===\s*'home'\}/);
    expect(phoneShell).toMatch(/<PhoneHomeFeed/);
    expect(phoneShell).toMatch(/m\.phone_view_preparing\(\)/);
  });

  it('keeps cards as one accessible primary control and uses no hero/panel imports', () => {
    expect((roomCard.match(/<button/g) ?? [])).toHaveLength(1);
    expect(roomCard).toMatch(/aria-label=/);
    for (const source of [phoneShell, phoneHome, roomCard, roomSheet]) {
      for (const forbidden of ['RoomHero.svelte', 'HomeScreen', 'PanelAppShell', 'hls.js', 'IconPicker', 'icon-recents']) {
        expect(source).not.toContain(forbidden);
      }
    }
  });

  it('uses the shared resolver/loader and reactive assignment store without importing panel UI', () => {
    expect(phoneHome).toMatch(/const heroVariant = \$derived/);
    expect(phoneHome).toContain('appState.heroSun');
    expect(phoneHome).not.toContain('runtime.merged(SUN_ENTITY)');
    expect(phoneHome).toMatch(/<RoomSummaryCard[\s\S]*?heroVariant=\{phoneHeroVariantForRoom\(room, heroVariant, appState\.heroEvening\)\}/);
    expect(phoneHomeState).toContain("from '../components/room-hero-assets.ts'");
    expect(phoneHomeState).toContain('resolveRoomHero');
    expect(roomCard).toContain('roomHeroConfig(summary.id)');
    expect(roomCard).toContain('resolvePhoneHero');
    expect(roomCard).toContain('loadDecodedRoomHero');
    expect(roomCard).toContain('style:--phone-room-focus');
  });

  it('reuses the tablet room controls 1:1 and never calls a backend directly', () => {
    // Eine Erfahrung aus einem Guss: das Sheet rendert dieselbe RoomControls-
    // Komponente wie die Tablet-Seitenleiste (inkl. Long-Press-Overlays),
    // statt eigene Phone-Controls zu duplizieren.
    // Darstellungs-Props (z. B. stackedClimate) sind erlaubt, Steuerlogik nicht.
    expect(roomSheet).toMatch(/<RoomControls\s+\{room\}[^>]*\/>/);
    expect(roomControls).toMatch(/import '\.\.\/\.\.\/styles\/room-controls\.css'/);
    expect(roomSheet).not.toMatch(/toggleLight|setBrightness|stepTarget|setHvac|applyScene/);
    expect(roomSheet).not.toMatch(/callService|sendCommand|runtime\.dispatch|home-assistant/);
    expect(roomSheet).toMatch(/import\('\.\.\/DeviceDetail\.svelte'\)[\s\S]*<DeviceDetail\s*\/>/);
    expect(roomSheet).toMatch(/import\('\.\.\/SceneEdit\.svelte'\)[\s\S]*<SceneEdit\s*\/>/);
    expect(phoneShell).toMatch(/<RoomEdit\s*\/>/);
    // Long-Press auf der Raum-Kachel öffnet denselben Raum-Geräte-Editor
    // wie der Long-Press auf die Raum-Kachel der Tablet-Ansicht — und ist wie
    // dort im Bedienen-Modus gesperrt.
    expect(roomCard).toMatch(
      /use:longpress=\{\{ onLongPress: whenEditable\(\(\) => openRoomEdit\(summary\.id\)\) \}\}/,
    );
  });

  it('lets each custom quick button run its steps and show a single switch as pressed', () => {
    // Die Leiste gehört dir (wie die iOS-App): ein eigener Knopf löst seine
    // Schritte aus; gesperrt ist er nur offline und nur, wenn er etwas tut.
    expect(phoneQuickActions).toMatch(/onclick=\{\(\) => onAction\(item\)\}/);
    expect(phoneQuickActions).toMatch(/disabled=\{!online && item\.steps\.length > 0\}/);
    expect(phoneQuickActions).toMatch(/aria-pressed=\{item\.steps\.length === 1 \? quickActionActive\(item\) : undefined\}/);
  });

  it('opens the quick-action editor on long press, locked in operate mode', () => {
    // Gleicher Griff wie auf der Raum-Kachel: konfigurieren nur im
    // Bearbeiten-Modus, der kurze Tipp bleibt das Auslösen.
    expect(phoneQuickActions).toMatch(
      /use:longpress=\{\{ onLongPress: whenEditable\(\(\) => openEdit\(item\)\) \}\}/,
    );
    expect(phoneHomeExtras).toMatch(/<QuickActionEdit\s*\/>/);
  });

  it('implements the shared modal lifecycle, focus trap, close paths and outer outro', () => {
    expect(roomSheet).toMatch(/role="dialog"/);
    expect(roomSheet).toMatch(/aria-modal="true"/);
    expect(roomSheet).toMatch(/event\.target\s*!==\s*event\.currentTarget/);
    expect(roomSheet).toMatch(/event\.key\s*===\s*'Escape'/);
    expect(roomSheet).toContain('wrappedFocusIndex');
    expect(roomSheet).toMatch(/out:scrimExit/);
    expect(roomSheet).toMatch(/out:sheetExit/);
    expect(roomSheet).toContain("import { prefersReducedMotion, tokenDuration } from '../../motion/index.ts'");
    expect(phoneShell).toMatch(/createPhoneLayerController/);
    expect(phoneShell).not.toMatch(/inert=\{modalBlocking\}/);
  });

  it('closes the stacked tablet overlays with the lazy room-control closure', () => {
    expect(roomSheet).toMatch(/onDestroy\(\(\) => \{[\s\S]*closeDeviceDetail\(true\)/);
    expect(roomSheet).toMatch(/onDestroy\(\(\) => \{[\s\S]*closeSceneEdit\(true\)/);
    // Das Geräte-Detail bleibt exklusiv in der Raum-Sheet-Closure. Der Szenen-
    // Editor ist zusätzlich aus dem Raum-Editor erreichbar („Szenen anpassen")
    // und aktiviert seinen Shell-Host erst bei Bedarf — aber nur, solange kein
    // Raum-Sheet offen ist, das ihn selbst mitbringt.
    expect(phoneShell).not.toContain('deviceDetail');
    expect(phoneShell).toContain("addEventListener('hauser:scene-edit-open'");
    expect(phoneShell).toMatch(/\{#if !roomOpen && featureStylesReady && SceneEditComponent\}/);
  });

  it('recovers failed room and nested overlay chunks with retry and close actions', () => {
    expect(phoneShell).toMatch(/loadPhoneFeature\('room',[\s\S]*\{:catch\}[\s\S]*retryPhoneFeature[\s\S]*closeLayer\('close'\)/);
    expect(roomSheet).toMatch(/loadNestedLayer\('device',[\s\S]*\{:catch\}/);
    expect(roomSheet).toMatch(/loadNestedLayer\('scene',[\s\S]*\{:catch\}/);
    expect(roomSheet).toMatch(/retryNestedLayer\(id\)/);
    expect(roomSheet).toMatch(/closeNestedLayer\(id\)/);
    expect(roomSheet).toMatch(/closeDeviceDetail\(true\)/);
    expect(roomSheet).toMatch(/closeSceneEdit\(true\)/);
  });

  it('reconciles mount and dynamic room removal through one bounded controller lifecycle', () => {
    expect(reconcilePhoneRoomLayer(rooms, 'living', null, false, false)).toBe('open-current');
    expect(reconcilePhoneRoomLayer(rooms, 'living', 'room', true, true)).toBe('none');
    expect(reconcilePhoneRoomLayer(rooms, 'missing', null, false, false)).toBe('clear-stale');
    expect(reconcilePhoneRoomLayer(rooms, 'missing', 'room', true, true)).toBe('close-missing');

    expect(phoneShell).toMatch(/const action = reconcilePhoneRoomLayer/);
    expect(phoneShell).toMatch(/action === 'open-current'[\s\S]*openLayer\('room'\)/);
    expect(phoneShell).toMatch(/action === 'clear-stale'[\s\S]*appState\.currentRoom = null/);
    const recoveryBranch = phoneShell.match(/else if \(action === 'close-missing'\) \{([\s\S]*?)\n    \}/)?.[1] ?? '';
    expect(recoveryBranch).toMatch(/controller\.close\('navigation'\)/);
    expect(recoveryBranch).not.toMatch(/modalLifecycle\.finishOutro/);
    expect(recoveryBranch).not.toMatch(/activeLayer\s*=\s*null/);
    expect(phoneShell).toMatch(/onouteroutroend=\{handleOuterOutroEnd\}/);
    expect(phoneShell).toMatch(/restoreFocusToTitle \? null[\s\S]*restorePhoneFocus\(trigger, titleAnchor/);
  });

});
