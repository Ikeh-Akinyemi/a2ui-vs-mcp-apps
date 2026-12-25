import {basicCatalog} from '@a2ui/web_core/v1_0';

// The only components and functions the agent may use on the booking screen.
// The page renders them, and the model's instructions are generated from them.
export const bookingCatalog = basicCatalog.derive({
  catalogId: 'https://rooms.example.com/catalogs/booking/v1.json',
  components: ['Card', 'Column', 'Row', 'Text', 'ChoicePicker', 'DateTimeInput', 'Button'],
  functions: ['formatString'],
  instructions: `
- Write root first, then one part per line, so the screen appears piece by piece:
  root = Card(body), then body = Column([title, room, when, length, status, book]).
- Bind the inputs to these paths, and give each a starting value in the same format:
  /booking/room ["atlas"], /booking/date "2027-01-04", /booking/start "14:00", /booking/length ["60"]
- status shows the text that availabilityMessage returns.
- book has a check that calls isRoomFree, and sends the event book_room with room, date, start and length.`,
});
