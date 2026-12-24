// VERA20K player co-pilot (`Copilots/test_spawn.wasm`): a standalone test
// button in the top-left corner, completely separate from the mod's
// `ui.wasm` selection panel. Deleting this file and clearing `Copilot=` in
// VERA.INI removes the button and its spawn hook without touching the panel.
//
// Pressing the button arms a one-shot spawn; the next left click on the map
// summons ~30 different units of varying experience (rookie / partial /
// veteran / elite), including Soviet Flak Tracks (HTK) carrying infantry.

@external("vera:client@1.0", "client_log")
declare function client_log(ptr: usize, len: i32): void;

@external("vera:client@1.0", "client_set")
declare function client_set(reference: i64, prop: i32, value: i64): i32;

@external("vera:client@1.0", "client_set_bytes")
declare function client_set_bytes(reference: i64, prop: i32, ptr: usize, len: i32): i32;

@external("vera:client@1.0", "client_node_create")
declare function client_node_create(kind: i32, parent: i64, props: usize, len: i32, out: usize): i32;

@external("vera:client@1.0", "client_action")
declare function client_action(kind: i32, target: i64, params: usize, len: i32): i32;

const KIND_TEXT: i32 = 0;
const KIND_BUTTON: i32 = 1;
const P_X: i32 = 6;
const P_Y: i32 = 7;
const P_WIDTH: i32 = 153;
const P_HEIGHT: i32 = 93;
const P_HOLD: i32 = 154;
const P_LABEL: i32 = 151;
const P_VISIBLE: i32 = 156;

const CLIENT_EVENT_CLICK: i32 = 0;
const CLIENT_EVENT_MAP_CLICK: i32 = 4;
const CLIENT_ACTION_TEST_SPAWN: i32 = 10;

// Each entry is `TYPE:XP:COUNT[:PASSENGERS]`, XP 0..200 (100 veteran,
// 200 elite). Nothing here is baked into the selection panel: the engine
// resolves rules, art, ranks and cargo live.
const SPECS: string[] = [
  "E1:0:1", "E1:100:1", "E1:200:1", "GGI:50:1", "E2:100:1",
  "DOG:200:1", "ADOG:100:1", "TANY:200:1", "BORIS:150:1", "SPY:100:1",
  "GHOST:200:1", "ENGINEER:0:1", "JUMPJET:100:1", "IVAN:50:1", "FLAKT:100:1",
  "TERROR:0:1", "DESO:100:1", "YURI:200:1", "BRUTE:100:1", "SNIPE:50:1",
  "HTK:100:1:E1,E1,E2,DOG,GGI", "HTK:200:1:SHK,SHK,DOG", "SAPC:100:1:E1,E2,DOG",
  "MTNK:100:1", "HTNK:200:1", "APOC:150:1", "MGTK:50:1", "SREF:100:1",
  "V3:200:1", "YTNK:100:1", "TELE:0:1", "MIND:200:1",
];

let bufText: usize = 0;
let bufProps: usize = 0;
let bufParams: usize = 0;
let bufOut: usize = 0;
let textLen: i32 = 0;

let nodeButton: i64 = 0;
let nodeHint: i64 = 0;
let armed: bool = false;

function ensureBuffers(): void {
  if (bufText != 0) return;
  bufText = heap.alloc(128);
  bufProps = heap.alloc(80);
  bufParams = heap.alloc(72);
  bufOut = heap.alloc(16);
}

function emitStr(s: string): void {
  for (let i: i32 = 0; i < s.length; i++) {
    let cp: i32 = s.charCodeAt(i);
    if (cp < 0x80) {
      store<u8>(bufText + textLen, cp as u8);
      textLen++;
    } else if (cp < 0x800) {
      store<u8>(bufText + textLen, (0xC0 | (cp >> 6)) as u8);
      store<u8>(bufText + textLen + 1, (0x80 | (cp & 0x3F)) as u8);
      textLen += 2;
    } else {
      store<u8>(bufText + textLen, (0xE0 | (cp >> 12)) as u8);
      store<u8>(bufText + textLen + 1, (0x80 | ((cp >> 6) & 0x3F)) as u8);
      store<u8>(bufText + textLen + 2, (0x80 | (cp & 0x3F)) as u8);
      textLen += 3;
    }
  }
}

function setLabel(node: i64, s: string): void {
  textLen = 0;
  emitStr(s);
  client_set_bytes(node, P_LABEL, bufText, textLen);
}

function place(kind: i32, x: i64, y: i64, w: i64, h: i64): i64 {
  let p = bufProps;
  store<i32>(p, P_HOLD); store<i32>(p + 4, 0); store<i64>(p + 8, 0); // TopLeft
  store<i32>(p + 16, P_X); store<i32>(p + 20, 0); store<i64>(p + 24, x);
  store<i32>(p + 32, P_Y); store<i32>(p + 36, 0); store<i64>(p + 40, y);
  store<i32>(p + 48, P_WIDTH); store<i32>(p + 52, 0); store<i64>(p + 56, w);
  store<i32>(p + 64, P_HEIGHT); store<i32>(p + 68, 0); store<i64>(p + 72, h);
  store<i64>(bufOut, 0);
  if (client_node_create(kind, 0, p, 80, bufOut) != 0) return 0;
  return load<i64>(bufOut);
}

function buildNodes(): void {
  if (nodeButton != 0) return;
  nodeButton = place(KIND_BUTTON, 6, 6, 132, 22);
  nodeHint = place(KIND_TEXT, 6, 30, 240, 16);
  if (nodeButton == 0) return;
  refreshUi();
}

function refreshUi(): void {
  setLabel(nodeButton, armed ? "\u53d6\u6d88\u9009\u70b9" : "\u6d4b\u8bd5\uff1a\u53ec\u5524\u5355\u4f4d");
  setLabel(nodeHint, armed ? "\u5de6\u952e\u70b9\u5730\u56fe\u9009\u62e9\u53ec\u5524\u4f4d\u7f6e" : "");
}

function spawnAt(cell: i64): void {
  for (let i: i32 = 0; i < 72; i++) store<u8>(bufParams + i, 0);
  for (let i: i32 = 0; i < SPECS.length; i++) {
    let spec = SPECS[i];
    textLen = 0;
    emitStr(spec);
    store<i32>(bufParams + 56, <i32>bufText);
    store<i32>(bufParams + 60, textLen);
    client_action(CLIENT_ACTION_TEST_SPAWN, cell, bufParams, 72);
  }
}

export function client_init(): void {
  ensureBuffers();
}

export function client_on_start(): void {
  ensureBuffers();
  buildNodes();
}

export function client_on_events(ptr: usize, count: i32): void {
  ensureBuffers();
  buildNodes();
  for (let i: i32 = 0; i < count; i++) {
    let rec = ptr + <usize>i * 32;
    let kind = load<i32>(rec);
    let reference = load<i64>(rec + 8);
    let value = load<i32>(rec + 20);
    if (kind == CLIENT_EVENT_CLICK && reference == nodeButton && value == 0) {
      armed = !armed;
      refreshUi();
    } else if (kind == CLIENT_EVENT_MAP_CLICK && armed && value == 0) {
      armed = false;
      refreshUi();
      spawnAt(reference);
    }
  }
}

export function client_on_render(dt: f32, alpha: f32): void {
  ensureBuffers();
  buildNodes();
}
