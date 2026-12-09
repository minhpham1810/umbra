import { expect, it } from "vitest";
import { Transform, createGame, recordReplay, runGame, verifyReplay } from "../../src/index.js";
import { Fall, LastGround, room, type RoomInput } from "./room.js";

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

it("reaches the goal by pushing the crate to the ledge and climbing it, and replays exactly", async () => {
  const r = await runGame(room, null, { inputs: route });
  expect(r.outcome).toBe("win");
  const replay = await recordReplay(room, null, { inputs: route });
  expect((await verifyReplay(room, replay)).ok).toBe(true);
});
