import {App, applyDocumentTheme, applyHostStyleVariables, type McpUiHostContext} from '@modelcontextprotocol/ext-apps';
import type {dayGrid} from '../../server/rooms.ts';

const $ = (id: string) => document.getElementById(id)!;
const app = new App({name: 'booking-grid', version: '1.0.0'});

let day: ReturnType<typeof dayGrid>;
let pick: {room: number; from: number; to: number} | undefined;

// The host sends the arguments of the tool call that opened the app.
app.ontoolinput = ({arguments: input}) => void show(String(input?.date));
app.onhostcontextchanged = applyTheme;
await app.connect();
applyTheme(app.getHostContext());

async function show(date: string) {
  const result = await app.callServerTool({name: 'get_day', arguments: {date}});
  day = result.structuredContent as typeof day;
  pick = undefined;
  draw();
}

function draw() {
  $('date').textContent = new Date(day.date).toLocaleDateString('en', {dateStyle: 'full', timeZone: 'UTC'});
  $('grid').style.gridTemplateColumns = `auto repeat(${day.times.length}, 1fr)`;
  const heads = day.times.map(time => `<span class="time">${time.endsWith('00') ? time : ''}</span>`);
  const rows = day.rooms.flatMap(({name, seats}, room) => [
    `<span class="room">${name} (${seats})</span>`,
    ...day.times.map((_, slot) => {
      const state = isTaken(room, slot) ? 'taken' : isPicked(room, slot) ? 'picked' : '';
      return `<div class="slot ${state}" data-room="${room}" data-slot="${slot}"></div>`;
    }),
  ]);
  $('grid').innerHTML = ['<span></span>', ...heads, ...rows].join('');
  ($('book') as HTMLButtonElement).disabled = !pick;
}

const isTaken = (room: number, slot: number) => day.rooms[room].taken.includes(day.times[slot]);
const isPicked = (room: number, slot: number) => pick?.room === room && slot >= pick.from && slot <= pick.to;

function picked() {
  const {id, name} = day.rooms[pick!.room];
  const minutes = (pick!.to - pick!.from + 1) * 30;
  const start = day.times[pick!.from];
  const end = new Date(Date.parse(`${day.date}T${start}Z`) + minutes * 60_000).toISOString().slice(11, 16);
  return {label: `${name}, ${start} to ${end}`, room: id, date: day.date, start, minutes};
}

// Dragging: the first slot is where the pointer went down, and the range grows until it meets a taken slot.
let anchor: number | undefined;
$('grid').onpointerdown = event => {
  const cell = cellAt(event);
  if (!cell || isTaken(cell.room, cell.slot)) return;
  anchor = cell.slot;
  pick = {room: cell.room, from: cell.slot, to: cell.slot};
  draw();
};
window.onpointermove = event => {
  const cell = cellAt(event);
  if (anchor === undefined || !cell || cell.room !== pick?.room) return;
  const [from, to] = [Math.min(anchor, cell.slot), Math.max(anchor, cell.slot)];
  for (let slot = from; slot <= to; slot++) if (isTaken(cell.room, slot)) return;
  pick = {room: cell.room, from, to};
  draw();
};
window.onpointerup = () => {
  if (anchor === undefined) return;
  anchor = undefined;
  const slot = picked();
  $('status').textContent = slot.label;
  // Tells the host what the user picked, so the model knows about it on the next turn.
  void app.updateModelContext({
    structuredContent: {slot},
    content: [{type: 'text', text: `The user picked ${slot.label} on ${slot.date}.`}],
  });
};

function cellAt({clientX, clientY}: PointerEvent) {
  const cell = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('.slot');
  return cell && {room: Number(cell.dataset.room), slot: Number(cell.dataset.slot)};
}

$('book').onclick = async () => {
  const {room, date, start, minutes} = picked();
  try {
    const result = await app.callServerTool({name: 'book_room', arguments: {room, date, start, minutes}});
    $('status').textContent = (result.content[0] as {text: string}).text;
    await show(date);
  } catch (error) {
    $('status').textContent = (error as Error).message;
  }
};

const move = (days: number) => show(new Date(Date.parse(day.date) + days * 86_400_000).toISOString().slice(0, 10));
$('previous').onclick = () => move(-1);
$('next').onclick = () => move(1);

function applyTheme(context?: McpUiHostContext) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}
