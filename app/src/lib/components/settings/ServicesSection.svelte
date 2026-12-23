<script lang="ts">
  /* ── Verbindungen · Dienste ──
     Gegliedert nach Modulen: Home Assistant als Grundlage, darunter je ein
     Block pro Screen — mit dem Schalter, der ihn an- und abschaltet, und der
     Konfiguration des Dienstes, der ihn füllt (Jellyfin für die Bibliothek,
     Paperless für die Ablage, iCloud/HA für den Kalender).

     Vorher lagen diese Angaben über vier Sektionen verstreut und die Frage
     „welche Bereiche hat mein Haus überhaupt?" ließ sich gar nicht
     beantworten. Was aus einem Dienst *angezeigt* wird, bleibt bewusst in
     „Inhalte". */
  import Icon from '../Icon.svelte';
  import { connection } from '../../state/connection.svelte.ts';
  import { authState, requestToken } from '../../state/auth.svelte.ts';
  import { configuredHaTransport, configuredHaUrl, HA_URL_DEFAULT } from '../../adapter/runtime.svelte.ts';
  import { jellyfin, JELLYFIN_URL_DEFAULT } from '../../adapter/jellyfin.ts';
  import { jellyfinLogin, isLoggingIn, libraryError, usingLiveLibrary } from '../../state/library.svelte.ts';
  import { settingsUi, settingsValues, setHaUrl, setJellyfinUrl, icloudSetup, setupICloudCalendar } from '../../state/settings.svelte.ts';
  import { refreshFamilyCalendar } from '../../state/calendar.svelte.ts';
  import { serviceProbes, probeLocalServices } from '../../state/service-probes.svelte.ts';
  import { confirmThen, isConfirming } from '../../state/settings-actions.svelte.ts';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { m } from '../../../paraglide/messages.js';
  import { AI_CUSTOMIZING_ENABLED } from '../../config/product-capabilities.ts';
  import { aiHealth, checkAiHealth } from '../../state/ai-health.svelte.ts';
  import { AMBIENT_LLM_DEFAULT_MODEL } from '../../state/ambient-copy-client.ts';
  import SettingsCardHead from './SettingsCardHead.svelte';
  import PaperlessConfig from './PaperlessConfig.svelte';
  import EnergyModuleConfig from './EnergyModuleConfig.svelte';
  import {
    moduleConfig, moduleEnabled, type ToggleableModuleId,
  } from '../../state/module-config.svelte.ts';
  import { setModuleEnabled } from '../../state/module-config-write.ts';
  import DeviceAddress from '../DeviceAddress.svelte';
  import PairingCard from './PairingCard.svelte';
  import RemoteCard from './RemoteCard.svelte';

  const conn = $derived(connection());

  /* Name für einen neu angelegten Navigationseintrag — die Oberfläche zeigt
     ohnehin die übersetzte Beschriftung, hier zählt nur ein sinnvoller
     Startwert in der Konfiguration. */
  function moduleLabel(id: ToggleableModuleId): string {
    switch (id) {
      case 'energy': return m.nav_energy();
      case 'calendar': return m.nav_calendar();
      case 'notes': return m.nav_notes();
      case 'media': return m.nav_media();
      case 'library': return m.nav_library();
      case 'ablage': return m.nav_files();
    }
  }
  /* B-08E11: Im Home-Assistant-App-Modus gibt es keine editierbare HA-Adresse
     und keinen Token — der Hauser-Server verbindet intern. */
  const managedByApp = configuredHaTransport() === 'gateway';
  const auth = authState();


  /* Die beiden lokalen Dienste einmal beim Öffnen der Sektion prüfen. */
  $effect(() => { void probeLocalServices(); });

  /* ── Jellyfin-Session (localStorage ist nicht reaktiv → Spiegel) ── */
  let jfSession = $state(jellyfin.hasSession());
  let jfUser = $state('');
  let jfPassword = $state('');

  async function onJellyfinLogin(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await jellyfinLogin(jfUser.trim(), jfPassword, settingsValues.jellyfinUrl);
    jfPassword = '';
    jfSession = jellyfin.hasSession();
    if (jfSession) {
      jfUser = '';
      if (!usingLiveLibrary) window.location.reload();
    }
  }

  function jellyfinLogout(): void {
    confirmThen('jf-session', () => {
      void jellyfin.logout();
      jfSession = false;
      settingsUi.needsReload = true;
    });
  }

  /* ── iCloud über den HA-Config-Flow ── */
  let icloudUser = $state('');
  let icloudPassword = $state('');

  async function onICloudSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await setupICloudCalendar(icloudUser, icloudPassword);
    icloudPassword = '';
    if (icloudSetup.result?.ok) {
      icloudUser = '';
      void refreshFamilyCalendar();
    }
  }

  const ablageDot = $derived(
    serviceProbes.ablage.state === 'checking' ? 'dot-degraded'
      : serviceProbes.ablage.state === 'ok' && serviceProbes.ablage.configured ? 'dot-online'
      : serviceProbes.ablage.state === 'ok' ? 'dot-degraded'
      : serviceProbes.ablage.state === 'error' ? 'dot-offline'
      : 'dot-degraded',
  );

  const ablageLabel = $derived(
    serviceProbes.ablage.state === 'checking' ? m.sys_service_checking()
      : serviceProbes.ablage.state === 'error' ? m.sys_service_unreachable()
      : !serviceProbes.ablage.configured ? m.sys_service_not_configured()
      : serviceProbes.ablage.unlocked ? m.sys_service_unlocked()
      : m.sys_service_locked(),
  );

  const dot = $derived(
    aiHealth.checking ? 'dot-degraded'
      : aiHealth.status === 'ok' ? 'dot-online'
      : aiHealth.status === 'unknown' ? 'dot-degraded'
      : 'dot-offline',
  );

  const label = $derived(
    aiHealth.checking ? m.sys_service_checking()
      : aiHealth.status === 'ok' ? m.sys_service_reachable()
      : aiHealth.status === 'unauthorized' ? m.sys_service_not_configured()
      : aiHealth.status === 'unknown' ? m.sys_service_checking()
      : m.sys_service_unreachable(),
  );
</script>

<div class="settings-group">
  <SettingsCardHead icon="i-home-assistant" tint="success" title={m.sys_group_services_ha()} />
  <div class="settings-row" data-setting-id="connection-status">
    <span class="dot {conn.dot}"></span>
    <div class="settings-row-text">
      <span class="settings-row-label">Home Assistant</span>
      <span class="settings-row-sub">{settingsValues.demoMode
        ? m.sys_demo_mode_note()
        : managedByApp ? m.sys_ha_managed_by_app() : configuredHaUrl()}</span>
    </div>
    <span class="settings-row-value">{conn.label}</span>
  </div>

  <div class="settings-row is-stacked" data-setting-id="device-address">
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_device_address()}</span>
    </div>
    <DeviceAddress />
  </div>

  <PairingCard />

  <RemoteCard />

  {#if !managedByApp}
  <div class="settings-row is-stacked" data-setting-id="ha-url">
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_address()}</span>
      <span class="settings-row-sub">{m.sys_default_hint({ value: HA_URL_DEFAULT })}</span>
    </div>
    <input class="settings-input num" type="url" placeholder={HA_URL_DEFAULT}
           aria-label={m.sys_ha_address()} autocomplete="off" spellcheck="false"
           value={settingsValues.haUrl}
           onchange={(e) => setHaUrl(e.currentTarget.value)} />
  </div>

  <div class="settings-row" data-setting-id="ha-token">
    <span class="settings-row-icon"><Icon name="i-key-variant" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_token()}</span>
      <span class="settings-row-sub">{auth.usingHa ? m.sys_token_reopen() : m.sys_demo_no_function()}</span>
    </div>
    <button class="secondary-btn pressable" type="button" disabled={!auth.usingHa}
            onclick={() => requestToken()}>{m.sys_renew()}</button>
  </div>
  {/if}

</div>

{#snippet moduleToggle(id: ToggleableModuleId)}
  <div class="settings-row" data-setting-id={`module-${id}`}>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_module_toggle()}</span>
      <span class="settings-row-sub">
        {moduleConfig.error && moduleConfig.busy === null
          ? (moduleConfig.error === 'HOUSEHOLD_CONFIG_MEDIA_TARGET_REQUIRED' ? m.sys_module_media_no_target() : m.sys_module_failed())
          : moduleConfig.saved ? m.sys_module_saved() : ''}
      </span>
    </div>
    <button class="settings-switch pressable" type="button" role="switch"
            aria-checked={moduleEnabled(id)} aria-label={m.sys_module_toggle()}
            disabled={moduleConfig.busy !== null || IS_DEMO}
            onclick={() => void setModuleEnabled(id, !moduleEnabled(id), moduleLabel(id))}>
      <span class="settings-switch-knob"></span>
    </button>
  </div>
{/snippet}

<!-- ── Module: ein Block je Screen ── -->
<div class="settings-group" data-setting-id="module-home">
  <SettingsCardHead icon="i-home" tint="warm" title={m.nav_home()} sub={m.sys_module_home_hint()} />
  <div class="settings-row">
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_module_required()}</span>
    </div>
  </div>
</div>

<div class="settings-group">
  <SettingsCardHead icon="i-flash" tint="warm" title={m.nav_energy()} sub={m.sys_module_energy_hint()} />
  {@render moduleToggle('energy')}
  <EnergyModuleConfig />
</div>

<div class="settings-group">
  <SettingsCardHead icon="i-calendar" tint="cool" title={m.nav_calendar()} sub={m.sys_module_calendar_hint()} />
  {@render moduleToggle('calendar')}
  <form class="settings-row is-stacked" data-setting-id="icloud-setup" onsubmit={onICloudSubmit}>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_icloud_connect()}</span>
      <span class="settings-row-sub">{m.sys_icloud_hint()}</span>
    </div>
    <div class="settings-form-grid">
      <input class="settings-input" type="email" placeholder={m.sys_apple_id_label()}
             aria-label={m.sys_apple_id()} autocomplete="off" spellcheck="false"
             bind:value={icloudUser} disabled={icloudSetup.running} />
      <input class="settings-input" type="password" placeholder={m.sys_app_password()}
             aria-label={m.sys_app_password()} autocomplete="off"
             bind:value={icloudPassword} disabled={icloudSetup.running} />
      <button class="secondary-btn pressable" type="submit"
              disabled={icloudSetup.running || !icloudUser.trim() || !icloudPassword || settingsValues.demoMode}>
        {icloudSetup.running ? m.sys_setting_up() : m.sys_setup()}
      </button>
    </div>
    {#if settingsValues.demoMode}
      <p class="settings-form-msg">{m.sys_demo_no_function_ha()}</p>
    {:else if icloudSetup.result}
      <p class="settings-form-msg" class:is-ok={icloudSetup.result.ok} class:is-error={!icloudSetup.result.ok} role="status">
        {icloudSetup.result.message}
      </p>
    {/if}
  </form>
</div>

<div class="settings-group">
  <SettingsCardHead icon="i-note-text" tint="neutral" title={m.nav_notes()} sub={m.sys_module_notes_hint()} />
  {@render moduleToggle('notes')}
</div>

<div class="settings-group">
  <SettingsCardHead icon="i-music-note" tint="cool" title={m.nav_media()} sub={m.sys_module_media_hint()} />
  <div class="settings-row" data-setting-id="module-media-experimental">
    <span class="settings-row-icon"><Icon name="i-flask" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_module_experimental()}</span>
    </div>
  </div>
  {@render moduleToggle('media')}
</div>

<div class="settings-group">
  <SettingsCardHead icon="i-play-network" tint="cool" title={m.nav_library()} sub={m.sys_module_library_hint()} />
  {@render moduleToggle('library')}
  <!-- Die Jellyfin-Konfiguration gehoert zum Modul: ist die Bibliothek aus,
       taucht weder Adresse noch Anmeldung noch Geraete-ID auf. -->
  {#if moduleEnabled('library')}
  <div class="settings-row is-stacked" data-setting-id="jf-url">
    <div class="settings-row-text">
      <span class="settings-row-label">Jellyfin-Adresse</span>
      <span class="settings-row-sub">{m.sys_default_hint({ value: JELLYFIN_URL_DEFAULT })}</span>
    </div>
    <input class="settings-input num" type="url" placeholder={JELLYFIN_URL_DEFAULT}
           aria-label="Jellyfin-Adresse" autocomplete="off" spellcheck="false"
           value={settingsValues.jellyfinUrl}
           onchange={(e) => setJellyfinUrl(e.currentTarget.value)} />
  </div>

  {#if jfSession}
    <div class="settings-row" data-setting-id="jf-session">
      <span class="settings-row-icon"><Icon name="i-key-variant" cls="icon icon-md" /></span>
      <div class="settings-row-text">
        <span class="settings-row-label">{m.sys_signed_in()}</span>
        <span class="settings-row-sub">{m.sys_session_hint()}</span>
      </div>
      <button class="secondary-btn danger-btn pressable" type="button" onclick={jellyfinLogout}>
        {isConfirming('jf-session') ? m.sys_signout_confirm() : m.sys_signout()}
      </button>
    </div>
  {:else}
    <form class="settings-row is-stacked" data-setting-id="jf-session" onsubmit={onJellyfinLogin}>
      <div class="settings-row-text">
        <span class="settings-row-label">{m.sys_jellyfin_signin()}</span>
        <span class="settings-row-sub">{usingLiveLibrary ? m.sys_signin_local_hint() : m.sys_library_demo_hint()}</span>
      </div>
      <div class="settings-form-grid">
        <input class="settings-input" type="text" placeholder={m.library_username()}
               aria-label="Jellyfin-Benutzername" autocomplete="username" spellcheck="false"
               bind:value={jfUser} disabled={IS_DEMO || isLoggingIn()} />
        <input class="settings-input" type="password" placeholder={m.library_password()}
               aria-label="Jellyfin-Passwort" autocomplete="current-password"
               bind:value={jfPassword} disabled={IS_DEMO || isLoggingIn()} />
        <button class="secondary-btn pressable" type="submit"
                disabled={IS_DEMO || isLoggingIn() || !jfUser.trim() || !jfPassword}>
          {isLoggingIn() ? m.sys_signing_in() : m.library_signin()}
        </button>
      </div>
      {#if libraryError()}
        <p class="settings-form-msg is-error" role="alert">{libraryError()}</p>
      {/if}
    </form>
  {/if}

  <div class="settings-row" data-setting-id="jf-device">
    <span class="settings-row-icon"><Icon name="i-server" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_device_id()}</span>
      <span class="settings-row-sub">{m.sys_device_id_hint()}</span>
    </div>
    <span class="settings-row-value num">{jellyfin.deviceId}</span>
  </div>
  {/if}

</div>

<div class="settings-group">
  <SettingsCardHead icon="i-shield-lock" tint="neutral" title={m.nav_files()} sub={m.sys_module_ablage_hint()} />
  {@render moduleToggle('ablage')}
  <div class="settings-row" data-setting-id="ablage-status">
    <span class="dot {ablageDot}"></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.settings_entry_ablage_status_label()}</span>
      <span class="settings-row-sub">{m.sys_ablage_hint()}</span>
    </div>
    <span class="settings-row-value">{ablageLabel}</span>
  </div>
  <PaperlessConfig />
</div>

{#if AI_CUSTOMIZING_ENABLED}
<div class="settings-group">
  <SettingsCardHead icon="i-creation" tint="cool" title={m.sys_group_services_ai()} />
  <div class="settings-row" data-setting-id="ai-access-status">
    <span class="dot {dot}"></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.settings_entry_ai_access_status_label()}</span>
      <span class="settings-row-sub">{m.sys_ai_access_hint()}</span>
    </div>
    <span class="settings-row-value">{label}</span>
    <button class="secondary-btn pressable" type="button" disabled={aiHealth.checking}
            onclick={() => void checkAiHealth()}>{m.sys_check()}</button>
  </div>

</div>
{/if}

<!-- Aufgerufene Modelle: eigene Karte, nicht in die Zugangskarte geschachtelt —
     eine .settings-group in einer .settings-group erbt Rahmen und Radius
     doppelt und bricht das Zeilenraster. -->
<div class="settings-group" data-setting-id="ai-models">
  <SettingsCardHead icon="i-creation" tint="cool"
                    title={m.settings_entry_ai_models_label()} sub={m.sys_ai_models_hint()} />
  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="i-creation" cls="icon icon-md" /></span>
    <div class="settings-row-text">
      <span class="settings-row-label">{m.sys_ai_model_ambient()}</span>
    </div>
    <span class="settings-row-value num">{AMBIENT_LLM_DEFAULT_MODEL}</span>
  </div>
</div>
