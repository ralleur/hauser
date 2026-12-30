## 0.104.4 - 2026-12-30

- “Weather across the whole image” keeps rain and snow visible after a browser refresh, even in rooms without windows. With the setting off, weather stays inside the windows.
- Phones now fetch the weather when a room scene loads late.
- Back up before updating. Keep the web port on a trusted network.

## 0.104.3 - 2026-12-25

- The header and navigation stay in view when you rotate a tablet or resize the window. Scroll the room grid to see more rooms.
- The contact list has a visible Close button. Use the window icon to reopen it.
- Collapse and expand notifications without dismissing them. New critical alerts can still appear.
- Back up before updating. Keep the web port on a trusted network.

## 0.104.2 - 2026-12-23

- When trying new lighting, Hauser skips old marks for switches that do not count as lights.
- Select an unwanted light point in **Devices**, choose **Remove light point**, then preview and confirm. The preview button stays visible while you scroll.
- Services explains why Home Assistant AI integrations do not appear in Hauser and hides the inactive agent check.
- Back up before updating. Keep the web port on a trusted network.

## 0.104.1 - 2026-12-22

- The room bar springs back at both ends even when every room fits on screen.
- Remote access settings clarify when Tailscale Funnel creates a public address and distinguish an unknown status from a stopped connection.
- Back up before updating. Keep the web port on a trusted network.

## 0.104.0 - 2026-12-21

- Tap empty space in the room picture to show or hide labels. Select **All devices** to open the tiles.
- In Edit mode, hold a room to change its settings or hold a scene to preview and save changes. Importing a Home Assistant scene runs it once.
- Tap the central temperature reading to compare room temperatures and targets, with humidity and CO₂ where available.
- Lamp light and window effects fit the picture more closely. Scrollable lists spring back at the edges.
- Back up before updating. Keep the web port on a trusted network.

## 0.103.0 - 2026-12-19

- In Image control, tap an empty spot to reveal scene names. Use the round buttons at the bottom right to switch scenes. Tap **Back** within five seconds to undo the change.
- The bell at the top appears for unread notifications. Read messages again from the room menu. The separate window icon shows when a window or door is open and opens the sensor list.
- Back up before updating. Keep the web port on a trusted network.

## 0.102.0 - 2026-12-19

- See the brightness change while you drag the dimmer. Setup and the room picture editor now use the same controls.
- [Try the interactive room](https://hauserhome.app/?lang=en#try). Pick a light, place it on the sample photo and check the result in the evening preview. All devices in the example are simulated.
- [Test your first light](https://hauserhome.app/docs/getting-started/first-setup/#test-one-light) before adding your own picture.
- Back up before updating. Keep the web port on a trusted network.

## 0.101.1 - 2026-12-18

- Room pictures once again show the colour or white temperature reported by your lights.
- Adjust **Light glow in room pictures** in the preview or under **Settings → Room and exterior pictures**. This changes the glow in all rooms on this device without dimming the actual lights.
- Blinds follow angled window edges more closely, including in existing pictures with a suitable window outline.
- Back up before updating. Keep the web port on a trusted LAN. See the App documentation for requirements and recovery.

## 0.101.0 - 2026-12-17

- **Room and exterior pictures** shows the current mode, the next step for each room and progress while art styles are being drawn.
- Your existing pictures and controls stay in place. Preview local lighting and choose **Enable for this room** when ready. You can restore the previous picture.
- Optional art styles use ChatGPT or an OpenAI API key. Only confirmed jobs send selected pictures to OpenAI. Usage limits or charges may apply. Updating starts no jobs.
- Tap a blind to move it or hold it for the slider. Try the lights and blinds in the [six-room demo](https://hauserhome.app/demo/#image).
- Back up before updating. Keep the web port on a trusted LAN. See the App documentation for requirements and recovery.

## 0.100.0 - 2026-12-15

**The Hauser Room Engine** brings individual lights to your room picture. [Tap the floor lamp in the demo](https://hauserhome.app/demo/#image) and watch the sofa light up. Hold the lamp to dim it.

- In the web app, choose **Try lighting on the current picture**. Mark the opening of the lampshade, preview day and night and enable the room when you are ready. Lighting is calculated on your server. Existing rooms keep their settings.
- The mobile tour now waits for the room controls on first load. **Try again** restarts the tour after a loading error.
- Back up before updating. Keep the web port on a trusted LAN. See the app documentation for requirements and recovery.

## 0.56.0 - 2026-12-15

- Set up a first light, see its reported state and return to the tiles from picture controls.
- Try local lighting on an assigned daylight picture. Check the draft and enable each room separately. Existing rooms stay as they are. Restore the previous picture in the assistant.
- Back up Hauser before updating. Keep the web port on a trusted LAN. Rendering uses server CPU and memory. Only the optional illustration sends pictures to a provider with consent and may incur costs or use quota. See the App documentation for platform limits and recovery.

## 0.55.3 - 2026-12-04

- Rooms without smart lighting switch from the lit evening picture to the unlit night picture at the end of civil twilight.

## 0.55.2 - 2026-12-03

- Set the duration when starting an idle Home Assistant timer.
- Delete completed reminders directly from the note menu.
- Show the additional weather forecast when selecting 24 hours and the provider supplies it.
- Start playback on a compatible Jellyfin device from Hauser’s library.
- Correct the wiki link in the add-on documentation.

## 0.55.1 - 2026-11-29

- Reminders: delete directly from an open note's menu after confirmation.
- Motorised windows and blinds: optional per-device confirmation before movement.
- Home Assistant timer helpers can be assigned to rooms and started, resumed or cancelled from their device sheet.

## 0.55.0 - 2026-11-26

- Reminders: permanently delete an individual open or completed note from the reminders table.
- Commute: the standby switch appears while the background map loads. Local routes use vector tiles when both Overpass mirrors fail.
- Room pictures: very dim lights retain a visible glow, and a tap on free space in image control shows the way back to the controls.

## 0.54.0 - 2026-11-20

- Commute: the route uses available space before shrinking, with clock and travel details placed in free corners. Map coverage extends beyond every edge, including vertical routes.
- Rooms on tablets: pinch between a room and All rooms. The selected room view is remembered, growing tiles remain visible beyond the grid, and gestures do not send device commands. Android tablets and iPad use landscape orientation.
- Room weather: rain and snow follow each decoded room picture through crossfades and appear in All rooms with the same window geometry.
- Weather: optional feels-like temperature and UV sensors, current-day sunrise/sunset, and layouts that omit unavailable measurements. Current UV readings are distinguished from daily forecast maxima in web and native iOS.
- Simulator: Return to reality stops the timelapse, resets every override and closes the simulator in web and native iOS.
- Lamps: switched-on Home Assistant lights without a brightness attribute retain a visible glow.
- Reminders: Home Assistant todo lists can be marked done from web and phone note menus; server errors keep the note open.
- Android beta.3: the local launcher stays usable during server failures, retries the connection, and restores Hauser when available. The Apps drawer and search remain open during retries.

## 0.54.1 - 2026-11-23

- Standby: prepare the complete commute viewport and map drawing before it becomes visible. Switching to a buffered commute view no longer waits for another network request; failed refreshes retain the prepared map.
- Android tablets: device settings show the actual tablet model, and entering standby closes the device menu across the full screen.
- Jellyfin: sign in directly beside the server address even when the demo library is selected. A successful sign-in activates the real library automatically; failed sign-ins retain the demo. Native iOS settings also offer direct sign-in.

## 0.53.0 - 2026-11-18

- Notifications: native iOS completes notification taps on the main thread, fixing the reported crash when opening a leaving-home notification.
- Notes: edit menus and dialogs stay at the touch position above moving screens; editing and completing a note saves normally.
- Scenes: deleting every scene in a room remains saved after reloading.
- Android and phone browsers: rain and snow appear inside the room picture's configured window regions.
- Rooms: the initial background follows the saved room layout after reload (thanks to @tiptronic, PR #44). Image framing can be adjusted separately for phones and wall panels, including bundled pictures, with the same saved focus in native iOS.
- Commute: preload and retain background maps, remember the manually chosen view between visits, and format long departure countdowns in hours and minutes.
- Room pictures: stronger additive lamp light in day and night scenes avoids a grey glow centre; temperature text on room cards has more contrast.
- Weather: select a Home Assistant weather entity, including providers exposed through HA, and optionally use your own outdoor temperature, rain, wind and humidity sensors. Forecasts follow the selected provider; live readings refresh every 30 seconds.
- Reliability: handle superseded view transitions, reject negative animation durations and report an occupied server port clearly. Layout measurements defer their writes until after ResizeObserver delivery, preventing undelivered-notification loops. Stresshaus recognises renamed simulators, keeps scene-editor queries inside the editor and reconnects interrupted configuration reads once.

## 0.52.1 - 2026-11-17

- Website: an automatic, bilingual introduction shows real lighting, commute, room images, energy, shopping and standby. The panel keeps its tablet proportions between 4:3 and 16:10, captions float clear of controls and the route, and tour controls sit on the left. Pause, chapter selection and free exploration stay available; touching the app pauses the tour.
- Public demo: the Cologne–Aachen commute includes a prepared regional map and simulated traffic in web and native iOS, available without route setup or a recording-mode switch.
- Demo image control: corrected zones for the dining lamp shade, blinds on the tall left window, ceiling lamp and TV globe lamp. Unchanged older demo mappings update automatically; visitor placements are preserved.

## 0.52.0 - 2026-11-16

- Commute: the lock screen places the clock and travel card around the route. The background map fills the screen and uses a regional overview for longer journeys.
- Commute: set arrival times by weekday or change the next office day once. The map shows reported fog, ice and speed cameras, and the card can show a snow forecast along the route. The parking sensor has been removed.
- Recording demo: switch on a fictional household in Settings → Maintenance. Includes calendars, shopping lists, tasks and a simulated Cologne–Aachen commute that needs no Home Assistant or TomTom setup. Sample text follows German or English, with English for other languages.

## 0.51.1 - 2026-11-15

- Weather: detailed current conditions, 12/24-hour and seven-day forecasts, weather overlays above Home and standby, and real observed rain radar with buffered playback and background refresh.
- Android: home launcher, device controls, Apps with Google Play search, notification centre, floating Hauser keyboard and direct Power-button standby; Android beta.2 is available as a signed update.
- Performance: transform-driven navigation indicator, fewer repeated app-icon and status transfers, and an iOS image cache sized by its actual memory cost.
- Panel: smooth room-to-tile transitions, persistent bottom navigation, restored smoky glass and System hidden in use mode.
- Standby: compact notifications at the top without the redundant heading and counter; full messages remain available on tap.
- Commute: load settings and live traffic in large Home Assistant households whose state data exceeds 1 MiB; applies to web and native iOS.
- Light controls: remove the room-bulb counting switch.
- Files: digit places for numeric PIN entry; the keyboard opens only after tapping the field.
- Android tablets: Google Play catalog search without a featured banner, shared navigation for Store and Apps, and notifications in the bottom-right status pill.
- Standby: temperature moves smoothly with the time and date when switching to the commute view.

## 0.51.0 - 2026-11-15

- Configurable commute view using the Home Assistant TomTom integration, live traffic preview and lock-screen switching.
- Coloured maps with water and green areas, smoother transitions and cached rendering for wall tablets.
- Pure black Deep Night background and a discreet car icon for the commute.

## 0.50.5 - 2026-11-14

- Image control: device zones accept taps up to 32 pixels beyond their edges. Overlapping touch margins select one device using the nearest original zone, with direct hits taking priority.

## 0.50.4 - 2026-11-14

- Touch: overlays fit smaller tablet screens without growing beyond their existing size. Light colours stay visible without scrolling.

## 0.50.3 - 2026-11-14

- Android companion: paired WebView sessions authenticate HTTP and WebSocket requests, with exact-Origin CSRF checks and revocation. Signed Android beta: https://hauserhome.app/android/.

# Changelog

## 0.50.2 - 2026-11-14

- Panel: the button beside Help cycles through Full screen, All rooms and Image control. Hold it to unlock editing and open configuration; an Edit PIN is still required when set.
- All rooms: tapping a room whose controls are visible closes the control panels; tapping again opens them.

## 0.50.1 - 2026-11-13

- Setup: Jellyfin activation accepts valid sessions on servers with legacy authentication disabled, using the same supported authorization header as the library login (#43).

## 0.50.0 - 2026-11-02

- Room: every device on the picture gets a resizable area; a shape button switches to a rectangle with four free corners, so a blind can cover its window. The tappable area follows the shape.

## 0.49.1 - 2026-10-29

- Installation: corrected the baseline x86-64 image build.
- Room: image control is available on phones; on wall panels, a tap explains the way back and a left-edge swipe restores the controls.
- Room: all three stage view options stay readable on the dark surface, including in the light theme.
- Room image setup: fading lamps that are off can be disabled per room; the light glow and device controls stay intact.
- Media: Home Assistant source selection, saved stream and playlist IDs, correct playback parameters and shared presets with the native app. Demo presets stay in demo households.
- Laundry: mismatched state names show the source's internal values; native setup uses the current validate-and-confirm flow.

## 0.48.2 - 2026-10-25

- The pale veil of a lamp that is off stays on the lamp in the demo rooms.
- The lamp picture on the project page opens the demo in image control.

## 0.48.1 - 2026-10-24

- Leaving the scene editor puts every lamp back the way it was, also next to a
  Home Assistant light group; adjusting one lamp no longer reruns the scene.
- “Assign devices” is back in the room settings.

## 0.48.0 - 2026-10-24

- A lamp that is off goes pale inside its light zone in the room picture on
  the wall panel; its warm colour fades back when it is switched on.
- The live demo places its lamps on the drawn lamps, and the project page
  shows the effect in moment 02.

## 0.47.0 - 2026-10-23

- Room and exterior pictures have clear “Change image” and “Set up image”
  entries, one editor for devices, light zones, windows, weather and surfaces,
  and a guided manual workflow for preparing and uploading the four variants.
- A consistent dark workspace, readable confirmation buttons and simpler
  navigation make image editing easier on different screen sizes.
- Light tiles still switch the correct Home Assistant entity while room
  assignments are changing.

## 0.46.1 - 2026-10-21

- Gate: Home Assistant no longer marks the Hauser app as experimental, and it
  no longer needs advanced mode to show up. The beta note stays in the
  documentation.
- The project page and the guide show image control and the new energy
  screen on the phone.
- Remote control wins again: after a scene, Hauser re-sends to a lamp that
  has not reached its target at most twice. Radio sockets without feedback
  were switched back on endlessly whenever their own remote turned them off.
- The room picker keeps the same tile height on a half-full last page, and
  the controls below get the freed space.
- Five taps on the clock open the simulator even with relaxed mouse clicks;
  the developer overlay at the bottom left no longer appears along the way.

## 0.46.0 - 2026-10-19

- A glance: the room lightbulb only counts lamps; doors and windows are told
  apart; a notification when a newer Hauser version is waiting.
- Touch: up, stop and down right on the blind's tile; the temperature control
  switches between tick slider, plus and minus, and an upright slider.
- Room: the panel's room picker shows up to eight rooms per page by default.
- Hauser speaks Spanish.
- The library asks for the Jellyfin address when none is set; the hidden
  simulator opens again with five relaxed taps on the clock.
- A glance: room cards in **All rooms** and on the phone show the room
  temperature, following the room's **Show temperature** setting.
- Room: lamp zones show their size and can be stretched into an ellipse and
  rotated to fit a lampshade.
- Room: every device can be placed on the room image and is controlled by
  tapping it there, just like its tile.
- Room: one configuration mode with width, view and grid in place; new
  **Image control** view that is used only through devices on the image.
- Energy on the phone: large house picture with solar, battery and grid
  below it; a home battery can be assigned, and consumers saved by entity ID
  show their names.

## 0.45.0 - 2026-10-15

- Room on the phone: an eye button hides the controls and leaves only the
  room image, as in the iOS app.
- Unreachable cameras no longer count as Hauser server errors.

## 0.44.0 - 2026-10-14

- A glance: a scrollable notification sidebar follows the room controls'
  hide delay, and a visible count opens every active message. Opening does
  not dismiss notifications. Native iOS receives and dismisses HA messages.
- Room: Music Assistant players have playback, volume and starting music
  by name in web and native media screens. Library browsing and queue
  editing remain outside this first integration.
- The notification guide includes a last-caller automation example.

## 0.43.5 - 2026-10-12

- Notification rules show the current Home Assistant entity name. Condition
  notifications disappear when none of the rule's enabled triggers still match;
  missing readings do not count as resolution, and finished laundry stays for
  acknowledgement. Existing rules receive the updated blueprints on startup.
- The native iOS notification-rule editor now sends the server's trigger
  format correctly, including numeric thresholds and zero-delay state rules.
- Image processing on older x86-64 hosts now has a native baseline fallback
  for CPUs that cannot run the WebAssembly SIMD fallback either. Modern hosts
  keep their existing image library.
- Room selection and device controls now scroll together on web panels and
  in the native iPad app, keeping lower switches reachable when room cards
  take up the available height. Vertical touch scrolling also works when
  starting on the web room selector.

## 0.43.4 - 2026-10-11

- Scenes now keep checking actual device states until every remaining target
  is confirmed together. Only devices that still differ receive another command;
  temporary read or connection failures no longer end the check. New controls
  and Undo take precedence. Available in the web app and the native iOS app.

## 0.43.3 - 2026-10-10

- Dignity when things fail: older Linux x86-64 hosts no longer lose the entire
  app when the native image library crashes with an illegal instruction. Hauser
  tests the library in a separate process and uses portable image processing
  if that test fails. The portable library now matches the current sharp version.

## 0.43.2 - 2026-10-08

- A camera whose stream keeps breaking no longer floods Home Assistant: Hauser
  waits half a minute before opening the stream again instead of retrying many
  times a second, each time with a fresh still image. Cameras also pause while
  the standby screen covers them, while the room controls are hidden and while
  the browser tab is in the background; a camera popup still plays over the
  standby screen. The native iOS app stops fetching camera stills under its
  standby screen as well.
- The image library behind room pictures is updated to close a reported
  security issue in one of its components.

## 0.43.1 - 2026-10-06

- Dimming an Apple Home light no longer keeps ramping after you let go: the
  brightness glides briefly and then goes straight to the value you chose, even
  when a lamp answers slowly. Same in the web panel and the native iOS app.

## 0.43.0 - 2026-10-06

- Moving to another Home Assistant no longer means starting over: Settings →
  Maintenance now downloads one backup file with rooms, devices, scenes,
  settings, notification rules, family data and room pictures, and restores it
  on any Hauser server. Credentials such as tokens and PINs stay out of the
  file. Restoring keeps the previous state as a backup on the server and
  restarts Hauser by itself. Available in the web panel and the native iOS app.

## 0.42.0 - 2026-10-05

- Room-picture settings now offer “Define objects” directly in the web and native
  iOS apps. View existing objects, change their type and outline, or add shapes
  freehand or with a rectangle and draggable corners.
- Object edits also work with the bundled room pictures and remain associated
  with the selected room and picture.

## 0.41.0 - 2026-10-05

- Room and touch: drag window corners to fit slanted panes; existing polygon
  markings keep their shape when edited. Available in web and native iOS.
- Room: uploaded pictures now receive a local overcast version alongside evening
  and night. Older pictures get missing overcast versions after updating, while
  supplied versions stay intact. Each derived version can be restored from day,
  without an AI account or provider call.

## 0.40.0 - 2026-10-04

- Room-picture settings show the current picture, creation method, windows
  and lighting variants directly. First-time setup and changing a picture
  have separate, clearer sections. Also available in iOS build 106.
- Uploaded and manually created pictures can be adjusted in place. Replacing
  a variant preserves its creation method and window markings.
- Drawing windows on a phone no longer swipes to another room.
- Apple Home dimming through the web bridge follows a smooth transition and
  stops immediately for a newer command.
- Updated README and wiki with clearer setup paths and platform guidance.

## 0.39.2 - 2026-10-03

- Light commands fade over 300 ms, including brightness changes from sliders,
  scenes and undo. Controls remain immediate. Requires lights with transition
  support; the native iOS app includes the same change in build 103.

## 0.39.1 - 2026-10-03

- Room-photo uploads also accept streamed requests without Content-Length.
  Upload size limits remain enforced; failures show their specific cause.
- The optional Tailscale sign-in reminder appears once instead of repeatedly.

## 0.39.0 - 2026-10-03

- Camera popups: long-press a camera, enable automatic fullscreen, select
  a motion/person/doorbell trigger and choose 5–120 seconds. Returns to the
  previous screen automatically. Settings apply to this device.

## 0.38.1 - 2026-10-03

- **Grace under failure:** room sensors keep their correct room after Home
  Assistant areas are renamed, including humidity and CO₂.
- A delayed failure from an earlier device command no longer rolls back a
  newer setting. Home Assistant timeouts while reading a response are reported
  as temporarily unavailable.
- Sensor dropdowns remain readable on glass surfaces. Room and energy sensor
  lists can be searched by name or entity ID.
- Updated development dependencies to address the reported vulnerabilities.

## 0.38.0 - 2026-10-02

- The lock screen weather icon follows the weather outside (sun, clouds, rain,
  snow) instead of always showing the sun.
- New room setting “Weather across the whole image” for garden and terrace
  pictures, and a CO₂ value next to temperature and humidity.
- Appearance → Card style offers “Glass light” for tablets where full glass
  stutters.
- Tankerkönig fuel stations no longer count as windows or doors.
- Lock screen elements no longer hang over the screen edges when arranged.

## 0.37.2 - 2026-10-01

- When Hauser recalculates the evening and night versions of older room
  photos after an update, a notification on the panel (and in the iOS app)
  says so and names the rooms; the App log records the duration.
- Older photos that sit only in the image library now darken in the evening
  as well.

## 0.36.1 - 2026-09-30

- The demo always shows the latest release instead of an older copy kept by the
  browser.

## 0.36.0 - 2026-09-30

- A new area in Home Assistant becomes a room: a new device there, or one that
  moves there, appears in that room without running the setup again.

## 0.35.1 - 2026-09-30

- Room settings on the wall panel: the device column stands on a solid surface
  like the settings, room image, scenes and lamps stay at the top while the
  settings below scroll, and hints use Hauser's own typeface.

## 0.35.0 - 2026-09-29

- Room settings (heating, temperature, humidity, windows, motion) sit directly
  under "Assign lamps" instead of on a separate "Advanced" page, as in the iOS
  app.
- Own room photos uploaded before 0.33 now darken in the evening and at night
  like newer ones.

## 0.34.3 - 2026-09-28

- Energy sensors can be chosen and saved while the Energy page is still
  switched off; the selection stays when Energy is switched off and on.

## 0.34.2 - 2026-09-28

- Panel width, rooms per row and "return to use mode automatically" survive a
  browser restart: they come back from the server instead of resetting to the
  defaults (#28).

## 0.32.0 - 2026-09-27

- Hauser speaks Dutch: Nederlands under Settings → Appearance → Interface
  language, contributed by @pservais (#26).
- The control surface can hide itself after a set time without touch, and
  "All rooms" shows a chosen number of rows and scrolls the rest (layout menu).
- Room setup on the panel stands exactly where the room is controlled: same
  selection, scenes and tiles, with image, lamps and settings beside them.
- A thermostat added to a room without climate becomes the room's climate
  (heat pumps stay devices); an unreadable calendar entry no longer breaks the
  standby week.

## 0.31.0 - 2026-09-27

- Errors write themselves down: an error log on the server, in the browser and
  in the iOS app, free of names, readings and addresses; the question mark
  offers to include it and shows every line first. Nothing leaves on its own.
- One device Home Assistant describes in an unexpected way no longer stops the
  update of all devices after it.

## 0.30.2 - 2026-09-27

- Notification rules and the laundry assistant reach Home Assistant again:
  the Add-on ships the built app only, and the server now finds its
  blueprints there instead of reporting a missing blueprint (#25).

## 0.28.0 - 2026-09-25

- The week on the standby screen lies open on the map, times in amber or gold.
- Room configuration on the panel and arranging the energy notes sit on a blueprint.

## 0.27.0 - 2026-09-25

- Room tiles show a green dot while a motion or presence sensor in the room
  reports someone, and a quiet camera symbol when the room has a camera.

## 0.26.1 - 2026-09-25

- Notification rules can be saved again and survive a restart of the App (#25).
- A birthday with letters such as "Ł" or an emoji in the name no longer stops
  the server.

## 0.26.0 - 2026-09-24

- Hauser follows Home Assistant: a device moved to another area moves to that
  room; new lights, switches, blinds and vacuums appear in the room of their area.
- Room sensors, the phone action and central climate are saved for the whole
  household, not only on one device (#24).

## 0.25.0 - 2026-09-24

- Rain on the standby screen is now visible, still quieter than the clock.

## 0.24.1 - 2026-09-24

- A heat pump or boiler is no longer taken for a room's heating; the room
  configuration can hide a heater with “Show heating”.

## 0.24.0 - 2026-09-24

- A moving blind or motorised door stops with a tap on its tile; slats that
  only open and close get two tilt buttons in the device detail.

## 0.23.2 - 2026-09-24

- A room's chosen temperature and humidity sensor now shows on every device, not only the browser it was picked in (#24).

## 0.23.1 - 2026-09-24

- A person on the reminders board can be removed; their reminders stay and
  move to the shared ones. A pencil beside the name shows that a tap renames.

## 0.23.0 - 2026-09-24

- A TV with a remote in Home Assistant, such as an Apple TV, gets a
  direction pad with select, back, home and play in its device detail.
- Birthdays, holidays and the first snow greet on the phone too, above the
  rooms.
- A device added to a room celebrates briefly: the plus turns into a gold
  check and six sparks fly up.
- Energy: a second tap on “Today” shows the day's balance — how much of the
  use came from your own sun and which gap the grid filled; on the phone it
  sits right under “Today”.
- Energy: the sun travels in an arc between sunrise and sunset above the
  day's figures; under clouds only a pale shimmer remains. The house follows
  the weather: a grey sky when it is cloudy, rain and snow over the whole
  picture.
- The phone's quick bar is yours: fill its four fields with all off, the
  central temperature (two fields or compact with the home average) and your
  own buttons that run scenes, devices from any room and vacation mode.
- Several cameras in one room sit together in a split view; the room
  configuration can turn it off so each camera stands on its own.
- A room can be renamed right in its configuration: a tap on its name.
- Cameras stand before or after the device tiles, wherever you put them in
  the room's order; on the phone an arrow on the camera card moves it.

## 0.22.1 - 2026-09-24

- Energy totals appear: week, month and total count the meters of Home
  Assistant's energy dashboard. Before, “Total” stayed empty in every home.
- The mode switch in the title bar is the h signet: alone in use mode, with
  the gold dot in edit mode; the dot springs in or pops away as you switch.

## 0.22.0 - 2026-09-24

- Hauser writes in its own hand: Alegreya Sans for controls and Alegreya for
  the paper replace Inter and Instrument Serif everywhere, including the
  wordmark beside the h signet.
- The media screen stays up when a player vanishes while Home Assistant
  reloads an integration.
- With a Docker installation, the iOS app can assign devices to rooms and
  shows camera pictures.

## 0.21.5 - 2026-09-24

- A room called “Constructor” no longer stops Hauser from starting.
- Shopping and reminder lists with two entries sharing one ID no longer take
  down the notes page, the standby screen and the phone.
- The scene editor survives a room without scenes; a device that disappears
  mid-command no longer crashes its tile or detail.
- Turning on Media without a media player explains why instead of failing.

## 0.21.4 - 2026-09-24

- A device detail opens even when Home Assistant lists an option twice, such
  as a vacuum's fan speeds.
- The notes page no longer fails on a reminder whose due date is unreadable.
- Energy settings save when the chosen sensor is also shown in a room.

## 0.21.3 - 2026-09-24

- Home opens again when two devices in a room share a name across domains,
  such as a switch and the light made from it; each tile controls its own
  device.

## 0.21.2 - 2026-09-23

- A house picture from the assistant gets an overcast version of the house
  instead of a room: the overcast step keeps the exterior recipe.

## 0.21.1 - 2026-09-23

- The standby city map is generated again: Hauser asks a working map service
  first, falls back to a second mirror and retries once before giving up.

## 0.21.0 - 2026-09-20

- On the phone, the room configuration opens in place: the room picture turns
  into its own blueprint, and the scene bar, device tiles and climate card stay
  exactly where you operate them.
- Arrange devices by holding and dragging their tiles, remove one with the
  minus on its corner, and add one with the dashed tile after the last device.
- A scene can now set a colour per lamp, next to brightness and colour
  temperature.
- On the phone, temperature, humidity and presence now sit under the room name
  above the scenes; a tap on the temperature opens the climate controls.
- On the phone, the energy page shows your house pale behind the figures.
- The laundry notification can be set up again: it no longer ends in
  “Laundry setup failed” on add-on installations (#21).
- The hint under “Generation” now says which sensor is meant: what your solar
  system produces right now, not the feed-in to the grid.
- Saving the energy sensors under Services now keeps showing what you saved and
  tells you to reload; before, the page fell back to the old selection.
- A room you created yourself can now choose its temperature and humidity
  sensor from every sensor in the home, not only from a matching Home
  Assistant area.

## 0.20.6 - 2026-09-20

- Sorting the devices of a room by dragging stays calm: the row follows your
  finger, the others glide aside, and nothing shivers.
- Removing a device from a room now has a short animation instead of the row
  disappearing on the spot.
- The bar at the bottom of the phone view now keeps the same distance above
  and below itself, instead of sitting closer to the quick actions.

## 0.20.5 - 2026-09-18

- A fresh install right after a release no longer fails with
  `manifest unknown`: the image is published before the new version becomes
  visible.
- The standby texts no longer ask for a language model that is not
  configured, so the browser console stays quiet. Docker Compose
  installations with a hand-written Compose file get the picture wizard
  without extra variables.

## 0.20.4 - 2026-09-17

- The energy screen accepts your own photo as the house picture, without the
  picture wizard.

## 0.20.3 - 2026-09-17

- A calendar with a recurring event opens again instead of failing to build.

## 0.20.2 - 2026-09-16

- Housekeeping for Docker Compose installations: releases are published as
  GitHub releases and a moving `latest` image tag exists. Add-on installations
  are unaffected — Home Assistant already shows updates and their changelog.
- A view that fails to open says what went wrong and offers to try again,
  instead of showing "Loading view." forever.
- A damaged job no longer keeps the picture wizard switched off: the job store
  opens empty again instead of answering 503 forever.
- Homes with more than 64 power sensors can save their energy selection again.

## 0.20.1 - 2026-09-15

- An all-day event fills one day again, not two: plain dates from iCloud and
  CalDAV were read as UTC.
- Document storage can be set up from the panel — its PIN now sits beside the
  address and the token under Settings → Services, instead of only in the Mac
  keychain.
- Picking your own room picture names the reason when the image library does
  not run on the device.
- Sheets on the phone come and go like app cards: same time and curve in both
  directions, and a swipe carries on from where your finger let go.

## 0.20.0 - 2026-09-14

- Demo only: the first visit opens on the standby screen over a map of
  Cologne. Installed panels are unaffected.

## 0.19.1 - 2026-09-14

- The room goes dark again when the last lamp goes out: an open blind no
  longer counts as a light.
- Phone room tiles in the demo show their pictures again.

## 0.19.0 - 2026-09-14

- A new house on the Energy screen: the bundled placeholder, shown wherever no
  exterior picture of your own is assigned, is a modern family house with a
  solar roof, day and night.

## 0.18.6 - 2026-09-14

- Home, Shopping list and Reminders are the phone's default bottom tabs; a
  device with its own saved order keeps it.

## 0.18.5 - 2026-09-14

- The active tab's highlight on the phone encloses icon and label completely;
  on Energy and Shopping list the icon used to peek out at the top.

## 0.18.4 - 2026-09-14

- The phone's off button is all symbol: the power sign nearly fills it.
- The "off" safety prompt is off by default; it can be turned on under
  System → Interface & controls. Devices that already had it on keep it.

- The climate pill and "All quiet" stand at the left and right edge of the
  panel's footer again; in the published build they had crowded around the
  navigation.

## 0.18.3 - 2026-09-14

- The off button on the phone shows only its power symbol, without the word.

## 0.18.2 - 2026-09-14

- Phone controls now match the panel's footer exactly: the same dark frosted
  glass with light text and the amber highlight behind the active tab, in
  both themes. The taupe ground behind the room tiles stays.

## 0.18.1 - 2026-09-14

- Stronger contrast on the phone controls: darker text and icons on quick
  actions and the navigation pill, slightly denser glass, deeper amber for
  the active tab; dark mode lifted the same way.

## 0.18.0 - 2026-09-14

- A quieter phone home in the glass card style: the room tiles stand on a
  calm warm taupe ground instead of the panel's relief, and off, climate,
  holiday and the navigation pill share one matte frosted glass with dark
  warm text. The control rows sit closer to the tiles and a little more
  compact. Dark mode gets the same material in its dark form.

## 0.17.1 - 2026-09-14

- The phone navigation pill is frosted glass too, on every phone screen,
  matching the quick actions and the panel's footer pills.

## 0.17.0 - 2026-09-14

- The phone home stands on the same light or dark relief as "All rooms" on
  the panel; the quick actions row becomes frosted glass like the panel's
  footer pills, and the tiles shimmer through behind it.

## 0.16.1 - 2026-09-14

- Swiping down closes the room sheet on the phone again, even when the device
  list scrolls. As long as the list sits at the top, the drag pulls the sheet
  away; further down it scrolls the list.

## 0.15.0 - 2026-09-12

- The phone shopping list becomes a quiet checklist: smaller title, store
  names as compact headings with the count beside them, no separator lines.
  Every row is fully tappable with an empty circle on the left; a tap fills
  it, moves the item to "Done" at the bottom and offers "Undo" for five
  seconds. Each store ends in an "Add item" row that turns into the input and
  stays open for the next item. Sort and refresh are two icons at the top.
- The phone energy page tells a story: power now in watts, then the period
  with today's load curve and a comparison with yesterday up to the same
  time, then the top consumers with share bars. The period control moves
  below the live value; several plugs are called "Measured devices".

## 0.14.0 - 2026-09-11

- The layout menu offers a "View" pill: "Full screen" keeps the room picture
  and picker; "All rooms" shows every room as a tile beside a control surface
  that belongs entirely to scenes and devices. A tap on a tile selects the
  room; "Rooms per row" sets the tile columns.
- The layout menu itself has no title, "Apply" or "Cancel" any more: every
  setting takes effect at once. It stays on the right, flies in from there and
  leaves on a swipe to the right, a tap beside it or Escape; a swipe from
  right to left on the stage opens it. The second control surface is added at
  the bottom with a fixed room of its own.
- Swipe left on the control surface and it flies out of the picture, in
  "Full screen" and "All rooms" alike; the next touch anywhere brings it back.
- Phone home: the room grid scrolls and fades behind the quick actions;
  a swipe to the left pulls a side sheet in from the right, following the
  finger, with rooms per row (1 to 3) and a switch for the quick actions.
- Covers (blinds, shutters) are a household role now: the setup wizard hands
  them over into their rooms, several per room; the cover sheet is unchanged.
- Sensors without a symbol get one from their device class, unit or name:
  battery, temperature, humidity, power, energy, voltage and many more.
- The thermostat in the control surface is a device-size tile; a tap opens
  the thermostat sheet, a long press its settings (controls back in the
  surface, what the tile shows, step size). Kept in the surface, it is one
  light card at full width that never wraps.
- Sensor tiles show only their reading; a switch in the device sheet adds
  the name when needed.
- Horizontal swipes forgive a crooked finger and no longer break off into
  scrolling; a tile no longer pops when a scroll starts on it.

## 0.13.0 - 2026-09-10

- The device search in a room offers pills for the device types it can take,
  each with a count; one pill lists that type without typing anything.
- The stage now fades softly from room to room, not only when a room's last
  light goes out.
- The picture assistant and the picture catalogue carry new, drawn symbols that
  follow the light and dark themes.
- Scrollbars are gone everywhere; scrolling itself is unchanged.
- The climate card keeps target and current temperature side by side and
  shrinks the current value instead of breaking into two rows.
- The first tap on a device suggestion arrives instead of landing beside it.
- On a phone, the pairing card can open the app on the same device.

## 0.12.1 - 2026-09-10

- One damaged picture set no longer keeps the house from starting: the room
  falls back to its default picture and the log names what was skipped.
- The overcast variant of a room picture survives the phone derivation.

## 0.12.0 - 2026-09-09

- The quick action next to the temperature can carry any device: hold it to
  pick one, and its icon is suggested from the device.
- The bottom bar can be arranged from the More menu, which now lists every
  category instead of only the hidden ones.
- A swipe down closes a room and its editor from anywhere in it, and the
  device search lifts itself above the keyboard.
- The day theme stands on a warm off-white ground instead of a cool grey.
- Energy reads as a page, and the shopping list fits a 390 pixel phone again.
- The settings list sits evenly, loads one section at a time, and hides what
  cannot work without a Hauser server.
- The first tap after opening the app arrives instead of being dropped.
- The iPad's own status bar steps aside where Hauser draws its own header.
- The house hands its room pictures to devices without AVIF (`/api/app/hero`),
  so a watch can show the same picture as the wall.
- Rain and snow now fill the whole screen instead of only its upper part.
- The project page names what Hauser is before it shows the picture.
- The demo has a ceiling fan in the bedroom, so the fan panel can be tried.

## 0.11.0 - 2026-09-07

- Every device Home Assistant can control has its own second level: blinds
  and valves, vacuums, locks, humidifiers, water heaters, lawn mowers, alarm
  panels, numbers, selections and buttons. Thermostats show every mode they
  report. What the device does not report does not appear.

## 0.10.1 - 2026-09-07

- The project page now tells the story of the panel instead of listing
  features, with every screenshot retaken from the current default pictures.
- The demo opens quietly: no wizard card over the room, no empty camera tile,
  and the scribbled tips wait for the first touch.
- The demo home has solar on the roof: the energy picture carries all three
  notes and a day curve for generation and consumption.

## 0.10.0 - 2026-09-07

### Changed

- On the phone, a room tile shows the unlit night picture when no light is on
  in that room and the lit one as soon as a lamp burns — as the large stage
  already did, with the same slow fade when the last light goes out. The tiles
  keep loading the small phone-sized picture.

## 0.9.1 - 2026-09-07

### Added

- Fans get a full control panel: speed in percent, the preset modes the device
  reports, oscillation and direction of rotation. Only the abilities Home
  Assistant reports are shown.

### Changed

- A running fan turns: its symbol rotates on the tile and in the control
  panel, the tempo follows the speed. Reduced motion keeps it still.
- A dimmable lamp carries its brightness in the colour of its symbol, on the
  tile and in the control panel: full brightness glows, a low step stays
  muted, off remains grey.

### Fixed

- Hauser starts again on older processors and in virtual machines with a
  generic CPU: the image library's prebuilt binaries require x86-64-v2, and
  their failure to load stopped the whole add-on instead of only the room
  images. A portable fallback now ships alongside (#18).

## 0.9.0 - 2026-09-07

Everything between 0.8.2 and this release, as one update.

### Added

- The energy screen can show your own house: assign an image set to
  "Outside (energy)" in the image assistant or the library. Solar modules are
  detected and carry the generation figure; day and night fade at dusk.
- Press and hold the energy picture (configure mode) for a menu: own house,
  picture from the library, move the notes, sensor assignment.
- Notes and pins on the energy picture can be dragged into place and kept;
  Reset returns to the template. They always stay on screen.
- The workshop simulator drives the energy screen: generation and load
  sliders, presets, no-sensor cases.

### Changed

- Energy lives in the picture: no tiles, live figures as paper notes pinned to
  what they measure, the day's totals on the free wall.
- The day's line and the week, month and total sums come from Home Assistant
  statistics; nothing is invented.
- New built-in picture for the energy screen: a generic house from the garden,
  day and night.
- The calendar is a sheet of paper: current week large, empty weeks folded,
  all-day entries as paper notes, times in the calendar's colour, distinct
  papers per calendar, no refresh controls.
- A clock never goes out: without a configuration or a server the panel shows
  time, date and the coming days instead of imitating a dashboard.
- Losing the connection dims the controls instead of stacking a banner.
- No dashes where the house has nothing to measure.
- The settings fit on one screen: nine areas without scrolling.
- The consent line in the image assistant names the purpose instead of a call
  count.
- The ambient street map is on by default.

### Fixed

- The calendar tab and the standby week strip appear as soon as the connection
  stands, not after the first five-minute refresh.
- A house photo sent to "Outside (energy)" no longer turns into a room.
- The image assistant no longer reports a connected account when the ChatGPT
  sign-in has expired, and it names the reason a run stopped.
- The image assistant keeps its chosen target while pictures are generated.

## 0.8.2 - 2026-09-06

### Fixed

- The room editor opens again: a bundle chunk named like the room-image
  assets was answered with 404 by the asset route.

## 0.8.1 - 2026-09-06

### Fixed

- The App starts even when the room-image assistant's job store refuses to
  load; the assistant stays off, the health check names the reason, and the
  log names the offending job.

## 0.8.0 - 2026-09-06

### Added

- The room picture follows the weather: an overcast image variant per set,
  surfaces detected once per image set, rain and snow only inside the windows.
- Weather passes quietly through the standby screen.
- Undo after "everything off", scenes and climate changes; a switch without an
  echo pulses once.
- Presence and person: wake on motion, dark when everyone is away, a personal
  greeting for the first one home. Residents map to Home Assistant persons.
- Ambient light dims the interface with a brightness sensor.
- Hidden gestures: long-press the clock, triple-tap the logo for diagnostics.
- Calendar moments: birthdays, selected fixed days and the first snow.
- Dusk in real time around sunrise and sunset; light cones fade naturally.
- New default room pictures from a real household, by room name in every
  language.
- Cameras stream live over HLS; shopping stores can be Home Assistant to-do
  lists or a Notion page; companion-app pairing by QR code.

### Changed

- The outdoor weather uses the home location from Home Assistant; the
  interface no longer carries fixed city coordinates (#15).
- The room-image assistant chooses the room up front and reports through the
  notification centre.
- Weather, energy, camera stills and rules start from a snapshot; read routes
  answer with 304 via ETag; the server pre-computes overnight and reports a
  self-check.
- Failure states name their cause and offer a retry.

### Fixed

- Connecting no longer hangs forever after a resume (#15).
- The lamp-placement editor shows your own room picture (#16).
- The unlit night picture applies as soon as no lamp in the room is on.

## 0.7.0 - 2026-09-02

Includes the work that shipped with 0.6.3 but was missing from its notes.

### Added

- Notifications you configure yourself: eight categories, each holding rules
  with an entity, its states, a delay and thresholds. Home Assistant does the
  waiting and the triggering through three Hauser blueprints; Hauser keeps the
  automations in step, shows the tiles and the history, and gives every
  category its own colour. A test send shows what a rule will look like.
- Window contacts and motion detectors are connected: the status strip shows
  the real state and opens a list with one line per sensor and room. Which
  sensors count is selectable per room under Home.
- The energy page lists every power sensor Home Assistant reports; pick one
  source for generation and any number of consumers.
- An operate mode locks the configuration routes while devices stay fully
  operable, with an optional PIN and an idle return.
- Central climate control opens with a long press on the all-rooms pill, on the
  panel and on the phone.
- Paperless is set up in the interface instead of environment variables; the
  server picks up address and token without a restart.
- Sheets on the phone close by swiping their header down.
- Home and Energy keep separate widths for their control areas.

### Changed

- The bottom navigation on phones floats as a rounded pill above the content
  instead of sitting as a full-width bar.
- Panel and phone share one climate pill; on the phone it stands in a single
  row with the off and holiday actions.
- Room tiles read as calm cards: a weaker gradient that carries only the lower
  area, clearer titles and a crop rendered at its target size.
- The media area is off by default and marked experimental; the services page
  is arranged by module.
- Long device names shrink to fit instead of being cut off.
- The song workshop was removed. Installations that still list it start
  normally.

### Fixed

- A switched-off module now leaves the navigation immediately instead of on the
  next restart.
- The camera tile stayed empty in the add-on because the browser loaded the
  image from an address it could not reach. It is passed through the add-on's
  own server now, and generic cameras reload the still picture when their
  stream delivers no frame.
- A repeated test notification kept the old colour.
- The climate card broke out of a narrow sidebar.

## 0.6.3 - 2026-09-02

### Added

- Import a scene from Home Assistant: the scene editor lists your existing
  scenes and takes over their devices and states, so you do not have to rebuild
  them. The scene is applied once in the room to read its states back.
- Setup creates a room for a Home Assistant area that only carries a scene.

### Fixed

- A long press no longer flashes an empty panel on the right before the overlay
  opens.

## 0.6.2 - 2026-09-01

### Fixed

- The add-on could stay on "Connecting…" although it was already connected and
  values were updating. Home Assistant sometimes bundles several messages into
  one packet, and those bundles were being dropped — including the confirmation
  the app waits for. Bundles are now unpacked.

## 0.6.1 - 2026-09-01

### Added

- A subtle city map on the standby screen, off or on by your choice during
  setup. The place comes from Home Assistant, from a place search, from the
  device's location or from coordinates. Rendered once on the server; Deep Night
  shows no map.

### Changed

- Faster start: the real interface is mounted from a known-good configuration
  instead of a placeholder that is replaced moments later.
- Room pictures on phones are about a fifth of their previous size, and the
  offline cache shrank from roughly 17 MB to 3.5 MB. Existing image libraries
  migrate automatically on the first start after the update.
- Updates are offered with a quiet hint instead of reloading the app while it is
  in use. Idle wall panels still update on their own.
- Settings: "Appearance" and "Layout & controls" merged into "Interface &
  controls"; Hotel Mode and guest access moved to a new "Experimental" group.

### Note

Room image storage gains a new on-disk format in this version. The migration
runs automatically and is forward-only — downgrading to 0.6.0 after the update
leaves the image library unreadable.

## 0.6.0 - 2026-08-31

### Changed

- The App connects to Home Assistant itself. Setup no longer asks for a Home
  Assistant address or a Long-Lived Access Token: the App declares
  `homeassistant_api` and the Hauser server reaches Home Assistant Core over the
  internal Supervisor endpoints, while the browser gets live state through a
  same-origin WebSocket on the Hauser server. The Supervisor token stays inside
  the server process and is never written to `/data`, handed to the browser or
  logged.
- An installation that previously stored a Long-Lived Access Token has it
  removed from `/data/config.json` on the first start of this version.
- Setup ends by showing the exact address phones and tablets use, with a copy
  action and a QR code. The same address stays available under
  **System → Services**.

### Security

- The App's direct LAN port is documented as a trusted-network boundary: it
  carries no separate user login and no device pairing, and must not be
  published to the internet.

## 0.5.3 - 2026-08-31

### Added

- One shared climate control in the status bar and phone quick actions can set
  all configured thermostats together.

### Changed

- Phone thermostat controls distinguish current and target temperature more
  clearly, use their space more efficiently, and consistently show plus and
  minus buttons.
- Phone quick actions and optional room-editor state load only when needed.

### Fixed

- ChatGPT-subscription room-image generation uses the native Codex image-edit
  endpoint and reads its JSON image response.
- Manual room-image upload accepts an exact direct-LAN same-origin request such
  as `http://homeassistant.local:4173` while foreign origins remain rejected.
- Manual room-image upload errors follow the selected interface language.

## 0.5.2 - 2026-08-28

### Added

- Camera feeds can leave the control surface as movable, resizable pop-outs,
  follow their room or remain visible, hide their title bar, and return to the
  control surface.
- The room grid supports one to four rooms per row.

### Changed

- Home layout editing is an unblurred, right-hand mirrored drawer with a live
  continuous size control instead of three presets.
- Camera, climate and layout controls are localized in all six interface
  languages.
- The duplicate temperature heading and Safari install hint are removed.

### Fixed

- Saving reconfigured rooms refreshes the household cache before returning to
  the dashboard.

## 0.5.1 - 2026-08-28

### Added

- Scenes are configurable per device: which lights belong to a scene and what
  state each takes, previewed live while editing.
- Rooms can add, rename and delete their own scenes; the changes stay in that
  room, and the built-in scenes remain available everywhere.
- The scene the room currently stands at is highlighted — also when the lamps
  were set there by hand.
- Advanced room settings decide whether the room tile shows temperature and
  humidity, with the sensor taken from the Home Assistant area.
- The room-image assistant opens straight from the room overlay.

### Changed

- Configuration overlays share one look: a drag handle for order, a two-step
  delete, and a dashed tile for adding.
- The room editor opens on a quick-setup grid above the device list.

## 0.5.0 - 2026-08-27

### Added

- **Rooms & devices** shows every room with its image and device count, drags
  into order with a handle, and keeps configure, rename and delete in the row.
- Tapping a room's image opens the room-image editor directly.
- The room-image assistant and the image library sit in their own cards.

### Changed

- Versions drop the `-beta.N` suffix: every release below `1.0.0` is a beta.
- Settings open on **Rooms & devices**; returning within 30 seconds restores the
  section that was open.
- Resetting device names, scenes and the Home Assistant re-read is one card.

### Fixed

- The room-image card on the home screen can be switched off for good.
- Saving room changes in Settings is no longer blocked by an unverified
  Jellyfin sign-in.

## 0.4.0-beta.10 - 2026-08-26

### Added

- Rooms without a background show an onboarding card on the home screen:
  before/after, the three steps, and the choice between generating an image,
  picking one yourself, or dismissing the card.
- Rooms without devices show an **Add device** placeholder tile.
- The people on the pinboard can be renamed, added, and given a note colour.

### Changed

- The room-image assistant leads with the photograph. OpenAI access is only the
  first step when it is missing, cropping and zoom moved to the style-variant
  step, and the focus picker is gone — the generated sets already match the
  panel format.
- The standby button sits in the title bar by default.

### Fixed

- Every write of the room-image assistant was answered with `ORIGIN_FORBIDDEN`
  in the Home Assistant app, because the add-on can only configure the loopback
  origins while the browser reaches Hauser under the host's address. A request
  whose `Origin` matches its own effective origin exactly is now accepted as
  well; foreign origins, differing ports or protocols, and missing or duplicate
  `Origin` headers stay rejected.
- Room-image error messages appeared in German regardless of the interface
  language.
- A published image set could be marked expired without detaching its asset,
  which made the service refuse to start.

## 0.4.0-beta.9 - 2026-08-26

### Fixed

- The published container reported neither its revision nor the URL of its
  source at `/api/build-info` — the surface through which Hauser meets AGPL
  section 13. The release workflow never passed those values into the image
  build. Affected every image published since the license change, including
  `0.4.0-beta.7` and `0.4.0-beta.8`.

`0.4.0-beta.8` was tagged but never released; everything it contained is in
this version.

## 0.4.0-beta.8 - 2026-08-26

### Added

- Onboarding now puts Calendar and Notes into the navigation. Existing installs
  whose navigation is still the untouched onboarding result are migrated on
  load; a customized navigation is left alone. Reported in #8.
- Generated room-background sets have a library under Settings → Rooms &
  Devices: preview, size, creation date, assignment to a room, and deletion.
- Tapping a room under Rooms & Devices opens the same configuration overlay as
  a long press on the home screen. A long press on a device row moves it to
  another room.

### Fixed

- The room-image assistant did nothing when **Create variants** was pressed on
  a panel reached over plain `http://` — no request, no error. It works over
  `http://` now, and failures are shown above the action buttons.
- The dashboard and ambient clocks froze until a manual reload. They now
  resynchronize when the page is restored or the tab becomes visible.
  Reported in #8.
- Status & Updates listed hard-coded prototype services and updates instead of
  the connected instance. A productive install shows only its verified Home
  Assistant connection and genuine pending updates. Reported in #8.
- The floating power button no longer covers controls while System settings
  are open. Reported in #8.
- The connection indicator, the Safari install hint, and the room-image
  assistant are translated in all six languages; the ambient text keeps the
  selected language. Reported in #8.

### Changed

- The AI line on the lock screen is off by default on every install.

## 0.4.0-beta.7 - 2026-08-24

### Changed

- Hauser is now licensed under the GNU Affero General Public License (was MIT).
  Releases up to and including v0.4.0-beta.6 stay MIT. Nothing changes for
  people running Hauser at home. See the main
  [CHANGELOG](https://github.com/ralleur/hauser/blob/main/CHANGELOG.md)
  for the full reasoning.

### Fixed

- The setup wizard's reconfigure flow (Settings → Rooms & Devices) never sent
  the ETag preconditions the activation endpoint requires when reconfiguring,
  so **Save changes** silently failed every time and newly discovered rooms
  or devices reverted on leaving the screen. Reported in #7, reproduced on
  v0.4.0-beta.6 in #9.

## 0.4.0-beta.6 - 2026-08-21

### Fixed

- Setup activation no longer fails with `403 SETUP_REQUEST_FORBIDDEN` when the
  App is reached through a local hostname that isn't in the static allowed-
  origins list, such as `homeassistant.local:4173`. A direct browser request
  is now also accepted when its Origin exactly matches the effective request
  host. Reported in #8.

## 0.4.0-beta.5 - 2026-08-16

### Fixed

- The setup wizard now discovers switches and media players. Switches were
  previously dropped entirely, and media players never became media targets.
  Several switches in one room no longer collapse into a single entry.
  Reported in #7.

### Added

- Vacuums appear as a start / return-to-base control. Built against Home
  Assistant's documented `vacuum` services, not yet verified on real hardware.

## 0.4.0-beta.4 - 2026-08-16

### Fixed

- The App no longer fails to start with `RUNTIME_DIRECTORY_NOT_WRITABLE` on
  `/data/assets`. The entrypoint now creates every directory listed in
  `HMI_REQUIRED_WRITABLE_DIRS` before dropping privileges. Reported in #6.
- Startup diagnostics in the Supervisor log are in English.

## 0.4.0-beta.3 - 2026-08-11

### Fixed

- Home Assistant OS now prepares the App-owned `/data` directory before Hauser
  drops to its unprivileged runtime user.

## 0.4.0-beta.2 - 2026-08-11

### Added

- Experimental Home Assistant App metadata for installing Hauser from this repository on Home Assistant OS.
- Direct-port App documentation, persistent `/data` mapping and cold-backup declaration.

### Changed

- Direct browser requests whose valid Origin exactly matches the effective Hauser HTTP host and port can use setup and configuration writes without a preconfigured static LAN hostname.
- Release automation publishes `0.4.0-beta.2` and `v0.4.0-beta.2` as aliases of the same multi-architecture manifest.

`v0.4.0-beta.1` remains unchanged.
