/**
 * Plays the engine's examples in the browser: the same game definitions their headless
 * tests run, drawn by the engine's views and driven by the engine's game loop.
 * The 3D room by default; ?game=collect (2D) and ?game=hop (2D physics).
 */
import * as THREE from "three";
import { createSceneView, type SceneView } from "umbra-engine/three";
import { createAudio, createInput, startGame, type LoopOptions } from "umbra-engine/runtime";
import { createSpriteView, type Game, type GameRun, type SpriteView } from "umbra-engine";
import { room } from "../../../packages/engine/examples/room/room.js";
import { Collected, collect } from "../../../packages/engine/examples/collect/collect.js";
import { hop } from "../../../packages/engine/examples/hop/hop.js";
import { formatDuration } from "./duration.js";

const TICK_RATE = 60;
const END_ARM_MS = 300;
const MOUSE_TURN = 0.25;
const KEY_TURN = 120;

const canvas = document.querySelector("canvas")!;
const status = document.querySelector<HTMLElement>("#status")!;
const end = document.querySelector<HTMLElement>("#end")!;
const endTitle = end.querySelector<HTMLElement>(".title")!;
const endTime = end.querySelector<HTMLElement>(".time")!;
const saveButton = document.querySelector<HTMLButtonElement>("#save")!;
let endShownAt = 0;
let savedTimer: ReturnType<typeof setTimeout> | undefined;
const input = createInput(window);
const keys = (...codes: string[]) => codes.some((c) => input.down(c));
const axis = (minus: string[], plus: string[]) => Number(keys(...plus)) - Number(keys(...minus));
const which = new URLSearchParams(location.search).get("game");

const links = document.createDocumentFragment();
for (const [q, label] of [["?", "3D room"], ["?game=collect", "2D collect"], ["?game=hop", "2D physics hop"]] as const) {
  links.append(" · ", Object.assign(document.createElement("a"), { href: q, textContent: label }));
}

const loop = which === "collect"
  ? await play2d(collect, { w: 8, h: 5, goal: 5 }, {
    title: "Collect · umbra-engine 2D example", help: "W A S D or arrows move", playing: "Pick up five coins.",
    done: "All coins collected.", sounds: { [Collected.name]: "coin.wav" },
    input: () => ({ x: axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]), y: axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]) }),
  })
  : which === "hop"
  ? await play2d(hop, null, {
    title: "Hop · umbra-engine 2D physics example", help: "A D or arrows run · Space or W jumps", playing: "Jump the gaps and touch the green flag.",
    done: "", outcomes: { win: "You reached the flag.", fell: "You fell." },
    input: () => ({ x: axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]), jump: keys("Space", "KeyW", "ArrowUp") }),
  })
  : await play3d();
document.querySelector("#help p")!.append(links);

function showEnd(outcome: string, ticks: number) {
  const done = outcome === "win";
  end.className = done ? "done" : "failed";
  endTitle.textContent = done ? "DONE" : "FAILED";
  endTime.textContent = done ? formatDuration(ticks / TICK_RATE) : "";
  clearTimeout(savedTimer);
  saveButton.textContent = "[S]AVE";
  end.hidden = false;
  endShownAt = performance.now();
}

function restart() {
  end.hidden = true;
  void loop.restart();
}

/** Downloads the session so far as a replay file, and logs it to the console. */
async function save() {
  const json = JSON.stringify(await loop.replay("played in the playground"));
  console.log("replay", json);
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([json], { type: "application/json" })),
    download: `${which === "collect" || which === "hop" ? which : "room"}-replay.json`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
  if (!end.hidden) {
    saveButton.textContent = "SAVED";
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { saveButton.textContent = "[S]AVE"; }, 1500);
  }
}

addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const ending = !end.hidden;
  if (ending && e.timeStamp - endShownAt < END_ARM_MS) return;
  if (e.code === "KeyR") restart();
  else if (e.code === "KeyP" || (ending && e.code === "KeyS")) void save();
});
// A mouse click leaves the button focused, where Space (jump) would press it again.
const clicked = (action: () => void) => (e: MouseEvent) => { if (e.detail > 0) (e.currentTarget as HTMLElement).blur(); action(); };
document.querySelector<HTMLButtonElement>("#restart")!.addEventListener("click", clicked(restart));
saveButton.addEventListener("click", clicked(() => void save()));

/** A 2D game drawn by the engine's sprite view, with sounds for its events. */
async function play2d<I, L>(game: Game<I, L>, level: L, o: {
  title: string; help: string; playing: string; done: string; outcomes?: Record<string, string>;
  sounds?: Record<string, string>; input: LoopOptions<I, L>["input"];
}) {
  document.querySelector("h1")!.textContent = o.title;
  document.querySelector("#help p")!.textContent = `${o.help} · R restarts · P saves the replay`;
  const ctx = canvas.getContext("2d")!;
  const resize = () => { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; };
  resize();
  addEventListener("resize", resize);
  const audio = o.sounds && createAudio({ sounds: o.sounds });
  void audio?.preload();
  let view: SpriteView | undefined, viewOf: GameRun<I, L> | undefined;
  status.textContent = o.playing;
  return startGame(game, level, {
    input: o.input,
    afterTick: (_run, events) => { input.endTick(); view?.capture(); audio?.play(events); },
    render(run, alpha) {
      if (viewOf !== run) { view = createSpriteView(run.world, ctx, { background: "#e9eef7", pixelRatio: devicePixelRatio }); viewOf = run; status.textContent = o.playing; }
      view!.draw(alpha);
    },
    onOutcome: (outcome, run) => {
      status.textContent = `${o.outcomes?.[outcome] ?? o.done} Press R to restart, or S to save the replay.`;
      showEnd(outcome, run.tick);
    },
  });
}

async function play3d() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const resize = () => renderer.setSize(innerWidth, innerHeight, false);
  resize();
  addEventListener("resize", resize);

  let view: SceneView | undefined;
  let viewOf: GameRun<unknown, unknown> | undefined;
  const playing = "Push the crate to the ledge, climb it, and reach the green goal.";
  status.textContent = playing;

  // Right-drag (the pointer is locked while the button is held) or Q / E turn the camera.
  // The turn is part of each tick's input, so replays keep it and walking follows it.
  let yaw = 0, yawOf: GameRun<unknown, unknown> | undefined; // degrees, counter-clockwise seen from above
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  // Pointer lock is a nicety: some embedded browsers refuse it, and dragging works without it.
  canvas.addEventListener("pointerdown", (e) => { if (e.button === 2) Promise.resolve(canvas.requestPointerLock()).catch(() => {}); });
  addEventListener("pointerup", (e) => { if (e.button === 2 && document.pointerLockElement === canvas) document.exitPointerLock(); });

  return startGame(room, null, {
    input: (run) => {
      if (yawOf !== run) { yaw = 0; yawOf = run; } // each run starts facing the goal
      if (input.down("Mouse2") || input.released("Mouse2")) yaw -= input.pointer.dx * MOUSE_TURN; // drag right turns right
      yaw += (Number(input.down("KeyQ")) - Number(input.down("KeyE"))) * KEY_TURN / TICK_RATE;
      yaw = ((yaw % 360) + 360) % 360;
      return {
        // Relative to the camera: x is toward screen-left, z away from the camera.
        x: Number(input.down("KeyA") || input.down("ArrowLeft")) - Number(input.down("KeyD") || input.down("ArrowRight")),
        z: Number(input.down("KeyW") || input.down("ArrowUp")) - Number(input.down("KeyS") || input.down("ArrowDown")),
        jump: input.down("Space"),
        yaw: Math.round(yaw * 10) % 3600,
      };
    },
    afterTick: () => { input.endTick(); view?.capture(); },
    render(run, alpha) {
      if (viewOf !== run) { view?.dispose(); view = createSceneView(run.world, { background: "#e9eef7" }); viewOf = run; status.textContent = playing; }
      view!.setAspect(innerWidth / innerHeight);
      view!.sync(alpha);
      renderer.render(view!.scene, view!.camera);
    },
    onOutcome: (outcome, run) => {
      status.textContent = `${outcome === "win" ? "You reached the goal." : "You fell."} Press R to restart, or S to save the replay.`;
      showEnd(outcome, run.tick);
    },
  });
}
