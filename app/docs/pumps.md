# Street water pumps

[Українська версія](pumps.uk.md)

Walk up to a pump and press G (the «Пити» button on a phone): the hero steps to its side, presses the
lever, and drinks from the palm. It is free and changes neither health nor hunger; the first step ends
it. After a drink there is a pause of a second. A pump that is nearer than a car or a bus gets the key.

| What                                             | Where                                           |
| ------------------------------------------------ | ----------------------------------------------- |
| The action, the side to stand on, the picture    | `src/app/pumps.ts`                              |
| Column, lever and ice in place of a `water_pump` | `src/app/pump-things.ts`                        |
| Hands, back and head; the times of the drink     | `src/render/avatars/pump-drink.ts`              |
| The stream and its drops, the sounds             | `src/render/pump-water.ts`, `src/audio/pump.ts` |
| The models                                       | `tools/things/pump/build.ts`                    |
| The pump that a source names                     | `tools/things/pump.ts`                          |

From a source: one pump, OpenStreetMap node 5238445621 («Колонка питної води»). The node is on the edge
of the carriageway of our map, so the pump stands 4 m from it, on the grass behind the verge.

Made up: the places of all other pumps (the rules in `tools/things/streets.ts` and the yards), the look
of the pump, which follows the common cast type and no photo of Okhtyrka, its paints, and which way the
spout of the named one looks.

In winter the pumps work: the valve of this type is below the depth of frost and the pipe drains after
every use. Ice lies on the drain and hangs from the spout. Whether the pumps of Okhtyrka are shut for
the winter is not known.
