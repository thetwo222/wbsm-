// Minimal host simulation for ui.wasm: checks visibility, cameo: naming and
// the direct-render contract (no per-unit cameo table or INI lookups).
import fs from "node:fs";

const bytes = fs.readFileSync(new URL("./ui.wasm", import.meta.url));
const P_HEALTH = 3, P_STRENGTH = 4, P_HEALTH_PERCENT = 5, P_TYPE = 0, P_OWNER = 1, P_CATEGORY = 2;
const P_RANK = 14, P_EXPERIENCE = 15, P_TRANSPORT = 18, P_PASSENGER_COUNT = 19;
const P_TRANSPORT_SPACE_LEFT = 20;
const P_SELECTED = 31, P_RELATION = 32, P_ARMOR = 29, P_PRIMARY_WEAPON = 50;
const P_POWER_OUTPUT = 83, P_POWER_DRAIN = 84;
const P_MISSION = 12, P_MOVING = 26;
const P_VISIBLE = 156, P_CLICKABLE = 158, P_FILL = 163, P_TINT = 166;
const P_ART = 152, P_LABEL = 151, P_BACKDROP = 229, P_HOLD = 154;
const ACTION_SELECT = 5;
const HP_GREEN = 0x3CE63C, HP_YELLOW = 0xFFE038, HP_RED = 0xF02828;
const HP_TINTS = new Set([HP_GREEN, HP_YELLOW, HP_RED]);
const XP_TINT = 0xC8A0FF;
const healthTintFor = (pct) => pct <= 25 ? HP_RED : pct <= 50 ? HP_YELLOW : HP_GREEN;
const PIP_EMPTY_TINT = 0x3A4650;
const PIP_GREEN = 0x4CE04C, PIP_YELLOW = 0xFFE04A, PIP_WHITE = 0xF2F4EE;
const PIP_RED = 0xF04A4A, PIP_BLUE = 0x5AA8FF;
const PIP_TINTS = new Set([PIP_GREEN, PIP_YELLOW, PIP_WHITE, PIP_RED, PIP_BLUE, PIP_EMPTY_TINT]);
const PIP_BY_TYPE = new Map([["E1", "white"], ["GAPILL", "yellow"], ["DOG", "red"], ["SHK", "blue"]]);
const COL_LABEL = "\x0174828F", COL_PANEL_LABEL = "\x01FFFFFF";
const COL_STATS_LABEL = "\x016FB8FF";
const COL_VALUE = "\x01F2F4EE", COL_ARMOR = "\x0186D8FF";
function plain(s) { return (s ?? "").replace(/\x01[0-9A-Fa-f]{6}/g, ""); }
const P_X = 6, P_Y = 7, P_WIDTH = 153, P_HEIGHT = 93;
const PANEL_X = 10, PANEL_Y = 40, PANEL_W = 260, PANEL_H = 124;

const HOUSE_REF = 9000;
let powerDrain = 150, powerOutput = 200;
let selectionRefs = [];
let worldRefs = []; // all objects visible to this player (Relation=0, Category=1)
const missionByRef = new Map();
const movingByRef = new Map();
const relationByRef = new Map();
const categoryByRef = new Map();
const HARVESTER_TYPES = new Set(["HARV", "CMIN"]);
const RULES_BY_TYPE = new Map([
  ["GACNST", { ConstructionYard: "yes" }],
  ["NACNST", { ConstructionYard: "yes" }],
  ["YACNST", { ConstructionYard: "yes" }],
  ["AMCV", { DeploysInto: "GACNST" }],
  ["SMCV", { DeploysInto: "NACNST" }],
  ["PCV", { DeploysInto: "YACNST" }],
  ["SMIN", { DeploysInto: "YAREFN" }],
  ["YAREFN", {}],
  ["GAPILE", { Factory: "InfantryType" }],
  ["NAHAND", { Factory: "InfantryType" }],
  ["GAWEAP", { WeaponsFactory: "yes", Naval: "no" }],
  ["GAYARD", { WeaponsFactory: "yes", Naval: "yes" }],
  ["GAAIRC", { Factory: "AircraftType" }],
  ["CAOILD", { ProduceCashAmount: "20", CaptureEvaEvent: " EVA_OilRefineryCaptured" }],
  ["CAHOSP", { InfantryGainSelfHeal: "1", CaptureEvaEvent: " EVA_HospitalCaptured" }],
  ["CAMACH", { UnitsGainSelfHeal: "1", CaptureEvaEvent: " EVA_MachineShopCaptured" }],
  ["CAAIRP", { SuperWeapon: "ParaDropSpecial", CaptureEvaEvent: " EVA_AirfieldCaptured" }],
]);
let currentType = "GAPOWR";
const typeById = new Map([[45, "GAPOWR"], [46, "E1"], [47, "GAPILL"],
                          [48, "GI"], [49, "MTNK"], [50, "GIICON"]]);
const typeByRef = new Map();
const rankByRef = new Map();
const expByRef = new Map();
const cargoByTransport = new Map(); // transport ref -> [passenger refs]
let nextNode = 1;
const nodes = new Map(); // node -> { kind, props: Map<prop, value> }
const log = [];
const actions = [];
let expectPips = null;
const ARMOR_NAMES = ["none", "flak", "plate", "light", "medium", "heavy",
                     "wood", "steel", "concrete", "special_1", "special_2"];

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

const imports = {
  "vera:client@1.0": {
    client_log(ptr, len) { log.push(str(mem, ptr, len)); },
    client_name_of(kind, id, out, cap, lenOut) {
      const s = kind === 0 ? (typeById.get(id) ?? currentType)
              : kind === 1 ? "120MM"
              : kind === 8 ? (ARMOR_NAMES[id] ?? "")
              : "Heavy";
      putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
    },
    client_rules_get(sec, secLen, key, keyLen, out, cap, lenOut) {
      const k = str(mem, key, keyLen);
      const secName = str(mem, sec, secLen);
      // The module asks for UIName (text title) and Pip (cargo pip colour);
      // cameo resolution happens entirely inside the engine.
      if (k === "UIName") {
        const s = "Name:" + secName;
        putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
      }
      if (k === "Pip") {
        const s = PIP_BY_TYPE.get(secName) ?? "green";
        putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
      }
      if (k === "Harvester") {
        const s = HARVESTER_TYPES.has(secName) ? "yes" : "no";
        putStr(mem, out, s); putI32(mem, lenOut, s.length); return 0;
      }
      const v = RULES_BY_TYPE.get(secName)?.[k];
      if (v !== undefined) {
        putStr(mem, out, v); putI32(mem, lenOut, v.length); return 0;
      }
      putI32(mem, lenOut, 0);
      return 1;
    },
    client_get(ref, prop, out) {
      const hp = (Number(ref) % 4) * 25 + 25;
      const table = {
        [P_TYPE]: typeByRef.get(Number(ref)) ?? 45, [P_HEALTH]: hp, [P_STRENGTH]: 100,
        [P_HEALTH_PERCENT]: hp, [P_ARMOR]: 2, [P_PRIMARY_WEAPON]: 11,
        [P_RANK]: rankByRef.get(Number(ref)) ?? 0,
        [P_EXPERIENCE]: expByRef.get(Number(ref)) ?? 0,
        [P_PASSENGER_COUNT]: (cargoByTransport.get(Number(ref)) ?? []).length,
        [P_TRANSPORT_SPACE_LEFT]: cargoByTransport.has(Number(ref))
          ? 5 - (cargoByTransport.get(Number(ref)) ?? []).length : -1,
        [P_MISSION]: missionByRef.get(Number(ref)) ?? 5, // Guard
        [P_MOVING]: movingByRef.get(Number(ref)) ?? 0,
        [P_RELATION]: relationByRef.get(Number(ref)) ?? 0,
        [P_CATEGORY]: categoryByRef.get(Number(ref)) ?? 1,
        [P_OWNER]: HOUSE_REF,
        [P_POWER_DRAIN]: powerDrain,
        [P_POWER_OUTPUT]: powerOutput,
      };
      if (!(prop in table)) return 1;
      putI64(mem, out, table[prop]);
      return 0;
    },
    client_set(ref, prop, value) {
      const id = Number(ref);
      if (!nodes.has(id)) throw new Error(`client_set unknown node ${id} prop ${prop} val ${value}`);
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
      const view = new DataView(mem.buffer);
      const after = Number(view.getBigInt64(query + 48, true));
      const clauses = view.getInt32(query + 56, true);
      if (len !== 64 + clauses * 16)
        throw new Error(`Query ABI: ${len} bytes for ${clauses} clauses`);
      let cargo = null;
      let typeFilter = null;
      let categoryFilter = null;
      let isWorld = false;
      for (let c = 0; c < clauses; c++) {
        const off = query + 64 + c * 16;
        const prop = view.getInt32(off + 4, true);
        if (prop === P_TRANSPORT) {
          cargo = cargoByTransport.get(Number(view.getBigInt64(off + 8, true))) ?? [];
        } else if (prop === P_TYPE) {
          const raw = view.getBigInt64(off + 8, true);
          const refType = (raw >> 48n) & 0xFFFFn;
          const nameKind = (raw >> 32n) & 0xFFFFn;
          if (refType !== 1n || nameKind !== 0n)
            throw new Error(`Type clause must use a TechnoType reference, got 0x${raw.toString(16)}`);
          typeFilter = Number(raw & 0xFFFFFFFFn);
        } else if (prop === P_CATEGORY) {
          categoryFilter = Number(view.getBigInt64(off + 8, true));
        } else if (prop === P_RELATION) {
          if (view.getBigInt64(off + 8, true) !== 0n)
            throw new Error("relation query must filter RELATION_SELF");
          isWorld = true;
        }
      }
      const list = cargo ?? (isWorld
        ? worldRefs.filter((r) => (relationByRef.get(Number(r)) ?? 0) === 0
                            && (categoryFilter === null
                                || (categoryByRef.get(Number(r)) ?? 1) === categoryFilter))
        : typeFilter === null
          ? selectionRefs
          : selectionRefs.filter((r) => (typeByRef.get(Number(r)) ?? 45) === typeFilter));
      const slice = list.slice(after, after + cap);
      for (let i = 0; i < slice.length; i++) putI64(mem, out + i * 8, slice[i]);
      putI32(mem, res, slice.length);
      const next = after + slice.length;
      putI64(mem, res + 8, next < list.length ? next : 0);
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
      if (len !== 72) throw new Error(`bad ActionParams len ${len}`);
      const view = new DataView(mem.buffer);
      const extra = view.getInt32(params + 64, true);
      const extraLen = view.getInt32(params + 68, true);
      const handles = [];
      for (let off = 0; off + 8 <= extraLen; off += 8) {
        handles.push(Number(view.getBigInt64(extra + off, true)));
      }
      actions.push({ kind, target, value: Number(view.getBigInt64(params + 16, true)), handles, extraLen });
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
    .map(([id, n]) => {
      const t = Number(n.props.get(P_TINT));
      const tag = t === XP_TINT ? "P" : t === HP_GREEN ? "G" : t === HP_YELLOW ? "Y" : t === HP_RED ? "R" : "?";
      return `${id}=${Number(n.props.get(P_FILL))}${tag}`;
    });
  const xpBars = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && n.kind === 7 && Number(n.props.get(P_TINT)) === XP_TINT);
  const hpBars = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && n.kind === 7 && HP_TINTS.has(Number(n.props.get(P_TINT))));
  const pipTints = [...nodes.values()]
    .filter((n) => isVis(n) && n.kind === 7 && PIP_TINTS.has(Number(n.props.get(P_TINT))))
    .map((n) => Number(n.props.get(P_TINT)));
  if (expectPips) {
    const actual = {};
    for (const t of pipTints) actual[t] = (actual[t] ?? 0) + 1;
    for (const [t, want] of Object.entries(expectPips)) {
      if ((actual[t] ?? 0) !== want)
        throw new Error(`pip tint ${t}: got ${actual[t] ?? 0}, want ${want}`);
    }
    for (const [t, got] of Object.entries(actual)) {
      if (!(t in expectPips) || expectPips[t] !== got)
        throw new Error(`unexpected pip tint ${t}: ${got}`);
    }
  }
  const qty = [...nodes.entries()]
    .filter(([, n]) => n.kind === 0 && isVis(n) && /^x\d+$/.test(plain(n.props.get(P_LABEL))))
    .map(([id, n]) => `${id}:${plain(n.props.get(P_LABEL))}`);
  const arts = [...nodes.values()]
    .flatMap((n) => (n.props.get(P_ART)?.startsWith("cameo:") ? [n.props.get(P_ART)] : []));
  const bgs = [...nodes.values()]
    .flatMap((n) => (n.props.get(P_ART)?.endsWith(".png") ? [n.props.get(P_ART)] : []));
  const slotArts = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && n.props.get(P_ART)?.startsWith("cameo:"))
    .map(([id, n]) => `${id}:${n.props.get(P_ART)}`);
  const labels = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && n.kind === 0)
    .map(([, n]) => plain(n.props.get(P_LABEL)));
  console.log(`selection=${refs.length} visibleNodes=${visible.length}`);
  console.log(`  bg arts=[${[...new Set(bgs)].join(", ")}] visible bars=[${fills.join(", ")}] qty=[${qty.join(", ")}]`);
  console.log(`  cameo arts=[${[...new Set(arts)].join(", ")}] slots=[${slotArts.join(", ")}] logs=[${log.join(" | ")}]`);
  if (refs.length === 1) console.log(`  labels=[${labels.join(" | ")}]`);
  log.length = 0;
  // Geometry contract: single and multi share one 260x124 frame, every visible
  // node fits inside it, the backdrop is the same exact-size PNG, and every
  // cameo requests the size of its own node.
  for (const [id, n] of nodes.entries()) {
    if (!isVis(n)) continue;
    const hold = Number(n.props.get(P_HOLD) ?? 0);
    if (hold === 2 || hold === 0) continue; // top-right HUD and top-left stats window
    const x = Number(n.props.get(P_X)), y = Number(n.props.get(P_Y));
    const w = Number(n.props.get(P_WIDTH)), h = Number(n.props.get(P_HEIGHT));
    if (x < PANEL_X || y < PANEL_Y || x + w > PANEL_X + PANEL_W || y + h > PANEL_Y + PANEL_H)
      throw new Error(`node ${id} outside shared panel: ${x},${y} ${w}x${h}`);
    const art = n.props.get(P_ART) ?? "";
    if (art.endsWith(".png")) {
      if (art !== "panel_bg.png" || x !== PANEL_X || y !== PANEL_Y || w !== PANEL_W || h !== PANEL_H)
        throw new Error(`unexpected backdrop ${art} ${x},${y} ${w}x${h}`);
    }
    if (art.startsWith("cameo:") || art.startsWith("rank:")) {
      const m = /^(?:cameo|rank):[^@]+@(\d+)x(\d+)$/.exec(art);
      if (!m) throw new Error(`art without explicit size: ${art}`);
      if (Number(m[1]) !== w || Number(m[2]) !== h)
        throw new Error(`art size ${m[1]}x${m[2]} != node ${w}x${h}`);
    }
  }
  // Hold=6: smaller Y is lower on screen. Every XP bar must sit below its HP bar.
  for (const [id, n] of nodes.entries()) {
    if (!isVis(n) || n.kind !== 7 || Number(n.props.get(P_TINT)) !== XP_TINT) continue;
    const hp = [...nodes.entries()].find(([, h]) =>
      isVis(h) && h.kind === 7 && HP_TINTS.has(Number(h.props.get(P_TINT)))
      && Number(h.props.get(P_X)) === Number(n.props.get(P_X))
      && Number(h.props.get(P_WIDTH)) === Number(n.props.get(P_WIDTH)));
    if (hp && Number(n.props.get(P_Y)) >= Number(hp[1].props.get(P_Y)))
      throw new Error(`XP bar ${id} is not below HP bar ${hp[0]}`);
  }
  const badges = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && (n.props.get(P_ART) ?? "").startsWith("rank:"))
    .map(([, n]) => n.props.get(P_ART));
  if (badges.length) console.log(`  rank badges=[${badges.join(", ")}]`);
  const panelVisible = [...nodes.entries()]
    .filter(([, n]) => isVis(n) && Number(n.props.get(P_HOLD) ?? 6) === 6);
  if (refs.length === 0 && panelVisible.length !== 0) throw new Error("UI not hidden when no selection");
  const wantBars = refs.length === 0 || refs.length > 18 ? 0 : refs.length === 1 ? 1 : refs.length;
  if (xpBars.length !== wantBars)
    throw new Error(`lavender XP bars: got ${xpBars.length}, want ${wantBars}`);
  if (hpBars.length !== wantBars)
    throw new Error(`HP bars: got ${hpBars.length}, want ${wantBars}`);
  // Every HP bar and the single-unit HP number follow RA2's condition bands.
  for (const [id, n] of hpBars) {
    const fill = Number(n.props.get(P_FILL));
    const want = healthTintFor(fill);
    if (Number(n.props.get(P_TINT)) !== want)
      throw new Error(`HP bar ${id} at ${fill}% has tint ${Number(n.props.get(P_TINT)).toString(16)}, want ${want.toString(16)}`);
  }
  if (refs.length === 1) {
    if (!labels.some((l) => l.includes("装甲 钢板"))) throw new Error("armor name not shown");
    if (labels.some((l) => l.includes("装甲 2"))) throw new Error("numeric armor still shown");
    const raw = [...nodes.values()].filter((n) => isVis(n) && n.kind === 0).map((n) => n.props.get(P_LABEL) ?? "");
    if (!raw.some((s) => /^Name:[A-Za-z0-9_]+$/.test(s)))
      throw new Error("title CSF key must stay free of inline colour escapes");
    const hpPct = (refs[0] % 4) * 25 + 25;
    const hpCol = `\x01${healthTintFor(hpPct).toString(16).toUpperCase().padStart(6, "0")}`;
    if (!raw.some((s) => s.includes(`${COL_PANEL_LABEL}HP ${hpCol}`)))
      throw new Error(`HP label/value colours not separated (${hpPct}% want ${hpCol})`);
    if (!raw.some((s) => s.includes(`${COL_PANEL_LABEL}  \u88c5\u7532 ${COL_ARMOR}`)))
      throw new Error("armor name colour not separated");
    if (!raw.some((s) => s.includes(`${COL_PANEL_LABEL}  \u7ecf\u9a8c \x01C8A0FF`)))
      throw new Error("experience number does not match the lavender XP bar");
    const wantBadges = (rankByRef.get(refs[0]) ?? 0) >= 1 ? 1 : 0;
    if (badges.length !== wantBadges)
      throw new Error(`single rank badge: got ${badges.length}, want ${wantBadges}`);
  }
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
render(makeRefs(Array(18).fill(45)));                    // 18: full grid + bars
render(makeRefs(Array(19).fill(45)));                    // 19: aggregate cameo x19, no bars
render(makeRefs([...Array(20).fill(45), ...Array(15).fill(46), ...Array(5).fill(47)]));
render(makeRefs([1, 2, 3, 4]));                          // back to normal multi
render([]);                                              // hidden again

console.log("== infantry after power/tank ==");
render(makeRefs([...Array(12).fill(45), ...Array(12).fill(49)])); // 12 GAPOWR + 12 MTNK
render(makeRefs(Array(20).fill(48)));                   // 20 GI
render(makeRefs(Array(20).fill(46)));                   // 20 E1

console.log("== passenger cameos and rank insignia ==");
cargoByTransport.clear();
rankByRef.clear();
typeByRef.set(5000, 49); // a transport
const cargo = [6001, 6002, 6003, 6004, 6005];
cargo.forEach((ref, i) => typeByRef.set(ref, i < 3 ? 46 : 47)); // 3 E1 + 2 GAPILL
cargoByTransport.set(5000, cargo);
render([5000]);                                         // single transport: cargo strip
cargoByTransport.clear();
render([5000]);                                         // cargo strip hidden again
const ranked = makeRefs([45, 46, 47, 48]);
rankByRef.set(ranked[1], 1); // veteran
rankByRef.set(ranked[2], 2); // elite
render(ranked);                                         // 2 rank badges on 4 cameos
expByRef.set(ranked[1], 100);
expByRef.set(ranked[2], 200);
render(ranked);                                         // 2 rank badges + yellow bars 50/100
render(makeRefs(Array(19).fill(45)));                   // aggregate: no rank badges
rankByRef.clear();
expByRef.clear();
render([5000]);                                         // single veteran + elite badges
rankByRef.set(5000, 2);
expByRef.set(5000, 180);
render([5000]);

console.log("== multi-selection passenger pips ==");
cargoByTransport.clear();
const transports = makeRefs([49, 49, 45, 49]); // two loaded transports, one plain unit
typeByRef.set(6001, 46); // E1: Pip=white
typeByRef.set(6002, 47); // GAPILL: Pip=yellow
typeByRef.set(6003, 48); // GI: default green
typeByRef.set(6004, 49); // MTNK: non-infantry, green
cargoByTransport.set(transports[0], [6001, 6002, 6003]); // 3/5
cargoByTransport.set(transports[1], [6004]);             // 1/5
expectPips = { [PIP_WHITE]: 1, [PIP_YELLOW]: 1, [PIP_GREEN]: 2, [PIP_EMPTY_TINT]: 6 };
render(transports);                                      // per-type colours + empty seats
expectPips = {};
render(makeRefs([...Array(18).fill(49), ...Array(3).fill(45)])); // aggregate: no pips
cargoByTransport.clear();
render(transports);                                      // cargo unloaded: pips gone
expectPips = null;

console.log("== no test-spawn button / message hook ==");
const wasmText = bytes.toString("latin1");
if (wasmText.includes("client_send_message") || wasmText.includes("client_send_order"))
  throw new Error("unexpected message/order import");
if ([...nodes.values()].some((n) => n.kind === 1))
  throw new Error("unexpected button node");
if (!("client_on_events" in inst.exports))
  throw new Error("missing client_on_events export");
const delivery = bytes.indexOf(Buffer.from("vera.delivery"));
if (delivery < 0) throw new Error("missing vera.delivery custom section");
const dbody = bytes.subarray(delivery + "vera.delivery".length);
const dview = new DataView(dbody.buffer, dbody.byteOffset);
if (dbody[0] !== 1 || dview.getUint32(1, true) !== 4096 || dview.getUint32(5, true) !== 288)
  throw new Error("bad vera.delivery payload");
console.log("vera.delivery OK");

console.log("== click-to-select on multi cameos ==");
const clickable = [...nodes.entries()]
  .filter(([, n]) => Number(n.props.get(P_CLICKABLE)) === 1
                    && Number(n.props.get(P_HOLD) ?? 6) === 6);
if (clickable.length !== 18)
  throw new Error(`expected 18 clickable cameo slots, got ${clickable.length}`);
const slotNodes = clickable.map(([id]) => id);
function sendClick(node) {
  const ptr = 4096;
  const rec = new DataView(mem.buffer, ptr, 32);
  rec.setInt32(0, 0, true);       // CLICK
  rec.setInt32(4, 0, true);       // source
  rec.setBigInt64(8, BigInt(node), true);
  rec.setInt32(16, -1, true);     // id
  rec.setInt32(20, -1, true);     // value
  rec.setInt32(24, 0, true);
  rec.setInt32(28, 0, true);
  inst.exports.client_on_events(ptr, 1);
}

// Multi (few): clicking the 3rd cameo selects exactly that unit.
const few = makeRefs([45, 46, 47, 48]);
render(few);
actions.length = 0;
sendClick(slotNodes[2]);
if (actions.length !== 1 || actions[0].kind !== ACTION_SELECT || actions[0].value !== 0
    || actions[0].handles.length !== 1 || actions[0].handles[0] !== few[2])
  throw new Error(`multi click select wrong: ${JSON.stringify(actions)}`);
actions.length = 0;
sendClick(slotNodes[10]); // hidden slot
if (actions.length !== 0) throw new Error("hidden slot click produced a selection");

// Aggregate (>18): clicking a cameo selects all selected units of that type.
const many = makeRefs([...Array(10).fill(45), ...Array(15).fill(46)]);
render(many);
actions.length = 0;
sendClick(slotNodes[0]);
const want = many.filter((r) => typeByRef.get(Number(r)) === 45);
if (actions.length !== 1 || actions[0].kind !== ACTION_SELECT
    || actions[0].handles.length !== want.length
    || actions[0].handles.some((h, i) => h !== want[i]))
  throw new Error(`aggregate click select wrong: ${JSON.stringify(actions)}`);

// Single mode: hidden cameos do not react.
render([5000]);
actions.length = 0;
sendClick(slotNodes[0]);
if (actions.length !== 0) throw new Error("single mode click produced a selection");
console.log("click-to-select OK");

console.log("== top HUD: pick icon + power bolt ==");
typeById.set(51, "HARV");
typeById.set(52, "CMIN");
worldRefs = [7001, 7002, 7003, 7004, 7005, 7006, 7007];
for (const r of worldRefs) {
  typeByRef.set(r, r === 7006 ? 52 : r === 7007 ? 49 : 51);
  missionByRef.set(r, 5);
  movingByRef.set(r, 0);
}
missionByRef.set(7002, 10); // Harvest
missionByRef.set(7003, 13); // Stop (idle)
missionByRef.set(7004, 12); // Return
missionByRef.set(7005, 255); // None (idle)
missionByRef.set(7006, 5); // Guard, but moving
movingByRef.set(7006, 1);
powerDrain = 150; powerOutput = 200;
inst.exports.client_on_render(0.3, 0);
const topNodes = [...nodes.entries()].filter(([, n]) => Number(n.props.get(P_HOLD)) === 2);
const pickEntry = topNodes.find(([, n]) => n.props.get(P_ART) === "pick_icon.png");
const boltEntry = topNodes.find(([, n]) => n.props.get(P_ART) === "bolt_icon.png");
const idleEntry = topNodes.find(([, n]) => n.props.has(P_LABEL)
  && Number(n.props.get(P_X)) >= 168);
const powerEntry = topNodes.find(([, n]) => n.props.has(P_LABEL)
  && Number(n.props.get(P_X)) < 64);
if (!pickEntry || !boltEntry || !idleEntry || !powerEntry)
  throw new Error("missing top HUD icon/label nodes");
const idleNode = idleEntry[0];
if (plain(idleEntry[1].props.get(P_LABEL)) !== "3/6")
  throw new Error(`idle counter label: got ${plain(idleEntry[1].props.get(P_LABEL))}, want 3/6`);
if (String(idleEntry[1].props.get(P_LABEL)) !== "\x01FF6B6B3\x01F2F4EE/6")
  throw new Error("idle counter should show red idle count and white total");
if (Number(idleEntry[1].props.get(P_BACKDROP)) !== 1)
  throw new Error("idle counter has no backdrop");
if (Number(idleEntry[1].props.get(P_X)) < 168)
  throw new Error("idle counter overlaps the sidebar credits area");
if (plain(powerEntry[1].props.get(P_LABEL)) !== "150/200")
  throw new Error(`power label: got ${plain(powerEntry[1].props.get(P_LABEL))}, want 150/200`);
if (String(powerEntry[1].props.get(P_LABEL)) !== "\x013CE63C150\x01F2F4EE/200")
  throw new Error("power drain should be green (75% load) and total white");
if (Number(powerEntry[1].props.get(P_X)) > 56)
  throw new Error("power readout is not inside the sidebar to the right of Credits");
// Near-full load turns the drain yellow; total stays white.
powerDrain = 180; powerOutput = 200;
inst.exports.client_on_render(0.3, 0);
if (String(nodes.get(powerEntry[0]).props.get(P_LABEL)) !== "\x01FFE038180\x01F2F4EE/200")
  throw new Error("near-full power drain did not turn yellow");
powerDrain = 150; powerOutput = 200;
for (const clickNode of [idleNode, pickEntry[0]]) {
  actions.length = 0;
  sendClick(clickNode);
  if (actions.length !== 1 || actions[0].kind !== ACTION_SELECT
      || actions[0].handles.join(",") !== "7001,7003,7005")
    throw new Error(`idle click select wrong on node ${clickNode}: ${JSON.stringify(actions)}`);
}
// All mining: zero idle, clicking does nothing; low power turns the drain red.
for (const r of worldRefs) missionByRef.set(r, 10);
movingByRef.set(7006, 0);
powerDrain = 250; powerOutput = 200;
inst.exports.client_on_render(0.3, 0);
if (String(nodes.get(idleNode).props.get(P_LABEL)) !== "\x013CE63C0\x01F2F4EE/6")
  throw new Error("zero idle did not turn green with white total");
if (String(nodes.get(powerEntry[0]).props.get(P_LABEL)) !== "\x01FF6B6B250\x01F2F4EE/200")
  throw new Error("low-power readout did not turn red with white total");
actions.length = 0;
sendClick(idleNode);
if (actions.length !== 0) throw new Error("click with zero idle produced a selection");
console.log("top HUD (pick + power) OK");

console.log("== top-left stats window ==");
for (const [id, name] of [
  [60, "GACNST"], [61, "GAPILE"], [62, "NAHAND"], [63, "GAWEAP"],
  [64, "GAYARD"], [65, "GAAIRC"], [66, "CAOILD"], [67, "CAHOSP"],
  [68, "CAMACH"], [69, "CAAIRP"], [55, "AMCV"],
]) typeById.set(id, name);
const buildingSpec = [
  [8001, 60], [8002, 61], [8003, 61], [8004, 62],
  [8005, 63], [8006, 63], [8007, 64], [8008, 65],
  [8009, 66], [8010, 66], [8011, 67], [8012, 69],
];
// Two tanks, one infantry, one harvester and one MCV: 总兵力 must include
// infantry + tanks and exclude the harvester and MCV.
const unitSpec = [[8101, 49], [8102, 49], [8103, 51], [8104, 46], [8105, 55]];
const INFANTRY_TYPES = new Set([46, 47, 48, 50]);
worldRefs = [...buildingSpec.map(([r]) => r), ...unitSpec.map(([r]) => r)];
for (const [r, ty] of buildingSpec) {
  typeByRef.set(r, ty);
  categoryByRef.set(r, 3);
  missionByRef.set(r, 5);
  movingByRef.set(r, 0);
}
for (const [r, ty] of unitSpec) {
  typeByRef.set(r, ty);
  categoryByRef.set(r, INFANTRY_TYPES.has(ty) ? 0 : 1);
  missionByRef.set(r, 5);
  movingByRef.set(r, 0);
}
const topLeftNodes = [...nodes.entries()].filter(([, n]) => Number(n.props.get(P_HOLD)) === 0);
const toggleEntry = topLeftNodes.find(([, n]) => n.props.get(P_ART) === "arrow_down.png");
if (!toggleEntry) throw new Error("missing top-left down-triangle icon button");
const toggleNode = toggleEntry[0];
const statsBgEntry = topLeftNodes.find(([, n]) => n.props.get(P_ART) === "stats_bg.png");
if (!statsBgEntry || Number(statsBgEntry[1].props.get(P_VISIBLE)) !== 0)
  throw new Error("stats window must start hidden");
const rowNodes = topLeftNodes
  .filter(([, n]) => n.kind === 0 && Number(n.props.get(P_X)) === 16
                  && Number(n.props.get(P_WIDTH)) === 204)
  .sort((a, b) => Number(a[1].props.get(P_Y)) - Number(b[1].props.get(P_Y)));
if (rowNodes.length !== 10) throw new Error(`expected 10 stats rows, got ${rowNodes.length}`);
if (rowNodes.some(([, n]) => Number(n.props.get(P_VISIBLE)) !== 0))
  throw new Error("stats rows must start hidden");
actions.length = 0;
sendClick(toggleNode);
if (nodes.get(toggleNode).props.get(P_ART) !== "arrow_up.png")
  throw new Error("toggle did not switch to up triangle");
if (Number(statsBgEntry[1].props.get(P_VISIBLE)) !== 1
    || rowNodes.some(([, n]) => Number(n.props.get(P_VISIBLE)) !== 1))
  throw new Error("stats window did not open");
inst.exports.client_on_render(0.3, 0);
// Confirm the added unit really is a harvester (so excluding it is meaningful).
if (plain(nodes.get(idleNode).props.get(P_LABEL)) !== "1/1")
  throw new Error(`harvester not detected in stats fixture: ${plain(nodes.get(idleNode).props.get(P_LABEL))}`);
const wantLabels = [
  "总基地   1", "总兵营   3", "总重工   2", "总船厂   1", "总空指部 1",
  "油田占领 2", "占据医院 ✓", "科技维修厂 ×", "科技机场 ✓", "总兵力   3",
];
rowNodes.forEach(([id, n], i) => {
  const got = plain(n.props.get(P_LABEL));
  if (got !== wantLabels[i]) throw new Error(`stats row ${i}: got "${got}", want "${wantLabels[i]}"`);
  const raw = String(n.props.get(P_LABEL));
  if (!raw.startsWith(COL_STATS_LABEL))
    throw new Error(`stats row ${i} label is not blue`);
  if (i === 6 || i === 8) {
    if (!raw.includes("\x012E9E58✓")) throw new Error(`stats row ${i} is not deep-green ✓`);
  }
  if (i === 7) {
    if (!raw.includes("\x01C93E3E×")) throw new Error(`stats row ${i} is not deep-red ×`);
  }
});
const boxNodes = topLeftNodes.filter(([, n]) =>
  n.props.get(P_ART) === "row_box_3.png" || n.props.get(P_ART) === "row_box_4.png");
if (boxNodes.length !== 5
    || boxNodes.filter(([, n]) => n.props.get(P_ART) === "row_box_3.png").length !== 4
    || boxNodes.filter(([, n]) => n.props.get(P_ART) === "row_box_4.png").length !== 1)
  throw new Error(`expected 4x row_box_3.png + 1x row_box_4.png, got ${boxNodes.length}`);
if (boxNodes.some(([, n]) => Number(n.props.get(P_VISIBLE)) !== 1
                  || Number(n.props.get(P_WIDTH)) >= 204))
  throw new Error("clickable row outlines did not wrap only the label text");
const clickableRows = rowNodes.filter(([, n]) => Number(n.props.get(P_CLICKABLE)) === 1);
if (clickableRows.length !== 5)
  throw new Error(`expected 5 clickable stat rows, got ${clickableRows.length}`);
if (clickableRows[4][0] !== rowNodes[9][0])
  throw new Error("总兵力 row is not clickable");
const wantSelect = [
  "8002,8003,8004", // 总兵营
  "8005,8006",      // 总重工
  "8007",           // 总船厂
  "8008",           // 总空指部
  "8101,8102,8104", // 总兵力: infantry + tanks, harvester/MCV/buildings excluded
];
clickableRows.forEach(([id], i) => {
  actions.length = 0;
  sendClick(id);
  const got = actions.length === 1
    ? actions[0].handles.map(Number).sort((a, b) => a - b).join(",") : "";
  const want = wantSelect[i].split(",").map(Number).sort((a, b) => a - b).join(",");
  if (actions.length !== 1 || actions[0].kind !== ACTION_SELECT || got !== want)
    throw new Error(`stats row ${i + 1} select wrong: got ${got}, want ${want}`);
});
actions.length = 0;
sendClick(rowNodes[0][0]); // 总基地 is not clickable
if (actions.length !== 0) throw new Error("non-clickable stat row selected units");
sendClick(toggleNode);
if (nodes.get(toggleNode).props.get(P_ART) !== "arrow_down.png"
    || Number(statsBgEntry[1].props.get(P_VISIBLE)) !== 0
    || rowNodes.some(([, n]) => Number(n.props.get(P_VISIBLE)) !== 0)
    || boxNodes.some(([, n]) => Number(n.props.get(P_VISIBLE)) !== 0))
  throw new Error("stats window did not close");
console.log("top-left stats window OK");
console.log("panel-only ui.wasm OK");
