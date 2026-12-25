import {basicCatalog} from '@a2ui/web_core/v1_0';

// Setup 4: the page also embeds the drag grid, so the agent needs no inputs of its own.
export const gridCatalog = basicCatalog.derive({
  catalogId: 'https://rooms.example.com/catalogs/grid/v1.json',
  components: ['Card', 'Column', 'Text', 'Button'],
  functions: ['required'],
  instructions: `
- Write one screen, without a surface() line. Start with the day to show and a text for when nothing is picked:
  $/grid/input/date = "2027-01-04"
  $/slot/label = "Nothing picked yet"
- Then write these two lines, and one part per line after them, so the screen appears piece by piece:
  root = Card(body)
  body = Column([title, grid, pick, book])
- Add the availability grid with exactly this line. It writes the user's pick to $/slot, with label, room,
  date, start and minutes:
  grid = McpApp($/grid/html, "Room availability", ["get_day"], data={paths: {toolInput: "/grid/input", slot: "/slot"}})
- pick is a Text that shows $/slot/label.
- End with exactly this button, which sends the booking and stays off until a time is picked:
  book = Button(Text("Book room"), "primary",
    Event("book_slot", {room: $/slot/room, date: $/slot/date, start: $/slot/start, minutes: $/slot/minutes}),
    checks=[?required($/slot/room, "Pick a time on the grid first.")])`,
});
