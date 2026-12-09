import { expect, it } from "vitest";
import { Transform, createGame, recordReplay, runGame, verifyReplay } from "../../src/index.js";
import { Fall, Follow, LastGround, room, yawSinCos, type RoomInput } from "./room.js";

const hold = (ticks: number, i: Partial<RoomInput>): RoomInput[] => Array.from({ length: ticks }, () => ({ x: 0, z: 0, jump: false, ...i }));

/** Push the crate against the ledge, then jump onto it and up to the goal. */
export const route: RoomInput[] = [...hold(70, { z: 1 }), ...hold(10, { z: 1, jump: true }), ...hold(60, { z: 1 }), ...hold(10, { z: 1, jump: true }), ...hold(60, { z: 1 })];

it("cannot reach the goal by jumping at the ledge without the crate", async () => {
  const r = await runGame(room, null, { inputs: [...hold(20, { x: 1 }), ...hold(300, { z: 1, jump: true })] });
  expect(r.outcome).toBeUndefined();
});

it("loses once the player falls 10 m below the last ground, and replays exactly", async () => {
  // Walking back from the start goes off the near edge; the fall reaches 10 m at tick 122.
  const before = await runGame(room, null, { inputs: hold(115, { z: -1 }) });
  expect(before.outcome).toBeUndefined();
  const inputs = hold(180, { z: -1 });
  const r = await runGame(room, null, { inputs });
  expect(r.outcome).toBe("fell");
  const replay = await recordReplay(room, null, { inputs });
  expect((await verifyReplay(room, replay)).ok).toBe(true);
});

it("does not lose when stepping down from the ledge to the floor", async () => {
  // Bounce off the crate onto the ledge beside the goal, then walk back off it to the floor.
  const inputs = [...hold(70, { z: 1 }), ...hold(7, { z: 1, jump: true }), ...hold(4, { x: 1, jump: true }),
    ...hold(3, { x: 1, z: 1, jump: true }), ...hold(40, { x: 1, z: 1 }), ...hold(120, { z: -1 })];
  const run = await createGame(room, null);
  let highest = -Infinity;
  for (const input of inputs) {
    run.step(input);
    highest = Math.max(highest, run.world.first(LastGround)![1]);
  }
  expect(highest).toBeGreaterThan(1.8); // stood on the ledge
  expect(run.world.first(Fall, Transform)![2].position.y).toBeLessThan(0.8); // back on the floor
  expect(run.outcome).toBeUndefined();
});

/** Plays inputs and returns where the player and the camera end up. */
async function play(inputs: RoomInput[]) {
  const run = await createGame(room, null);
  for (const input of inputs) run.step(input);
  return { player: run.world.first(Fall, Transform)![2].position, camera: run.world.first(Follow, Transform)![2].position };
}

it("turns exactly at the quarter turns", () => {
  expect([0, 900, 1800, 2700].map(yawSinCos)).toEqual([[0, 1], [1, 0], [0, -1], [-1, 0]]);
});

it("walks relative to the camera's yaw", async () => {
  // From (0, -2), 30 ticks at 4 m/s is 2 m. The character controller drifts sideways by
  // well under a millimetre, so the cross axis is checked to 3 decimals.
  const back = await play(hold(30, { z: 1, yaw: 1800 }));   // facing -z, W walks toward -z
  expect([back.player.x, back.player.z]).toEqual([expect.closeTo(0, 3), expect.closeTo(-4, 2)]);
  const right = await play(hold(30, { z: 1, yaw: 900 }));   // facing +x, W walks toward +x
  expect([right.player.x, right.player.z]).toEqual([expect.closeTo(2, 2), expect.closeTo(-2, 2)]);
  const left = await play(hold(30, { x: 1, yaw: 900 }));    // facing +x, A walks toward -z
  expect([left.player.x, left.player.z]).toEqual([expect.closeTo(0, 3), expect.closeTo(-4, 2)]);
});

it("keeps the camera in front of the back wall when turned toward it", async () => {
  // Walk to (4, 2), then face -z: the camera wants z = 8, behind the wall at z 6.0–6.4.
  const { camera } = await play([...hold(60, { x: 1 }), ...hold(60, { z: 1 }), ...hold(2, { yaw: 1800 })]);
  expect(camera.z).toBeLessThan(6);
  expect(camera.z).toBeGreaterThan(4);
});

it("replays a session that turns the camera", async () => {
  const inputs = [...hold(40, { z: 1, yaw: 450 }), ...hold(30, { x: -1, yaw: 3000 }), ...hold(20, { z: 1, jump: true, yaw: 1234 })];
  const replay = await recordReplay(room, null, { inputs });
  expect((await verifyReplay(room, replay)).ok).toBe(true);
});

it("reaches the goal by pushing the crate to the ledge and climbing it, and replays exactly", async () => {
  const r = await runGame(room, null, { inputs: route });
  expect(r.outcome).toBe("win");
  const replay = await recordReplay(room, null, { inputs: route });
  expect((await verifyReplay(room, replay)).ok).toBe(true);
});
