// Meeting rooms, opening hours and bookings. Everything lives in memory.
export interface Slot {
  room: string;
  date: string;
  start: string;
  minutes: number;
}

export const ROOMS = [
  {id: 'atlas', name: 'Atlas', seats: 4},
  {id: 'borealis', name: 'Borealis', seats: 8},
  {id: 'cedar', name: 'Cedar', seats: 12},
];

// Half-hour slots that are already taken, the same on every day.
const MEETINGS: Record<string, string[]> = {
  atlas: ['09:30', '14:00', '14:30'],
  borealis: ['10:00', '10:30', '11:00', '15:00', '15:30'],
  cedar: ['13:00', '13:30', '14:00', '14:30'],
};

const TIMES = Array.from({length: 16}, (_, i) => toTime(9 * 60 + i * 30));
const booked = new Set<string>();

function toTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function slotsOf({start, minutes}: Slot) {
  return Array.from({length: minutes / 30}, (_, i) => toTime(toMinutes(start) + i * 30));
}

function isTaken(room: string, date: string, time: string) {
  return !TIMES.includes(time) || MEETINGS[room].includes(time) || booked.has(`${room} ${date} ${time}`);
}

function isFree(slot: Slot) {
  return slotsOf(slot).every(time => !isTaken(slot.room, slot.date, time));
}

export function checkAvailability(slot: Slot) {
  const room = ROOMS.find(r => r.id === slot.room);
  if (!room) return {free: false, message: 'Pick a room first.'};
  // A screen may start with empty inputs, and an empty length would fit in anywhere.
  if (!slot.date || !slot.start || !slot.minutes) return {free: false, message: 'Pick a date, a start time and a length.'};
  if (isFree(slot)) return {free: true, message: `${room.name} is free at ${slot.start}.`};
  const next = TIMES.find(time => time > slot.start && isFree({...slot, start: time}));
  return {
    free: false,
    message: `${room.name} is taken at ${slot.start}. ${next ? `The next free slot is ${next}.` : 'No free slot is left that day.'}`,
  };
}

export function dayGrid(date: string) {
  return {
    date,
    times: TIMES,
    rooms: ROOMS.map(room => ({...room, taken: TIMES.filter(time => isTaken(room.id, date, time))})),
  };
}

let nextId = 1042;

// Checks again before it writes, because the availability on screen can be out of date.
export function bookRoom(slot: Slot) {
  const {free, message} = checkAvailability(slot);
  if (!free) throw new Error(message);
  for (const time of slotsOf(slot)) booked.add(`${slot.room} ${slot.date} ${time}`);
  return {
    id: `RM-${nextId++}`,
    room: ROOMS.find(r => r.id === slot.room)!.name,
    date: slot.date,
    start: slot.start,
    end: toTime(toMinutes(slot.start) + slot.minutes),
  };
}
