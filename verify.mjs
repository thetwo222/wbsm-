// Minimal host simulation for ui.wasm: checks visibility transitions.
import fs from "node:fs";

const bytes = fs.readFileSync(new URL("./ui.wasm", import.meta.url));
const P_HEALTH = 3, P_STRENGTH = 4, P_HEALTH_PERCENT = 5, P_TYPE = 0;
const P_SELECTED = 31, P_ARMOR = 29, P_PRIMARY_WEAPON = 50;
const P_VISIBLE = 156, P_FILL = 163, P_ART = 152, P_LABEL = 151;

let selectionRefs = [];
let currentType = "GAPOWR";
const typeById = new Map([[45, "GAPOWR"], [46, "E1"], [47, "GAPILL"],
                          [48, "GI"], [49, "MTNK"], [50, "GIICON"]]);
// Simulates the engine's artmd.ini + rules Image= resolution, which the
// patched client_rules_get([<Type>], "Cameo") exposes as "<NAME>.SHP".
const cameoByType = new Map([
  ["GAPOWR", "POWERICON.SHP"], ["E1", null], ["GAPILL", "PILLICON"],
  ["GI", "GIICON.SHP"], ["MTNK", "MTNKICON.SHP"], ["GAPILE", "BRRKICON.SHP"],
  ["GAOREP", "GOREP.SHP"], ["YACNST", "YCONICON.SHP"], ["GACNST", null],
  ["NAPOWR", "POWERICON.SHP"], ["GAWEAP", "WEAPICON.SHP"],
  ["NATBNK", "TBNKICON.SHP"], ["GARADR", "RADRICON.SHP"],
  ["NAPSYB", "PSYBICON.SHP"], ["APOC", "APOCICON.SHP"],
]);
let cameoQueries = 0;
const typeByRef = new Map();
let nextNode = 1;
const nodes = new Map(); // node -> { kind, props: Map<prop, value> }
const log = [];

function str(mem, ptr, len) {
  return Buffer.from(mem.buffer, ptr, len).toString("utf8");
}
function putStr(mem, ptr, s) {
  const b = Buffer.from(s, "utf8");
  new Uint8Array(mem.buffer, ptr, b.length).set(b);
  return b.length;
}
function putI32(mem, ptr, v) { new DataView(mem.buffer).setInt32(ptr, v, true); }
function putI64(mem, ptr, v) { new DataView(mem.buffer).setBigInt64(ptr, BigInt(v), true); }
function getI64(mem, ptr) { return Number(new DataView(mem.buffer).getBigInt64(ptr, true)); }

const imports = {
  "vera:client@1.0": {
    client_log(ptr, len) { log.push(str(mem, ptr, len)); },
    client_name_of(kind, id, out, cap, lenOut) {
      const s = kind === 0 ? (typeById.get(id) ?? currentType) : kind === 1 ? "120MM" : "Heavy";
      putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
    },
    client_rules_get(sec, secLen, key, keyLen, out, cap, lenOut) {
      const k = str(mem, key, keyLen);
      const secName = str(mem, sec, secLen);
      let s = "";
      if (k === "UIName") s = "Name:" + secName;
      else if (k === "Image") s = secName === "E1" ? "GI" : "XX";
      else if (k === "Cameo") {
        cameoQueries++;
        if (!cameoByType.has(secName)) return 1;
        s = cameoByType.get(secName) ?? "";
      } else return 1;
      putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
    },
    client_get(ref, prop, out) {
      const hp = (Number(ref) % 4) * 25 + 25;
      const table = {
        [P_TYPE]: typeByRef.get(Number(ref)) ?? 45, [P_HEALTH]: hp, [P_STRENGTH]: 100,
        [P_HEALTH_PERCENT]: hp, [P_ARMOR]: 2, [P_PRIMARY_WEAPON]: 11,
      };
      if (!(prop in table)) return 1;
      putI64(mem, out, table[prop]);
      return 0;
    },
    client_set(ref, prop, value) {
      const id = Number(ref);
      if (!nodes.has(id)) throw new Error(`client_set unknown node ${id} prop ${prop} val ${value}; known=${[...nodes.keys()]}`);
      nodes.get(id).props.set(prop, value);
      return 0;
    },
    client_set_bytes(ref, prop, ptr, len) {
      const id = Number(ref);
      if (!nodes.has(id)) throw new Error(`client_set_bytes unknown node ${id} prop ${prop}`);
      nodes.get(id).props.set(prop, str(mem, ptr, len));
      return 0;
    },
    client_find(query, len, out, cap, res) {
      const after = Number(new DataView(mem.buffer).getBigInt64(query + 48, true));
      const slice = selectionRefs.slice(after, after + cap);
      for (let i = 0; i < slice.length; i++) putI64(mem, out + i * 8, slice[i]);
      putI32(mem, res, slice.length);
      const next = after + slice.length;
      putI64(mem, res + 8, next < selectionRefs.length ? next : 0);
      return 0;
    },
    client_node_create(kind, parent, props, len, out) {
      const id = nextNode++;
      nodes.set(id, { kind, props: new Map() });
      putI64(mem, out, id);
      return 0;
    },
  },
};

let mem;
const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports);
mem = inst.exports.memory;
inst.exports.client_init();
inst.exports.client_on_start(0, 0);

function render(refs) {
  selectionRefs = refs;
  inst.exports.client_on_render(0.016, 0);
  const visible = [...nodes.entries()]
    .filter(([, n]) => Number(n.props.get(P_VISIBLE)) === 1)
    .map(([id, n]) => `${id}:k${n.kind}`);
  const isVis = (n) => Number(n.props.get(P_VISIBLE)) === 1;
  const fills = [...nodes.entries()]
    .filter(([, n]) => n.kind === 7 && isVis(n) && n.props.has(P_FILL))
    .map(([id, n]) => `${id}=${Number(n.props.get(P_FILL))}`);
  const qty = [...nodes.entries()]
    .filter(([, n]) => n.kind === 0 && isVis(n) && /^x\d+$/.test(n.props.get(P_LABEL) ?? ""))
    .map(([id, n]) => `${id}:${n.props.get(P_LABEL)}`);
  console.log(`selection=${refs.length} visibleNodes=${visible.length} visible=[${visible.join(", ")}]`);
  const arts = [...nodes.values()]
    .flatMap((n) => (n.props.get(P_ART) && n.props.get(P_ART).endsWith(".SHP") ? [n.props.get(P_ART)] : []));
  const bgs = [...nodes.values()]
    .flatMap((n) => (n.props.get(P_ART) && n.props.get(P_ART).endsWith(".png") ? [n.props.get(P_ART)] : []));
  console.log(`  bg arts=[${[...new Set(bgs)].join(", ")}] visible bars=[${fills.join(", ")}] qty=[${qty.join(", ")}]`);
  const slotArts = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && n.props.get(P_ART)?.endsWith(".SHP"))
    .map(([id, n]) => `${id}:${n.props.get(P_ART)}`);
  console.log(`  cameo arts=[${[...new Set(arts)].join(", ")}] slots=[${slotArts.join(", ")}] cameoQueries=${cameoQueries} logs=[${log.join(" | ")}]`);
  log.length = 0;
  cameoQueries = 0;
}

render([]);
render([1]);
render([1, 2, 3, 4]);
render([]);
render([5]);
for (const t of ["GAPILE", "GAOREP", "YACNST", "GACNST", "NAPOWR", "GAWEAP",
                 "GAPILL", "NATBNK", "GARADR", "NAPSYB", "E1", "MTNK", "APOC"]) {
  currentType = t;
  typeById.set(45, t);
  console.log(`-- type=${t}`);
  render([1]);
}

function makeRefs(typeIds) {
  typeByRef.clear();
  return typeIds.map((tyId, i) => {
    const ref = 1000 + i;
    typeByRef.set(ref, tyId);
    return ref;
  });
}

console.log("== aggregation threshold ==");
render(makeRefs(Array(24).fill(45)));                    // 24: full grid + bars
render(makeRefs(Array(25).fill(45)));                    // 25: one cameo x25, no bars
render(makeRefs([...Array(20).fill(45), ...Array(15).fill(46), ...Array(5).fill(47)]));
render(makeRefs([1, 2, 3, 4]));                          // back to normal multi
render([]);                                              // hidden again

console.log("== infantry after power/tank ==");
render(makeRefs([...Array(12).fill(45), ...Array(12).fill(49)])); // 12 GAPOWR + 12 MTNK
render(makeRefs(Array(20).fill(48)));                   // 20 GI
render(makeRefs(Array(20).fill(46)));                   // 20 E1
