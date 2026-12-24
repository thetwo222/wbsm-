// VERA20K client module (ui.wasm): bottom-left selected-unit panel.
// AssemblyScript; compiles to Wasm in ~0.5 s with `python build.py`.
//
// Portraits are never resolved or baked here. Each node's `Art` is literally
// `cameo:<TechnoType>` (e.g. `cameo:E1`), which the engine renders with the
// exact same code as the sidebar build bar: rules Image= inheritance,
// artmd.ini Cameo=, VERA/PCX cameos, cameo.pal and the stock placeholder.
// Adding a new unit in rules/art requires no change to this module.
// All host calls go through `vera:client@1.0`; no start section, no Wasm GC.

// --------------------------------------------------------------------- ABI
@external("vera:client@1.0", "client_log")
declare function client_log(ptr: usize, len: i32): void;

@external("vera:client@1.0", "client_name_of")
declare function client_name_of(kind: i32, id: i32, out: usize, cap: i32, lenOut: usize): i32;

@external("vera:client@1.0", "client_rules_get")
declare function client_rules_get(
  sec: usize, secLen: i32, key: usize, keyLen: i32,
  out: usize, cap: i32, lenOut: usize
): i32;

@external("vera:client@1.0", "client_get")
declare function client_get(reference: i64, prop: i32, out: usize): i32;

@external("vera:client@1.0", "client_set")
declare function client_set(reference: i64, prop: i32, value: i64): i32;

@external("vera:client@1.0", "client_set_bytes")
declare function client_set_bytes(reference: i64, prop: i32, ptr: usize, len: i32): i32;

@external("vera:client@1.0", "client_find")
declare function client_find(query: usize, len: i32, out: usize, cap: i32, res: usize): i32;

@external("vera:client@1.0", "client_node_create")
declare function client_node_create(kind: i32, parent: i64, props: usize, len: i32, out: usize): i32;

@external("vera:client@1.0", "client_action")
declare function client_action(kind: i32, target: i64, params: usize, len: i32): i32;

// ------------------------------------------------------------------- Consts
const HOLD_TOP_RIGHT: i64 = 2;
const HOLD_BOTTOM_LEFT: i64 = 6;

const KIND_TEXT: i32 = 0;
const KIND_IMAGE: i32 = 6;
const KIND_BAR: i32 = 7;

// Property IDs (appendix 7 of the VERA20K Wasm API).
const P_TYPE: i32 = 0;
const P_CATEGORY: i32 = 2;
const P_HEALTH: i32 = 3;
const P_STRENGTH: i32 = 4;
const P_HEALTH_PERCENT: i32 = 5;
const P_X: i32 = 6;
const P_Y: i32 = 7;
const P_MISSION: i32 = 12;
const P_RANK: i32 = 14;
const P_EXPERIENCE: i32 = 15;
const P_AMMO: i32 = 16;
const P_TRANSPORT: i32 = 18;
const P_STORAGE: i32 = 17;
const P_PASSENGER_COUNT: i32 = 19;
const P_MOVING: i32 = 26;
const P_TRANSPORT_SPACE_LEFT: i32 = 20;
const P_ARMOR: i32 = 29;
const P_PRIMARY_WEAPON: i32 = 50;
const P_SELECTED: i32 = 31;
const P_RELATION: i32 = 32;
const P_POWER_OUTPUT: i32 = 83;
const P_POWER_DRAIN: i32 = 84;
const P_DAMAGE: i32 = 102;
const P_RANGE: i32 = 106;
const P_COST: i32 = 116;
const P_SPEED: i32 = 117;
const P_INITIAL_AMMO: i32 = 129;
const P_LABEL: i32 = 151;
const P_ART: i32 = 152;
const P_WIDTH: i32 = 153;
const P_HEIGHT: i32 = 93;
const P_HOLD: i32 = 154;
const P_VISIBLE: i32 = 156;
const P_CLICKABLE: i32 = 158;
const P_FILL: i32 = 163;
const P_TINT: i32 = 166;
const P_BACKDROP: i32 = 229;
/// Frameless bar fills (`Tint` on a Bar node): RTS green for health, gold for XP.
const HP_TINT: i64 = 0x3CE63C;
const XP_TINT: i64 = 0xFFD038;
/// Inline label colours (`\x01RRGGBB` in a Text node's Label), following the
/// RTS convention: muted labels, bright numbers, cyan armour type, gold ranks.
/// CSF keys such as `Name:E2` are never coloured: the engine resolves the
/// whole Label through the string table.
const COL_LABEL: i64 = 0xA6B2BD;
const COL_VALUE: i64 = 0xF2F4EE;
const COL_ARMOR: i64 = 0x86D8FF;
const COL_RANK: i64 = 0xFFD038;

// Click-to-select on the multi-unit cameos (the local SELECT client action).
const EV_CLICK: i32 = 0;
const ACTION_SELECT: i32 = 5;
const MAX_SELECT_HANDLES: i32 = 1024;

const KIND_TYPE: i64 = 1 << 48;
const NAME_KIND_TECHNO_TYPE: i32 = 0;
const NAME_KIND_WEAPON: i32 = 1;
const NAME_KIND_ARMOR: i32 = 8;

// Shared panel geometry (Hold=6 is BottomLeft: Y from the battlefield bottom).
// Single and multi selection use the exact same frame, position and background
// so switching between them never changes the panel's size.
const PANEL_X: i64 = 10;
const PANEL_Y: i64 = 40;
const PANEL_WIDTH: i64 = 260;
const PANEL_HEIGHT: i64 = 124;

// Multi-selection grid: 6 columns x 3 rows inside the shared 260x124 frame.
// One cameo + one HP bar per unit, or one cameo + "xN" per type when full.
const GRID_X: i64 = PANEL_X + 7;
const GRID_Y: i64 = PANEL_Y + 2;
const MULTI_COLS: i32 = 6;
const MULTI_ROWS: i32 = 3;
const SLOT_COUNT: i32 = MULTI_COLS * MULTI_ROWS;
const SLOT_W: i64 = 41;
const SLOT_H: i64 = 32;
// Near the sidebar cameo's own 60x48 (5:4) proportion so aspect-preserving
// scaling wastes almost no space and never squashes the portrait.
const SLOT_ART_W: i64 = 36;
const SLOT_ART_H: i64 = 21;
const SLOT_ART_Y_OFF: i64 = 11;
const SLOT_BAR_W: i64 = 36;
const SLOT_BAR_H: i64 = 3;
// Hold=6: larger Y is higher on screen, so the XP bar sits below the HP bar.
const SLOT_BAR_Y_OFF: i64 = 8;
const SLOT_XP_H: i64 = 2;
const SLOT_XP_Y_OFF: i64 = 6;
// Transport passenger pips: a row of small squares below each slot's bars,
// coloured by each passenger's `Pip=` (RA2: green/yellow/white/red/blue),
// dim for empty seats. Bars with their own `Tint` draw as frameless fills,
// so this needs no engine change.
const SLOT_PIP_COUNT: i32 = 7;
const SLOT_PIP_W: i64 = 4;
const SLOT_PIP_H: i64 = 4;
const SLOT_PIP_GAP: i64 = 1;
const SLOT_PIP_Y_OFF: i64 = 1;
const PIP_EMPTY_TINT: i64 = 0x3A4650;
const PIP_GREEN: i64 = 0x4CE04C;
const PIP_YELLOW: i64 = 0xFFE04A;
const PIP_WHITE: i64 = 0xF2F4EE;
const PIP_RED: i64 = 0xF04A4A;
const PIP_BLUE: i64 = 0x5AA8FF;
const SLOT_NODES: i32 = 5 + SLOT_PIP_COUNT; // cameo, HP, qty, rank, XP, pips
const SLOT_CACHE_STRIDE: i32 = 20 + SLOT_PIP_COUNT * 4; // 5 u32 + 7 tints
const RANK_BADGE_W: i64 = 12;
const RANK_BADGE_H: i64 = 10;
const SINGLE_ART_W: i64 = 64;
const SINGLE_ART_H: i64 = 52;
// Single-unit passenger strip: up to 6 distinct cargo types, each a cameo
// plus an "xN" count, in the bottom 20 px of the shared 260x124 frame.
const PASS_SLOTS: i32 = 6;
const PASS_ART_W: i64 = 24;
const PASS_ART_H: i64 = 18;
const PASS_QTY_W: i64 = 14;
// Beyond this many units the grid cannot show one cameo + HP bar per unit;
// switch to per-type "cameo xN" aggregation.
const AGGREGATE_THRESHOLD: i32 = SLOT_COUNT;

// Top-right idle-harvester counter. `Relation == 0` is RELATION_SELF,
// `Category == 1` is a Unit; a miner's `Harvester=` comes from rules, and
// Stop/Guard (plus Sleep/None) with no movement is an idle harvester.
const HARV_CACHE_SIZE: i32 = 128;
const MISSION_NONE: i64 = 255;
const MISSION_SLEEP: i64 = 0;
const MISSION_GUARD: i64 = 5;
const MISSION_STOP: i64 = 13;
const IDLE_REFRESH_SECONDS: f32 = 0.25;

// ------------------------------------------------------------------ Buffers
// Allocated once in client_init so the module has no Wasm start section.
let bufText: usize = 0;     // 512 bytes: text / art-name builder
let bufTmp: usize = 0;      // 256 bytes: [0..64) type ID, [64..160) UIName
let bufQuery: usize = 0;    // 96 bytes: Query + up to 2 Clauses
let bufOut: usize = 0;      // 528 bytes: 64 find results + FindResult
let bufProps: usize = 0;    // 80 bytes: 5 PropValues
let bufScratch: usize = 0;  // 64 bytes: scalar out / len_out / rules key
let bufDigits: usize = 0;   // 24 bytes: decimal conversion scratch
let bufAction: usize = 0;   // 72 bytes: ActionParams
let bufHandles: usize = 0;  // MAX_SELECT_HANDLES * 8 bytes: handles for SELECT
let bufUnits: usize = 0;    // SLOT_COUNT * 8 bytes: selected unit refs
let slotRefs: usize = 0;    // SLOT_COUNT * 8 bytes: unit ref in each multi slot
let slotsBase: usize = 0;   // SLOT_COUNT * SLOT_NODES * 8 bytes: slot node handles
let slotsCache: usize = 0;  // SLOT_COUNT * SLOT_CACHE_STRIDE bytes: art / fill / qty / badge hashes
let singleNodes: usize = 0; // SINGLE_NODES * 8 bytes
let passNodes: usize = 0;   // PASS_SLOTS * 2 * 8 bytes: cameo + qty text
let passCache: usize = 0;   // PASS_SLOTS * 2 * 4 bytes: art / qty hashes
let passTypes: usize = 0;   // PASS_SLOTS * 4 bytes: distinct passenger TechnoType IDs
let passCounts: usize = 0;  // PASS_SLOTS * 4 bytes: counts per distinct passenger type
let aggTypes: usize = 0;    // SLOT_COUNT * 4 bytes: distinct TechnoType IDs in aggregate mode
let aggCounts: usize = 0;   // SLOT_COUNT * 4 bytes: unit counts per distinct type
let harvKeys: usize = 0;    // HARV_CACHE_SIZE * 4 bytes: TechnoType IDs
let harvVals: usize = 0;    // HARV_CACHE_SIZE bytes: 0 empty, 1 no, 2 yes

let textLen: i32 = 0;

// Single-unit panel nodes.
let nodePanel: i64 = 0;
let nodeArt: i64 = 0;
let nodeTitle: i64 = 0;
let nodeCount: i64 = 0;
let nodeSubtitle: i64 = 0;
let nodeHpBar: i64 = 0;
let nodeXpBar: i64 = 0;
let nodeRankBadge: i64 = 0;
let nodeStatsHp: i64 = 0;
let nodeStatsCombat: i64 = 0;
let nodeStatsExtra: i64 = 0;
const SINGLE_NODES: i32 = 9 + PASS_SLOTS * 2 + 2; // + XP bar, rank badge

// Multi-unit panel backdrop and count label.
let nodeMultiPanel: i64 = 0;
let nodeMultiCount: i64 = 0;

// Top-right idle/total harvester button.
let nodeIdle: i64 = 0;
let cacheIdleLabel: u32 = 0;
let idleAccum: f32 = 0;
let idleCount: i32 = 0;
let totalHarvesters: i32 = 0;

// Caches (avoid rewriting unchanged node properties every frame).
let cacheMode: i32 = -1;      // 0 = single, 1 = multi, 2 = hidden
let cacheVisible: i32 = -1;   // single panel visibility
let cacheSingleArt: u32 = 0;
let cacheTitle: u32 = 0;
let cacheCount: u32 = 0;
let cacheSubtitle: u32 = 0;
let cacheFill: i32 = -1;
let cacheXpFill: i32 = -1;
let cacheSingleBadge: u32 = 0;
let cacheHp: u32 = 0;
let cacheCombat: u32 = 0;
let cacheExtra: u32 = 0;
let cacheMultiShown: i32 = 0;
let cacheMultiCount: u32 = 0;
let cacheAggregate: bool = false;
let cacheSelectionHash: u32 = 0;
let aggDistinct: i32 = 0;

function ensureBuffers(): void {
  if (bufText != 0) return;
  bufText = heap.alloc(512);
  bufTmp = heap.alloc(256);
  bufQuery = heap.alloc(96);
  bufOut = heap.alloc(528);
  bufProps = heap.alloc(80);
  bufScratch = heap.alloc(64);
  bufDigits = heap.alloc(24);
  bufAction = heap.alloc(72);
  bufHandles = heap.alloc(MAX_SELECT_HANDLES * 8);
  bufUnits = heap.alloc(SLOT_COUNT * 8);
  slotRefs = heap.alloc(SLOT_COUNT * 8);
  slotsBase = heap.alloc(SLOT_COUNT * SLOT_NODES * 8);
  slotsCache = heap.alloc(SLOT_COUNT * SLOT_CACHE_STRIDE);
  singleNodes = heap.alloc(SINGLE_NODES * 8);
  passNodes = heap.alloc(PASS_SLOTS * 2 * 8);
  passCache = heap.alloc(PASS_SLOTS * 2 * 4);
  passTypes = heap.alloc(PASS_SLOTS * 4);
  passCounts = heap.alloc(PASS_SLOTS * 4);
  aggTypes = heap.alloc(SLOT_COUNT * 4);
  aggCounts = heap.alloc(SLOT_COUNT * 4);
  harvKeys = heap.alloc(HARV_CACHE_SIZE * 4);
  harvVals = heap.alloc(HARV_CACHE_SIZE);
}

// ------------------------------------------------------------- Text builder
function emitByte(b: u8): void {
  if (textLen < 512) store<u8>(bufText + textLen, b);
  textLen++;
}

/// Private inline colour escape: 0x01 + six ASCII hex digits (RRGGBB).
function emitColor(rgb: i64): void {
  emitByte(1);
  for (let shift: i32 = 20; shift >= 0; shift -= 4) {
    let n = <i32>((rgb >> shift) & 0xF);
    emitByte(<u8>(n < 10 ? 48 + n : 55 + n));
  }
}

function emitStr(s: string): void {
  for (let i: i32 = 0; i < s.length; i++) {
    let cp: i32 = s.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < s.length) {
      let lo: i32 = s.charCodeAt(i + 1);
      if (lo >= 0xDC00 && lo <= 0xDFFF) {
        cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
        i++;
      }
    }
    if (cp < 0x80) {
      emitByte(cp as u8);
    } else if (cp < 0x800) {
      emitByte((0xC0 | (cp >> 6)) as u8);
      emitByte((0x80 | (cp & 0x3F)) as u8);
    } else if (cp < 0x10000) {
      emitByte((0xE0 | (cp >> 12)) as u8);
      emitByte((0x80 | ((cp >> 6) & 0x3F)) as u8);
      emitByte((0x80 | (cp & 0x3F)) as u8);
    } else {
      emitByte((0xF0 | (cp >> 18)) as u8);
      emitByte((0x80 | ((cp >> 12) & 0x3F)) as u8);
      emitByte((0x80 | ((cp >> 6) & 0x3F)) as u8);
      emitByte((0x80 | (cp & 0x3F)) as u8);
    }
  }
}

function emitNum(v: i64): void {
  if (v < 0) emitByte(45); // '-'
  let n: u64 = v < 0 ? (u64(0) - <u64>v) : <u64>v;
  let count: i32 = 0;
  while (true) {
    store<u8>(bufDigits + count, <u8>(48 + (n % 10)));
    count++;
    n /= 10;
    if (n == 0 || count == 20) break;
  }
  while (count > 0) {
    count--;
    emitByte(load<u8>(bufDigits + count));
  }
}

/// Case-insensitive comparison of an armor INI name with a lowercase ASCII
/// retail armor id.
function armorEquals(ptr: usize, len: i32, id: string): bool {
  if (len != id.length) return false;
  for (let i: i32 = 0; i < len; i++) {
    let b = load<u8>(ptr + i);
    if (b >= 65 && b <= 90) b += 32;
    if (b != <u8>id.charCodeAt(i)) return false;
  }
  return true;
}

/// Display the armor's authored INI name in Chinese for the 11 retail types;
/// Ares custom armor names are emitted verbatim (added armors need no rebuild).
function emitArmorName(ptr: usize, len: i32): void {
  if (armorEquals(ptr, len, "none")) emitStr("\u65e0");
  else if (armorEquals(ptr, len, "flak")) emitStr("\u9632\u7206");
  else if (armorEquals(ptr, len, "plate")) emitStr("\u94a2\u677f");
  else if (armorEquals(ptr, len, "light")) emitStr("\u8f7b\u7532");
  else if (armorEquals(ptr, len, "medium")) emitStr("\u4e2d\u7532");
  else if (armorEquals(ptr, len, "heavy")) emitStr("\u91cd\u7532");
  else if (armorEquals(ptr, len, "wood")) emitStr("\u6728\u8d28");
  else if (armorEquals(ptr, len, "steel")) emitStr("\u94a2\u8d28");
  else if (armorEquals(ptr, len, "concrete")) emitStr("\u6df7\u51dd\u571f");
  else if (armorEquals(ptr, len, "special_1")) emitStr("\u7279\u6b8a1");
  else if (armorEquals(ptr, len, "special_2")) emitStr("\u7279\u6b8a2");
  else {
    for (let i: i32 = 0; i < len; i++) emitByte(load<u8>(ptr + i));
  }
}

function fnv(ptr: usize, len: i32): u32 {
  let h: u32 = 0x811C9DC5;
  for (let i: i32 = 0; i < len; i++) {
    h = (h ^ <u32>load<u8>(ptr + i)) * 0x01000193;
  }
  return h == 0 ? 1 : h;
}

function setTextCached(node: i64, cacheVal: u32): u32 {
  let h = fnv(bufText, textLen);
  if (cacheVal != h && client_set_bytes(node, P_LABEL, bufText, textLen) == 0) return h;
  return cacheVal;
}

function setArtCached(node: i64, cacheVal: u32): u32 {
  let h = fnv(bufText, textLen);
  if (cacheVal != h && client_set_bytes(node, P_ART, bufText, textLen) == 0) return h;
  return cacheVal;
}

/// Ask the engine for the sidebar build bar's exact portrait of `typePtr`.
/// Writes `cameo:<TYPE>@<W>x<H>` into bufText so the engine scales the cameo to
/// the node's rect (client image nodes otherwise draw at native pixel size).
function setTypeCameo(
  node: i64, cacheVal: u32, typePtr: usize, typeLen: i32, w: i64, h: i64
): u32 {
  textLen = 0;
  emitStr("cameo:");
  for (let i: i32 = 0; i < typeLen; i++) {
    let b = load<u8>(typePtr + i);
    if (b >= 97 && b <= 122) b -= 32;
    emitByte(b);
  }
  emitByte(64); // '@'
  emitNum(w);
  emitByte(120); // 'x'
  emitNum(h);
  return setArtCached(node, cacheVal);
}

/// Ask the engine for the object's own veteran/elite insignia (PIPS.SHP or an
/// Ares custom insignia). The rank token is part of the name so a promotion
/// produces a new name and refreshes the cached picture.
function setRankBadge(
  node: i64, cacheVal: u32, unit: i64, rank: i64, w: i64, h: i64
): u32 {
  textLen = 0;
  emitStr("rank:");
  emitNum(unit);
  emitByte(58); // ':'
  emitNum(rank);
  emitByte(64); // '@'
  emitNum(w);
  emitByte(120); // 'x'
  emitNum(h);
  return setArtCached(node, cacheVal);
}

function passNode(slot: i32, which: i32): i64 {
  return load<i64>(passNodes + (slot * 2 + which) * 8);
}

function setPassVisible(slot: i32, visible: bool): void {
  let v: i64 = visible ? 1 : 0;
  client_set(passNode(slot, 0), P_VISIBLE, v);
  client_set(passNode(slot, 1), P_VISIBLE, v);
}

function setSingleVisible(visible: bool): void {
  let want: i32 = visible ? 1 : 0;
  if (cacheVisible == want) return;
  let v: i64 = visible ? 1 : 0;
  for (let i: i32 = 0; i < SINGLE_NODES; i++) {
    client_set(load<i64>(singleNodes + i * 8), P_VISIBLE, v);
  }
  cacheVisible = want;
}

function slotNode(slot: i32, which: i32): i64 {
  return load<i64>(slotsBase + (slot * SLOT_NODES + which) * 8);
}

function hideSlotPips(slot: i32): void {
  let pipOff = slotsCache + slot * SLOT_CACHE_STRIDE + 20;
  for (let k: i32 = 0; k < SLOT_PIP_COUNT; k++) {
    client_set(slotNode(slot, 5 + k), P_VISIBLE, 0);
    store<u32>(pipOff + k * 4, 0);
  }
}

function setSlotVisible(slot: i32, visible: bool): void {
  let v: i64 = visible ? 1 : 0;
  client_set(slotNode(slot, 0), P_VISIBLE, v);
  client_set(slotNode(slot, 1), P_VISIBLE, visible && !cacheAggregate ? 1 : 0);
  client_set(slotNode(slot, 2), P_VISIBLE, visible && cacheAggregate ? 1 : 0);
  client_set(slotNode(slot, 3), P_VISIBLE, 0);
  client_set(slotNode(slot, 4), P_VISIBLE, visible && !cacheAggregate ? 1 : 0);
  hideSlotPips(slot);
}

/// Clear every cameo / bar / quantity / badge / passenger cache so the next
/// render rewrites all node properties unconditionally (selection changed).
function clearSlotCaches(): void {
  for (let i: i32 = 0; i < SLOT_COUNT * SLOT_CACHE_STRIDE; i++) store<u8>(slotsCache + i, 0);
  for (let i: i32 = 0; i < PASS_SLOTS * 2; i++) store<u32>(passCache + i * 4, 0);
  cacheSingleArt = 0;
  cacheSingleBadge = 0;
  cacheFill = -1;
  cacheXpFill = -1;
}

/// Switch a shown grid between per-unit HP bars and per-type "xN" labels.
function clearSlotRefs(): void {
  for (let i: i32 = 0; i < SLOT_COUNT * 8; i++) store<u8>(slotRefs + i, 0);
}

function setAggregate(agg: bool): void {
  if (cacheAggregate == agg) return;
  cacheAggregate = agg;
  clearSlotCaches();
  clearSlotRefs();
  for (let i: i32 = 0; i < cacheMultiShown; i++) {
    client_set(slotNode(i, 1), P_VISIBLE, agg ? 0 : 1);
    client_set(slotNode(i, 2), P_VISIBLE, agg ? 1 : 0);
    client_set(slotNode(i, 3), P_VISIBLE, 0);
    client_set(slotNode(i, 4), P_VISIBLE, agg ? 0 : 1);
    hideSlotPips(i);
  }
}

/// mode: 0 = single unit, 1 = multiple units, 2 = nothing selected (hide all).
function setMode(mode: i32): void {
  if (cacheMode == mode) return;
  setSingleVisible(mode == 0);
  client_set(nodeMultiPanel, P_VISIBLE, mode == 1 ? 1 : 0);
  client_set(nodeMultiCount, P_VISIBLE, mode == 1 ? 1 : 0);
  for (let i: i32 = 0; i < cacheMultiShown; i++) setSlotVisible(i, false);
  cacheMultiShown = 0;
  clearSlotRefs();
  cacheMode = mode;
}

// ---------------------------------------------------------------- Node tree
function place(kind: i32, x: i64, y: i64, w: i64, h: i64, backdrop: i64): i64 {
  let p = bufProps;
  store<i32>(p, P_HOLD); store<i32>(p + 4, 0); store<i64>(p + 8, HOLD_BOTTOM_LEFT);
  store<i32>(p + 16, P_X); store<i32>(p + 20, 0); store<i64>(p + 24, x);
  store<i32>(p + 32, P_Y); store<i32>(p + 36, 0); store<i64>(p + 40, y);
  store<i32>(p + 48, P_WIDTH); store<i32>(p + 52, 0); store<i64>(p + 56, w);
  store<i32>(p + 64, P_HEIGHT); store<i32>(p + 68, 0); store<i64>(p + 72, h);

  store<i64>(bufScratch, 0);
  if (client_node_create(kind, 0, p, 80, bufScratch) != 0) return 0;
  let node = load<i64>(bufScratch);
  if (kind == KIND_TEXT) client_set(node, P_BACKDROP, backdrop);
  return node;
}

/// Top-right clickable "idle/total harvesters" counter. Hold=2 (TopRight):
/// X runs left from the right edge and Y runs down from the top edge.
function buildIdleCounter(): void {
  if (nodeIdle != 0) return;
  let p = bufProps;
  store<i32>(p, P_HOLD); store<i32>(p + 4, 0); store<i64>(p + 8, HOLD_TOP_RIGHT);
  store<i32>(p + 16, P_X); store<i32>(p + 20, 0); store<i64>(p + 24, 8);
  store<i32>(p + 32, P_Y); store<i32>(p + 36, 0); store<i64>(p + 40, 8);
  store<i32>(p + 48, P_WIDTH); store<i32>(p + 52, 0); store<i64>(p + 56, 132);
  store<i32>(p + 64, P_HEIGHT); store<i32>(p + 68, 0); store<i64>(p + 72, 18);
  store<i64>(bufScratch, 0);
  if (client_node_create(KIND_TEXT, 0, p, 80, bufScratch) != 0) return;
  nodeIdle = load<i64>(bufScratch);
  client_set(nodeIdle, P_BACKDROP, 1);
  client_set(nodeIdle, P_CLICKABLE, 1);
  refreshIdleLabel();
}

function refreshIdleLabel(): void {
  if (nodeIdle == 0) return;
  textLen = 0;
  emitColor(COL_LABEL);
  emitStr("\u95f2\u7f6e\u77ff\u8f66 "); // "Idle harvesters "
  emitColor(idleCount > 0 ? COL_RANK : COL_VALUE);
  emitNum(<i64>idleCount);
  emitByte(47); // '/'
  emitNum(<i64>totalHarvesters);
  cacheIdleLabel = setTextCached(nodeIdle, cacheIdleLabel);
}

/// Is TechnoType `tyId` a harvester? Cached per type; reads `Harvester=yes`
/// from the same merged rules the engine uses, so new harvesters need no rebuild.
function isHarvesterType(tyId: i32): bool {
  let empty = -1;
  for (let i: i32 = 0; i < HARV_CACHE_SIZE; i++) {
    let k = <i32>load<u32>(harvKeys + i * 4);
    if (k == tyId) return load<u8>(harvVals + i) == 2;
    if (k == 0 && empty < 0) empty = i;
  }
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    let n = load<i32>(bufScratch + 8);
    if (n > 0 && n <= 64) typeLen = n;
  }
  let yes = false;
  if (typeLen > 0) {
    writeKey(bufScratch + 24, "Harvester", 9);
    let n = rulesVal(bufTmp, typeLen, bufScratch + 24, 9, bufTmp + 192, 16);
    if (n > 0) {
      let b = load<u8>(bufTmp + 192);
      yes = b == 121 || b == 89 || b == 49; // 'y', 'Y', '1'
    }
  }
  if (empty >= 0) {
    store<u32>(harvKeys + empty * 4, <u32>tyId);
    store<u8>(harvVals + empty, yes ? 2 : 1);
  }
  return yes;
}

/// Count this player's harvesters and the idle ones; when `collect` is true
/// also store the idle units' references in `bufHandles` for SELECT.
function scanIdleHarvesters(collect: bool): void {
  idleCount = 0;
  totalHarvesters = 0;
  let q = bufQuery;
  store<i32>(q, 0);                  // scope = 0 (objects)
  store<i32>(q + 4, 0);              // area = 0 (map)
  store<i64>(q + 8, 0);
  store<i32>(q + 16, 0);
  store<i32>(q + 20, 0);
  store<i64>(q + 24, 0);
  store<i64>(q + 32, 0);
  store<i64>(q + 40, 0);
  store<i32>(q + 56, 2);             // clause_count = 2
  store<i32>(q + 60, 0);
  store<u8>(q + 64, 0); store<u8>(q + 65, 0); store<u8>(q + 66, 0); store<u8>(q + 67, 0);
  store<i32>(q + 68, P_RELATION); store<i64>(q + 72, 0); // RELATION_SELF
  store<u8>(q + 80, 0); store<u8>(q + 81, 0); store<u8>(q + 82, 0); store<u8>(q + 83, 0);
  store<i32>(q + 84, P_CATEGORY); store<i64>(q + 88, 1); // Unit
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 96, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let unit = load<i64>(bufOut + i * 8);
      let tyId = <i32>getProp(unit, P_TYPE);
      if (tyId < 0 || !isHarvesterType(tyId)) continue;
      totalHarvesters++;
      if (getProp(unit, P_MOVING) != 0) continue;
      let mission = getProp(unit, P_MISSION);
      if (mission == MISSION_NONE || mission == MISSION_SLEEP
          || mission == MISSION_GUARD || mission == MISSION_STOP) {
        if (collect && idleCount < MAX_SELECT_HANDLES) {
          store<i64>(bufHandles + idleCount * 8, unit);
        }
        idleCount++;
      }
    }
    if (next == 0) break;
    after = next;
  }
}

function registerSingle(node: i64, idx: i32): i64 {
  store<i64>(singleNodes + idx * 8, node);
  return node;
}

/// Set a literal picture name from the text scratch buffer (build-time only).
function setArtLiteral(node: i64, name: string): void {
  textLen = 0;
  emitStr(name);
  client_set_bytes(node, P_ART, bufText, textLen);
}

function buildSinglePanel(): void {
  if (nodePanel != 0) return;
  // Semi-transparent grey plate with a 1px border, drawn at its native size.
  // All coordinates are relative to the shared panel frame.
  nodePanel = registerSingle(place(KIND_IMAGE, PANEL_X, PANEL_Y, PANEL_WIDTH, PANEL_HEIGHT, 0), 0);
  if (nodePanel == 0) {
    textLen = 0;
    emitStr("selection-panel: cannot create panel");
    client_log(bufText, textLen);
    return;
  }
  setArtLiteral(nodePanel, "panel_bg.png");
  nodeArt = registerSingle(place(KIND_IMAGE, PANEL_X + 6, PANEL_Y + 72, SINGLE_ART_W, SINGLE_ART_H, 0), 1);

  nodeTitle = registerSingle(place(KIND_TEXT, PANEL_X + 72, PANEL_Y + 104, 120, 18, 0), 2);
  nodeCount = registerSingle(place(KIND_TEXT, PANEL_X + 194, PANEL_Y + 104, 58, 18, 0), 3);
  nodeSubtitle = registerSingle(place(KIND_TEXT, PANEL_X + 72, PANEL_Y + 86, 180, 18, 0), 4);
  nodeStatsHp = registerSingle(place(KIND_TEXT, PANEL_X + 72, PANEL_Y + 70, 180, 18, 0), 5);
  nodeHpBar = registerSingle(place(KIND_BAR, PANEL_X + 6, PANEL_Y + 64, 246, 6, 0), 6);
  client_set(nodeHpBar, P_TINT, HP_TINT);
  nodeStatsCombat = registerSingle(place(KIND_TEXT, PANEL_X + 6, PANEL_Y + 42, 246, 18, 0), 7);
  nodeStatsExtra = registerSingle(place(KIND_TEXT, PANEL_X + 6, PANEL_Y + 24, 246, 18, 0), 8);
  // Cargo cameo strip along the bottom, shown only for transports with cargo.
  for (let i: i32 = 0; i < PASS_SLOTS; i++) {
    let x = PANEL_X + 6 + <i64>i * 40;
    let img = place(KIND_IMAGE, x, PANEL_Y + 2, PASS_ART_W, PASS_ART_H, 0);
    let qty = place(KIND_TEXT, x + 24, PANEL_Y + 6, PASS_QTY_W, 10, 0);
    let base = passNodes + i * 2 * 8;
    store<i64>(base, img);
    store<i64>(base + 8, qty);
    registerSingle(img, 9 + i * 2);
    registerSingle(qty, 10 + i * 2);
  }
  // Yellow experience bar directly under the HP bar, and the game's own
  // veteran/elite insignia over the portrait's top-right corner.
  nodeXpBar = registerSingle(place(KIND_BAR, PANEL_X + 6, PANEL_Y + 60, 246, 3, 0), 9 + PASS_SLOTS * 2);
  client_set(nodeXpBar, P_TINT, XP_TINT);
  nodeRankBadge = registerSingle(
    place(KIND_IMAGE, PANEL_X + 56, PANEL_Y + 112, RANK_BADGE_W, RANK_BADGE_H, 0),
    10 + PASS_SLOTS * 2
  );
  setSingleVisible(false);
}

function buildMultiPanel(): void {
  if (nodeMultiPanel != 0) return;
  // Same frame and same backdrop texture as the single-unit panel.
  nodeMultiPanel = place(KIND_IMAGE, PANEL_X, PANEL_Y, PANEL_WIDTH, PANEL_HEIGHT, 0);
  if (nodeMultiPanel == 0) return;
  setArtLiteral(nodeMultiPanel, "panel_bg.png");
  // Count label right-aligned with the single panel's count label, above the grid.
  nodeMultiCount = place(KIND_TEXT, PANEL_X + 186, PANEL_Y + 104, 66, 18, 0);
  client_set(nodeMultiPanel, P_VISIBLE, 0);
  client_set(nodeMultiCount, P_VISIBLE, 0);

  for (let i: i32 = 0; i < SLOT_COUNT; i++) {
    let col = i % MULTI_COLS;
    let row = i / MULTI_COLS;
    let x = GRID_X + <i64>col * SLOT_W;
    // Row 0 is the top row (Hold=6: larger Y is higher on screen).
    let y = GRID_Y + <i64>(MULTI_ROWS - 1 - row) * SLOT_H;
    let base = slotsBase + i * SLOT_NODES * 8;
    let img = place(KIND_IMAGE, x + 2, y + SLOT_ART_Y_OFF, SLOT_ART_W, SLOT_ART_H, 0);
    store<i64>(base, img);
    if (img == 0) continue;
    // Clicking a multi-unit cameo selects that unit (or that type in aggregate
    // mode). Hidden slots are skipped by the engine's hit test.
    client_set(img, P_CLICKABLE, 1);
    let hp = place(KIND_BAR, x + 2, y + SLOT_BAR_Y_OFF, SLOT_BAR_W, SLOT_BAR_H, 0);
    client_set(hp, P_TINT, HP_TINT);
    store<i64>(base + 8, hp);
    store<i64>(base + 16, place(KIND_TEXT, x + 2, y, SLOT_BAR_W, 8, 0));
    // Rank insignia over the cameo's top-right corner (created last = on top).
    store<i64>(base + 24, place(KIND_IMAGE, x + 28, y + 22, RANK_BADGE_W, RANK_BADGE_H, 0));
    let xp = place(KIND_BAR, x + 2, y + SLOT_XP_Y_OFF, SLOT_BAR_W, SLOT_XP_H, 0);
    client_set(xp, P_TINT, XP_TINT);
    store<i64>(base + 32, xp);
    // Passenger pips below the bars, one square per capacity slot.
    for (let k: i32 = 0; k < SLOT_PIP_COUNT; k++) {
      let pip = place(KIND_BAR,
        x + 2 + <i64>k * (SLOT_PIP_W + SLOT_PIP_GAP),
        y + SLOT_PIP_Y_OFF, SLOT_PIP_W, SLOT_PIP_H, 0);
      client_set(pip, P_TINT, PIP_EMPTY_TINT);
      client_set(pip, P_FILL, 100);
      store<i64>(base + (5 + k) * 8, pip);
    }
    for (let k: i32 = 0; k < SLOT_NODES; k++) {
      client_set(load<i64>(base + k * 8), P_VISIBLE, 0);
    }
  }
}

// ------------------------------------------------------------- Host helpers
function getProp(ref: i64, prop: i32): i64 {
  store<i64>(bufScratch, 0);
  if (client_get(ref, prop, bufScratch) != 0) return -1;
  return load<i64>(bufScratch);
}

function getTypeProp(tyId: i32, prop: i32): i64 {
  let typeRef = KIND_TYPE | (<i64>NAME_KIND_TECHNO_TYPE << 32) | <i64>(<u32>tyId);
  return getProp(typeRef, prop);
}

function getWeaponProp(weaponId: i32, prop: i32): i64 {
  let typeRef = KIND_TYPE | (<i64>NAME_KIND_WEAPON << 32) | <i64>(<u32>weaponId);
  return getProp(typeRef, prop);
}

function rulesVal(
  secPtr: usize, secLen: i32, keyPtr: usize, keyLen: i32,
  outPtr: usize, cap: i32
): i32 {
  store<i32>(bufScratch + 8, 0);
  if (client_rules_get(secPtr, secLen, keyPtr, keyLen,
                       outPtr, cap, bufScratch + 8) != 0) return 0;
  let n = load<i32>(bufScratch + 8);
  return (n > 0 && n <= cap) ? n : 0;
}

function writeKey(ptr: usize, s: string, len: i32): void {
  for (let i: i32 = 0; i < len; i++) store<u8>(ptr + i, <u8>s.charCodeAt(i));
}

function initFindQuery(): void {
  let q = bufQuery;
  store<i32>(q, 0);                  // scope = 0 (objects)
  store<i32>(q + 4, 0);              // area = 0
  store<i64>(q + 8, 0);              // cell
  store<i32>(q + 16, 0);             // radius
  store<i32>(q + 20, 0);             // height
  store<i64>(q + 24, 0);             // type
  store<i64>(q + 32, 0);             // owner
  store<i64>(q + 40, 0);             // viewpoint
  store<i32>(q + 56, 1);             // clause_count = 1
  store<i32>(q + 60, 0);             // reserved
  store<u8>(q + 64, 0);              // subject
  store<u8>(q + 65, 0);              // op = Eq
  store<u8>(q + 66, 0);              // scope
  store<u8>(q + 67, 0);              // reserved
  store<i32>(q + 68, P_SELECTED);    // prop
  store<i64>(q + 72, 1);             // value
}

/// Pages through the local selection, storing up to SLOT_COUNT unit refs.
/// Returns the total count (which may exceed SLOT_COUNT).
function selection(): i32 {
  initFindQuery();
  let q = bufQuery;
  let count: i32 = 0;
  let after: i64 = 0;
  let h: u32 = 0x811C9DC5;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 80, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    if (n > 0) {
      for (let i: i32 = 0; i < n; i++) {
        let r = load<i64>(bufOut + i * 8);
        if (count < SLOT_COUNT) store<i64>(bufUnits + count * 8, r);
        h = (h ^ <u32>(r & 0xFFFFFFFF)) * 0x01000193;
        h = (h ^ <u32>((r >> 32) & 0xFFFFFFFF)) * 0x01000193;
        count++;
      }
    }
    if (next == 0) break;
    after = next;
  }
  h = (h ^ <u32>count) * 0x01000193;
  if (h != cacheSelectionHash) {
    cacheSelectionHash = h;
    clearSlotCaches();
  }
  return count;
}

function categoryName(cat: i64): string {
  if (cat == 0) return "步兵";
  if (cat == 1) return "载具";
  if (cat == 2) return "飞机";
  if (cat == 3) return "建筑";
  return "单位";
}

function rankName(rank: i64): string {
  if (rank == 1) return "老兵";
  if (rank == 2) return "精英";
  return "新兵";
}

function healthPercent(unit: i64): i32 {
  let hp = getProp(unit, P_HEALTH);
  let strength = getProp(unit, P_STRENGTH);
  let percent = <i32>getProp(unit, P_HEALTH_PERCENT);
  if (percent < 0 && hp >= 0 && strength > 0) percent = <i32>((hp * 100) / strength);
  if (percent < 0) percent = 0;
  if (percent > 100) percent = 100;
  return percent;
}

/// The engine's `Experience` is in percent (100 = veteran, 200 = elite);
/// map 0..200 onto a 0..100 bar so the yellow bar shows progress to elite.
function experiencePercent(unit: i64): i32 {
  let exp = getProp(unit, P_EXPERIENCE);
  if (exp <= 0) return 0;
  let percent = <i32>((exp + 1) / 2);
  if (percent > 100) percent = 100;
  return percent;
}

/// TechnoType ID of `unit`, written to `outPtr` (cap 64); returns its length.
function typeNameOf(unit: i64, outPtr: usize): i32 {
  let tyId = <i32>getProp(unit, P_TYPE);
  store<i32>(bufScratch + 8, 0);
  let len = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, outPtr, 64, bufScratch + 8) == 0) {
    len = load<i32>(bufScratch + 8);
  }
  return (len > 0 && len <= 64) ? len : 0;
}

// ------------------------------------------------------------ Single render
function renderSingle(unit: i64, count: i32): void {
  let tyId = <i32>getProp(unit, P_TYPE);
  let typeLen = typeNameOf(unit, bufTmp);

  // UIName (CSF key such as "Name:APOC"); the engine resolves it via CSF
  // when we write it to a Text node's Label.
  writeKey(bufScratch + 24, "UIName", 6);
  let uiLen = rulesVal(bufTmp, typeLen, bufScratch + 24, 6, bufTmp + 64, 96);
  let titlePtr = bufTmp;
  let titleLen = typeLen;
  if (uiLen >= 5) {
    let val = bufTmp + 64;
    let p = 0;
    while (p + 4 < uiLen && (load<u8>(val + p) != 78 || load<u8>(val + p + 1) != 97 ||
                            load<u8>(val + p + 2) != 109 || load<u8>(val + p + 3) != 101 ||
                            load<u8>(val + p + 4) != 58)) p++;
    if (p + 5 <= uiLen && load<u8>(val + p) == 78) {
      titlePtr = val;
      titleLen = uiLen;
    }
  }
  // The title is a CSF key (`Name:E2`). The engine looks up the whole Label
  // in the string table, so it must stay free of inline-colour escapes;
  // otherwise the raw key shows instead of the localised unit name.
  textLen = 0;
  for (let i: i32 = 0; i < titleLen; i++) emitByte(load<u8>(titlePtr + i));
  cacheTitle = setTextCached(nodeTitle, cacheTitle);

  textLen = 0;
  if (count > 1) {
    emitColor(COL_VALUE);
    emitByte(120); // 'x'
    emitNum(<i64>count);
  }
  cacheCount = setTextCached(nodeCount, cacheCount);

  cacheSingleArt = setTypeCameo(nodeArt, cacheSingleArt, bufTmp, typeLen, SINGLE_ART_W, SINGLE_ART_H);

  let rank = getProp(unit, P_RANK);
  if (rank >= 1) {
    let hBadge = setRankBadge(nodeRankBadge, cacheSingleBadge, unit, rank, RANK_BADGE_W, RANK_BADGE_H);
    if (hBadge != cacheSingleBadge) cacheSingleBadge = hBadge;
    client_set(nodeRankBadge, P_VISIBLE, 1);
  } else {
    client_set(nodeRankBadge, P_VISIBLE, 0);
  }

  // Subtitle: category, rank, type ID.
  textLen = 0;
  emitColor(COL_LABEL);
  emitStr(categoryName(getProp(unit, P_CATEGORY)));
  emitStr(" / ");
  emitColor(rank >= 1 ? COL_RANK : COL_LABEL);
  emitStr(rankName(rank));
  emitColor(COL_LABEL);
  emitStr(" / ");
  emitColor(COL_VALUE);
  for (let i: i32 = 0; i < typeLen; i++) emitByte(load<u8>(bufTmp + i));
  cacheSubtitle = setTextCached(nodeSubtitle, cacheSubtitle);

  // Health and yellow experience bars, and the HP line.
  let percent = healthPercent(unit);
  if (cacheFill != percent && client_set(nodeHpBar, P_FILL, <i64>percent) == 0) {
    cacheFill = percent;
  }
  let xpPercent = experiencePercent(unit);
  if (cacheXpFill != xpPercent && client_set(nodeXpBar, P_FILL, <i64>xpPercent) == 0) {
    cacheXpFill = xpPercent;
  }

  textLen = 0;
  emitColor(COL_LABEL);
  emitStr("HP ");
  emitColor(COL_VALUE);
  let hp = getProp(unit, P_HEALTH);
  let strength = getProp(unit, P_STRENGTH);
  if (hp >= 0) emitNum(hp); else emitByte(45);
  emitByte(47); // '/'
  if (strength >= 0) emitNum(strength); else emitByte(45);
  let armor = getProp(unit, P_ARMOR);
  if (armor < 0) armor = getTypeProp(tyId, P_ARMOR);
  if (armor >= 0) {
    let armorLen = 0;
    let armorPtr: usize = bufTmp + 176;
    store<i32>(bufScratch + 8, 0);
    if (client_name_of(NAME_KIND_ARMOR, <i32>armor, armorPtr, 64, bufScratch + 8) == 0) {
      let n = load<i32>(bufScratch + 8);
      if (n > 0 && n <= 64) armorLen = n;
    }
    emitColor(COL_LABEL);
    emitStr("  \u88c5\u7532 ");
    emitColor(COL_ARMOR);
    if (armorLen > 0) {
      emitArmorName(armorPtr, armorLen);
    } else {
      emitNum(armor);
    }
  }
  cacheHp = setTextCached(nodeStatsHp, cacheHp);

  // Combat stats: weapon Damage/Range live on the WeaponType named by
  // PrimaryWeapon; Speed/Cost live on the TechnoType.
  textLen = 0;
  emitColor(COL_LABEL);
  let weapon = getProp(unit, P_PRIMARY_WEAPON);
  if (weapon >= 0) {
    let damage = getWeaponProp(<i32>weapon, P_DAMAGE);
    if (damage >= 0) {
      emitStr("\u706b\u529b ");
      emitColor(COL_VALUE);
      emitNum(damage);
      emitColor(COL_LABEL);
      emitStr("  ");
    }
    let range = getWeaponProp(<i32>weapon, P_RANGE);
    if (range >= 0) {
      emitStr("\u5c04\u7a0b ");
      emitColor(COL_VALUE);
      emitNum(range / 256);
      emitColor(COL_LABEL);
      emitStr("  ");
    }
  }
  let speed = getTypeProp(tyId, P_SPEED);
  if (speed >= 0) {
    emitStr("\u901f\u5ea6 ");
    emitColor(COL_VALUE);
    emitNum(speed);
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let cost = getTypeProp(tyId, P_COST);
  if (cost >= 0) {
    emitStr("\u4ef7\u683c ");
    emitColor(COL_VALUE);
    emitNum(cost);
  }
  cacheCombat = setTextCached(nodeStatsCombat, cacheCombat);

  // Extra line: ammo, ore, passengers, power, experience.
  textLen = 0;
  emitColor(COL_LABEL);
  let ammo = getProp(unit, P_AMMO);
  if (ammo >= 0) {
    emitStr("\u5f39\u836f ");
    emitColor(COL_VALUE);
    emitNum(ammo);
    let maxAmmo = getTypeProp(tyId, P_INITIAL_AMMO);
    if (maxAmmo >= 0) {
      emitByte(47);
      emitNum(maxAmmo);
    }
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let storage = getProp(unit, P_STORAGE);
  if (storage >= 0) {
    emitStr("\u8f7d\u77ff ");
    emitColor(COL_VALUE);
    emitNum(storage);
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let passengers = getProp(unit, P_PASSENGER_COUNT);
  if (passengers >= 0) {
    emitStr("\u8f7d\u5458 ");
    emitColor(COL_VALUE);
    emitNum(passengers);
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let output = getTypeProp(tyId, P_POWER_OUTPUT);
  if (output >= 0) {
    emitStr("\u7535\u529b +");
    emitColor(COL_VALUE);
    emitNum(output);
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let drain = getTypeProp(tyId, P_POWER_DRAIN);
  if (drain >= 0) {
    emitStr("\u8017\u7535 -");
    emitColor(COL_VALUE);
    emitNum(drain);
    emitColor(COL_LABEL);
    emitStr("  ");
  }
  let exp = getProp(unit, P_EXPERIENCE);
  if (exp >= 0) {
    emitStr("\u7ecf\u9a8c ");
    emitColor(COL_RANK);
    emitNum(exp);
    emitByte(37); // '%'
  }
  cacheExtra = setTextCached(nodeStatsExtra, cacheExtra);
  renderPassengers(unit, passengers);
}

/// Show the transport's cargo as one cameo + "xN" per distinct passenger type
/// (up to PASS_SLOTS), queried live with `Transport = <unit>` so any new mod
/// passenger type appears automatically.
function renderPassengers(unit: i64, total: i64): void {
  if (total <= 0) {
    for (let i: i32 = 0; i < PASS_SLOTS; i++) setPassVisible(i, false);
    return;
  }
  let q = bufQuery;
  initFindQuery();
  store<i32>(q + 68, P_TRANSPORT);
  store<i64>(q + 72, unit);
  let distinct: i32 = 0;
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 80, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let tyId = <i32>getProp(load<i64>(bufOut + i * 8), P_TYPE);
      let idx = -1;
      for (let k: i32 = 0; k < distinct; k++) {
        if (<i32>load<u32>(passTypes + k * 4) == tyId) { idx = k; break; }
      }
      if (idx >= 0) {
        store<u32>(passCounts + idx * 4, load<u32>(passCounts + idx * 4) + 1);
      } else if (distinct < PASS_SLOTS) {
        store<u32>(passTypes + distinct * 4, <u32>tyId);
        store<u32>(passCounts + distinct * 4, 1);
        distinct++;
      } else {
        let last = (PASS_SLOTS - 1) * 4;
        store<u32>(passCounts + last, load<u32>(passCounts + last) + 1);
      }
    }
    if (next == 0) break;
    after = next;
  }

  let shown = distinct < PASS_SLOTS ? distinct : PASS_SLOTS;
  for (let i: i32 = 0; i < shown; i++) {
    let tyId = <i32>load<u32>(passTypes + i * 4);
    store<i32>(bufScratch + 8, 0);
    let typeLen = 0;
    if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
      let n = load<i32>(bufScratch + 8);
      if (n > 0 && n <= 64) typeLen = n;
    }
    let cOff = passCache + i * 8;
    let cArt = load<u32>(cOff);
    let hArt = setTypeCameo(passNode(i, 0), cArt, bufTmp, typeLen, PASS_ART_W, PASS_ART_H);
    if (hArt != cArt) store<u32>(cOff, hArt);

    textLen = 0;
    emitColor(COL_VALUE);
    emitByte(120); // 'x'
    emitNum(<i64>load<u32>(passCounts + i * 4));
    let cQty = load<u32>(cOff + 4);
    let hQty = setTextCached(passNode(i, 1), cQty);
    if (hQty != cQty) store<u32>(cOff + 4, hQty);
  }
  for (let i: i32 = shown; i < PASS_SLOTS; i++) setPassVisible(i, false);
  for (let i: i32 = 0; i < shown; i++) setPassVisible(i, true);
}

/// Case-insensitive compare of a rules value with a lowercase word.
function valEquals(ptr: usize, len: i32, word: string): bool {
  let n = word.length;
  if (len != n) return false;
  for (let i: i32 = 0; i < n; i++) {
    let b = load<u8>(ptr + i);
    if (b >= 65 && b <= 90) b += 32;
    if (b != <u8>word.charCodeAt(i)) return false;
  }
  return true;
}

/// RA2 `Pip=` colour of a passenger TechnoType; green is the default and is
/// also used for non-infantry cargo.
function pipColor(ptr: usize, len: i32): i64 {
  if (valEquals(ptr, len, "yellow")) return PIP_YELLOW;
  if (valEquals(ptr, len, "white")) return PIP_WHITE;
  if (valEquals(ptr, len, "red")) return PIP_RED;
  if (valEquals(ptr, len, "blue")) return PIP_BLUE;
  return PIP_GREEN;
}

/// Read `Pip=` of a passenger's TechnoType so each loaded soldier shows the
/// same pip colour as in the original game's transport panel.
function passengerPipTint(passenger: i64): i64 {
  let tyId = <i32>getProp(passenger, P_TYPE);
  if (tyId < 0) return PIP_GREEN;
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    let n = load<i32>(bufScratch + 8);
    if (n > 0 && n <= 64) typeLen = n;
  }
  if (typeLen == 0) return PIP_GREEN;
  writeKey(bufScratch + 24, "Pip", 3);
  let pipLen = rulesVal(bufTmp, typeLen, bufScratch + 24, 3, bufText + 256, 32);
  return pipColor(bufText + 256, pipLen);
}

/// Show passenger capacity as small squares below a transport's HP/XP bars:
/// each loaded passenger's square takes its `Pip=` colour, empty seats are
/// dim. Non-transports and transports without cargo show nothing.
function renderSlotPips(slot: i32, unit: i64, cacheOff: usize): void {
  let loaded = getProp(unit, P_PASSENGER_COUNT);
  let left = getProp(unit, P_TRANSPORT_SPACE_LEFT);
  let pipOff = cacheOff + 20;
  if (loaded <= 0 || loaded + left <= 0) {
    hideSlotPips(slot);
    return;
  }
  let capacity = loaded + left;
  if (capacity > SLOT_PIP_COUNT) capacity = SLOT_PIP_COUNT;
  let wantLoaded = loaded < SLOT_PIP_COUNT ? <i32>loaded : SLOT_PIP_COUNT;
  let colors = bufText + 320; // up to 7 i64 tints
  let q = bufQuery;
  initFindQuery();
  store<i32>(q + 68, P_TRANSPORT);
  store<i64>(q + 72, unit);
  let got: i32 = 0;
  let after: i64 = 0;
  while (got < wantLoaded) {
    store<i64>(q + 48, after);
    if (client_find(q, 80, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n && got < wantLoaded; i++) {
      store<i64>(colors + got * 8, passengerPipTint(load<i64>(bufOut + i * 8)));
      got++;
    }
    if (next == 0) break;
    after = next;
  }
  for (let k: i32 = 0; k < SLOT_PIP_COUNT; k++) {
    let node = slotNode(slot, 5 + k);
    let want: i64 = 0; // hidden
    if (k < capacity) {
      want = k < got ? load<i64>(colors + k * 8) : PIP_EMPTY_TINT;
    }
    let cached = <i64>load<u32>(pipOff + k * 4);
    if (cached != want) {
      if (want != 0) {
        client_set(node, P_TINT, want);
        client_set(node, P_VISIBLE, 1);
      } else {
        client_set(node, P_VISIBLE, 0);
      }
      store<u32>(pipOff + k * 4, <u32>want);
    }
  }
}

// ----------------------------------------------------------- Multi render
function renderMulti(count: i32): void {
  let shown = count < SLOT_COUNT ? count : SLOT_COUNT;
  if (cacheMultiShown > shown) {
    for (let i: i32 = shown; i < cacheMultiShown; i++) setSlotVisible(i, false);
  } else if (cacheMultiShown < shown) {
    for (let i: i32 = cacheMultiShown; i < shown; i++) setSlotVisible(i, true);
  }
  cacheMultiShown = shown;

  textLen = 0;
  emitColor(COL_VALUE);
  emitNum(<i64>count);
  emitColor(COL_LABEL);
  emitStr(" \u4e2a\u5355\u4f4d");
  cacheMultiCount = setTextCached(nodeMultiCount, cacheMultiCount);

  for (let i: i32 = 0; i < shown; i++) {
    let unit = load<i64>(bufUnits + i * 8);
    store<i64>(slotRefs + i * 8, unit);
    let typeLen = typeNameOf(unit, bufTmp);
    let cacheOff = slotsCache + i * SLOT_CACHE_STRIDE;
    let cArt = load<u32>(cacheOff);
    let cFill = <i32>load<u32>(cacheOff + 4);
    let cBadge = load<u32>(cacheOff + 12);
    let cXp = <i32>load<u32>(cacheOff + 16);

    let hArt = setTypeCameo(slotNode(i, 0), cArt, bufTmp, typeLen, SLOT_ART_W, SLOT_ART_H);
    if (hArt != cArt) store<u32>(cacheOff, hArt);

    let percent = healthPercent(unit);
    if (cFill != percent && client_set(slotNode(i, 1), P_FILL, <i64>percent) == 0) {
      store<u32>(cacheOff + 4, <u32>percent);
    }
    let xpPercent = experiencePercent(unit);
    if (cXp != xpPercent && client_set(slotNode(i, 4), P_FILL, <i64>xpPercent) == 0) {
      store<u32>(cacheOff + 16, <u32>xpPercent);
    }

    let rank = getProp(unit, P_RANK);
    let badge = slotNode(i, 3);
    if (rank >= 1) {
      let hBadge = setRankBadge(badge, cBadge, unit, rank, RANK_BADGE_W, RANK_BADGE_H);
      if (hBadge != cBadge) store<u32>(cacheOff + 12, hBadge);
      client_set(badge, P_VISIBLE, 1);
    } else {
      client_set(badge, P_VISIBLE, 0);
    }

    renderSlotPips(i, unit, cacheOff);
  }
}

/// Re-scan the whole selection and group units by TechnoType ID. Called only
/// when the selection exceeds the grid capacity, so the common path pays
/// nothing extra. Stores up to SLOT_COUNT distinct types; any further types
/// are folded into the last displayed group so the total is never lost.
function scanSelectionAggregate(): void {
  aggDistinct = 0;
  initFindQuery();
  let q = bufQuery;
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 80, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let tyId = <i32>getProp(load<i64>(bufOut + i * 8), P_TYPE);
      let idx = -1;
      for (let k: i32 = 0; k < aggDistinct; k++) {
        if (<i32>load<u32>(aggTypes + k * 4) == tyId) { idx = k; break; }
      }
      if (idx >= 0) {
        store<u32>(aggCounts + idx * 4, load<u32>(aggCounts + idx * 4) + 1);
      } else if (aggDistinct < SLOT_COUNT) {
        store<u32>(aggTypes + aggDistinct * 4, <u32>tyId);
        store<u32>(aggCounts + aggDistinct * 4, 1);
        aggDistinct++;
      } else {
        let last = (SLOT_COUNT - 1) * 4;
        store<u32>(aggCounts + last, load<u32>(aggCounts + last) + 1);
      }
    }
    if (next == 0) break;
    after = next;
  }
}

/// Show one cameo + "xN" quantity per distinct type, with no HP bars.
function renderAggregate(count: i32): void {
  let shown = aggDistinct;
  if (cacheMultiShown > shown) {
    for (let i: i32 = shown; i < cacheMultiShown; i++) setSlotVisible(i, false);
  } else if (cacheMultiShown < shown) {
    for (let i: i32 = cacheMultiShown; i < shown; i++) setSlotVisible(i, true);
  }
  cacheMultiShown = shown;

  textLen = 0;
  emitColor(COL_VALUE);
  emitNum(<i64>count);
  emitColor(COL_LABEL);
  emitStr(" \u4e2a\u5355\u4f4d");
  cacheMultiCount = setTextCached(nodeMultiCount, cacheMultiCount);

  for (let i: i32 = 0; i < shown; i++) {
    let tyId = <i32>load<u32>(aggTypes + i * 4);
    store<i32>(bufScratch + 8, 0);
    let typeLen = 0;
    if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
      let n = load<i32>(bufScratch + 8);
      if (n > 0 && n <= 64) typeLen = n;
    }

    let cacheOff = slotsCache + i * SLOT_CACHE_STRIDE;
    let cArt = load<u32>(cacheOff);
    let hArt = setTypeCameo(slotNode(i, 0), cArt, bufTmp, typeLen, SLOT_ART_W, SLOT_ART_H);
    if (hArt != cArt) store<u32>(cacheOff, hArt);

    textLen = 0;
    emitColor(COL_VALUE);
    emitByte(120); // 'x'
    emitNum(<i64>load<u32>(aggCounts + i * 4));
    let cQty = load<u32>(cacheOff + 4);
    let hQty = setTextCached(slotNode(i, 2), cQty);
    if (hQty != cQty) store<u32>(cacheOff + 4, hQty);
  }
}

// -------------------------------------------------------------- Click input
function findSlotOfNode(node: i64): i32 {
  for (let i: i32 = 0; i < SLOT_COUNT; i++) {
    if (slotNode(i, 0) == node) return i;
  }
  return -1;
}

/// `client_action(SELECT)` with the handle list at `refs`: replaces the
/// selection through the game's own selection snapshot command.
function emitSelect(refs: usize, n: i32): void {
  if (n <= 0) return;
  for (let i: i32 = 0; i < 72; i++) store<u8>(bufAction + i, 0);
  store<i32>(bufAction + 64, <i32>refs);   // ActionParams.extra
  store<i32>(bufAction + 68, n * 8);       // ActionParams.extra_len
  client_action(ACTION_SELECT, 0, bufAction, 72);
}

/// Select every visible selected object of TechnoType `tyId` (the aggregate
/// cameo's type), with a two-clause query so no unselected object is picked.
function selectAggregateType(tyId: i32): void {
  let q = bufQuery;
  initFindQuery();
  store<i32>(q + 56, 2);          // clause_count = 2
  store<u8>(q + 80, 0);           // subject = Property
  store<u8>(q + 81, 0);           // op = Eq
  store<u8>(q + 82, 0);           // scope
  store<u8>(q + 83, 0);           // reserved
  store<i32>(q + 84, P_TYPE);
  // `Type` is a typed reference: (REF_TYPE << 48) | (NAME_TECHNO_TYPE << 32) | id.
  // NAME_TECHNO_TYPE is 0, so KIND_TYPE | id is the exact value getProp returns.
  store<i64>(q + 88, KIND_TYPE | <i64>tyId);
  let n: i32 = 0;
  let after: i64 = 0;
  while (n < MAX_SELECT_HANDLES) {
    store<i64>(q + 48, after);
    if (client_find(q, 96, bufOut, 64, bufOut + 512) != 0) break;
    let got = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < got && n < MAX_SELECT_HANDLES; i++) {
      store<i64>(bufHandles + n * 8, load<i64>(bufOut + i * 8));
      n++;
    }
    if (next == 0) break;
    after = next;
  }
  emitSelect(bufHandles, n);
}

// ---------------------------------------------------------------- Callbacks
export function client_init(): void {
  ensureBuffers();
}

export function client_on_start(): void {
  ensureBuffers();
  buildSinglePanel();
  buildMultiPanel();
  buildIdleCounter();
  scanIdleHarvesters(false);
  refreshIdleLabel();
}

export function client_on_events(ptr: usize, count: i32): void {
  ensureBuffers();
  for (let i: i32 = 0; i < count; i++) {
    let rec = ptr + <usize>i * 32;
    if (load<i32>(rec) != EV_CLICK) continue;
    if (load<i32>(rec + 20) != -1) continue; // list-row value; we have no lists
    let clicked = load<i64>(rec + 8);
    if (nodeIdle != 0 && clicked == nodeIdle) {
      scanIdleHarvesters(true);
      refreshIdleLabel();
      if (idleCount > 0) emitSelect(bufHandles, idleCount);
      continue;
    }
    let slot = findSlotOfNode(clicked);
    if (slot < 0 || cacheMode != 1) continue;
    if (cacheAggregate) {
      selectAggregateType(<i32>load<u32>(aggTypes + slot * 4));
    } else {
      let unit = load<i64>(slotRefs + slot * 8);
      if (unit != 0) {
        store<i64>(bufHandles, unit);
        emitSelect(bufHandles, 1);
      }
    }
  }
}

export function client_on_render(dt: f32, alpha: f32): void {
  ensureBuffers();
  buildSinglePanel();
  buildMultiPanel();
  buildIdleCounter();
  idleAccum += dt;
  if (idleAccum >= IDLE_REFRESH_SECONDS) {
    idleAccum = 0;
    scanIdleHarvesters(false);
    refreshIdleLabel();
  }
  let count = selection();
  let mode: i32 = count == 0 ? 2 : (count > 1 ? 1 : 0);
  setMode(mode);
  if (count == 0) return;
  if (mode == 1) {
    let agg = count > AGGREGATE_THRESHOLD;
    setAggregate(agg);
    if (agg) {
      scanSelectionAggregate();
      renderAggregate(count);
    } else {
      renderMulti(count);
    }
  } else {
    setAggregate(false);
    renderSingle(load<i64>(bufUnits), count);
  }
}
