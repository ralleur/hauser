// SPDX-License-Identifier: AGPL-3.0-only
import type { CalendarEvent, CalendarSource } from '../state/calendar.ts';
import type { CommuteStatus, MapPoint } from '../state/commute.ts';
import { RECORDING_HOME_COORDS } from './recording-mode.ts';
import { m } from '../../paraglide/messages.js';
import demoCommuteMap from '../../../public/assets/ambient-maps/demo-commute.json';

export const RECORDING_PEOPLE = [
  { id: 'mia', label: 'Mia', color: 'gruen' },
  { id: 'leo', label: 'Leo', color: 'gelb' },
  { id: 'emma', label: 'Emma', color: 'rosa' },
  { id: 'beide', label: null, color: 'gelbgruen' },
];
export const RECORDING_HOME = { get label() { return `Neumarkt 1, 50667 ${m.demo_location_cologne()}`; }, ...RECORDING_HOME_COORDS };
export const RECORDING_WORK = { get label() { return `Demo Studio, Alter Posthof 1, 52062 ${m.demo_location_aachen()}`; }, latitude: 50.7725, longitude: 6.0857 };

export function recordingCalendars(): CalendarSource[] {
  return RECORDING_PEOPLE.filter(person => person.label).map(person => ({ entityId: `calendar.${person.id}`, name: person.label! }));
}

export function recordingEvents(entityId: string, now = new Date()): CalendarEvent[] {
  const person = RECORDING_PEOPLE.find(person => `calendar.${person.id}` === entityId);
  if (!person?.label) return [];
  const at = (day: number, hour: number) => {
    const date = new Date(now); date.setDate(date.getDate() + day); date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  const titles: Record<string, string[]> = {
    mia: [m.demo_calendar_yoga(), m.demo_calendar_project(), m.demo_calendar_coffee()],
    leo: [m.demo_calendar_bike(), m.demo_calendar_team(), m.demo_calendar_cooking()],
    emma: [m.demo_calendar_swim_class(), m.demo_calendar_music(), m.demo_calendar_games()],
  };
  return Array.from({ length: 6 }, (_, week) => titles[person.id].map((title, index) => ({
    id: `demo-${person.id}-${week}-${index}`, title: `${person.label} · ${title}`,
    start: at(week * 7 + index, 10 + index * 3), end: at(week * 7 + index, 11 + index * 3),
    allDay: false, location: index === 1 && person.id !== 'emma' ? RECORDING_WORK.label : m.demo_location_cologne(), description: null,
  }))).flat();
}

/** Prepared regional map and simulated traffic; no live route service or personal location. */
export function recordingCommute(now = new Date()): CommuteStatus {
  const line = demoCommuteMap.line as MapPoint[];
  return {
    config: { entryId: 'demo-koeln-aachen', days: [1, 2, 3, 4, 5], from: '06:00', until: '09:00', arrival: '08:30', showRain: true, places: { start: RECORDING_HOME, destination: RECORDING_WORK } },
    route: {
      name: `${m.demo_location_cologne()} → ${m.demo_location_aachen()} · Demo Studio`, durationMinutes: 58, delayMinutes: 6, updatedAt: now.toISOString(),
      line, roads: demoCommuteMap.roads as MapPoint[][],
      areas: demoCommuteMap.areas as NonNullable<CommuteStatus['route']>['areas'],
      mapKey: 'demo-cologne-aachen-v1', mapStatus: 'ready', mapSource: 'openfreemap', simulated: true,
      sections: [{ points: line.slice(4, 7), severe: false, category: 'slow' }],
      reports: [{ title: `${m.demo_traffic_slow()} · A4`, category: 'slow', delay: 6, point: line[5] }], rainAt: null,
    },
  };
}
