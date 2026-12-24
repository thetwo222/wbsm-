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
const HOLD_TOP_LEFT: i64 = 0;
const HOLD_TOP_RIGHT: i64 = 2;
const HOLD_BOTTOM_LEFT: i64 = 6;

const KIND_TEXT: i32 = 0;
const KIND_IMAGE: i32 = 6;
const KIND_BAR: i32 = 7;

// Property IDs (appendix 7 of the VERA20K Wasm API).
const P_TYPE: i32 = 0;
const P_OWNER: i32 = 1;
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
/// Frameless bar fills (`Tint` on a Bar node). Health follows the retail RA2
/// condition bands (`ConditionYellow=50%`, `ConditionRed=25%`): green above
/// 50%, yellow down to 26%, red at or below 25%. XP is a soft lavender.
const HP_GREEN: i64 = 0x3CE63C;
const HP_YELLOW: i64 = 0xFFE038;
const HP_RED: i64 = 0xF02828;
const XP_TINT: i64 = 0xC8A0FF;
/// Inline label colours (`\x01RRGGBB` in a Text node's Label), following the
/// RTS convention: muted labels, bright numbers, cyan armour type, gold ranks.
/// CSF keys such as `Name:E2` are never coloured: the engine resolves the
/// whole Label through the string table.
const COL_LABEL: i64 = 0x74828F;
const COL_PANEL_LABEL: i64 = 0xFFFFFF; // pure white labels in the bottom-left panel
const COL_STATS_LABEL: i64 = 0x6FB8FF; // blue labels in the top-left stats window
const COL_VALUE: i64 = 0xF2F4EE;
const COL_ARMOR: i64 = 0x86D8FF;
const COL_RANK: i64 = 0xFFD038;
const COL_LOW_POWER: i64 = 0xFF6B6B;
const COL_OWNED: i64 = 0x2E9E58;     // deep green ✓ for captured tech buildings
const COL_NOT_OWNED: i64 = 0xC93E3E; // deep red × for uncaptured ones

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
const SLOT_CACHE_STRIDE: i32 = 24 + SLOT_PIP_COUNT * 4; // 6 u32 + 7 tints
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

// Top-right idle-harvester counter and "总兵力" army scan. `Relation == 0` is
// RELATION_SELF; `Category` is 0 = Infantry, 1 = Vehicle, 2 = Aircraft,
// 3 = Building. A miner's `Harvester=` and an MCV's `DeploysInto=` (pointing
// at a `ConstructionYard=yes` building) come from rules. Stop/Guard (plus
// Sleep/None) with no movement is an idle harvester.
const CAT_INFANTRY: i64 = 0;
const CAT_VEHICLE: i64 = 1;
const UNIT_HARVESTER: i32 = 1;
const UNIT_MCV: i32 = 2;
const HARV_CACHE_SIZE: i32 = 128;
const MISSION_NONE: i64 = 255;
const MISSION_SLEEP: i64 = 0;
const MISSION_GUARD: i64 = 5;
const MISSION_STOP: i64 = 13;
const IDLE_REFRESH_SECONDS: f32 = 0.25;

// Top-left stats window: a small triangle button (down = closed, up = open)
// and a 10-row panel of own-building counts / captured tech-building status
// / total army size. Building classes are identified from the merged rules
// (`client_rules_get`) by their authoritative INI keys, cached per TechnoType
// ID, so modded and newly added factions need no rebuild.
const STATS_REFRESH_SECONDS: f32 = 0.25;
const STATS_BTN_X: i64 = 8;
const STATS_BTN_Y: i64 = 8;
const STATS_BTN_SIZE: i64 = 18;
const STATS_X: i64 = 8;
const STATS_Y: i64 = 30;
const STATS_W: i64 = 220;
const STATS_H: i64 = 172;
const STATS_ROWS: i32 = 10;
const STATS_ROW_H: i64 = 16;
const STATS_PAD_X: i64 = 8;
const STATS_PAD_Y: i64 = 6;
// Clickable rows (1..4) select all own buildings of that class; row 9
// ("总兵力") selects all own units.
const STATS_FIRST_CLICK_ROW: i32 = 1;
const STATS_LAST_CLICK_ROW: i32 = 4;
const STATS_TOTAL_UNITS_ROW: i32 = 9;
const STATS_BOX_COUNT: i32 = 5; // rows 1..4 + row 9 have a clickable outline
const TYPE_CACHE_SIZE: i32 = 256;
// Categories in the same order as the nine rows / bit positions.
const BIT_YARD: u32 = 1 << 0;
const BIT_BARRACKS: u32 = 1 << 1;
const BIT_WAR_FACTORY: u32 = 1 << 2;
const BIT_SHIPYARD: u32 = 1 << 3;
const BIT_AIR_HQ: u32 = 1 << 4;
const BIT_OIL: u32 = 1 << 5;
const BIT_HOSPITAL: u32 = 1 << 6;
const BIT_REPAIR_SHOP: u32 = 1 << 7;
const BIT_TECH_AIRPORT: u32 = 1 << 8;
const CATEGORY_BUILDING: i64 = 3;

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
let harvVals: usize = 0;    // HARV_CACHE_SIZE bytes: 0 empty, else UNIT_* flags
let typeKeys: usize = 0;    // TYPE_CACHE_SIZE * 4 bytes: TechnoType IDs
let typeMasks: usize = 0;   // TYPE_CACHE_SIZE * 4 bytes: 9-bit building class mask
let statCounts: usize = 0;  // STATS_ROWS * 4 bytes: live counts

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

// Top HUD: pickaxe icon + idle/total harvester button just left of the sidebar,
// and lightning icon + power drain/output inside the sidebar right of Credits.
let nodeIdle: i64 = 0;
let nodePickIcon: i64 = 0;
let nodePower: i64 = 0;
let nodeBoltIcon: i64 = 0;
let cacheIdleLabel: u32 = 0;
let cachePowerLabel: u32 = 0;
let idleAccum: f32 = 0;
let idleCount: i32 = 0;
let totalHarvesters: i32 = 0;
let totalUnits: i32 = 0;
let cachedHouse: i64 = 0;

// Top-left stats toggle + window.
let nodeStatsToggle: i64 = 0;
let nodeStatsBg: i64 = 0;
let statsNodes: usize = 0;   // STATS_ROWS * 8 bytes
let statsBoxNodes: usize = 0; // STATS_BOX_COUNT * 8 bytes: clickable row outlines
let statsCache: usize = 0;   // STATS_ROWS * 4 bytes: label hashes
let cacheToggleArt: u32 = 0;
let cacheStatsVisible: i32 = -1;
let statsOpen: bool = false;
let statsAccum: f32 = 0;

// Caches (avoid rewriting unchanged node properties every frame).
let cacheMode: i32 = -1;      // 0 = single, 1 = multi, 2 = hidden
let cacheVisible: i32 = -1;   // single panel visibility
let cacheSingleArt: u32 = 0;
let cacheTitle: u32 = 0;
let cacheCount: u32 = 0;
let cacheSubtitle: u32 = 0;
let cacheFill: i32 = -1;
let cacheHpTint: i64 = -1;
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
  typeKeys = heap.alloc(TYPE_CACHE_SIZE * 4);
  typeMasks = heap.alloc(TYPE_CACHE_SIZE * 4);
  statCounts = heap.alloc(STATS_ROWS * 4);
  statsNodes = heap.alloc(STATS_ROWS * 8);
  statsBoxNodes = heap.alloc(STATS_BOX_COUNT * 8);
  statsCache = heap.alloc(STATS_ROWS * 4);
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
  let pipOff = slotsCache + slot * SLOT_CACHE_STRIDE + 24;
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
  cacheHpTint = -1;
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

/// A top-edge node anchored to the right side (Hold=2): X runs left from the
/// right edge, Y runs down from the top edge.
function placeTop(kind: i32, x: i64, y: i64, w: i64, h: i64, backdrop: i64): i64 {
  let p = bufProps;
  store<i32>(p, P_HOLD); store<i32>(p + 4, 0); store<i64>(p + 8, HOLD_TOP_RIGHT);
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

/// A top-left node (Hold=0): X runs right from the left edge, Y runs down
/// from the top edge.
function placeTopLeft(kind: i32, x: i64, y: i64, w: i64, h: i64, backdrop: i64): i64 {
  let p = bufProps;
  store<i32>(p, P_HOLD); store<i32>(p + 4, 0); store<i64>(p + 8, HOLD_TOP_LEFT);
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

/// Top HUD: pickaxe + idle/total harvesters, just left of the 168px sidebar,
/// and lightning + power drain/output inside the sidebar right of Credits.
/// The two symbols are small pixel PNGs because the engine fonts lack U+26CF
/// and U+26A1 glyphs.
function buildTopHud(): void {
  if (nodeIdle != 0) return;
  nodePickIcon = placeTop(KIND_IMAGE, 214, 8, 16, 16, 0);
  if (nodePickIcon != 0) {
    setArtLiteral(nodePickIcon, "pick_icon.png");
    client_set(nodePickIcon, P_CLICKABLE, 1);
  }
  nodeIdle = placeTop(KIND_TEXT, 172, 8, 38, 18, 1);
  if (nodeIdle != 0) client_set(nodeIdle, P_CLICKABLE, 1);
  nodeBoltIcon = placeTop(KIND_IMAGE, 52, 8, 12, 14, 0);
  if (nodeBoltIcon != 0) setArtLiteral(nodeBoltIcon, "bolt_icon.png");
  nodePower = placeTop(KIND_TEXT, 4, 8, 48, 18, 1);
  refreshIdleLabel();
  refreshPowerLabel();
}

function refreshIdleLabel(): void {
  if (nodeIdle == 0) return;
  textLen = 0;
  // Green when every harvester is busy (0 idle), red whenever any is idle.
  emitColor(idleCount == 0 ? HP_GREEN : COL_LOW_POWER);
  emitNum(<i64>idleCount);
  emitColor(COL_VALUE);
  emitByte(47); // '/'
  emitNum(<i64>totalHarvesters);
  cacheIdleLabel = setTextCached(nodeIdle, cacheIdleLabel);
}

/// Resolve the local player's house reference by reading `Owner` off any
/// self-owned object (SeatHouse is 0 for mod modules). Cached across frames.
function localHouse(): i64 {
  if (cachedHouse != 0 && getProp(cachedHouse, P_POWER_OUTPUT) >= 0) return cachedHouse;
  let q = bufQuery;
  store<i32>(q, 0);                  // scope = 0 (objects)
  store<i32>(q + 4, 0);              // area = 0 (map)
  store<i64>(q + 8, 0);
  store<i32>(q + 16, 0);
  store<i32>(q + 20, 0);
  store<i64>(q + 24, 0);
  store<i64>(q + 32, 0);
  store<i64>(q + 40, 0);
  store<i32>(q + 56, 1);             // clause_count = 1
  store<i32>(q + 60, 0);
  store<u8>(q + 64, 0); store<u8>(q + 65, 0); store<u8>(q + 66, 0); store<u8>(q + 67, 0);
  store<i32>(q + 68, P_RELATION); store<i64>(q + 72, 0); // RELATION_SELF
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 80, bufOut, 8, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let owner = getProp(load<i64>(bufOut + i * 8), P_OWNER);
      if (owner > 0) {
        cachedHouse = owner;
        return owner;
      }
    }
    if (next == 0) break;
    after = next;
  }
  return 0;
}

/// `PowerDrain / PowerOutput` for the local house, read from the sim's power
/// totals. Colour follows the retail RA2 power meter: green with ample spare
/// capacity (load <= 75%), yellow when approaching the limit (75% < load <
/// 100%), red when demand meets or exceeds supply (load >= 100%).
function refreshPowerLabel(): void {
  if (nodePower == 0) return;
  let house = localHouse();
  let drain = house != 0 ? getProp(house, P_POWER_DRAIN) : 0;
  let output = house != 0 ? getProp(house, P_POWER_OUTPUT) : 0;
  if (drain < 0) drain = 0;
  if (output < 0) output = 0;
  let tint: i64 = COL_LOW_POWER;
  if (drain == 0 || (output > 0 && drain * 4 <= output * 3)) {
    tint = HP_GREEN;
  } else if (output > 0 && drain < output) {
    tint = HP_YELLOW;
  }
  textLen = 0;
  emitColor(tint);
  emitNum(drain);
  emitColor(COL_VALUE);
  emitByte(47); // '/'
  emitNum(output);
  cachePowerLabel = setTextCached(nodePower, cachePowerLabel);
}

/// Classify TechnoType `tyId` as harvester (`Harvester=yes`) and/or mobile
/// construction yard (`DeploysInto` pointing at a `ConstructionYard=yes`
/// building). Cached per type from the same merged rules the engine uses, so
/// new units and modded factions need no rebuild.
function classifyUnitType(tyId: i32): i32 {
  let empty = -1;
  for (let i: i32 = 0; i < HARV_CACHE_SIZE; i++) {
    let k = <i32>load<u32>(harvKeys + i * 4);
    if (k == tyId) return <i32>load<u8>(harvVals + i);
    if (k == 0 && empty < 0) empty = i;
  }
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    let n = load<i32>(bufScratch + 8);
    if (n > 0 && n <= 64) typeLen = n;
  }
  let flags: i32 = 0;
  if (typeLen > 0) {
    if (typeRulesBool(bufTmp, typeLen, "Harvester", 9)) flags |= UNIT_HARVESTER;
    let depLen = typeRulesVal(bufTmp, typeLen, "DeploysInto", 11);
    if (depLen > 0) {
      // bufTmp + 96 holds the trimmed deployment target (e.g. GACNST).
      writeKey(bufScratch + 40, "ConstructionYard", 16);
      let n = rulesVal(bufTmp + 96, depLen, bufScratch + 40, 16, bufTmp + 192, 16);
      if (n > 0) {
        let b = load<u8>(bufTmp + 192);
        if (b == 121 || b == 89 || b == 49) flags |= UNIT_MCV; // 'y', 'Y', '1'
      }
    }
  }
  if (empty >= 0) {
    store<u32>(harvKeys + empty * 4, <u32>tyId);
    store<u8>(harvVals + empty, <u8>flags);
  }
  return flags;
}

/// Count this player's infantry + vehicles (excluding harvesters and MCVs),
/// harvesters, and idle harvesters in one pass over both categories. `collect`
/// mode: 0 = count only, 1 = collect idle harvesters, 2 = collect all own
/// infantry/tanks except harvesters and MCVs into `bufHandles` for SELECT.
/// Returns the number of handles collected.
function scanIdleHarvesters(collect: i32): i32 {
  idleCount = 0;
  totalHarvesters = 0;
  totalUnits = 0;
  let collected: i32 = 0;
  let q = bufQuery;
  store<i32>(q, 0);                  // scope = 0 (objects)
  store<i32>(q + 4, 0);              // area = 0 (map)
  store<i64>(q + 8, 0);
  store<i32>(q + 16, 0);
  store<i32>(q + 20, 0);
  store<i64>(q + 24, 0);
  store<i64>(q + 32, 0);
  store<i64>(q + 40, 0);
  store<i32>(q + 56, 2);             // clause_count = 2 (fixed ABI)
  store<i32>(q + 60, 0);
  store<u8>(q + 64, 0); store<u8>(q + 65, 0); store<u8>(q + 66, 0); store<u8>(q + 67, 0);
  store<i32>(q + 68, P_RELATION); store<i64>(q + 72, 0); // RELATION_SELF
  // Repeat RELATION_SELF so both infantry (0) and vehicles (1) come back in
  // one query; Category is filtered per object in the loop.
  store<u8>(q + 80, 0); store<u8>(q + 81, 0); store<u8>(q + 82, 0); store<u8>(q + 83, 0);
  store<i32>(q + 84, P_RELATION); store<i64>(q + 88, 0);
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 96, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let unit = load<i64>(bufOut + i * 8);
      let cat = getProp(unit, P_CATEGORY);
      if (cat != CAT_INFANTRY && cat != CAT_VEHICLE) continue;
      let tyId = <i32>getProp(unit, P_TYPE);
      let flags = tyId >= 0 ? classifyUnitType(tyId) : 0;
      if ((flags & UNIT_HARVESTER) != 0) {
        totalHarvesters++;
        if (getProp(unit, P_MOVING) != 0) continue;
        let mission = getProp(unit, P_MISSION);
        if (mission == MISSION_NONE || mission == MISSION_SLEEP
            || mission == MISSION_GUARD || mission == MISSION_STOP) {
          if (collect == 1 && idleCount < MAX_SELECT_HANDLES) {
            store<i64>(bufHandles + idleCount * 8, unit);
          }
          idleCount++;
        }
        continue;
      }
      if ((flags & UNIT_MCV) != 0) continue;
      totalUnits++;
      if (collect == 2 && collected < MAX_SELECT_HANDLES) {
        store<i64>(bufHandles + collected * 8, unit);
        collected++;
      }
    }
    if (next == 0) break;
    after = next;
  }
  if (collect == 2) return collected;
  if (collect == 1) return idleCount < MAX_SELECT_HANDLES ? idleCount : MAX_SELECT_HANDLES;
  return 0;
}

// ------------------------------------------------------------ Stats window
/// Trim whitespace from a rules value in place, returning its new length.
function trimRules(outPtr: usize, n: i32): i32 {
  let start: i32 = 0;
  let end: i32 = n;
  while (start < end) {
    let b = load<u8>(outPtr + start);
    if (b != 32 && b != 9) break;
    start++;
  }
  while (end > start) {
    let b = load<u8>(outPtr + end - 1);
    if (b != 32 && b != 9 && b != 10 && b != 13) break;
    end--;
  }
  let len = end - start;
  for (let i: i32 = 0; i < len; i++) {
    store<u8>(outPtr + i, load<u8>(outPtr + start + i));
  }
  return len;
}

/// Read a trimmed rules value for TechnoType `secPtr` into `bufTmp + 96` (64 B).
function typeRulesVal(secPtr: usize, secLen: i32, key: string, keyLen: i32): i32 {
  writeKey(bufScratch + 24, key, keyLen);
  let n = rulesVal(secPtr, secLen, bufScratch + 24, keyLen, bufTmp + 96, 64);
  return n > 0 ? trimRules(bufTmp + 96, n > 64 ? 64 : n) : 0;
}

function typeRulesBool(secPtr: usize, secLen: i32, key: string, keyLen: i32): bool {
  let n = typeRulesVal(secPtr, secLen, key, keyLen);
  if (n == 0) return false;
  let b = load<u8>(bufTmp + 96);
  return b == 121 || b == 89 || b == 49; // 'y', 'Y', '1'
}

function typeRulesInt(secPtr: usize, secLen: i32, key: string, keyLen: i32): i64 {
  let n = typeRulesVal(secPtr, secLen, key, keyLen);
  let v: i64 = 0;
  let start: i32 = 0;
  if (n > 0 && load<u8>(bufTmp + 96) == 45) start = 1;
  for (let i: i32 = start; i < n; i++) {
    let b = load<u8>(bufTmp + 96 + i);
    if (b < 48 || b > 57) break;
    v = v * 10 + <i64>(b - 48);
  }
  return start == 1 ? -v : v;
}

function typeRulesEq(secPtr: usize, secLen: i32, key: string, keyLen: i32, word: string): bool {
  let n = typeRulesVal(secPtr, secLen, key, keyLen);
  return n > 0 && valEquals(bufTmp + 96, n, word);
}

/// Nine-bit building class mask from the type's authoritative rules keys:
/// ConstructionYard, Factory, WeaponsFactory/Naval, ProduceCashAmount,
/// InfantryGainSelfHeal / Hospital, UnitsGainSelfHeal, CaptureEvaEvent,
/// SuperWeapon. Cached per TechnoType so rules_get is paid once per type.
function classifyType(tyId: i32): u32 {
  for (let i: i32 = 0; i < TYPE_CACHE_SIZE; i++) {
    if (<i32>load<u32>(typeKeys + i * 4) == tyId) {
      return load<u32>(typeMasks + i * 4);
    }
  }
  let empty: i32 = -1;
  for (let i: i32 = 0; i < TYPE_CACHE_SIZE; i++) {
    if (load<u32>(typeKeys + i * 4) == 0 && empty < 0) empty = i;
  }
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    let n = load<i32>(bufScratch + 8);
    if (n > 0 && n <= 64) typeLen = n;
  }
  let mask: u32 = 0;
  if (typeLen > 0) {
    let sec = bufTmp;
    let isInfantryFactory = typeRulesEq(sec, typeLen, "Factory", 7, "infantrytype");
    let isAirFactory = typeRulesEq(sec, typeLen, "Factory", 7, "aircrafttype");
    let isUnitFactory = typeRulesEq(sec, typeLen, "Factory", 7, "unittype");
    let isNaval = typeRulesBool(sec, typeLen, "Naval", 5);
    let isWeaponsFactory = typeRulesBool(sec, typeLen, "WeaponsFactory", 14);

    if (typeRulesBool(sec, typeLen, "ConstructionYard", 16)) mask |= BIT_YARD;
    if (isInfantryFactory) mask |= BIT_BARRACKS;
    if (isWeaponsFactory) {
      mask |= isNaval ? BIT_SHIPYARD : BIT_WAR_FACTORY;
    } else if (isUnitFactory && isNaval) {
      mask |= BIT_SHIPYARD;
    }
    if (isAirFactory) mask |= BIT_AIR_HQ;
    if (typeRulesInt(sec, typeLen, "ProduceCashAmount", 17) > 0) mask |= BIT_OIL;
    if (typeRulesInt(sec, typeLen, "InfantryGainSelfHeal", 20) > 0
        || typeRulesBool(sec, typeLen, "Hospital", 8)) mask |= BIT_HOSPITAL;
    if (typeRulesInt(sec, typeLen, "UnitsGainSelfHeal", 17) > 0) mask |= BIT_REPAIR_SHOP;

    let evaLen = typeRulesVal(sec, typeLen, "CaptureEvaEvent", 15);
    if (evaLen > 0) {
      let eva = bufTmp + 96;
      if (valEquals(eva, evaLen, "eva_oilrefinerycaptured")) mask |= BIT_OIL;
      else if (valEquals(eva, evaLen, "eva_hospitalcaptured")) mask |= BIT_HOSPITAL;
      else if (valEquals(eva, evaLen, "eva_machineshopcaptured")) mask |= BIT_REPAIR_SHOP;
      else if (valEquals(eva, evaLen, "eva_airfieldcaptured")) mask |= BIT_TECH_AIRPORT;
    }
    if ((mask & (BIT_AIR_HQ | BIT_TECH_AIRPORT)) == 0
        && typeRulesEq(sec, typeLen, "SuperWeapon", 11, "paradropspecial")) {
      mask |= BIT_TECH_AIRPORT;
    }
  }
  if (empty >= 0) {
    store<u32>(typeKeys + empty * 4, <u32>tyId);
    store<u32>(typeMasks + empty * 4, mask);
  }
  return mask;
}

/// Scan all own buildings (`Relation=0`, `Category=3`), tallying the nine rows.
/// When `collectCat` is 0..3 (barracks, war factory, shipyard, air HQ), also
/// collects those live building handles into `bufHandles` for SELECT.
function scanBuildings(collectCat: i32): i32 {
  for (let i: i32 = 0; i < STATS_ROWS; i++) store<i32>(statCounts + i * 4, 0);
  let collected: i32 = 0;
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
  store<i32>(q + 84, P_CATEGORY); store<i64>(q + 88, CATEGORY_BUILDING);
  let after: i64 = 0;
  while (true) {
    store<i64>(q + 48, after);
    if (client_find(q, 96, bufOut, 64, bufOut + 512) != 0) break;
    let n = load<i32>(bufOut + 512);
    let next = load<i64>(bufOut + 520);
    for (let i: i32 = 0; i < n; i++) {
      let b = load<i64>(bufOut + i * 8);
      let tyId = <i32>getProp(b, P_TYPE);
      if (tyId < 0) continue;
      let mask = classifyType(tyId);
      for (let bit: i32 = 0; bit < STATS_ROWS; bit++) {
        if ((mask & (<u32>1 << bit)) == 0) continue;
        store<i32>(statCounts + bit * 4, load<i32>(statCounts + bit * 4) + 1);
        if (collectCat >= 0 && bit == collectCat + STATS_FIRST_CLICK_ROW
            && collected < MAX_SELECT_HANDLES) {
          store<i64>(bufHandles + collected * 8, b);
          collected++;
        }
      }
    }
    if (next == 0) break;
    after = next;
  }
  return collected;
}

function statsRowNode(row: i32): i64 {
  return load<i64>(statsNodes + row * 8);
}

function buildStatsPanel(): void {
  if (nodeStatsToggle != 0) return;
  nodeStatsToggle = placeTopLeft(KIND_IMAGE, STATS_BTN_X, STATS_BTN_Y,
                                 STATS_BTN_SIZE, STATS_BTN_SIZE, 1);
  if (nodeStatsToggle == 0) return;
  client_set(nodeStatsToggle, P_VISIBLE, 1);
  client_set(nodeStatsToggle, P_CLICKABLE, 1);
  nodeStatsBg = placeTopLeft(KIND_IMAGE, STATS_X, STATS_Y, STATS_W, STATS_H, 0);
  if (nodeStatsBg == 0) return;
  setArtLiteral(nodeStatsBg, "stats_bg.png");
  client_set(nodeStatsBg, P_VISIBLE, 0);
  for (let row: i32 = 0; row < STATS_ROWS; row++) {
    let clickable = (row >= STATS_FIRST_CLICK_ROW && row <= STATS_LAST_CLICK_ROW)
                    || row == STATS_TOTAL_UNITS_ROW;
    if (clickable) {
      // Outline wraps only the label text, leaving the number outside the box.
      // "总空指部" is 4 CJK chars; the other clickable rows are 3 chars.
      let fourChars = row == 4;
      let box = placeTopLeft(KIND_IMAGE, STATS_X + STATS_PAD_X,
                             STATS_Y + STATS_PAD_Y + <i64>row * STATS_ROW_H + 1,
                             fourChars ? 64 : 50, STATS_ROW_H - 2, 0);
      if (box != 0) setArtLiteral(box, fourChars ? "row_box_4.png" : "row_box_3.png");
      let slot = row == STATS_TOTAL_UNITS_ROW
                 ? STATS_BOX_COUNT - 1 : row - STATS_FIRST_CLICK_ROW;
      store<i64>(statsBoxNodes + slot * 8, box);
      if (box != 0) client_set(box, P_VISIBLE, 0);
    }
    let node = placeTopLeft(KIND_TEXT, STATS_X + STATS_PAD_X,
                            STATS_Y + STATS_PAD_Y + <i64>row * STATS_ROW_H,
                            STATS_W - STATS_PAD_X * 2, STATS_ROW_H, 0);
    store<i64>(statsNodes + row * 8, node);
    if (clickable) client_set(node, P_CLICKABLE, 1);
    client_set(node, P_VISIBLE, 0);
  }
  setStatsVisible(false);
}

function setStatsVisible(open: bool): void {
  let want: i32 = open ? 1 : 0;
  if (cacheStatsVisible == want) return;
  cacheStatsVisible = want;
  statsOpen = open;
  textLen = 0;
  emitStr(open ? "arrow_up.png" : "arrow_down.png");
  cacheToggleArt = setArtCached(nodeStatsToggle, cacheToggleArt);
  client_set(nodeStatsBg, P_VISIBLE, want);
  for (let i: i32 = 0; i < STATS_BOX_COUNT; i++) {
    let box = load<i64>(statsBoxNodes + i * 8);
    if (box != 0) client_set(box, P_VISIBLE, want);
  }
  for (let row: i32 = 0; row < STATS_ROWS; row++) {
    client_set(statsRowNode(row), P_VISIBLE, want);
  }
  if (open) {
    statsAccum = STATS_REFRESH_SECONDS; // force an immediate refresh
  }
}

/// `是否占据` is shown as a deep-green ✓ when owned, deep-red × when not.
function emitOwned(yes: bool): void {
  emitColor(yes ? COL_OWNED : COL_NOT_OWNED);
  emitStr(yes ? "\u2713" : "\u00D7"); // ✓ / ×
}

function emitStatsLabel(row: i32): void {
  if (row == 0) emitStr("\u603b\u57fa\u5730   ");          // 总基地
  else if (row == 1) emitStr("\u603b\u5175\u8425   ");     // 总兵营
  else if (row == 2) emitStr("\u603b\u91cd\u5de5   ");     // 总重工
  else if (row == 3) emitStr("\u603b\u8239\u5382   ");     // 总船厂
  else if (row == 4) emitStr("\u603b\u7a7a\u6307\u90e8 "); // 总空指部
  else if (row == 5) emitStr("\u6cb9\u7530\u5360\u9886 "); // 油田占领
  else if (row == 6) emitStr("\u5360\u636e\u533b\u9662 "); // 占据医院
  else if (row == 7) emitStr("\u79d1\u6280\u7ef4\u4fee\u5382 "); // 科技维修厂
  else if (row == 8) emitStr("\u79d1\u6280\u673a\u573a "); // 科技机场
  else if (row == 9) emitStr("\u603b\u5175\u529b   ");     // 总兵力
}

function refreshStatsLabels(): void {
  if (!statsOpen) return;
  for (let row: i32 = 0; row < STATS_ROWS; row++) {
    let clickable = (row >= STATS_FIRST_CLICK_ROW && row <= STATS_LAST_CLICK_ROW)
                    || row == STATS_TOTAL_UNITS_ROW;
    textLen = 0;
    emitColor(COL_STATS_LABEL);
    emitStatsLabel(row);
    let c = row == 9 ? totalUnits : load<i32>(statCounts + row * 4);
    if (row >= 6 && row <= 8) {
      emitOwned(c > 0);
    } else {
      emitColor(clickable ? COL_RANK : COL_VALUE);
      emitNum(<i64>c);
    }
    let h = fnv(bufText, textLen);
    let cached = load<u32>(statsCache + row * 4);
    if (cached != h && client_set_bytes(statsRowNode(row), P_LABEL, bufText, textLen) == 0) {
      store<u32>(statsCache + row * 4, h);
    }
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
  client_set(nodeHpBar, P_TINT, HP_GREEN);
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
  // Lavender experience bar directly under the HP bar, and the game's own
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
    client_set(hp, P_TINT, HP_GREEN);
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

/// Retail RA2 health condition bands ([AudioVisual] ConditionYellow=50%,
/// ConditionRed=25%); drives both the HP bar tint and the HP number colour.
function healthTint(percent: i32): i64 {
  if (percent <= 25) return HP_RED;
  if (percent <= 50) return HP_YELLOW;
  return HP_GREEN;
}

/// The engine's `Experience` is in percent (100 = veteran, 200 = elite);
/// map 0..200 onto a 0..100 bar so the lavender bar shows progress to elite.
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
  emitColor(COL_PANEL_LABEL);
  emitStr(categoryName(getProp(unit, P_CATEGORY)));
  emitStr(" / ");
  emitColor(rank >= 1 ? COL_RANK : COL_PANEL_LABEL);
  emitStr(rankName(rank));
  emitColor(COL_PANEL_LABEL);
  emitStr(" / ");
  emitColor(COL_VALUE);
  for (let i: i32 = 0; i < typeLen; i++) emitByte(load<u8>(bufTmp + i));
  cacheSubtitle = setTextCached(nodeSubtitle, cacheSubtitle);

  // Health (RA2 condition colour) and lavender experience bars, plus the HP line.
  let percent = healthPercent(unit);
  let tint = healthTint(percent);
  if (cacheHpTint != tint && client_set(nodeHpBar, P_TINT, tint) == 0) {
    cacheHpTint = tint;
  }
  if (cacheFill != percent && client_set(nodeHpBar, P_FILL, <i64>percent) == 0) {
    cacheFill = percent;
  }
  let xpPercent = experiencePercent(unit);
  if (cacheXpFill != xpPercent && client_set(nodeXpBar, P_FILL, <i64>xpPercent) == 0) {
    cacheXpFill = xpPercent;
  }

  textLen = 0;
  emitColor(COL_PANEL_LABEL);
  emitStr("HP ");
  emitColor(tint);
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
    emitColor(COL_PANEL_LABEL);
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
  emitColor(COL_PANEL_LABEL);
  let weapon = getProp(unit, P_PRIMARY_WEAPON);
  if (weapon >= 0) {
    let damage = getWeaponProp(<i32>weapon, P_DAMAGE);
    if (damage >= 0) {
      emitStr("\u706b\u529b ");
      emitColor(COL_VALUE);
      emitNum(damage);
      emitColor(COL_PANEL_LABEL);
      emitStr("  ");
    }
    let range = getWeaponProp(<i32>weapon, P_RANGE);
    if (range >= 0) {
      emitStr("\u5c04\u7a0b ");
      emitColor(COL_VALUE);
      emitNum(range / 256);
      emitColor(COL_PANEL_LABEL);
      emitStr("  ");
    }
  }
  let speed = getTypeProp(tyId, P_SPEED);
  if (speed >= 0) {
    emitStr("\u901f\u5ea6 ");
    emitColor(COL_VALUE);
    emitNum(speed);
    emitColor(COL_PANEL_LABEL);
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
  emitColor(COL_PANEL_LABEL);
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
    emitColor(COL_PANEL_LABEL);
    emitStr("  ");
  }
  let storage = getProp(unit, P_STORAGE);
  if (storage >= 0) {
    emitStr("\u8f7d\u77ff ");
    emitColor(COL_VALUE);
    emitNum(storage);
    emitColor(COL_PANEL_LABEL);
    emitStr("  ");
  }
  let passengers = getProp(unit, P_PASSENGER_COUNT);
  if (passengers >= 0) {
    emitStr("\u8f7d\u5458 ");
    emitColor(COL_VALUE);
    emitNum(passengers);
    emitColor(COL_PANEL_LABEL);
    emitStr("  ");
  }
  let output = getTypeProp(tyId, P_POWER_OUTPUT);
  if (output >= 0) {
    emitStr("\u7535\u529b +");
    emitColor(COL_VALUE);
    emitNum(output);
    emitColor(COL_PANEL_LABEL);
    emitStr("  ");
  }
  let drain = getTypeProp(tyId, P_POWER_DRAIN);
  if (drain >= 0) {
    emitStr("\u8017\u7535 -");
    emitColor(COL_VALUE);
    emitNum(drain);
    emitColor(COL_PANEL_LABEL);
    emitStr("  ");
  }
  let exp = getProp(unit, P_EXPERIENCE);
  if (exp >= 0) {
    emitStr("\u7ecf\u9a8c ");
    emitColor(XP_TINT); // match the lavender experience bar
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
  let pipOff = cacheOff + 24;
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
  emitColor(COL_PANEL_LABEL);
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
    let cTint = <i32>load<u32>(cacheOff + 20);

    let hArt = setTypeCameo(slotNode(i, 0), cArt, bufTmp, typeLen, SLOT_ART_W, SLOT_ART_H);
    if (hArt != cArt) store<u32>(cacheOff, hArt);

    let percent = healthPercent(unit);
    let tint = <i32>healthTint(percent);
    if (cTint != tint && client_set(slotNode(i, 1), P_TINT, <i64>tint) == 0) {
      store<u32>(cacheOff + 20, <u32>tint);
    }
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
  emitColor(COL_PANEL_LABEL);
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
  buildTopHud();
  buildStatsPanel();
  scanIdleHarvesters(0);
  refreshIdleLabel();
  refreshPowerLabel();
}

export function client_on_events(ptr: usize, count: i32): void {
  ensureBuffers();
  for (let i: i32 = 0; i < count; i++) {
    let rec = ptr + <usize>i * 32;
    if (load<i32>(rec) != EV_CLICK) continue;
    if (load<i32>(rec + 20) != -1) continue; // list-row value; we have no lists
    let clicked = load<i64>(rec + 8);
    if ((nodeIdle != 0 && clicked == nodeIdle)
        || (nodePickIcon != 0 && clicked == nodePickIcon)) {
      let n = scanIdleHarvesters(1);
      refreshIdleLabel();
      if (n > 0) emitSelect(bufHandles, n);
      continue;
    }
    if (nodeStatsToggle != 0 && clicked == nodeStatsToggle) {
      setStatsVisible(!statsOpen);
      if (statsOpen) {
        scanBuildings(-1);
        refreshStatsLabels();
      }
      continue;
    }
    if (statsOpen) {
      let hitRow: i32 = -1;
      for (let row: i32 = STATS_FIRST_CLICK_ROW; row <= STATS_TOTAL_UNITS_ROW; row++) {
        if (statsRowNode(row) == clicked) { hitRow = row; break; }
      }
      if (hitRow == STATS_TOTAL_UNITS_ROW) {
        let n = scanIdleHarvesters(2);
        if (n > 0) emitSelect(bufHandles, n);
        continue;
      }
      if (hitRow >= STATS_FIRST_CLICK_ROW && hitRow <= STATS_LAST_CLICK_ROW) {
        let n = scanBuildings(hitRow - STATS_FIRST_CLICK_ROW);
        if (n > 0) emitSelect(bufHandles, n);
        continue;
      }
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
  buildTopHud();
  buildStatsPanel();
  idleAccum += dt;
  if (idleAccum >= IDLE_REFRESH_SECONDS) {
    idleAccum = 0;
    scanIdleHarvesters(0);
    refreshIdleLabel();
    refreshPowerLabel();
  }
  if (statsOpen) {
    statsAccum += dt;
    if (statsAccum >= STATS_REFRESH_SECONDS) {
      statsAccum = 0;
      scanBuildings(-1);
      refreshStatsLabels();
    }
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
