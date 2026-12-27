"""Project the same pinned motion fields and damped springs onto simplified rigs and clips."""

import json
from pathlib import Path
from warnings import catch_warnings, filterwarnings

import numpy as np

QUALITY = json.loads((Path(__file__).resolve().parents[1] / "babylon/quality.json").read_text())
GROUPS = ("cloth", "hair")
AXES = {"x": 0, "z": 2}
LOCOMOTION = "idle,walk,run,jumping_jacks,wave"
RIDES = (
    "mount,dismount,ride_wait,bike_ride,scooter_start,scooter_stop,scooter_ride,ladder_climb,"
    "eat_bite,eat_bowl,drink,sit_bench,sit_eat,lie_bunk,rub_wrists,swim_idle,swim,swim_fast,"
    "fall_back,fall_front,get_up_back,get_up_front"
)


def profile_clips(profile, character):
    if profile == "play":
        adult = ",moto_ride" if character in ("man", "woman") else ""
        return LOCOMOTION + ",dance_salsa,dance_chicken,clap,cheer,talk,six_seven," + RIDES + adult
    if profile == "crowd":
        return LOCOMOTION + ",wave_both,dance_chicken,clap,cheer,talk,six_seven"
    return "all"


def field(slot, item, material, v, uv, height):
    """One deflection in metres per simulated endpoint, before geometry simplification."""
    out = np.zeros((len(v), len(GROUPS)), dtype=np.float32)
    spec = QUALITY["flex"].get(item)
    if spec is None:
        return out
    if slot == "hair" and material == "hair" and uv is not None:
        group, t = 1, 1 - uv[:, 1]
    elif slot in ("top", "outer", "bottom", "neck", "back") and "pin" in spec:
        group = 0
        t = (spec["pin"] - v[:, 1] / height) / (spec["pin"] - spec["end"])
    else:
        return out
    t = np.clip(t, 0, 1)
    out[:, group] = t * t * (3 - 2 * t) * spec["excursion"] * height / 1.75
    return out


def deltas(deflections, axes):
    for i, group in enumerate(GROUPS):
        for axis in axes:
            d = np.zeros((len(deflections), 3), dtype=np.float32)
            d[:, AXES[axis]] = deflections[:, i]
            if np.max(np.abs(d)) > 1e-4:
                yield (group, axis), d


def weights(world, turns, names, clip, fps, modes):
    """Bake the one-band simulation. Looping clips are warmed with repeated motion."""
    # Root motion is in place for the gaits. Use the advertised forward speed as input.
    track = dict(zip(names, world))
    result = []
    # At vertical poses the yaw solution has zero twist. Only its horizontal heading is used.
    with catch_warnings():
        filterwarnings("ignore", message="Gimbal lock detected.*", category=UserWarning)
        direction = turns[names.index("Hips")].as_euler("yxz")[:, 0]
    sin, cos = np.sin(direction), np.cos(direction)
    loop = bool(clip["loop"])
    for group, axis in modes:
        coordinate = AXES[axis]
        landmark = "Head" if group == "hair" else "Spine2"
        samples = track[landmark]
        previous = np.roll(samples, 1, axis=0)
        previous[0] = samples[-2] if loop else samples[0]
        dv = (samples - previous) * fps
        x = dv[:, 0] * cos - dv[:, 2] * sin
        z = dv[:, 0] * sin + dv[:, 2] * cos + clip.get("root_speed_mps", 0)
        inputs = (x, dv[:, 1], z)[coordinate]
        t = QUALITY["physics"][group]
        pose = speed = acceleration = 0.0
        last = inputs[0]
        substeps = max(1, int(np.ceil(120 / fps)))
        h = 1 / (fps * substeps)
        sequence = inputs[:-1] if loop else inputs
        for _ in range(5 if loop else 1):
            values = []
            for current in sequence:
                a = np.clip((current - last) * fps, -12, 12)
                last = current
                acceleration += (a - acceleration) * min(1, 18 / fps)
                drive = np.clip(-t["drag"] * current - t["accel"] * acceleration, -0.86, 0.86)
                for _ in range(substeps):
                    speed += (t["stiffness"] * (drive - pose) - t["damping"] * speed) * h
                    next_pose = pose + speed * h
                    pose = np.clip(next_pose, -1, 1)
                    if pose != next_pose:
                        speed = 0
                values.append(pose)
        if loop:
            values.append(values[0])
        result.append(values)
    return np.asarray(result, dtype=np.float32).T
