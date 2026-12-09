/**
 * Example: a 3D room on the core plus the physics3d plugin. Walk, jump and push a crate
 * to reach the goal. Falling 10 m below the last ground stood on loses. The camera turns
 * with the input's yaw and walking follows it. Movement, gravity and jumping are game code:
 * the plugin only resolves collisions, so another game can have entirely different movement.
 */
import {
  Camera, Character, CharacterMove, CharacterState, Collider, Contact, Light, Mesh, RigidBody, Transform, Velocity,
  YAW_COS, YAW_SIN, defineComponent, defineGame, physics, physics3d, z, type Entity, type Vec3, type World,
} from "../../src/index.js";

/** Marks the goal sensor. */
export const Goal = defineComponent("room.goal", z.object({}));
/** The player's vertical speed (m/s), kept by game code. */
export const Fall = defineComponent("room.fall", z.number());
/** Marks the camera that follows the player. */
export const Follow = defineComponent("room.follow", z.object({}));
/** The height of the player's centre when last on the ground, kept by game code. */
export const LastGround = defineComponent("room.last-ground", z.number());

export const RoomInput = z.object({
  /** Walk direction on the floor, each component -1, 0 or 1. */
  x: z.number().int().min(-1).max(1),
  z: z.number().int().min(-1).max(1),
  jump: z.boolean(),
  /** Camera turn in tenths of a degree (0–3599), counter-clockwise seen from above. 0, the default, looks along +z. */
  yaw: z.number().int().min(0).max(3599).optional(),
});
export type RoomInput = z.infer<typeof RoomInput>;

const WALK = 4, JUMP = 6, GRAVITY = 20, DT = 1 / 60;
/** A fall this far below the last ground loses: more than any drop inside the room. */
const FALL_LIMIT = 10;
/** The camera sits this far behind and above the player, looks a little ahead, and keeps clear of walls. */
const CAMERA = { back: 6, up: 3.2, ahead: 1.5, margin: 0.3, nearest: 0.5 };

/**
 * sin and cos of a yaw in tenths of a degree, interpolated from the engine's exact table:
 * Math.sin and Math.cos can differ between JavaScript engines, which would break replays.
 */
export function yawSinCos(yaw: number): [number, number] {
  const a = (yaw * 16) / 225; // 3600 tenths of a degree onto the table's 256 steps
  const i = Math.floor(a), f = a - i, j = (i + 1) & 255;
  return [YAW_SIN[i]! + (YAW_SIN[j]! - YAW_SIN[i]!) * f, YAW_COS[i]! + (YAW_COS[j]! - YAW_COS[i]!) * f];
}

/**
 * How far along a ray the camera can go before a wall, keeping a margin. Movable bodies
 * (the crate) are looked past, so pushing the crate does not pull the camera in.
 */
function clearDistance(w: World, from: Vec3, dir: Vec3, max: number, player: Entity): number {
  let start = 0, exclude = player;
  for (let k = 0; k < 4; k++) {
    const origin = { x: from.x + dir.x * start, y: from.y + dir.y * start, z: from.z + dir.z * start };
    const hit = physics(w).raycast(origin, dir, max - start, { exclude });
    if (!hit) return max;
    if (w.get(hit.entity, RigidBody)?.type !== "dynamic") return Math.max(start + hit.distance - CAMERA.margin, CAMERA.nearest);
    start += hit.distance;
    exclude = hit.entity;
  }
  return max;
}
const box = (w: World, x: number, y: number, zz: number, hx: number, hy: number, hz: number, color: string) =>
  w.spawn(Transform({ position: { x, y, z: zz } }), Collider({ shape: { type: "box", half: { x: hx, y: hy, z: hz } } }),
    Mesh({ geometry: { type: "box", half: { x: hx, y: hy, z: hz } }, material: { color, roughness: 0.9 }, receiveShadow: true, castShadow: true }));

export const room = defineGame<RoomInput, null>({
  name: "room",
  version: "2", // 2: falling loses, and the camera turns with the input's yaw
  input: RoomInput,
  components: [Goal, Fall, Follow, LastGround],
  plugins: [physics3d({ gravity: { x: 0, y: -GRAVITY, z: 0 }, dt: DT })],
  setup(w) {
    box(w, 0, -0.5, 0, 6, 0.5, 6, "#d9d4c7");          // floor
    box(w, 0, 1.5, 6.2, 6, 2, 0.2, "#9aa3b5");         // back wall
    box(w, 0, 0.6, 4.5, 6, 0.6, 1.5, "#b8b0a0");       // a 1.2 m ledge: too high to jump, fine from the crate
    w.spawn(Transform({ position: { x: 0, y: 0.4, z: 1.5 } }), RigidBody({ type: "dynamic", lockRotations: true }),
      Collider({ shape: { type: "box", half: { x: 0.4, y: 0.4, z: 0.4 } }, friction: 0.3 }), Velocity({ linear: { x: 0, y: 0, z: 0 } }),
      Mesh({ geometry: { type: "box", half: { x: 0.4, y: 0.4, z: 0.4 } }, material: { color: "#b07a3c" }, castShadow: true, receiveShadow: true }));
    w.spawn(Transform({ position: { x: 0, y: 1.7, z: 4.5 } }), Collider({ shape: { type: "box", half: { x: 0.4, y: 0.5, z: 0.4 } }, sensor: true }), Goal({}),
      Mesh({ geometry: { type: "box", half: { x: 0.4, y: 0.5, z: 0.4 } }, material: { color: "#3ccf91", emissive: "#1f8a5c", opacity: 0.6 } }));
    w.spawn(Transform({ position: { x: 0, y: 0.75, z: -2 } }), Fall(0), LastGround(0.75),
      Character({ radius: 0.3, halfHeight: 0.4, skin: 0.01, snapToGround: 0.1, pushDynamic: true }),
      CharacterState({ grounded: false, moved: { x: 0, y: 0, z: 0 } }),
      Mesh({ geometry: { type: "capsule", halfHeight: 0.4, radius: 0.3 }, material: { color: "#4f7cff" }, castShadow: true }));
    w.spawn(Light({ type: "hemisphere", sky: "#f3f6ff", ground: "#6b6355", intensity: 1.2 }));
    w.spawn(Transform({ position: { x: -4, y: 9, z: -5 } }), Light({ type: "directional", intensity: 1.6, castShadow: true }));
    w.spawn(Transform({ position: { x: 0, y: 4, z: -8 } }), Camera({ fov: 55, lookAt: { x: 0, y: 1, z: 0 } }), Follow({}));
  },
  systems: [function move(w, input) {
    for (const [e, fall, state, t] of w.query(Fall, CharacterState, Transform)) {
      if (state.grounded) w.set(e, LastGround, t.position.y);
      let vy = state.grounded ? (input.jump ? JUMP : 0) : fall - GRAVITY * DT;
      if (state.grounded && !input.jump) vy = -1; // keep contact with the ground
      w.set(e, Fall, vy);
      // Walk relative to the camera: z is away from it, x to its left (screen-left).
      const [s, c] = yawSinCos(input.yaw ?? 0);
      const wx = input.x * c + input.z * s, wz = input.z * c - input.x * s;
      w.set(e, CharacterMove, { x: wx * WALK * DT, y: vy * DT, z: wz * WALK * DT });
    }
  }, {
    // Presentation only: keeps the camera behind the player, turned by the yaw, and in front
    // of walls. It reads simulation state and writes camera data, so it cannot change how the game plays.
    name: "follow-camera", phase: "late",
    run(w, input) {
      const found = w.first(Fall, Transform);
      if (!found) return;
      const [player, , t] = found;
      const p = t.position, [s, c] = yawSinCos(input.yaw ?? 0);
      const head = { x: p.x, y: p.y + 0.5, z: p.z };
      const want = { x: p.x - s * CAMERA.back, y: p.y + CAMERA.up, z: p.z - c * CAMERA.back };
      const d = { x: want.x - head.x, y: want.y - head.y, z: want.z - head.z };
      const length = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
      const dir = { x: d.x / length, y: d.y / length, z: d.z / length };
      const reach = clearDistance(w, head, dir, length, player);
      const at = reach === length ? want : { x: head.x + dir.x * reach, y: head.y + dir.y * reach, z: head.z + dir.z * reach };
      for (const [e, cam] of w.query(Follow, Camera)) {
        w.set(e, Transform, { position: at });
        w.set(e, Camera, { ...cam, lookAt: { x: p.x + s * CAMERA.ahead, y: p.y + 0.5, z: p.z + c * CAMERA.ahead } });
      }
    },
  }],
  outcome(w) {
    const goal = w.first(Goal)?.[0];
    if (w.events(Contact).some((c) => c.started && (c.a === goal || c.b === goal))) return "win";
    const [, ground, t] = w.first(LastGround, Transform)!;
    return ground - t.position.y >= FALL_LIMIT ? "fell" : undefined;
  },
});
