import {generator} from '../server/a2ui.ts';
import {bookingScreen} from '../server/script.ts';
import {bookingCatalog} from '../shared/catalog.ts';

// Things a model can get wrong in the booking screen, one at a time.
const mistakes: Record<string, (screen: string) => string> = {
  'A component that is not in the catalog': screen => screen.replace('ChoicePicker("Room"', 'RoomGrid("Room"'),
  'A function that does not exist': screen => screen.replaceAll('isRoomFree(', 'isFree('),
  'A button style that does not exist': screen => screen.replace('"primary"', '"huge"'),
  'A check without its question mark': screen => screen.replace('?isRoomFree', 'isRoomFree'),
  'A binding to the wrong data path': screen => screen.replace('$/booking/room, "chips"', '$/booking/rooms, "chips"'),
  'An event the server does not handle': screen => screen.replace('"book_room"', '"reserve_room"'),
};

export async function run() {
  const table = Object.entries(mistakes).map(([Mistake, make]) => {
    const screen = make(bookingScreen());
    if (screen === bookingScreen()) throw new Error(`"${Mistake}" changed nothing`);
    try {
      generator.createProcessor({'1.0': {supportedCatalogIds: [bookingCatalog.id]}}).parseResponse(screen);
      return {Mistake, Compiler: 'accepts it'};
    } catch (error) {
      return {Mistake, Compiler: (error as Error).message.split(' - Help')[0]};
    }
  });
  for (const {Mistake, Compiler} of table) console.log(`${Mistake.padEnd(42)}${Compiler}`);
}
