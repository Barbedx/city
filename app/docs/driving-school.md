# Driving school

Українською: [driving-school.uk.md](driving-school.uk.md)

L in a car, or the 🚦 button, offers an exam of about five minutes: the car is put at the start, an
invented examiner sits down beside, and the way leads through провулок Віктора Штагера, Київська вулиця,
the roundabout, вулиця Перемоги, вулиця Батюка and Сумська вулиця. The town has two crossroads with traffic
lights, so the second one is passed from two sides. There are four questions, each about the place where
the car stands. The best mark is kept in `bell.driving-school`.

| File                                         | Holds                                           |
| -------------------------------------------- | ----------------------------------------------- |
| `src/game/signal-watch.ts`                   | whether a car obeyed a traffic light            |
| `src/game/driving-exam.ts`                   | the way, the mistakes with their cost, the mark |
| `src/game/exam-questions.ts`                 | the questions                                   |
| `src/app/driving-exam.ts`                    | the exam in the running game                    |
| `src/ui/exam-hud.ts`, `src/ui/exam-panel.ts` | the button and lines; the windows               |

## What counts

The mark is 12 less the cost of every mistake (`FAULTS`); 7 and more is a pass, and one red light is
enough to fail. The points of the Ukrainian traffic rules stand in the texts.

A light is judged in favour of the driver. Red counts only if it was red half a second before the nose
crossed the line, stays so for 0.3 s, and is still red 6 m farther, past the zebra. Amber counts only if
the car could have stopped with 2 m/s² after a second of thought (8.11). A push from behind excuses. The
streets have no painted stop lines, so a nose just over the line costs nothing; standing on the zebra
costs one mark. Speed is a word above 50 km/h and a mistake above 60 for a second.

Not judged: turn signals (the player's car has none), priority to pedestrians and oncoming cars, lanes.
Knocking a pedestrian down ends the exam.

The exam ends without a mark when the police give chase, the driver walks away or changes the car, or the
scenario is switched off. An exam does not start with an order in hand, and orders wait during an exam.
