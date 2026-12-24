// Minimal host simulation for the standalone test_spawn.wasm co-pilot.
import fs from "node:fs";

const bytes = fs.readFileSync(new URL("./test_spawn.wasm", import.meta.url));
const P_LABEL = 151, P_VISIBLE = 156;
const EV_CLICK = 0, EV_MAP_CLICK = 4, ACT_TEST_SPAWN = 10;
const actions = [];
const nodes = new Map();
let nextNode = 1;
let mem;

function str(mem, ptr, len) {
  return Buffer.from(mem.buffer, ptr, len).toString("utf8");
}
function putI64(mem, ptr, v) { new DataView(mem.buffer).setBigInt64(ptr, BigInt(v), true); }
function putI32(mem, ptr, v) { new DataView(mem.buffer).setInt32(ptr, v, true); }

const imports = {
  "vera:client@1.0": {
    client_log() {},
    client_set(ref, prop, value) {
      if (!nodes.has(Number(ref))) throw new Error(`unknown node ${ref}`);
      nodes.get(Number(ref)).props.set(prop, value);
      return 0;
    },
    client_set_bytes(ref, prop, ptr, len) {
      if (!nodes.has(Number(ref))) throw new Error(`unknown node ${ref}`);
      nodes.get(Number(ref)).props.set(prop, str(mem, ptr, len));
      return 0;
    },
    client_node_create(kind, parent, props, len, out) {
      const id = nextNode++;
      const p = new Map();
      const view = new DataView(mem.buffer);
      for (let off = 0; off + 16 <= len; off += 16) {
        p.set(view.getInt32(props + off, true), Number(view.getBigInt64(props + off + 8, true)));
      }
      nodes.set(id, { kind, props: p });
      putI64(mem, out, id);
      return 0;
    },
    client_action(kind, target, params, len) {
      if (len !== 72) throw new Error(`ActionParams must be 72 bytes, got ${len}`);
      const view = new DataView(mem.buffer);
      const textPtr = view.getInt32(params + 56, true);
      const textLen = view.getInt32(params + 60, true);
      actions.push({ kind, target, text: str(mem, textPtr, textLen) });
      return 0;
    },
  },
};

const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports);
mem = inst.exports.memory;
inst.exports.client_init();
inst.exports.client_on_start(0, 0);
inst.exports.client_on_render(0.016, 0);

// Check vera.delivery custom section.
const delivery = bytes.indexOf(Buffer.from("vera.delivery"));
if (delivery < 0) throw new Error("missing vera.delivery custom section");
const body = bytes.subarray(delivery + "vera.delivery".length);
if (body[0] !== 1 || new DataView(body.buffer, body.byteOffset).getUint32(1, true) !== 4096
    || new DataView(body.buffer, body.byteOffset).getUint32(5, true) !== 288)
  throw new Error("bad vera.delivery payload");

const button = 1, hint = 2;
const labels = () => [...nodes.values()].map((n) => n.props.get(P_LABEL) ?? "");
console.log("initial labels:", labels());
if (labels().some((l) => l.includes("取消"))) throw new Error("starts armed");

function send(kind, reference, value = 0) {
  const ptr = 4096;
  const rec = new DataView(mem.buffer, ptr, 32);
  rec.setInt32(0, kind, true);
  rec.setInt32(4, 0, true);
  rec.setBigInt64(8, BigInt(reference), true);
  rec.setInt32(16, -1, true);
  rec.setInt32(20, value, true);
  rec.setInt32(24, 0, true);
  rec.setInt32(28, 0, true);
  inst.exports.client_on_events(ptr, 1);
}

send(EV_CLICK, button);
console.log("armed labels:", labels());
if (!labels().some((l) => l.includes("取消"))) throw new Error("not armed after button click");

const cellRef = 0x0000_0000_0003_0005; // arbitrary cell reference
send(EV_MAP_CLICK, cellRef);
console.log("spawned actions:", actions.length, "first:", actions[0], "last:", actions.at(-1));
if (actions.length !== 32) throw new Error(`expected 32 spawn actions, got ${actions.length}`);
if (actions.some((a) => a.kind !== ACT_TEST_SPAWN || BigInt(a.target) !== BigInt(cellRef)))
  throw new Error("wrong action kind or target");
if (!actions.some((a) => a.text.startsWith("HTK:100:1:E1,E1,E2,DOG,GGI")))
  throw new Error("missing Soviet AA transport with passengers");
if (labels().some((l) => l.includes("取消"))) throw new Error("still armed after spawn");

send(EV_MAP_CLICK, cellRef);
if (actions.length !== 32) throw new Error("spawned while disarmed");
console.log("TEST SPAWN WASM OK");
