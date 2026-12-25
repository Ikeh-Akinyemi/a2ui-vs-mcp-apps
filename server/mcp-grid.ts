import {registerAppTool} from '@modelcontextprotocol/ext-apps/server';
import type {McpServer} from '@modelcontextprotocol/server';
import {z} from 'zod';
import {addApp, text} from './mcp.ts';
import {bookRoom, dayGrid} from './rooms.ts';

const day = z.string().describe('ISO date, for example 2027-01-12');

// Setup 2: a booking grid that our own code draws.
export function addGrid(server: McpServer) {
  addApp(server, 'ui://booking/grid.html', 'grid.html');

  // The model calls this one, and the host opens the grid.
  registerAppTool(server, 'open_booking_grid', {
    description: 'Shows room availability for a day, so the user can drag across a free time and book it.',
    inputSchema: z.object({date: day}),
    _meta: {ui: {resourceUri: 'ui://booking/grid.html', visibility: ['model']}},
  }, async ({date}) => text(`The grid for ${date} is on screen. The user picks a time and books it there.`));

  // Only the grid can call get_day and book_room. Hosts keep both away from the model.
  server.registerTool('get_day', {
    description: 'Room availability for one day.',
    inputSchema: z.object({date: day}),
    _meta: {ui: {visibility: ['app']}},
  }, async ({date}) => ({...text(`Availability for ${date}`), structuredContent: dayGrid(date)}));

  server.registerTool('book_room', {
    description: 'Books a room.',
    inputSchema: z.object({room: z.string(), date: day, start: z.string(), minutes: z.number()}),
    _meta: {ui: {visibility: ['app']}},
  }, async slot => {
    try {
      const {id, room, start, end} = bookRoom(slot);
      return text(`${room} is booked, ${start} to ${end}. Confirmation ${id}.`);
    } catch (error) {
      return {...text((error as Error).message), isError: true};
    }
  });
}
