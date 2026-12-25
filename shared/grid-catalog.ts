import {basicCatalog} from '@a2ui/web_core/v1_0';

// Setup 4: the page also embeds the drag grid, so the agent needs no inputs of its own.
export const gridCatalog = basicCatalog.derive({
  catalogId: 'https://rooms.example.com/catalogs/grid/v1.json',
  components: ['Card', 'Column', 'Text', 'Button'],
  functions: ['required'],
  instructions: `
- Write root first, then one part per line, so the screen appears piece by piece:
  root = Card(body), then body = Column([title, grid, pick, book]).
- Write the day to show to /grid/input/date, such as "2027-01-04", and add the availability grid with exactly this line:
  grid = McpApp($/grid/html, "Room availability", ["get_day"], data={paths: {toolInput: "/grid/input", slot: "/slot"}})
- The grid writes what the user picks to /slot, with label, room, date, start and minutes.
  Start /slot/label with a text that says nothing is picked yet. pick shows it.
- book has a required check on /slot/room, and sends the event book_slot with room, date, start and minutes.`,
});
