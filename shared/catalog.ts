import {basicCatalog} from '@a2ui/web_core/v1_0';

// The only components and functions the agent may use on the booking screen.
// The page renders them, and the model's instructions are generated from them.
export const bookingCatalog = basicCatalog.derive({
  catalogId: 'https://rooms.example.com/catalogs/booking/v1.json',
  components: ['Card', 'Column', 'Row', 'Text', 'ChoicePicker', 'DateTimeInput', 'Button'],
  functions: ['formatString'],
  instructions: `
- Write one screen, without a surface() line. Start with a value for each input, in the same format as these:
  $/booking/room = ["atlas"]
  $/booking/date = "2027-01-04"
  $/booking/start = "14:00"
  $/booking/length = ["60"]
- Then write these two lines, and one part per line after them, so the screen appears piece by piece:
  root = Card(body)
  body = Column([title, room, when, length, status, book])
- when is a Row with a date input and a start time input. status is a Text that shows availabilityMessage.
- End with exactly this button, which sends the booking and turns off for a taken room:
  book = Button(Text("Book room"), "primary",
    Event("book_room", {room: $/booking/room, date: $/booking/date, start: $/booking/start, length: $/booking/length}),
    checks=[?isRoomFree($/booking/room, $/booking/date, $/booking/start, $/booking/length, "Pick a free time first.")])`,
});
