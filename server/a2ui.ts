import {A2uiGenerator, Catalog, CatalogConfig, RendererToAgentMessageProcessor, type AgentToRendererMessage} from '@a2ui/agent';
import mcpCatalogJson from '@a2ui/catalog-mcp/catalog.json' with {type: 'json'};
import {bookingCatalog} from '../shared/catalog.ts';
import {gridCatalog} from '../shared/grid-catalog.ts';
import {agentCatalog, toSlot, type Picked} from './functions.ts';
import {bookRoom, ROOMS, type Slot} from './rooms.ts';

// What the model needs to know about the rooms.
export const ABOUT = `Today is ${new Date().toISOString().slice(0, 10)}.
Rooms: ${ROOMS.map(room => `${room.name} (ID ${room.id}, ${room.seats} seats)`).join(', ')}.
Rooms can be booked from 09:00 to 17:00, for 30, 60 or 90 minutes.`;

const mcpCatalog = Catalog.fromJson(mcpCatalogJson);

// Writes the model's instructions from the catalogs, and compiles what the model answers.
export const generator = new A2uiGenerator([
  new CatalogConfig(agentCatalog),
  new CatalogConfig(gridCatalog),
  // The model may place an MCP App on the screen, but it can't call MCP tools from it directly.
  new CatalogConfig(mcpCatalog.withEntries([...mcpCatalog.components.values()], [])),
]);

const rendererMessages = new RendererToAgentMessageProcessor({
  catalogs: [agentCatalog, gridCatalog],
  onError: ({error}) => console.error('The page could not render something:', error),
});

// Everything a screen sends back. The SDK answers function calls, and bookings come to us.
export async function handleMessage(message: Record<string, any>): Promise<AgentToRendererMessage[]> {
  const {handled, replies} = await rendererMessages.processMessage(message);
  if (handled) return replies;
  switch (message.action?.name) {
    case 'book_room':
      return [book(toSlot(message.action.context as Picked), bookingCatalog.id)];
    case 'book_slot':
      return [book(message.action.context as Slot, gridCatalog.id)];
    default:
      return [];
  }
}

let cards = 0;

// The confirmation is a fixed card from server code, so booking needs no second turn with the model.
function book(slot: Slot, catalogId: string): AgentToRendererMessage {
  let text: string;
  try {
    const {id, room, date, start, end} = bookRoom(slot);
    text = `### ${room} is booked\n\n${date}, ${start} to ${end}. Confirmation ${id}.`;
  } catch (error) {
    text = `### Not booked\n\n${(error as Error).message}`;
  }
  return {
    version: '1.0',
    createSurface: {
      surfaceId: `result_${++cards}`,
      catalogId,
      components: [
        {id: 'root', component: 'Card', child: 'text'},
        {id: 'text', component: 'Text', text},
      ],
    },
  };
}
