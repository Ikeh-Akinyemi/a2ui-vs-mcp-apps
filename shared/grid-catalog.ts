import {basicCatalog} from '@a2ui/web_core/v1_0';

// Setup 4: the page also embeds the drag grid, so the agent needs no inputs of its own.
export const gridCatalog = basicCatalog.derive({
  catalogId: 'https://rooms.example.com/catalogs/grid/v1.json',
  components: ['Card', 'Column', 'Text', 'Button'],
  functions: ['required'],
  instructions: `
- Start with the day to show and a text for when nothing is picked yet:
  $/grid/input/date = "2027-01-04"
  $/slot/label = "Nothing picked yet"
- Then write these two lines, and one part per line after them, so the screen appears piece by piece:
  root = Card(body)
  body = Column([title, grid, pick, book])
- Add the availability grid with exactly this line. It writes the user's pick to $/slot, with label, room,
  date, start and minutes:
  grid = McpApp($/grid/html, "Room availability", ["get_day"], data={paths: {toolInput: "/grid/input", slot: "/slot"}})
- pick is a Text that shows $/slot/label.
- book sends the event book_slot with room, date, start and minutes. This check turns it off until a time is picked:
  checks=[?required($/slot/room, "Pick a time on the grid first.")]`,
});
