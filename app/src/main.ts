import { mount, unmount } from 'svelte';
// design-tokens/ bleibt Single Source of Truth — importiert, nicht kopiert (ADR-003/013)
import '../../design-tokens/tokens.css';
import './styles/climate-controls.css';
import './styles/on-image.css';
import './styles/action-controls.css';
import { initRecordingMode, IS_DEMO, recordingStorage } from './lib/demo/recording-mode.ts';
import { displaySession, watchDisplaySession } from './lib/adapter/display-session.ts';

const STARTUP_LABELS: Record<string, string> = {
  'hmi:app-start': 'app start',
  'hmi:svelte-mount': 'svelte mount',
  'hmi:first-render': 'first render',
  'hmi:interactive': 'interactive',
};

function markStartup(name: string): void {
  if (!import.meta.env.DEV) return;
  if (performance.getEntriesByName(name, 'mark').length === 0) performance.mark(name);
  const mark = performance.getEntriesByName(name, 'mark').at(-1);
  const start = performance.getEntriesByName('hmi:app-start', 'mark').at(-1)?.startTime ?? 0;
  if (!mark) return;
  console.debug(`[startup] ${STARTUP_LABELS[name]}: ${(mark.startTime - start).toFixed(1)} ms`);
  if (name !== 'hmi:app-start') {
    performance.measure(`hmi:app-start->${name}`, 'hmi:app-start', name);
  }
}

markStartup('hmi:app-start');

// Diese Literale müssen im initialen Modulgraphen liegen: Der Build-Gate misst
// Phone- und Panel-Shell als direkte, getrennte dynamische Ziele (ADR-020/B-25).
const shellLoaders = {
  phone: () => import('./lib/shells/PhoneAppShell.svelte'),
  panel: () => import('./lib/shells/PanelAppShell.svelte'),
};
type ShellModule = Awaited<ReturnType<(typeof shellLoaders)[keyof typeof shellLoaders]>>;

// Vor jedem lokalen First Paint, auch vor der Aufnahme-Demo und der Einrichtung.
const setupParam = new URL(location.href).searchParams.get('setup');
const lightExercise = import.meta.env.VITE_DEMO === '1' && setupParam === 'first-light';
const session = IS_DEMO ? { mode: 'private' as const } : await displaySession();
if (!IS_DEMO) watchDisplaySession(session.mode);
if (session.mode === 'private' && !lightExercise) initRecordingMode();
const demo = IS_DEMO && !lightExercise ? await import('./lib/demo/demo-mode.ts') : null;
demo?.installDemoApi();

async function healthStatus(): Promise<'ready' | 'setup_required' | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 1_000);
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = await response.json() as { status?: unknown };
    return payload.status === 'ready' || payload.status === 'setup_required'
      ? payload.status
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

/* B-27 A4: Erinnert nur, DASS Hotel Mode eingerichtet ist (siehe
   HOTEL_ENABLED_KEY in hotel-mode-bootstrap.ts). Das Literal steht hier
   bewusst doppelt — ein Import würde das Hotel-Modul in den Initialgraphen
   ziehen, den der Build-Gate misst. */
function hotelModeRemembered(): boolean {
  try { return localStorage.getItem('hmi:hotel-mode') === 'enabled'; }
  catch { return false; }
}

function afterFirstPaint(task: () => void): void {
  requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(task, 0)));
}

async function mountSetup(mode: 'first-run' | 'reconfigure'): Promise<unknown> {
  const { default: SetupWizard } = await import('./lib/components/SetupWizard.svelte');
  const app = mount(SetupWizard, { target: document.body, props: { mode } });
  markStartup('hmi:svelte-mount');
  if (import.meta.env.DEV) {
    requestAnimationFrame(() => {
      markStartup('hmi:first-render');
      markStartup('hmi:interactive');
    });
  }
  return app;
}

let mountedApp: Record<string, any> | null = null;
const reconfigureRequested = setupParam === 'reconfigure';
/* Den Erstlauf des Assistenten ansehen, ohne eine echte Anlage umzukonfigurieren.
   Erlaubt in der Entwicklungsfassung und in der Demo — dort beantwortet
   `installDemoApi()` jeden Aufruf des Assistenten isoliert, es kann also nichts
   geschrieben werden. Beide Flags sind im Produktionsbuild statisch `false`,
   der Zweig wird dort restlos wegoptimiert; im ausgelieferten Bundle existiert
   diese Adresse nicht. */
const firstRunPreview = (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1')
  && setupParam === 'first-run';

if (session.mode !== 'private') {
  const { default: LimitedDisplay } = await import('./lib/components/LimitedDisplay.svelte');
  mountedApp = mount(LimitedDisplay, { target: document.body, props: { lights: session.mode === 'limited' ? session.lights : null } });
} else if (import.meta.env.VITE_DEMO === '1' && lightExercise) {
  // The renderer reads settings at import time. Keep preferences (including
  // a room light scale of zero) and writes inside this disposable frame.
  try {
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { configurable: true, value: recordingStorage(null) });
    }
    const { default: Exercise } = await import('./lib/demo/LightExerciseHost.svelte');
    mountedApp = mount(Exercise, { target: document.body });
  } catch {
    parent.postMessage({ source: 'hauser-first-light', type: 'error' }, location.origin);
  }
} else if (reconfigureRequested) {
  mountedApp = await mountSetup('reconfigure') as Record<string, any>;
} else if (firstRunPreview) {
  mountedApp = await mountSetup('first-run') as Record<string, any>;
} else {
  const householdRuntime = await import('./lib/config/household-config-runtime.ts');

  let initialShell!: ShellModule;
  const startLocalShell = async () => {
    const { mountMinimalShell } = await import('./lib/shells/minimal-shell-loader.ts');
    const app = await mountMinimalShell(document.body);
    markStartup('hmi:svelte-mount');
    if (import.meta.env.DEV) {
      requestAnimationFrame(() => {
        markStartup('hmi:first-render');
        if (document.querySelector('[data-shell="minimal"] button:not([disabled])')) {
          markStartup('hmi:interactive');
        }
      });
    }
    return app;
  };

  const startHotelNeutralShell = async () => {
    const { default: HotelNeutralScreen } = await import('./lib/components/HotelNeutralScreen.svelte');
    if (mountedApp) await unmount(mountedApp);
    return mountedApp = mount(HotelNeutralScreen, { target: document.body });
  };

  // Erst die validierte Projektion darf produktive State-/Shell-Module laden.
  // App.svelte initialisiert Theme und DeviceManager genau einmal und startet
  // den Backendpfad weiterhin erst post-paint in onMount.
  const mountProductiveApp = async () => {
    const [
      appModule,
      { standalone },
      uiModeModule,
      { nav },
      { appState },
    ] = await Promise.all([
      import('./App.svelte'),
      import('./lib/state/standalone.svelte.ts'),
      import('./lib/state/ui-mode.svelte.ts'),
      import('./lib/state/nav.svelte.ts'),
      import('./lib/state/app.svelte.ts'),
    ]);
    uiModeModule.initUiMode();
    initialShell = await shellLoaders[uiModeModule.uiMode.effective]();
    document.documentElement.setAttribute('data-standalone', String(standalone.active));
    demo?.applyDemoDeepLink((screen) => { nav.screen = screen as typeof nav.screen; });
    if (demo) {
      const { applyDemoNames } = await import('./lib/demo/demo-names.ts');
      applyDemoNames(appState.rooms);
      if (import.meta.env.DEV && import.meta.env.ROOM_SCENE && import.meta.env.VITE_BACKEND === 'fake'
          && new URLSearchParams(location.search).has('werkstatt')) {
        const { loadDemoScene } = await import('./lib/room-images/scene/state.svelte.ts');
        await loadDemoScene('hauser');
        if(new URLSearchParams(location.search).has('bilder')){
          const {jumpToSetting}=await import('./lib/state/settings.svelte.ts');
          if(uiModeModule.uiMode.effective==='phone')appState.currentRoom=null;
          jumpToSetting('rooms-devices','room-image-wizard');
          nav.screen='system';
        }
        const roomId=new URLSearchParams(location.search).get('korrektur');
        if (roomId && appState.rooms.some(room=>room.id===roomId)) {
          const {refreshScene,selection}=await import('./lib/room-images/scene/state.svelte.ts');
          await refreshScene(roomId,new AbortController().signal).catch(()=>{});
          const {openRoomEdit}=await import('./lib/state/overlay.svelte.ts');
          openRoomEdit(roomId,selection(roomId)?'correct':'background');
        }
        sessionStorage.setItem('hmi:demo-greeted', '1');
      } else if (import.meta.env.VITE_DEMO === '1' && import.meta.env.VITE_BACKEND === 'fake') {
        const { loadDemoScene } = await import('./lib/room-images/scene/state.svelte.ts');
        await loadDemoScene();
      }
    }

    if (mountedApp) await unmount(mountedApp);
    mountedApp = mount(appModule.default, {
      target: document.body,
      props: { shellLoaders, initialShell },
    });
    if (import.meta.env.DEV && import.meta.env.ROOM_SCENE && demo && import.meta.env.VITE_BACKEND === 'fake'
        && new URLSearchParams(location.search).has('raumbilder')) {
      const {default:Wizard}=await import('./lib/components/settings/RoomImageWizard.svelte');
      const requested=new URLSearchParams(location.search).get('raumbilder');
      const roomId=appState.rooms.find(room=>room.id===requested)?.id??null;
      const wizard=mount(Wizard,{target:document.body,props:{
        open:true, roomId, roomIds:new URLSearchParams(location.search).getAll('raumwahl'), batch:true, initialWay:'auto', onclose(){
          void unmount(wizard);
          const url=new URL(location.href);
          url.searchParams.delete('raumbilder');
          url.searchParams.delete('raumwahl');
          history.replaceState(history.state,'',url);
        },
      }});
    }
    return mountedApp;
  };

  const startAuthorizedApp = async () => {
    // Hotel Mode entscheidet vor den produktiven Modulen, welche Oberfläche
    // überhaupt entsteht: außerhalb eines Aufenthalts wird gar keine Steuerung
    // geladen, während eines Aufenthalts stehen Gastmodell und Hotel-Runtime
    // danach bereits.
    //
    // B-27 A4: Erinnert dieses Gerät keine Hotelinstallation, ist das ein
    // reiner Statusabruf, der heute jeden Start um bis zu 2 s vor dem ersten
    // produktiven Modul aufhält. Er läuft deshalb hinter dem Paint. Ergibt er
    // wider Erwarten doch eine Hotelinstallation, hinterlegt er den Schlüssel
    // und ein Reload übernimmt den blockierenden Weg — die produktiven
    // Singletons stehen dann bereits, ein Reload ist der kleinste sichere
    // Cutover auf die eingeschränkte Oberfläche.
    if (!hotelModeRemembered()) {
      const app = await mountProductiveApp();
      afterFirstPaint(() => {
        void import('./lib/hotel-mode-bootstrap.ts')
          .then(({ resolveHotelBootstrap }) => resolveHotelBootstrap())
          .then((state) => { if (state.surface !== 'disabled') location.reload(); })
          .catch(() => { /* ohne Auskunft bleibt der bisherige Zustand gültig */ });
      });
      return app;
    }

    const { applyHotelBootstrap, mountHotelAdminLayer, mountHotelGuestLayer } =
      await import('./lib/hotel-mode-bootstrap.ts');
    const hotel = await applyHotelBootstrap();
    if (hotel.surface === 'inactive') {
      const neutral = await startHotelNeutralShell();
      await mountHotelAdminLayer(hotel.surface);
      return neutral;
    }

    const app = await mountProductiveApp();
    await mountHotelGuestLayer(hotel);
    await mountHotelAdminLayer(hotel.surface);
    return app;
  };

  const firstPaint = await householdRuntime.bootstrapHouseholdConfigFirstPaint({
    startLocalShell,
    startAuthorizedApp,
    healthStatus,
    scheduleValidation: afterFirstPaint,
  });
  mountedApp = firstPaint.app;

  afterFirstPaint(() => {
    void import('./lib/state/pwa-lifecycle.ts')
      .then(({ startPwaLifecycle }) => startPwaLifecycle());
  });

  void firstPaint.validation.then(async (result) => {
    if (result.status === 'setup_required') {
      if (mountedApp) await unmount(mountedApp);
      mountedApp = await mountSetup('first-run') as Record<string, any>;
    } else if (result.status === 'reload_required') {
      // Modul-Singletons wurden bereits für den First Paint erzeugt. Ein Reload
      // ist der kleinste sichere Cutover auf den ersetzten/gelöschten Snapshot.
      location.reload();
    } else if (result.status === 'blocked') {
      (await import('./lib/shells/minimal-shell-status.ts')).publishMinimalShellConfigStatus(result.code);
    }
  });
}

// Native scrolling is available immediately. Load the edge animations after paint.
afterFirstPaint(() => { void import('./lib/motion/scroll-bounce.js'); });

export default mountedApp;
