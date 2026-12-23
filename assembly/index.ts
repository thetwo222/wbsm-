import { CAMEO_BLOB, CAMEO_COUNT } from "./cameo_table";

const CAMEO_POOL: usize = CAMEO_BLOB + 4 + CAMEO_COUNT * 12;

// VERA20K client module (ui.wasm): bottom-left selected-unit panel.
// Written in AssemblyScript: compiles to Wasm in ~0.5 s with `npm run build`.
//
// Portraits come straight from the game's own sidebar cameo SHPs (cameo.mix)
// via `Art=<NAME>ICON.SHP`, so no exported PNG files are needed.
// All host calls go through the `vera:client@1.0` import module; no simulation
// imports, no start section, no Wasm GC / reference types.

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

// ------------------------------------------------------------------- Consts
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
const P_HEIGHT: i32 = 93;
const P_RANK: i32 = 14;
const P_EXPERIENCE: i32 = 15;
const P_AMMO: i32 = 16;
const P_STORAGE: i32 = 17;
const P_PASSENGER_COUNT: i32 = 19;
const P_ARMOR: i32 = 29;
const P_PRIMARY_WEAPON: i32 = 50;
const P_SELECTED: i32 = 31;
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
const P_HOLD: i32 = 154;
const P_VISIBLE: i32 = 156;
const P_FILL: i32 = 163;
const P_BACKDROP: i32 = 229;

// Scratch slots inside bufTmp (256 bytes): [0..64) type id, [64..160) UIName,
// [160..208) resolved cameo stem, [208..256) rules/table lookup buffer.
const STEM_OUT: usize = 160;
const STEM_TMP: usize = 208;
const STEM_CAP: i32 = 48;

// Per-type cameo cache: 16 direct-mapped entries of [u32 tyId, u32 len, 48 bytes stem].
const TYPE_CACHE_SLOTS: i32 = 16;
const TYPE_CACHE_ENTRY: usize = 56;

const KIND_TYPE: i64 = 1 << 48;
const NAME_KIND_TECHNO_TYPE: i32 = 0;
const NAME_KIND_WEAPON: i32 = 1;
const NAME_KIND_ARMOR: i32 = 8;

// Panel geometry (Hold=6 is BottomLeft: Y from the battlefield bottom edge).
const PANEL_X: i64 = 10;
const PANEL_Y: i64 = 40;
const PANEL_WIDTH: i64 = 260;
const PANEL_HEIGHT: i64 = 124;

// Multi-selection grid: 6 columns x 4 rows, one cameo + one HP bar per unit.
const MULTI_WIDTH: i64 = 340;
const MULTI_HEIGHT: i64 = 226;
const MULTI_COLS: i32 = 6;
const MULTI_ROWS: i32 = 4;
const SLOT_COUNT: i32 = MULTI_COLS * MULTI_ROWS;
const SLOT_W: i64 = 54;
const SLOT_H: i64 = 54;
const SLOT_ART_W: i64 = 48;
const SLOT_ART_H: i64 = 36;
const SLOT_BAR_W: i64 = 48;
const SLOT_BAR_H: i64 = 6;
const SLOT_NODES: i32 = 3; // cameo image, HP bar, qty text
// When more than this many units are selected the grid cannot show one
// cameo + HP bar per unit; switch to per-type "cameo xN" aggregation.
const AGGREGATE_THRESHOLD: i32 = SLOT_COUNT;

// ------------------------------------------------------------------ Buffers
// Allocated once in client_init so the module has no Wasm start section.
let bufText: usize = 0;     // 512 bytes: text / art-name builder
let bufTmp: usize = 0;      // 256 bytes: type name / rules values
let bufQuery: usize = 0;    // 80 bytes: Query + 1 Clause
let bufOut: usize = 0;      // 528 bytes: 64 find results + FindResult
let bufProps: usize = 0;    // 80 bytes: 5 PropValues
let bufScratch: usize = 0;  // 32 bytes: scalar out / len_out / rules key
let bufDigits: usize = 0;   // 24 bytes: decimal conversion scratch
let bufUnits: usize = 0;    // 192 bytes: up to 24 selected unit refs
let slotsBase: usize = 0;   // 24 * 3 * 8 bytes: slot node handles
let slotsCache: usize = 0;  // 24 * 4 * 4 bytes: art hashes + bar fill / qty hash
let typeCache: usize = 0;   // 16 * 56 bytes: tyId -> resolved cameo stem
let aggTypes: usize = 0;    // 24 * 4 bytes: distinct TechnoType IDs in aggregate mode
let aggCounts: usize = 0;   // 24 * 4 bytes: unit counts per distinct type

let textLen: i32 = 0;

// Single-unit panel nodes.
let nodePanel: i64 = 0;
let nodeArtFallback: i64 = 0; // XXICON.SHP (always present)
let nodeArtType: i64 = 0;     // <TYPE>ICON.SHP
let nodeArtBase: i64 = 0;     // <UIName base>ICON.SHP
let nodeArtImage: i64 = 0;    // <Image=/Cameo=>ICON.SHP
let nodeTitle: i64 = 0;
let nodeCount: i64 = 0;
let nodeSubtitle: i64 = 0;
let nodeHpBar: i64 = 0;
let nodeStatsHp: i64 = 0;
let nodeStatsCombat: i64 = 0;
let nodeStatsExtra: i64 = 0;
const SINGLE_NODES: i32 = 12;
let singleNodes: usize = 0; // SINGLE_NODES * 8 bytes

// Multi-unit panel backdrop and count label.
let nodeMultiPanel: i64 = 0;
let nodeMultiCount: i64 = 0;

// Caches (avoid rewriting unchanged node properties every frame).
let cacheMode: i32 = -1;      // 0 = single, 1 = multi, 2 = hidden
let cacheVisible: i32 = -1;   // single panel visibility
let cacheArtType: u32 = 0;
let cacheArtBase: u32 = 0;
let cacheArtImage: u32 = 0;
let cacheTitle: u32 = 0;
let cacheCount: u32 = 0;
let cacheSubtitle: u32 = 0;
let cacheFill: i32 = -1;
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
  bufQuery = heap.alloc(80);
  bufOut = heap.alloc(528);
  bufProps = heap.alloc(80);
  bufScratch = heap.alloc(32);
  bufDigits = heap.alloc(24);
  bufUnits = heap.alloc(SLOT_COUNT * 8);
  slotsBase = heap.alloc(SLOT_COUNT * SLOT_NODES * 8);
  slotsCache = heap.alloc(SLOT_COUNT * 4 * 4);
  typeCache = heap.alloc(<usize>(TYPE_CACHE_SLOTS * TYPE_CACHE_ENTRY));
  aggTypes = heap.alloc(SLOT_COUNT * 4);
  aggCounts = heap.alloc(SLOT_COUNT * 4);
  singleNodes = heap.alloc(SINGLE_NODES * 8);
  // "XXICON.SHP" is the generic cameo every installation has.
  let fallback = "XXICON.SHP";
  for (let i: i32 = 0; i < 10; i++) store<u8>(bufScratch + 20 + i, <u8>fallback.charCodeAt(i));
}

// ------------------------------------------------------------- Text builder
function emitByte(b: u8): void {
  if (textLen < 512) store<u8>(bufText + textLen, b);
  textLen++;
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

function fnv(ptr: usize, len: i32): u32 {
  let h: u32 = 0x811C9DC5;
  for (let i: i32 = 0; i < len; i++) {
    h = (h ^ <u32>load<u8>(ptr + i)) * 0x01000193;
  }
  return h == 0 ? 1 : h;
}

/// FNV-1a over an uppercased INI identifier (matches gen_cameo_table.py).
function fnvUpper(ptr: usize, len: i32): u32 {
  let h: u32 = 0x811C9DC5;
  for (let i: i32 = 0; i < len; i++) {
    let b = load<u8>(ptr + i);
    if (b >= 97 && b <= 122) b -= 32;
    h = (h ^ <u32>b) * 0x01000193;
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

/// Build `<STEM>ICON.SHP` (or `<STEM>.SHP` when STEM already ends with ICON)
/// from a sanitized INI identifier.
function setCameoArt(node: i64, cacheVal: u32, stemPtr: usize, stemLen: i32): u32 {
  // Collect uppercase sanitized stem into a scratch area above the short
  // output name, so it can never overlap a source in bufTmp.
  let dst: usize = bufText + 256;
  let wrote: i32 = 0;
  for (let i: i32 = 0; i < stemLen; i++) {
    let b = load<u8>(stemPtr + i);
    let ch = (b >= 97 && b <= 122) ? b - 32 : b;
    let ok = (ch >= 65 && ch <= 90) || (ch >= 48 && ch <= 57) ||
             ch == 95 || ch == 45;
    if (ok && wrote < 40) {
      store<u8>(dst + wrote, ch);
      wrote++;
    }
  }
  if (wrote == 0) return cacheVal;
  let endsIcon = wrote >= 4 &&
    load<u8>(dst + wrote - 4) == 73 && load<u8>(dst + wrote - 3) == 67 &&
    load<u8>(dst + wrote - 2) == 79 && load<u8>(dst + wrote - 1) == 78;
  textLen = 0;
  for (let i: i32 = 0; i < wrote; i++) emitByte(load<u8>(dst + i));
  if (!endsIcon) emitStr("ICON");
  emitStr(".SHP");
  return setArtCached(node, cacheVal);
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

function setSlotVisible(slot: i32, visible: bool): void {
  let v: i64 = visible ? 1 : 0;
  client_set(slotNode(slot, 0), P_VISIBLE, v);
  client_set(slotNode(slot, 1), P_VISIBLE, visible && !cacheAggregate ? 1 : 0);
  client_set(slotNode(slot, 2), P_VISIBLE, visible && cacheAggregate ? 1 : 0);
}

/// Clear every cameo / bar / quantity cache so the next render rewrites all
/// node properties unconditionally (e.g. after the selection changes).
function clearSlotCaches(): void {
  for (let i: i32 = 0; i < SLOT_COUNT * 4; i++) store<u32>(slotsCache + i * 4, 0);
  for (let i: i32 = 0; i < TYPE_CACHE_SLOTS; i++) {
    store<u32>(typeCache + i * TYPE_CACHE_ENTRY, 0);
  }
}

/// Switch a shown grid between per-unit HP bars and per-type "xN" labels.
function setAggregate(agg: bool): void {
  if (cacheAggregate == agg) return;
  cacheAggregate = agg;
  clearSlotCaches();
  for (let i: i32 = 0; i < cacheMultiShown; i++) {
    client_set(slotNode(i, 1), P_VISIBLE, agg ? 0 : 1);
    client_set(slotNode(i, 2), P_VISIBLE, agg ? 1 : 0);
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
  // Creation order is paint order: background, then fallback cameo, then the
  // candidate cameos (most accurate last, so it covers the others).
  nodePanel = registerSingle(place(KIND_IMAGE, PANEL_X, PANEL_Y, PANEL_WIDTH, PANEL_HEIGHT, 0), 0);
  if (nodePanel == 0) {
    textLen = 0;
    emitStr("selection-panel: cannot create panel");
    client_log(bufText, textLen);
    return;
  }
  setArtLiteral(nodePanel, "panel_bg.png");
  nodeArtFallback = registerSingle(place(KIND_IMAGE, 16, 104, 64, 52, 0), 1);
  if (nodeArtFallback == 0) {
    textLen = 0;
    emitStr("selection-panel: cannot create portrait");
    client_log(bufText, textLen);
    return;
  }
  client_set_bytes(nodeArtFallback, P_ART, bufScratch + 20, 10);
  nodeArtType = registerSingle(place(KIND_IMAGE, 16, 104, 64, 52, 0), 2);
  nodeArtBase = registerSingle(place(KIND_IMAGE, 16, 104, 64, 52, 0), 3);
  nodeArtImage = registerSingle(place(KIND_IMAGE, 16, 104, 64, 52, 0), 4);

  nodeTitle = registerSingle(place(KIND_TEXT, 82, 141, 120, 18, 0), 5);
  nodeCount = registerSingle(place(KIND_TEXT, 204, 141, 58, 18, 0), 6);
  nodeSubtitle = registerSingle(place(KIND_TEXT, 82, 123, 180, 18, 0), 7);
  nodeStatsHp = registerSingle(place(KIND_TEXT, 82, 105, 180, 18, 0), 8);
  nodeHpBar = registerSingle(place(KIND_BAR, 16, 92, 246, 8, 0), 9);
  nodeStatsCombat = registerSingle(place(KIND_TEXT, 16, 70, 246, 20, 0), 10);
  nodeStatsExtra = registerSingle(place(KIND_TEXT, 16, 50, 246, 20, 0), 11);
  setSingleVisible(false);
}

function buildMultiPanel(): void {
  if (nodeMultiPanel != 0) return;
  nodeMultiPanel = place(KIND_IMAGE, PANEL_X, PANEL_Y, MULTI_WIDTH, MULTI_HEIGHT, 0);
  if (nodeMultiPanel == 0) return;
  setArtLiteral(nodeMultiPanel, "panel_multi_bg.png");
  nodeMultiCount = place(KIND_TEXT, PANEL_X + MULTI_WIDTH - 64, PANEL_Y + MULTI_HEIGHT - 22, 58, 18, 0);
  client_set(nodeMultiPanel, P_VISIBLE, 0);
  client_set(nodeMultiCount, P_VISIBLE, 0);

  for (let i: i32 = 0; i < SLOT_COUNT; i++) {
    let col = i % MULTI_COLS;
    let row = i / MULTI_COLS;
    let x = PANEL_X + 6 + <i64>col * SLOT_W;
    // Row 0 is the top row (Hold=6: larger Y is higher on screen).
    let y = PANEL_Y + <i64>(MULTI_ROWS - 1 - row) * SLOT_H + 10;
    let artX = x + 3;
    let artY = y + 18;
    let barX = x + 3;
    let barY = y + 10;
    let base = slotsBase + i * SLOT_NODES * 8;
    let img = place(KIND_IMAGE, artX, artY, SLOT_ART_W, SLOT_ART_H, 0);
    store<i64>(base, img);
    if (img == 0) continue;
    client_set_bytes(img, P_ART, bufScratch + 20, 10); // XXICON.SHP
    store<i64>(base + 8, place(KIND_BAR, barX, barY, SLOT_BAR_W, SLOT_BAR_H, 0));
    store<i64>(base + 16, place(KIND_TEXT, x + 3, y + 4, SLOT_BAR_W, 14, 0));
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

/// Resolve [TYPE] and [UIName base] data for cameo/stats lookup.
/// Returns the UIName base length in `baseLen` (0 when UIName has no CSF prefix).
function readTypeInfo(
  tyId: i32, typeLen: i32,
  baseOut: usize, keyBuf: usize
): i32 {
  writeKey(keyBuf, "UIName", 6);
  let uiLen = rulesVal(bufTmp, typeLen, keyBuf, 6, baseOut + 64, 96);
  let basePtr = baseOut + 64;
  let baseLen: i32 = 0;
  if (uiLen >= 5) {
    let p = 0;
    while (p + 4 < uiLen && (load<u8>(basePtr + p) != 78 || load<u8>(basePtr + p + 1) != 97 ||
                            load<u8>(basePtr + p + 2) != 109 || load<u8>(basePtr + p + 3) != 101 ||
                            load<u8>(basePtr + p + 4) != 58)) p++;
    if (p + 5 <= uiLen && load<u8>(basePtr + p) == 78) {
      basePtr = basePtr + p + 5;
      baseLen = uiLen - p - 5;
    }
  }
  return baseLen;
}

/// Look up `SECTION` in the baked artmd.ini cameo blob (binary search by
/// FNV-1a hash + byte compare). O(log n) with ~100 ops, no string runtime.
/// Writes the stem into `out` (up to `cap`) and returns its length, or 0.
function lookupCameo(ptr: usize, len: i32, out: usize, cap: i32): i32 {
  if (len <= 0) return 0;
  let h = fnvUpper(ptr, len);
  let lo: i32 = 0;
  let hi: i32 = CAMEO_COUNT - 1;
  while (lo <= hi) {
    let mid = (lo + hi) >> 1;
    let rec = CAMEO_BLOB + 4 + mid * 12;
    let rh = load<u32>(rec);
    if (rh == h) {
      let secLen = <i32>load<u8>(rec + 8);
      if (secLen == len) {
        let secOff = <i32>load<u16>(rec + 4);
        let ok = true;
        for (let i: i32 = 0; i < len; i++) {
          let b = load<u8>(ptr + i);
          if (b >= 97 && b <= 122) b -= 32;
          if (load<u8>(CAMEO_POOL + secOff + i) != b) {
            ok = false;
            break;
          }
        }
        if (ok) {
          let stemOff = <i32>load<u16>(rec + 6);
          let stemLen = <i32>load<u8>(rec + 9);
          if (stemLen > cap) stemLen = cap;
          for (let i: i32 = 0; i < stemLen; i++) {
            store<u8>(out + i, load<u8>(CAMEO_POOL + stemOff + i));
          }
          return stemLen;
        }
      }
      // Extremely rare FNV-1a collision: check adjacent records with the same hash.
      for (let step: i32 = -1; step <= 1; step += 2) {
        let j = mid + step;
        if (j < 0 || j >= CAMEO_COUNT) continue;
        let alt = CAMEO_BLOB + 4 + j * 12;
        if (load<u32>(alt) != h || <i32>load<u8>(alt + 8) != len) continue;
        let aOff = <i32>load<u16>(alt + 4);
        let same = true;
        for (let i: i32 = 0; i < len; i++) {
          let b = load<u8>(ptr + i);
          if (b >= 97 && b <= 122) b -= 32;
          if (load<u8>(CAMEO_POOL + aOff + i) != b) { same = false; break; }
        }
        if (same) {
          let stemOff = <i32>load<u16>(alt + 6);
          let stemLen = <i32>load<u8>(alt + 9);
          if (stemLen > cap) stemLen = cap;
          for (let i: i32 = 0; i < stemLen; i++) {
            store<u8>(out + i, load<u8>(CAMEO_POOL + stemOff + i));
          }
          return stemLen;
        }
      }
      return 0;
    }
    if (rh < h) lo = mid + 1; else hi = mid - 1;
  }
  return 0;
}

/// Write the resolved `Cameo=` stem into bufTmp + STEM_OUT.
/// The baked table mirrors the engine's art lookup (including rules Image=
/// inheritance), so it is authoritative and costs no per-frame INI reads.
/// Returns its length (0 when the type is unknown to the table and rules).
function readCameoStem(
  typeLen: i32, basePtr: usize, baseLen: i32, keyBuf: usize
): i32 {
  let n = lookupCameo(bufTmp, typeLen, bufTmp + STEM_OUT, STEM_CAP);
  if (n == 0 && baseLen > 0) {
    n = lookupCameo(basePtr, baseLen, bufTmp + STEM_OUT, STEM_CAP);
  }
  if (n > 0) {
    // Take the first alternative when `Cameo=AAA;BBB`.
    for (let i: i32 = 0; i < n; i++) {
      if (load<u8>(bufTmp + STEM_OUT + i) == 59) { n = i; break; }
    }
    return n;
  }

  // Fallback for types absent from the baked table (e.g. map-specific ones).
  writeKey(keyBuf, "Image", 5);
  let imgLen = rulesVal(bufTmp, typeLen, keyBuf, 5, bufTmp + STEM_OUT, STEM_CAP);
  if ((imgLen == 0 || (imgLen == 6 && load<u8>(bufTmp + STEM_OUT) == 88)) && baseLen > 0) {
    let baseImg = rulesVal(basePtr, baseLen, keyBuf, 5, bufTmp + STEM_OUT, STEM_CAP);
    if (baseImg > 0) imgLen = baseImg;
  }
  writeKey(keyBuf, "Cameo", 5);
  let cameoLen = rulesVal(bufTmp, typeLen, keyBuf, 5, bufTmp + STEM_TMP, STEM_CAP);
  if (cameoLen == 0 && baseLen > 0) {
    cameoLen = rulesVal(basePtr, baseLen, keyBuf, 5, bufTmp + STEM_TMP, STEM_CAP);
  }
  if (cameoLen > 0) {
    for (let i: i32 = 0; i < cameoLen; i++) {
      if (load<u8>(bufTmp + STEM_TMP + i) == 59) { cameoLen = i; break; }
    }
    for (let i: i32 = 0; i < cameoLen; i++) {
      store<u8>(bufTmp + STEM_OUT + i, load<u8>(bufTmp + STEM_TMP + i));
    }
    return cameoLen;
  }
  return imgLen;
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

// ------------------------------------------------------------ Single render
function renderSingle(unit: i64, count: i32): void {
  let tyId = <i32>getProp(unit, P_TYPE);
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    typeLen = load<i32>(bufScratch + 8);
  }
  if (typeLen < 0 || typeLen > 64) typeLen = 0;

  // UIName (CSF key such as "Name:APOC"); the engine resolves it via CSF
  // when we write it to a Text node's Label.
  let uiLen = rulesVal(bufTmp, typeLen, bufScratch + 24, 6, bufTmp + 64, 96);
  let titlePtr = bufTmp;
  let titleLen = typeLen;
  let basePtr: usize = 0;
  let baseLen: i32 = 0;
  if (uiLen >= 5) {
    let val = bufTmp + 64;
    let p = 0;
    while (p + 4 < uiLen && (load<u8>(val + p) != 78 || load<u8>(val + p + 1) != 97 ||
                            load<u8>(val + p + 2) != 109 || load<u8>(val + p + 3) != 101 ||
                            load<u8>(val + p + 4) != 58)) p++;
    if (p + 5 <= uiLen && load<u8>(val + p) == 78) {
      titlePtr = val;
      titleLen = uiLen;
      basePtr = val + p + 5;
      baseLen = uiLen - p - 5;
    }
  }
  textLen = 0;
  for (let i: i32 = 0; i < titleLen; i++) emitByte(load<u8>(titlePtr + i));
  cacheTitle = setTextCached(nodeTitle, cacheTitle);

  textLen = 0;
  if (count > 1) {
    emitByte(120); // 'x'
    emitNum(<i64>count);
  }
  cacheCount = setTextCached(nodeCount, cacheCount);

  let stemLen = readCameoStem(typeLen, basePtr, baseLen, bufScratch + 24);
  let stemPtr: usize = stemLen > 0 ? bufTmp + STEM_OUT : bufTmp;

  cacheArtType = setCameoArt(nodeArtType, cacheArtType, bufTmp, typeLen);
  cacheArtBase = baseLen > 0 ? setCameoArt(nodeArtBase, cacheArtBase, basePtr, baseLen) : cacheArtBase;
  cacheArtImage = setCameoArt(nodeArtImage, cacheArtImage, stemPtr, stemLen > 0 ? stemLen : typeLen);

  // Subtitle: category, rank, type ID.
  textLen = 0;
  emitStr(categoryName(getProp(unit, P_CATEGORY)));
  emitStr(" / ");
  emitStr(rankName(getProp(unit, P_RANK)));
  emitStr(" / ");
  for (let i: i32 = 0; i < typeLen; i++) emitByte(load<u8>(bufTmp + i));
  cacheSubtitle = setTextCached(nodeSubtitle, cacheSubtitle);

  // Health bar and HP line.
  let percent = healthPercent(unit);
  if (cacheFill != percent && client_set(nodeHpBar, P_FILL, <i64>percent) == 0) {
    cacheFill = percent;
  }

  textLen = 0;
  emitStr("HP ");
  let hp = getProp(unit, P_HEALTH);
  let strength = getProp(unit, P_STRENGTH);
  if (hp >= 0) emitNum(hp); else emitByte(45);
  emitByte(47); // '/'
  if (strength >= 0) emitNum(strength); else emitByte(45);
  let armor = getProp(unit, P_ARMOR);
  if (armor < 0) armor = getTypeProp(tyId, P_ARMOR);
  if (armor >= 0) {
    let armorLen = 0;
    store<i32>(bufScratch + 8, 0);
    if (client_name_of(NAME_KIND_ARMOR, <i32>armor, bufTmp + 128, 64, bufScratch + 8) == 0) {
      let n = load<i32>(bufScratch + 8);
      if (n > 0 && n <= 64) armorLen = n;
    }
    emitStr("  \u88c5\u7532 ");
    if (armorLen > 0) {
      for (let i: i32 = 0; i < armorLen; i++) emitByte(load<u8>(bufTmp + 128 + i));
    } else {
      emitNum(armor);
    }
  }
  cacheHp = setTextCached(nodeStatsHp, cacheHp);

  // Combat stats: weapon Damage/Range live on the WeaponType named by
  // PrimaryWeapon; Speed/Cost live on the TechnoType.
  textLen = 0;
  let weapon = getProp(unit, P_PRIMARY_WEAPON);
  if (weapon >= 0) {
    let damage = getWeaponProp(<i32>weapon, P_DAMAGE);
    if (damage >= 0) {
      emitStr("\u706b\u529b ");
      emitNum(damage);
      emitStr("  ");
    }
    let range = getWeaponProp(<i32>weapon, P_RANGE);
    if (range >= 0) {
      emitStr("\u5c04\u7a0b ");
      emitNum(range / 256);
      emitStr("  ");
    }
  }
  let speed = getTypeProp(tyId, P_SPEED);
  if (speed >= 0) {
    emitStr("\u901f\u5ea6 ");
    emitNum(speed);
    emitStr("  ");
  }
  let cost = getTypeProp(tyId, P_COST);
  if (cost >= 0) {
    emitStr("\u4ef7\u683c ");
    emitNum(cost);
  }
  cacheCombat = setTextCached(nodeStatsCombat, cacheCombat);

  // Extra line: ammo, ore, passengers, power, experience.
  textLen = 0;
  let ammo = getProp(unit, P_AMMO);
  if (ammo >= 0) {
    emitStr("\u5f39\u836f ");
    emitNum(ammo);
    let maxAmmo = getTypeProp(tyId, P_INITIAL_AMMO);
    if (maxAmmo >= 0) {
      emitByte(47);
      emitNum(maxAmmo);
    }
    emitStr("  ");
  }
  let storage = getProp(unit, P_STORAGE);
  if (storage >= 0) {
    emitStr("\u8f7d\u77ff ");
    emitNum(storage);
    emitStr("  ");
  }
  let passengers = getProp(unit, P_PASSENGER_COUNT);
  if (passengers >= 0) {
    emitStr("\u8f7d\u5458 ");
    emitNum(passengers);
    emitStr("  ");
  }
  let output = getTypeProp(tyId, P_POWER_OUTPUT);
  if (output >= 0) {
    emitStr("\u7535\u529b +");
    emitNum(output);
    emitStr("  ");
  }
  let drain = getTypeProp(tyId, P_POWER_DRAIN);
  if (drain >= 0) {
    emitStr("\u8017\u7535 -");
    emitNum(drain);
    emitStr("  ");
  }
  let exp = getProp(unit, P_EXPERIENCE);
  if (exp >= 0) {
    emitStr("\u7ecf\u9a8c ");
    emitNum(exp);
    emitByte(37); // '%'
  }
  cacheExtra = setTextCached(nodeStatsExtra, cacheExtra);
}

/// Resolve the cameo stem for a TechnoType ID, caching it in typeCache.
/// Writes the effective stem (cameo from artmd.ini, else type name) to `outPtr`
/// and returns its length (at most STEM_CAP).
function resolveTypeCameo(tyId: i32, outPtr: usize): i32 {
  store<i32>(bufScratch + 8, 0);
  let typeLen = 0;
  if (client_name_of(NAME_KIND_TECHNO_TYPE, tyId, bufTmp, 64, bufScratch + 8) == 0) {
    typeLen = load<i32>(bufScratch + 8);
  }
  if (typeLen < 0 || typeLen > 64) typeLen = 0;

  // Fast path: the baked table already resolves rules Image= inheritance.
  let direct = lookupCameo(bufTmp, typeLen, bufTmp + STEM_OUT, STEM_CAP);
  if (direct > 0) {
    for (let i: i32 = 0; i < direct; i++) {
      if (load<u8>(bufTmp + STEM_OUT + i) == 59) { direct = i; break; }
    }
    for (let i: i32 = 0; i < direct; i++) {
      store<u8>(outPtr + i, load<u8>(bufTmp + STEM_OUT + i));
    }
    return direct;
  }

  let baseLen = readTypeInfo(tyId, typeLen, bufTmp, bufScratch + 24);
  let basePtr: usize = bufTmp + 64;
  if (baseLen > 0) {
    let p = 0;
    while (p + 4 < 96 && (load<u8>(basePtr + p) != 78 || load<u8>(basePtr + p + 1) != 97 ||
                         load<u8>(basePtr + p + 2) != 109 || load<u8>(basePtr + p + 3) != 101 ||
                         load<u8>(basePtr + p + 4) != 58)) p++;
    if (p + 5 <= 96) basePtr = basePtr + p + 5;
  } else {
    baseLen = typeLen;
    basePtr = bufTmp;
  }

  let stemLen = readCameoStem(typeLen, basePtr, baseLen, bufScratch + 24);
  let srcPtr: usize = stemLen > 0 ? bufTmp + STEM_OUT : bufTmp;
  let srcLen: i32 = stemLen > 0 ? stemLen : typeLen;
  if (srcLen > STEM_CAP) srcLen = STEM_CAP;
  for (let i: i32 = 0; i < srcLen; i++) {
    store<u8>(outPtr + i, load<u8>(srcPtr + i));
  }
  return srcLen;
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
  emitNum(<i64>count);
  emitStr(" \u4e2a\u5355\u4f4d");
  cacheMultiCount = setTextCached(nodeMultiCount, cacheMultiCount);

  for (let i: i32 = 0; i < shown; i++) {
    let unit = load<i64>(bufUnits + i * 8);
    let tyId = <i32>getProp(unit, P_TYPE);

    let ce = typeCache + <usize>((tyId & (TYPE_CACHE_SLOTS - 1)) * TYPE_CACHE_ENTRY);
    let hit = load<u32>(ce) == <u32>tyId;
    let stemPtr: usize = ce + 8;
    let stemLen: i32;
    if (hit) {
      stemLen = <i32>load<u32>(ce + 4);
    } else {
      stemLen = resolveTypeCameo(tyId, ce + 8);
      store<u32>(ce, <u32>tyId);
      store<u32>(ce + 4, <u32>stemLen);
    }

    let cacheOff = slotsCache + i * 16;
    let cCameo = load<u32>(cacheOff + 8);
    let cFill = <i32>load<u32>(cacheOff + 12);

    let hCameo = setCameoArt(slotNode(i, 0), cCameo, stemPtr, stemLen);
    if (hCameo != cCameo) { store<u32>(cacheOff + 8, hCameo); }

    let percent = healthPercent(unit);
    if (cFill != percent && client_set(slotNode(i, 1), P_FILL, <i64>percent) == 0) {
      store<u32>(cacheOff + 12, <u32>percent);
    }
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
  emitNum(<i64>count);
  emitStr(" \u4e2a\u5355\u4f4d");
  cacheMultiCount = setTextCached(nodeMultiCount, cacheMultiCount);

  for (let i: i32 = 0; i < shown; i++) {
    let tyId = <i32>load<u32>(aggTypes + i * 4);
    let ce = typeCache + <usize>((tyId & (TYPE_CACHE_SLOTS - 1)) * TYPE_CACHE_ENTRY);
    let stemPtr: usize = ce + 8;
    let stemLen: i32;
    if (load<u32>(ce) == <u32>tyId) {
      stemLen = <i32>load<u32>(ce + 4);
    } else {
      stemLen = resolveTypeCameo(tyId, ce + 8);
      store<u32>(ce, <u32>tyId);
      store<u32>(ce + 4, <u32>stemLen);
    }

    let cacheOff = slotsCache + i * 16;
    let cCameo = load<u32>(cacheOff + 8);
    let hCameo = setCameoArt(slotNode(i, 0), cCameo, stemPtr, stemLen);
    if (hCameo != cCameo) store<u32>(cacheOff + 8, hCameo);

    textLen = 0;
    emitByte(120); // 'x'
    emitNum(<i64>load<u32>(aggCounts + i * 4));
    let cQty = load<u32>(cacheOff + 12);
    let hQty = setTextCached(slotNode(i, 2), cQty);
    if (hQty != cQty) store<u32>(cacheOff + 12, hQty);
  }
}

// ---------------------------------------------------------------- Callbacks
export function client_init(): void {
  ensureBuffers();
}

export function client_on_start(): void {
  ensureBuffers();
  buildSinglePanel();
  buildMultiPanel();
}

export function client_on_render(dt: f32, alpha: f32): void {
  ensureBuffers();
  buildSinglePanel();
  buildMultiPanel();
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
