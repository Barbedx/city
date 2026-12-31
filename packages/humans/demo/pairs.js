// [first clip, second clip, distance in metres, turn towards each other]
export const pairs = {
  handshake: ['idle', 'idle', 0.92, Math.PI / 2],
  highFive: ['idle', 'idle', 0.84, Math.PI / 2],
  hug: ['idle', 'idle', 0.8, Math.PI / 2],
  linked: ['walk', 'walk', 0.62, 0],
  greeting: ['wave', 'wave', 1.55, 1.25],
  conversation: ['talk', 'nod_yes', 1.25, 1.35],
  bow: ['bow', 'bow', 1.8, Math.PI / 2],
  point: ['point', 'point', 0.85, 0],
  photo: ['peace', 'thumbs_up', 0.68, 0.15],
  applause: ['cheer', 'clap', 1.2, 0.65],
  salsa: ['dance_salsa', 'dance_salsa', 1.8, Math.PI / 2],
};

// Use the longer clip's period even when the two rigs have different motion captures.
export function playPair(first, second, id) {
  const [a, b, gap, turn] = pairs[id];
  const duration = Math.max(first._active.info.clips[a].duration, second._active.info.clips[b].duration);
  function place(actor, clip, side) {
    actor.setVelocity(null);
    actor.root.position.set((side * gap) / 2, 0, 0);
    actor.heading = -side * turn;
    actor.play(clip, {
      restart: true,
      loop: true,
      speed: actor._active.info.clips[clip].duration / duration,
    });
  }
  place(first, a, -1);
  place(second, b, 1);
}
