// Minimal host simulation for the mod's rules.wasm test-spawn hook.
import fs from "node:fs";

const bytes = fs.readFileSync(new URL("./rules.wasm", import.meta.url));
const ACT_TEST_SPAWN = 1047;
const actions = [];
let mem;

function str(ptr, len) {
  return Buffer.from(mem.buffer, ptr, len).toString("utf8");
}

const imports = {
  "vera:sim@1.0": {
    action(kind, target, params, len, out) {
      if (len !== 72) throw new Error(`ActionParams must be 72 bytes, got ${len}`);
      const view = new DataView(mem.buffer);
      const house = view.getBigInt64(params + 40, true);
      const textPtr = view.getInt32(params + 56, true);
      const textLen = view.getInt32(params + 60, true);
      actions.push({ kind, target, house, text: str(textPtr, textLen) });
      return 0;
    },
  },
};

const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports);
mem = inst.exports.memory;
inst.exports.vera_init();

const delivery = bytes.indexOf(Buffer.from("vera.delivery"));
if (delivery < 0) throw new Error("missing vera.delivery custom section");
const body = bytes.subarray(delivery + "vera.delivery".length);
const view = new DataView(body.buffer, body.byteOffset);
if (body[0] !== 1 || view.getUint32(1, true) !== 4096 || view.getUint32(5, true) !== 288)
  throw new Error("bad vera.delivery payload");

const sender = (1n << 47n) | 3n;
const x = 0x0005, y = 0x0009;
const cellRef = (2n << 48n) | (BigInt(x) << 16n) | BigInt(y);
const ptr = 4096;
const msg = Buffer.from([0x7E, 0x56, 0x54, 0x53, 0x31, x & 0xFF, x >> 8, y & 0xFF, y >> 8]);
new Uint8Array(mem.buffer).set(msg, ptr);
inst.exports.on_message(sender, ptr, msg.length);

console.log("spawned actions:", actions.length, "first:", actions[0], "last:", actions.at(-1));
if (actions.length !== 32) throw new Error(`expected 32 spawn actions, got ${actions.length}`);
if (actions.some((a) => a.kind !== ACT_TEST_SPAWN || a.target !== cellRef || a.house !== sender))
  throw new Error("wrong action kind, target or house");
if (!actions.some((a) => a.text === "HTK:100:1:E1,E1,E2,DOG,GGI"))
  throw new Error("missing Soviet AA transport with passengers");

// Bad messages are ignored.
new Uint8Array(mem.buffer).set([0, 0, 0, 0, 0, 0, 0, 0, 0], ptr);
inst.exports.on_message(sender, ptr, 9);
if (actions.length !== 32) throw new Error("accepted a message without the magic");
console.log("RULES SPAWN WASM OK");
