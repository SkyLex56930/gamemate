const assert = require("node:assert/strict");
const ts = require("../mobile/node_modules/typescript");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, ".."),
  sources = new Set(),
  played = [],
  timers = new Map(),
  events = new Set();
let now = 1000,
  id = 0;
function advance(ms) {
  const limit = now + ms;
  while (timers.size) {
    const [k, v] = [...timers].sort((a, b) => a[1].when - b[1].when)[0];
    if (v.when > limit) break;
    timers.delete(k);
    now = v.when;
    v.fn();
  }
  now = limit;
}
const AppState = {
  currentState: "active",
  addEventListener: (name, f) => {
    events.add(f);
    return { remove: () => events.delete(f) };
  },
};
function change(state) {
  AppState.currentState = state;
  for (const f of events) f(state);
}
function createAudioPlayer(asset) {
  const player = {
    asset,
    addListener(name, fn) {
      this.complete = () => fn({ didJustFinish: true });
      return { remove() {} };
    },
    play() {
      played.push(this);
    },
    pause() {
      this.paused = true;
    },
    release() {
      assert(!this.released);
      this.released = true;
    },
  };
  return player;
}
function moduleFor(name) {
  if (name === "expo-audio") return { createAudioPlayer };
  if (name === "react-native") return { AppState };
  assert(name.startsWith("../../assets/sounds/") && name.endsWith(".wav"));
  const relative = name.slice("../../assets/".length);
  sources.add(relative);
  const file = readFileSync(path.join(root, "mobile/assets", relative));
  for (const dir of ["public", "companion/public"])
    assert(file.equals(readFileSync(path.join(root, dir, relative))));
  return relative;
}
const src = readFileSync(path.join(root, "mobile/src/lib/sounds.ts"), "utf8");
const out = ts.transpileModule(src, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;
const mixer = {};
vm.runInNewContext(out, {
  require: moduleFor,
  exports: mixer,
  Date: { now: () => now },
  setTimeout(fn, delay) {
    timers.set(++id, { fn, when: now + delay });
    return id;
  },
  clearTimeout(k) {
    timers.delete(k);
  },
});
const last = () => played.at(-1),
  config = (changes) => mixer.configureSounds(mixer.parseSounds(changes));
(async () => {
  assert.equal(sources.size, 17);
  const dispose = mixer.watchAppAudio();
  config({ ringtone: "aurora", notifications: 0, calls: 80 });
  mixer.playEffect("notice");
  assert.equal(played.length, 0);
  const stop = mixer.ringUntil("incoming", now + 10500);
  assert(last().asset.endsWith("/aurora.wav"));
  assert.equal(last().volume, 0.8);
  const first = last();
  mixer.playEffect("nav");
  assert.equal(last(), first);
  change("background");
  assert(first.released);
  advance(6200);
  assert.equal(last(), first);
  change("active");
  assert.notEqual(first, last());
  advance(4300);
  assert(last().released);
  stop();
  assert.equal(timers.size, 0);
  config({ effects: "classic", messages: 80 });
  const offline = mixer.ringUntil("offline", now + 14000);
  assert.equal(last().playbackRate, 0.76);
  offline();
  mixer.preview("send", () => {});
  assert(last().asset.endsWith("/message-send.wav"));
  config({ enabled: false });
  assert(last().released);
  const total = played.length;
  mixer.playEffect("send");
  assert.equal(played.length, total);
  config({});
  const release = mixer.silenceEffects();
  mixer.playEffect("notice");
  assert.equal(played.length, total);
  release();
  const waiting = mixer.beforeVoiceNote();
  assert(last().asset.endsWith("/start.wav"));
  advance(420);
  await waiting;
  assert(last().released);
  mixer.playEffect("stop");
  last().complete();
  assert(last().released);
  const stop2 = mixer.ringUntil("outgoing", now + 6000);
  assert(last().asset.endsWith("/outgoing.wav"));
  stop2();
  dispose();
  assert.equal(events.size, 0);
  assert.equal(timers.size, 0);
  assert(played.every((p) => p.released));
  console.log(
    "17 files identical across Windows, web and mobile. Ringtones, routing, lifecycle, mute and microphone guard passed.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
