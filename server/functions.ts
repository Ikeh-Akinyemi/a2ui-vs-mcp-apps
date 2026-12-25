import {AgentFunction} from '@a2ui/agent';
import {bookingCatalog} from '../shared/catalog.ts';
import {checkAvailability} from './rooms.ts';

// A screen passes data bindings as arguments, so the types are A2UI's dynamic ones.
const schema = {
  type: 'object',
  properties: {
    room: {$ref: 'common_types.json#/$defs/DynamicStringList', description: 'The picked room, as a list with one room ID.'},
    date: {$ref: 'common_types.json#/$defs/DynamicString', description: 'ISO date.'},
    start: {$ref: 'common_types.json#/$defs/DynamicString', description: 'Start time, HH:MM.'},
    length: {$ref: 'common_types.json#/$defs/DynamicStringList', description: 'Length in minutes, as a list with one value.'},
  },
  required: ['room', 'date', 'start', 'length'],
};

// What the picker's inputs hold, both in function calls and in the book_room event.
export type Picked = {room: string[]; date: string; start: string; length: string[]};

// The model may write a full timestamp where the inputs write a plain date or time.
export const toSlot = ({room, date, start, length}: Picked) => ({
  room: room[0],
  date: date.slice(0, 10),
  start: start.split('T').at(-1)!.slice(0, 5),
  minutes: Number(length[0]),
});

// The page calls these over the network while the user changes the inputs. No model turn is involved.
export const agentCatalog = bookingCatalog.copyWith({
  agentFunctions: [
    new AgentFunction({
      name: 'availabilityMessage',
      description: 'Says whether the room is free and, if not, when it is next free.',
      returnType: 'string',
      schema,
      handler: args => checkAvailability(toSlot(args as Picked)).message,
    }),
    new AgentFunction({
      name: 'isRoomFree',
      description: 'Checks that the room is free for the whole length.',
      returnType: 'boolean',
      schema,
      handler: args => checkAvailability(toSlot(args as Picked)).free,
    }),
  ],
});
