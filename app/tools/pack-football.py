"""Run in app: python3 tools/pack-football.py MATCH.json EVENTS.csv TRACKING.jsonl [BODYPOSE.zip]."""
import csv
import json
import math
import struct
import sys
import zipfile
from pathlib import Path

out = Path('public/football')
out.mkdir(exist_ok=True)
match = json.loads(Path(sys.argv[1]).read_text())
assert match['id'] == 1925299 and (match['pitch_length'], match['pitch_width']) == (105, 68)
meta = {k: match[k] for k in ('id', 'date_time', 'stadium', 'competition_edition', 'competition_round',
                              'match_periods', 'home_team_side', 'pitch_length', 'pitch_width')}
meta['country'] = 'Australia'
meta['teams'] = [{**match[side], 'kit': match[side+'_kit'], 'score': match[side+'_score']}
                 for side in ('home_team', 'away_team')]
players = meta['players'] = []
for p in match['players']:
    time = p['playing_time']['total'] or {}
    players.append(dict(id=p['id'], team=int(p['team_id'] != match['home_team']['id']),
                        number=p['number'], role=p['player_role']['acronym'], start=time.get('start_frame'),
                        end=time.get('end_frame'), goals=p['goal'], yellow=p['yellow_card'], red=p['red_card'],
                        injured=p['injured'], minutes=time.get('minutes_played', 0)))
rows = {p['id']: i for i, p in enumerate(players)}
events = list(csv.DictReader(open(sys.argv[2])))
shots = sorted((int(e['frame_end']), rows[int(e['player_id'])]) for e in events if e['end_type'] == 'shot')
assist = max(int(e['frame_end']) for e in events if e['lead_to_goal'] == 'True' and e['event_type'] == 'player_possession')
goal = next(f for f, row in shots if f > assist and players[row]['goals'])
meta['shots'] = [dict(frame=f, row=row, goal=f == goal) for f, row in shots]
meta['reconstructedFinish'] = [goal, goal+42]
# The broadcast tracker follows the celebrating scorer instead of the ball. Reconstruct
# the finish from the shot event and hold the ball in the net, not in the stands.
def finish(f):
    t = min(1, (f-goal)/6)
    return [-47.88-5.95*t, -6.21+7.7*t, 0.75+2.7*t*(1-t)-0.64*t]


def pack_tracks():
    frames = []
    for line in open(sys.argv[3]):
        d = json.loads(line)
        f = d['frame']
        assert f == len(frames)
        if not d['player_data']:
            frames.append(None)
            continue
        ball = [d['ball_data'][k] for k in 'xyz']
        if goal <= f <= goal+42:
            ball = finish(f)
        points = {p['player_id']: [p['x'], p['y']] for p in d['player_data']}
        frames.append((ball, points))
    assert len(frames) == 61301
    meta['recordedFrames'] = sum(bool(f) for f in frames)
    # Each slot survives substitutions. Store its roster index beside x/y; never
    # interpolate a player through the half-time change of ends.
    slots = [p for p in players if p['start'] == 10]
    slots.sort(key=lambda p: (p['team'], p['role'] != 'GK'))
    with (out/'match.bin').open('wb') as file:
        lo, hi = 10, 10
        for f in range(10, 61300):
            if f == 30250:
                lo = hi = f
            if frames[f]:
                lo = f
            if f > hi:
                hi = f
                while hi < (30240 if f < 30250 else 61300) and not frames[hi]:
                    hi += 1
            a, b = frames[lo], frames[hi] or frames[lo]
            t = (f-lo)/max(1, hi-lo)
            def mix(x, y):
                return [round(100*(v+(w-v)*t)) for v,w in zip(x,y)]
            for p in players:
                if p['start'] == f and f > 10:
                    slot = next(i for i, q in enumerate(slots) if q['team'] == p['team'] and q['end'] < f)
                    slots[slot] = p
            file.write(struct.pack('<hhhB', *mix(a[0], b[0]), int(not frames[f])))
            for p in slots:
                x, y = a[1].get(p['id']), b[1].get(p['id'])
                assert x or y, (f, p['id'])
                file.write(struct.pack('<Bhh', rows[p['id']], *mix(x or y, y or x)))
    (out/'match.json').write_text(json.dumps(meta, separators=(',', ':'))+'\n')


def direction(joints, a, b):
    return [y-x for x, y in zip(joints[a]['xyz'], joints[b]['xyz'])]


def pose(joints):
    x, y, _ = direction(joints, 'rShoulder', 'lShoulder')
    yaw = math.atan2(-x, y)
    c, s = math.cos(yaw), math.sin(yaw)
    limbs = []
    for chain in [('Shoulder', 'Elbow', 'Wrist'), ('Hip', 'Knee', 'Ankle')]:
        for side, sign in [('l', 1), ('r', -1)]:
            for a, b in zip(chain, chain[1:]):
                x, y, z = direction(joints, side+a, side+b)
                scale = 127 / max(0.001, math.hypot(x, y, z))
                limbs.extend(round(v * scale) for v in (sign*(y*c-x*s), z, x*c+y*s))
    return struct.pack('<h24b', round(yaw*10000), *limbs)


def pack_poses(path):
    # Five minutes per page, 10 Hz, only bodies in view. Address by frame and roster row.
    with zipfile.ZipFile(path).open('1925299.jsonl') as source:
        file = None
        for n, line in enumerate(source):
            if n % 5 not in (0, 3):
                continue
            f = round(n * 0.4)
            if f % 3000 == 0:
                if file:
                    file.close()
                file = (out/f'body-{f//3000}.bin').open('wb')
            frame = json.loads(line)
            assert frame['frame'] == n
            for p in frame['player_data']:
                if p['joints']:
                    file.write(struct.pack('<HB', f%3000, rows[p['player_id']])+pose(p['joints']))
        file.close()


pack_tracks()
if len(sys.argv) > 4:
    pack_poses(sys.argv[4])
