// What the scripted model answers, so every setup runs without an API key.
export const bookingScreen = (date = '2027-01-12') => `Pick a room and a time, and I'll book it.
<a2ui>
$/booking/room = ["borealis"]
$/booking/date = "${date}"
$/booking/start = "10:00"
$/booking/length = ["60"]
root = Card(body)
body = Column([title, room, when, length, status, book])
title = Text("### Book a meeting room")
room = ChoicePicker("Room", "mutuallyExclusive", [{label: "Atlas, 4 seats", value: "atlas"}, {label: "Borealis, 8 seats", value: "borealis"}, {label: "Cedar, 12 seats", value: "cedar"}], $/booking/room, "chips")
when = Row([DateTimeInput($/booking/date, true, false, label="Date"), DateTimeInput($/booking/start, false, true, label="Start")])
length = ChoicePicker("Length", "mutuallyExclusive", [{label: "30 min", value: "30"}, {label: "1 hour", value: "60"}, {label: "90 min", value: "90"}], $/booking/length, "chips")
status = Text(availabilityMessage($/booking/room, $/booking/date, $/booking/start, $/booking/length))
book = Button(Text("Book room"), "primary", Event("book_room", {room: $/booking/room, date: $/booking/date, start: $/booking/start, length: $/booking/length}), checks=[?isRoomFree($/booking/room, $/booking/date, $/booking/start, $/booking/length, "Pick a free time first.")])
</a2ui>`;

export const gridScreen = (date = '2027-01-12') => `Drag across a free time, then book it below.
<a2ui>
$/grid/input/date = "${date}"
$/slot/label = "Nothing picked yet"
root = Card(body)
body = Column([title, grid, pick, book])
title = Text("### Book a meeting room")
grid = McpApp($/grid/html, "Room availability", ["get_day"], data={paths: {toolInput: "/grid/input", slot: "/slot"}})
pick = Text($/slot/label)
book = Button(Text("Book room"), "primary", Event("book_slot", {room: $/slot/room, date: $/slot/date, start: $/slot/start, minutes: $/slot/minutes}), checks=[?required($/slot/room, "Pick a time on the grid first.")])
</a2ui>`;

// The day the prompt asks for, such as "January 12, 2027".
export function dateIn(prompt: string) {
  const time = Date.parse(`${prompt.match(/[A-Z][a-z]+ \d{1,2}, \d{4}/)?.[0]} UTC`);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString().slice(0, 10);
}
