// Police and the wanted level in the running game: collects offences and witnesses, moves the
// officers and their cars, and arrests. The rules are in police/.
import { createForce, type Force, type Point } from '../police/force';
import { ARREST_HOLD_S, CAR_HELD_MPS, CAR_REACH_M, FOOT_REACH_M, stepHold } from '../police/arrest';
import {
  CIVILIAN_SIGHT_M,
  createSmashCounter,
  OFFENCE_HEAT,
  SEEN_BY_VICTIM,
  type Offence,
} from '../police/offences';
import { createPerch, onLowRoof, withinReach } from '../police/perch';
import { PATROL_CARS } from '../police/patrol';
import { createPoliceCars, type PoliceCars } from '../police/police-cars';
import { routeBetween, type RoadRow } from '../police/route';
import { dryLine, nearestBank } from '../police/shore';
import { clearLine } from '../police/sight';
import { ESCAPE_STARS } from '../police/community-work';
import {
  caseToKeep,
  createPursuit,
  KNOWN_WITHIN_M,
  parseCase,
  stepCase,
  stepDoor,
  stepKnown,
} from '../police/open-case';
import {
  addHeat,
  clearWanted,
  createWanted,
  STAR_HEAT,
  starsOf,
  stepWanted,
} from '../police/wanted';
import { createWantedHud } from '../ui/wanted-hud';
import { createArmy } from './army';
import { createCustody, type Arrival } from './custody';
import { createGunplay } from './gunplay';
import { createTownPanic } from './panic';
import type { Driving } from './driving';
import { createResponse } from './inspection-response';
import { tabStorage } from './restart';
import { policeMotor } from './police-motor';
import type { EscortOfficer } from './custody-scene';
import type { Session } from './session';
import { playerOnWater, wetAt } from './wet';

export interface Law {
  refuse: ReturnType<typeof createResponse>['start'];
  army: ReturnType<typeof createArmy>['state'];
  offence(kind: Offence): void;
  update(dt: number): void;
  /** Detains the player, as after a successful hold; false where that cannot be. */
  arrest(officer?: EscortOfficer): boolean;
  /** The player has been knocked out: the police forget them. */
  forget(): void;
  /** Detained: no car, no fight, no travel. */
  detained(): boolean;
  inCell(): boolean;
  custodyPhase: ReturnType<typeof createCustody>['phase'];
  stars(): number;
  surrendered(): boolean;
  /** The chasing cars, for the replays. */
  forEachMovingCar: PoliceCars['forEachMovingCar'];
  armour: ReturnType<typeof createArmy>['armour'];
  policeCars(): ReturnType<PoliceCars['positions']>;
  /** For tests and scripted runs. */
  state(): LawState;
}

export interface LawState {
  response: ReturnType<ReturnType<typeof createResponse>['state']>;
  army: ReturnType<Law['army']>;
  heat: number;
  stars: number;
  seen: boolean;
  holdS: number;
  arrested: boolean;
  phase: string | null;
  sentenceLeftS: number;
  /** Stars of the open case, 0 = none. */
  caseStars: number;
  /** How long the police yet wait at the door, s. */
  doorS: number;
  officers: { x: number; z: number }[];
  cars: { x: number; z: number }[];
}

/** Who sees is asked this often, s. */
const LOOK_EVERY_S = 0.2;
/** The call from the bank to a player on the water, s apart. */
const HAIL_EVERY_S = 9;
/** Stars of an open case, so that a reload does not close it. */
const CASE_KEY = 'bell.case';

export function createLaw(s: Session, driving: () => Driving): Law {
  const wanted = createWanted();
  if (s.resume?.heat) addHeat(wanted, s.resume.heat);
  const hud = createWantedHud();
  const hold = { seconds: 0 };
  const smashes = createSmashCounter();
  let timeS = 0;
  let lookIn = 0;
  let seen = false;
  let lastKnown: Point | null = null;
  /** Where the police wait while the player is on the water. */
  let shore: Point | null = null;
  let shoreIn = 0;
  let hailIn = 0;
  const storage = tabStorage();
  const pursuit = createPursuit(parseCase(storage?.getItem(CASE_KEY) ?? null));
  let savedCase = pursuit.caseStars;
  const saveCase = (stars: number): void => {
    if (stars === savedCase) return;
    savedCase = stars;
    try {
      if (stars > 0) storage?.setItem(CASE_KEY, String(stars));
      else storage?.removeItem(CASE_KEY);
    } catch {
      // Without storage a reload closes the case.
    }
  };
  const closeCase = (): void => {
    pursuit.caseStars = 0;
    saveCase(0);
  };
  const wet = wetAt(s);
  /** Water, a wall or a railing: no straight way through for somebody on foot. */
  const barred = (x: number, z: number): boolean =>
    wet(x, z) ||
    s.collision!.fenced(x, z, 0.3) ||
    s.collision!.collideCircle(x, z, 0.3, undefined, true, true).hit;
  const way = (from: Point, to: Point): Point[] | null => {
    const roads = (s.surface?.roads ?? []) as unknown as RoadRow[];
    const found = routeBetween(roads, from, to, end => dryLine(barred, end, to, 0.6));
    // The last step leaves the road; it is kept only where it stays dry.
    if (found && !wet(to.x, to.z)) found.push({ x: to.x, z: to.z });
    return found;
  };
  const custody = createCustody(s, driving);
  const panic = createTownPanic(s);
  const gunplay = createGunplay(s, driving, panic.shot);
  const army = createArmy(s, gunplay, panic.shot);
  let force: Force | null = null;
  let forceOf: object | null = null;

  const blocked = (x: number, z: number): boolean =>
    s.collision!.collideCircle(x, z, 0.1, undefined, true).hit;
  const clear = (a: Point, b: Point): boolean => clearLine(blocked, a.x, a.z, b.x, b.z);

  const ports = policeMotor(s, wet, way);
  const cars = createPoliceCars(s.scene, ports);
  const response = createResponse(s, ports, wanted, gunplay, clear);

  /** The officers live among the passers-by, who are made anew with the town. */
  const officers = (): Force | null => {
    const people = s.pedestrians;
    if (!people || !s.collision) return null;
    if (forceOf !== people) {
      forceOf = people;
      force = createForce({
        add: (seed, x, z) => people.addOfficer(seed, x, z),
        wet,
        barred,
        way,
        clear,
        random: Math.random,
      });
    }
    return force;
  };

  /** Where the player is on the ground; null indoors, in the air and without a walker. */
  const player = (): Point | null => {
    if (s.driveActive) return s.drive?.pose() ?? null;
    if (!s.onFoot() || !s.current || !s.walker) return null;
    return !s.walker.aloft() || withinReach(height()) ? s.current : null;
  };
  /** Over the street, for a walker on something; a ride or a ladder is out of reach. */
  const height = (): number => {
    const { walker, current } = s;
    if (!walker || !current || walker.riding() || walker.climbing()) return Infinity;
    return current.y - walker.groundAt(current.x, current.z);
  };

  /**
   * A player on a low roof is no secret to those below: they wait by its wall like on a bank.
   * Nobody is held up there; higher roofs hide, as before.
   */
  const upOnRoof = (): Point | null => {
    const { walker, current } = s;
    if (!walker?.aloft() || walker.riding() || !s.onFoot() || !current) return null;
    return onLowRoof(height()) ? current : null;
  };
  const perch = createPerch();

  const witnessed = (at: Point): boolean => {
    if (officers()?.sees(at, starsOf(wanted.heat))) return true;
    for (const person of s.pedestrians?.people() ?? []) {
      const far = Math.hypot(person.x - at.x, person.z - at.z);
      if (far <= CIVILIAN_SIGHT_M && clear(person, at)) return true;
    }
    return false;
  };

  const offence = (kind: Offence): void => {
    const at = player();
    if (!s.scenarios.police || s.intakeActive || custody.active() || !at) return;
    if (kind === 'smash' && !smashes.add(timeS)) return;
    if (!SEEN_BY_VICTIM.has(kind) && !witnessed(at)) return;
    addHeat(wanted, OFFENCE_HEAT[kind]);
    gunplay.offended();
    lastKnown = { x: at.x, z: at.z };
  };

  const forget = (): void => {
    response.clear();
    clearWanted(wanted);
    lastKnown = null;
    shore = null;
    perch.clear();
    seen = false;
    army.clear();
    cars.clear();
    force?.clearAll();
    gunplay.stop();
    hud.show(0, false);
    pursuit.door = null;
    pursuit.inside = false;
    pursuit.peak = pursuit.knownS = 0;
  };

  const arrest = (officer?: EscortOfficer, from: Arrival = 'street'): boolean => {
    if (!s.scenarios.police || s.intakeActive || custody.active() || s.impacts.kind()) return false;
    // Both are gone once the police have forgotten the player.
    const stars = Math.max(starsOf(wanted.heat), pursuit.caseStars);
    const gaveUp = gunplay.surrendered();
    forget();
    if (!custody.begin(stars, gaveUp, officer, from)) return false;
    closeCase();
    return true;
  };

  const held = (stars: number): boolean => {
    const at = player();
    // Nobody is held on the water: the police wait until the player comes ashore.
    if (!at || stars === 0 || s.impacts.kind() || s.stage || playerOnWater(s)) return false;
    // A driving bus cannot be boarded by the police.
    if (s.buses?.sealed()) return false;
    const near = (other: Point, reach: number): boolean =>
      Math.hypot(other.x - at.x, other.z - at.z) <= reach;
    const list = force?.officers() ?? [];
    if (!s.driveActive)
      return (
        response.closeTo(at, FOOT_REACH_M) || list.some(o => !o.down() && near(o, FOOT_REACH_M))
      );
    if (Math.abs(s.drive!.pose().speed) > CAR_HELD_MPS) return false;
    return (
      response.closeTo(at, CAR_REACH_M) ||
      list.some(o => !o.down() && near(o, CAR_REACH_M)) ||
      cars.positions().some(car => near(car, CAR_REACH_M))
    );
  };

  s.onDispose(() => {
    response.clear();
    cars.dispose();
    hud.dispose();
  });

  return {
    refuse: response.start,
    offence,
    arrest: officer => arrest(officer),
    forget() {
      // The stars go out, an open case waits on. So does the chase for a work not finished.
      if (custody.owes()) pursuit.caseStars = caseToKeep(pursuit);
      forget();
      saveCase(pursuit.caseStars);
      custody.knockedOut();
    },
    detained: () => s.intakeActive || custody.active(),
    inCell: custody.inCell,
    custodyPhase: custody.phase,
    update(dt) {
      timeS += dt;
      panic.update(dt);
      if (custody.active()) {
        // Switching the police off lets the player go at once.
        const ran = s.scenarios.police && custody.update(dt);
        if (!s.scenarios.police) custody.release();
        forget();
        if (!ran) return;
        // Whoever leaves the work is wanted again, and the officer at the gate has seen them go.
        addHeat(wanted, STAR_HEAT[ESCAPE_STARS - 1]!);
        lastKnown = s.current && { x: s.current.x, z: s.current.z };
        gunplay.shout('👮 «Стій! Робота ще не закінчена!»');
        return;
      }
      if (s.intakeActive || !s.scenarios.police || s.editor || !s.walk) {
        forget();
        if (!s.scenarios.police) closeCase();
        else saveCase(pursuit.caseStars);
        return;
      }
      const fair = s.scenarios.fairChase;
      if (!fair) closeCase();
      if (fair && s.site && s.site === s.station) {
        // Running in from a chase is no coming by oneself.
        const chased = starsOf(wanted.heat) > 0;
        const guilty = chased || pursuit.caseStars > 0;
        if (guilty && arrest(undefined, chased ? 'station' : 'willing')) return;
      }
      // The first frames can precede both collision data and pedestrians.
      // Keep the resumed wanted level until the officers exist.
      const squad = officers();
      if (!squad) return;
      const at = player();
      if (response.started()) {
        lastKnown = at && { x: at.x, z: at.z };
        lookIn = 0;
      }
      const stars = starsOf(wanted.heat);
      // Before the next look: it finds nobody in the street any more.
      const street = playerOnWater(s) ? null : (s.site?.streetPose() ?? null);
      const waiting = fair && stepDoor(pursuit, dt, street, seen, stars);
      if (waiting) lastKnown = { x: pursuit.door!.x, z: pursuit.door!.z };
      if ((lookIn -= dt) <= 0) {
        lookIn = LOOK_EVERY_S;
        seen =
          at !== null &&
          stars > 0 &&
          (squad.sees(at, stars) || cars.sees(at) || army.sees(at, stars) || response.sees(at));
        const up = stars > 0 ? upOnRoof() : null;
        const below = perch.look(
          up,
          blocked,
          wall => squad.sees(wall, stars) || cars.sees(wall) || response.sees(wall),
        );
        if (below !== null) seen = below;
        if (below) lastKnown = { x: up!.x, z: up!.z };
      }
      if (seen && at) lastKnown = { x: at.x, z: at.z };
      const heat = wanted.heat;
      stepWanted(wanted, dt, seen || waiting, s.site !== null);
      response.cooled(heat - wanted.heat);
      const now = starsOf(wanted.heat);
      if (now === 0) {
        lastKnown = null;
        perch.clear();
      }
      if (fair) {
        if (stepCase(pursuit, now)) s.economy?.say('Патруль загубив слід, але справа відкрита');
        saveCase(caseToKeep(pursuit));
      }
      const known = (officer: Point & { down(): boolean }): boolean =>
        !officer.down() &&
        Math.hypot(officer.x - at!.x, officer.z - at!.z) < KNOWN_WITHIN_M &&
        clear(officer, at!);
      const near =
        now === 0 && pursuit.caseStars > 0 && at !== null && squad.officers().some(known);
      if (stepKnown(pursuit, dt, near)) {
        addHeat(wanted, STAR_HEAT[0]);
        lastKnown = { x: at!.x, z: at!.z };
        gunplay.shout('👮 «О, знайоме обличчя! Стій!»');
      }
      if (now === 0 || !at || !playerOnWater(s)) shore = null;
      else if ((shoreIn -= dt) <= 0 || !shore) {
        shoreIn = LOOK_EVERY_S * 2;
        shore = nearestBank(wet, at, shore);
      }
      const door = waiting ? pursuit.door : null;
      const under = perch.at();
      if ((door || ((shore || under) && seen)) && (hailIn -= dt) <= 0) {
        hailIn = HAIL_EVERY_S;
        // The line of the shouts is not on screen inside a house.
        if (door) s.economy?.say('👮 «Виходь! Ми бачили, куди ти!»');
        else
          gunplay.shout(
            shore ? '👮 «Греби до берега! Ми чекаємо!»' : '👮 «Злізай з даху! Ми чекаємо!»',
          );
      } else if (!shore && !under && !door) hailIn = 0;
      const centre = at ?? s.current ?? s.scene.activeCamera!.globalPosition;
      const frame = {
        dt,
        player: at,
        lastKnown,
        // They wait at a door and under a roof as they do on a bank.
        shore: shore ?? door ?? under,
        stars: now,
        centre,
        standOffM: gunplay.standOff(),
      };
      squad.update(frame);
      const detail = response.update(squad, frame);
      gunplay.update({ dt, stars: now, officers: squad.officers(), player: at, clear, detail });
      // The player can double back unseen. Stop giving police a live trail when hidden.
      if (!s.patrolAttempt)
        cars.update(
          dt,
          (at ?? under) && (lastKnown ?? at),
          s.driveActive,
          PATROL_CARS[now]!,
          now,
          shore ?? under,
        );
      army.update(dt, now, at, lastKnown, seen);
      const open = pursuit.caseStars > 0 && (custody.owes() ? 'owed' : 'new');
      hud.show(now, seen, army.threat(), door?.leftS, open);
      if (stepHold(hold, dt, held(now))) arrest();
    },
    surrendered: gunplay.surrendered,
    stars: () => starsOf(wanted.heat),
    army: army.state,
    armour: army.armour,
    policeCars: () => cars.positions(),
    forEachMovingCar(visit) {
      cars.forEachMovingCar(visit);
      response.visit(visit);
    },
    state: () => ({
      response: response.state(),
      army: army.state(),
      heat: wanted.heat,
      stars: starsOf(wanted.heat),
      seen,
      holdS: Math.min(ARREST_HOLD_S, hold.seconds),
      arrested: s.intakeActive || custody.active(),
      phase: custody.phase(),
      sentenceLeftS: custody.leftS(),
      caseStars: pursuit.caseStars,
      doorS: pursuit.door?.leftS ?? 0,
      officers: (force?.officers() ?? []).map(({ x, z }) => ({ x, z })),
      cars: cars.positions().map(({ x, z }) => ({ x, z })),
    }),
  };
}
