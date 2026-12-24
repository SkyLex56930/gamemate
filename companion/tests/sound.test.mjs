import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Run the actual mixer and output-device selection with deterministic time and no hardware.
const media = [],
  prefs = new Map(),
  timers = new Map(),
  events = new Map();
let now = 1000,
  uid = 0,
  unblock;
class TestAudio {
  constructor(src) {
    this.src = src;
    media.push(this);
  }
  async setSinkId(id) {
    if (id === "missing") throw Error("unplugged");
    if (id === "pending")
      await new Promise((r) => {
        unblock = r;
      });
    this.device = id;
  }
  async play() {
    this.played = true;
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
}
const runtime = {
  Audio: TestAudio,
  Date: { now: () => now },
  localStorage: {
    getItem: (k) => prefs.get(k) ?? null,
    setItem: (k, v) => prefs.set(k, v),
  },
  window: {
    addEventListener: (name, f) => events.set(name, f),
    setTimeout: (f, ms) => {
      timers.set(++uid, { time: now + ms, f });
      return uid;
    },
    clearTimeout: (id) => timers.delete(id),
  },
};
function load(name) {
  const code = ts.transpileModule(
    readFileSync("src/lib/" + name + ".ts", "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  const api = {};
  vm.runInNewContext(code, {
    ...runtime,
    exports: api,
    require: (id) => {
      assert.equal(id, "./mediaDevices");
      return load("mediaDevices");
    },
  });
  return api;
}
const a = load("audio"),
  k = a.soundPreferenceKeys,
  save = a.saveSoundSetting;
const last = () => media.at(-1),
  settle = () => new Promise((res) => setImmediate(res));
async function advance(ms) {
  const target = now + ms;
  while (timers.size) {
    const [id, t] = [...timers].sort((a, b) => a[1].time - b[1].time)[0];
    if (t.time > target) break;
    timers.delete(id);
    now = t.time;
    t.f();
  }
  now = target;
  await settle();
}
const output = "gamemate-audio-output-device",
  presence = "gamemate-presence-status";
prefs.set(output, "usb");
const all = [
  "ring",
  "aurora",
  "outgoing",
  "offline",
  "notice",
  "send",
  "nav",
  "start",
  "stop",
  "success",
];
for (const cue of all) {
  const prev = last();
  a.previewSound(cue);
  await settle();
  if (prev) assert(prev.paused);
  const audio = last();
  assert.equal(audio.src, "/sounds/prism/" + cue + ".wav");
  assert.equal(audio.device, "usb");
  assert(audio.played && audio.volume > 0 && audio.volume < 1);
  const wav = readFileSync("public" + audio.src);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt32LE(24), 32000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert(wav.length > 8000 && wav.length < 300000);
}
let stop = a.startCallRinging("incoming", now + 5000);
await settle();
assert(media.at(-2).paused);
assert(last().src.endsWith("/ring.wav"));
const first = last();
await advance(4199);
assert.equal(last(), first);
await advance(1);
assert.notEqual(last(), first);
assert(first.paused);
save(k.callVolume, 50);
assert.equal(last().volume, 0.4);
await advance(800);
assert(last().paused);
assert.equal(timers.size, 0);
stop();
save(k.ringtone, "aurora");
stop = a.startCallRinging("incoming", now + 15000);
await settle();
assert(last().src.endsWith("/aurora.wav"));
prefs.set(presence, "dnd");
events.get("gamemate-presence-status-changed")();
assert(last().paused);
const n = media.length;
a.playNotificationSound();
await advance(4400);
assert.equal(media.length, n);
stop();
prefs.delete(presence);
prefs.set(output, "pending");
stop = a.startCallRinging("outgoing", now + 6000);
stop();
unblock();
await advance(6500);
assert(!last().played);
assert(last().paused);
assert.equal(timers.size, 0);
prefs.set(output, "missing");
stop = a.startCallRinging("offline", now + 6000);
await settle();
assert.equal(last().device, "");
assert(last().src.endsWith("/offline.wav"));
assert(last().played);
stop();
assert(last().paused);
prefs.clear();
prefs.set(k.receive, "false");
prefs.set(k.send, "false");
save(k.receive, true);
save(k.send, true);
assert.equal(a.callAlerts(), false);
assert.equal(a.navLevel(), 0);
save(k.calls, true);
save(k.receive, false);
assert(a.callAlerts());
assert(await a.testSelectedOutput());
save(k.receive, true);
save(k.navVolume, 40);
save(k.effects, "classic");
for (const cue of all.slice(2)) {
  a.previewSound(cue);
  await settle();
  assert(!last().src.includes("/prism/"));
  assert(readFileSync("public" + last().src).length > 200);
}
save(k.receive, true);
a.playNotificationSound();
await settle();
assert.equal(last().src, "/sounds/notification-bell.wav");
save(k.navVolume, 40);
a.playNavigationSound();
const nav = last();
a.playNavigationSound();
assert.equal(last(), nav);
save(k.all, false);
assert(nav.paused);
const total = media.length;
a.playMessageSendSound();
a.previewSound("ring");
a.playVoiceStopSound();
assert(!(await a.testSelectedOutput()));
assert.equal(media.length, total);
assert.equal(a.startCallRinging("incoming", now - 1), undefined);
assert.equal(a.startCallRinging("incoming", NaN), undefined);
console.log(
  "Companion sounds passed: 10 WAVs, previews, calls, mute, DND, old settings, output and expiry",
);
