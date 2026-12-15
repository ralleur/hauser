/* ── Fake-Bibliothek (docs/07 Screens 6–8, docs/08) ──
   Poster-Platzhalter statt Artwork — pro Item ein Farbton (--ph); echte Poster
   kommen über /Items/{id}/Images/Primary?maxWidth&tag. pos/ep.pos in Sekunden
   = Resume-Punkt (Jellyfin: PositionTicks).

   Eigenes Modul, weil dieser Bestand nur im Fake-Modus und nur in der
   Bibliothek gebraucht wird — im Startpfad hätte er nichts verloren
   (ADR-029). Eingespielt wird er von state/library.svelte.ts. */

import { m } from '../../paraglide/messages.js';
import { appState, type LibraryItem, type Season } from './app.svelte.ts';

/* Generische Staffel für die Fake-Bibliothek (nur nicht-Feature-Serien —
   „Halbmond" hat handgeschriebene Folgentitel). watchedThrough = Folgen 1…n
   gelten als gesehen. */
function makeSeason(n: number, count: number, dur: number, watchedThrough = 0): Season {
  return {
    n,
    episodes: Array.from({ length: count }, (_, i) => ({
      n: i + 1, get title() { return m.demo_episode({ n: i + 1 }); }, dur, watched: i < watchedThrough, pos: 0,
    })),
  };
}

export const LIBRARY_SEED_ITEMS: LibraryItem[] = [
  {
    id: 'signal', type: 'movie', get title() { return m.demo_film_signal(); }, year: 2025, fsk: 12,
    get genres() { return [m.demo_genre_sf()]; }, hue: 258, runtime: 8280, added: 1, pos: 0, cw: 0,
    get overview() { return m.demo_plot_signal(); },
  },
  {
    id: 'gletscherlicht', type: 'movie', get title() { return m.demo_film_gletscherlicht(); }, year: 2025, fsk: 12,
    get genres() { return [m.demo_genre_drama()]; }, hue: 205, runtime: 7680, added: 2, pos: 2880, cw: 3,
    get overview() { return m.demo_plot_gletscherlicht(); },
  },
  {
    id: 'letzte-schicht', type: 'movie', get title() { return m.demo_film_letzte_schicht(); }, year: 2024, fsk: 16,
    get genres() { return [m.demo_genre_thriller()]; }, hue: 12, runtime: 6240, added: 9, pos: 0, cw: 0,
    get overview() { return m.demo_plot_letzte_schicht(); },
  },
  {
    id: 'nordwind', type: 'movie', get title() { return m.demo_film_nordwind(); }, year: 2023, fsk: 6,
    get genres() { return [m.demo_genre_adventure()]; }, hue: 150, runtime: 5760, added: 8, pos: 0, cw: 0,
    get overview() { return m.demo_plot_nordwind(); },
  },
  {
    id: 'kastanienjahre', type: 'movie', get title() { return m.demo_film_kastanienjahre(); }, year: 2022, fsk: 12,
    get genres() { return [m.demo_genre_drama()]; }, hue: 35, runtime: 6720, added: 11, pos: 0, cw: 0,
    get overview() { return m.demo_plot_kastanienjahre(); },
  },
  {
    id: 'paralleltal', type: 'movie', get title() { return m.demo_film_paralleltal(); }, year: 2024, fsk: 16,
    get genres() { return [m.demo_genre_mystery()]; }, hue: 290, runtime: 7260, added: 7, pos: 1080, cw: 1,
    get overview() { return m.demo_plot_paralleltal(); },
  },
  {
    id: 'acht-stunden', type: 'movie', get title() { return m.demo_film_acht_stunden(); }, year: 2021, fsk: 16,
    get genres() { return [m.demo_genre_thriller()]; }, hue: 0, runtime: 5340, added: 12, pos: 0, cw: 0,
    get overview() { return m.demo_plot_acht_stunden(); },
  },
  {
    id: 'sommer-marseille', type: 'movie', get title() { return m.demo_film_sommer_marseille(); }, year: 2023, fsk: 6,
    get genres() { return [m.demo_genre_comedy()]; }, hue: 45, runtime: 6060, added: 6, pos: 0, cw: 0,
    get overview() { return m.demo_plot_sommer_marseille(); },
  },
  {
    id: 'kartograf', type: 'movie', get title() { return m.demo_film_kartograf(); }, year: 2020, fsk: 12,
    get genres() { return [m.demo_genre_history()]; }, hue: 190, runtime: 8040, added: 13, pos: 0, cw: 0,
    get overview() { return m.demo_plot_kartograf(); },
  },
  {
    id: 'blaupause', type: 'movie', get title() { return m.demo_film_blaupause(); }, year: 2025, fsk: 0,
    get genres() { return [m.demo_genre_documentary()]; }, hue: 220, runtime: 5220, added: 4, pos: 0, cw: 0,
    get overview() { return m.demo_plot_blaupause(); },
  },
  {
    id: 'halbmond', type: 'series', get title() { return m.demo_film_halbmond(); }, year: 2024, fsk: 16,
    get genres() { return [m.demo_genre_espionage(), m.demo_genre_drama()]; }, hue: 230, added: 5, cw: 4,
    lastPlayed: { season: 2, ep: 4 },
    get overview() { return m.demo_plot_halbmond(); },
    seasons: [
      { n: 1, episodes: [
        { n: 1, get title() { return m.demo_episode_arrival(); }, dur: 3060, watched: true, pos: 0 },
        { n: 2, get title() { return m.demo_episode_aster(); }, dur: 2940, watched: true, pos: 0 },
        { n: 3, get title() { return m.demo_episode_letter(); }, dur: 3000, watched: true, pos: 0 },
        { n: 4, get title() { return m.demo_episode_blind(); }, dur: 3120, watched: true, pos: 0 },
        { n: 5, get title() { return m.demo_episode_border(); }, dur: 2880, watched: true, pos: 0 },
        { n: 6, get title() { return m.demo_episode_archive(); }, dur: 3060, watched: true, pos: 0 },
        { n: 7, get title() { return m.demo_episode_night(); }, dur: 2940, watched: true, pos: 0 },
        { n: 8, get title() { return m.demo_episode_handover(); }, dur: 3300, watched: true, pos: 0 },
      ] },
      { n: 2, episodes: [
        { n: 1, get title() { return m.demo_episode_return(); }, dur: 3060, watched: true, pos: 0 },
        { n: 2, get title() { return m.demo_episode_debt(); }, dur: 2940, watched: true, pos: 0 },
        { n: 3, get title() { return m.demo_episode_double(); }, dur: 3000, watched: true, pos: 0 },
        { n: 4, get title() { return m.demo_episode_net(); }, dur: 3120, watched: false, pos: 1250 },
        { n: 5, get title() { return m.demo_episode_whispers(); }, dur: 2940, watched: false, pos: 0 },
        { n: 6, get title() { return m.demo_episode_backlight(); }, dur: 3060, watched: false, pos: 0 },
        { n: 7, get title() { return m.demo_episode_mole(); }, dur: 2940, watched: false, pos: 0 },
        { n: 8, get title() { return m.demo_episode_endgame(); }, dur: 3480, watched: false, pos: 0 },
      ] },
    ],
  },
  {
    id: 'revier', type: 'series', get title() { return m.demo_film_revier(); }, year: 2023, fsk: 12,
    get genres() { return [m.demo_genre_crime()]; }, hue: 80, added: 10, cw: 0, lastPlayed: null,
    get overview() { return m.demo_plot_revier(); },
    seasons: [makeSeason(1, 6, 2700, 6), makeSeason(2, 6, 2700, 6), makeSeason(3, 6, 2760, 2)],
  },
  {
    id: 'station-nord', type: 'series', get title() { return m.demo_film_station_nord(); }, year: 2025, fsk: 12,
    get genres() { return [m.demo_genre_sf()]; }, hue: 180, added: 3, cw: 0, lastPlayed: null,
    get overview() { return m.demo_plot_station_nord(); },
    seasons: [makeSeason(1, 8, 2820)],
  },
  {
    id: 'werkstatt', type: 'series', get title() { return m.demo_film_werkstatt(); }, year: 2022, fsk: 6,
    get genres() { return [m.demo_genre_comedy()]; }, hue: 25, added: 14, cw: 0, lastPlayed: null,
    get overview() { return m.demo_plot_werkstatt(); },
    seasons: [makeSeason(1, 10, 1560, 10), makeSeason(2, 10, 1560, 10), makeSeason(3, 10, 1620, 10), makeSeason(4, 10, 1620, 4)],
  },
  {
    id: 'tiefgang', type: 'series', get title() { return m.demo_film_tiefgang(); }, year: 2024, fsk: 16,
    get genres() { return [m.demo_genre_drama()]; }, hue: 320, added: 15, cw: 2,
    lastPlayed: { season: 1, ep: 2 },
    get overview() { return m.demo_plot_tiefgang(); },
    seasons: [makeSeason(1, 6, 2580, 1), makeSeason(2, 6, 2640)],
  },
  {
    id: 'funkstille', type: 'series', get title() { return m.demo_film_funkstille(); }, year: 2021, fsk: 12,
    get genres() { return [m.demo_genre_mystery()]; }, hue: 265, added: 16, cw: 0, lastPlayed: null,
    get overview() { return m.demo_plot_funkstille(); },
    seasons: [makeSeason(1, 8, 2640, 8), makeSeason(2, 8, 2640, 8), makeSeason(3, 8, 2700)],
  },
];

/* Resume-Punkt in einer generierten Staffel nachtragen (Tiefgang S1E2 läuft) */
LIBRARY_SEED_ITEMS.find((i) => i.id === 'tiefgang')!.seasons![0].episodes[1].pos = 2050;

/** Spielt den Fake-Bestand ein — einmal, beim Laden der Bibliothek. */
export function installFakeLibrary(): void {
  if (appState.library.items.length === 0) appState.library.items = LIBRARY_SEED_ITEMS;
}
