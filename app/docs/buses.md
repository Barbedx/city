# Buses

City and intercity buses that the player rides.

| Part                                    | Where                                                       |
| --------------------------------------- | ----------------------------------------------------------- |
| Stops and routes (hand written)         | `tools/bus/plan.ts`                                         |
| Built network: stop signs, driven loops | `src/bus/routes.json`, written by `bun tools/bus/routes.ts` |
| Timetable, seats, rules (pure)          | `src/bus/`                                                  |
| Buses in the world, the player aboard   | `src/app/buses.ts`, `src/app/bus-ride.ts`                   |
| Models                                  | `src/render/bus-*.ts`                                       |

Run the route tool again after the streets of `drive.json` change.

A settlement has at most 2 stops (village), 3 (district centre) or 4 (regional centre); the tool and
the unit test refuse more.

Outside the simulation radius, the timetable gives each bus its initial route position. Nearby buses
follow the route with the same `DriveMode` as cars. Doors open after an actual stop. Traffic sees
all nearby bus footprints, and swept bus bodies enter the normal pedestrian impact checks. The
bus carrying the player stays loaded.

## G at a vehicle

Approach a car or bus from the right to try to ride as a passenger. On the other sides, G is a
driver-side action. For a scheduled bus, passengers still need open doors and a ticket, and a
driver-side takeover removes that vehicle from the route for the current session. The player
keeps the original bus model and drives, parks and re-enters it like a car. If the player's parked
car and the bus are both in reach, G selects the player's car.

## Friends rooms

The room clock still supplies the timetable. Physical movement and scheduled bus takeovers are
local to each client. An occupied vehicle driven by another player allows passenger boarding
from the right. The driver's seat remains with that player.
