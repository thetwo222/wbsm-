// VERA20K mod simulation module (`rules.wasm`), shipped beside `ui.wasm`.
// The ui.wasm test button sends a 9-byte `~VTS1` + cell message here; this
// module owns the ~32 unit specs and calls the `TestSpawn` atomic action
// (1047) once per spec. Removing the button from ui.wasm and this file from
// the mod removes the test hook without any Copilot or copied config.

@external("vera:sim@1.0", "action")
declare function simAction(
  kind: i32, target: i64, params: usize, len: i32, out: usize
): i32;

const ACTION_TEST_SPAWN: i32 = 1047;

// Each entry is `TYPE:XP:COUNT[:PASSENGERS]`, XP 0..200 (100 veteran,
// 200 elite). The engine resolves rules, art, ranks and cargo live.
const SPECS: string[] = [
  "E1:0:1", "E1:100:1", "E1:200:1", "GGI:50:1", "E2:100:1",
  "DOG:200:1", "ADOG:100:1", "TANY:200:1", "BORIS:150:1", "SPY:100:1",
  "GHOST:200:1", "ENGINEER:0:1", "JUMPJET:100:1", "IVAN:50:1", "FLAKT:100:1",
  "TERROR:0:1", "DESO:100:1", "YURI:200:1", "BRUTE:100:1", "SNIPE:50:1",
  "HTK:100:1:E1,E1,E2,DOG,GGI", "HTK:200:1:SHK,SHK,DOG", "SAPC:100:1:E1,E2,DOG",
  "MTNK:100:1", "HTNK:200:1", "APOC:150:1", "MGTK:50:1", "SREF:100:1",
  "V3:200:1", "YTNK:100:1", "TELE:0:1", "MIND:200:1",
];

let bufSpec: usize = 0;
let bufParams: usize = 0;
let bufOut: usize = 0;

function ensureBuffers(): void {
  if (bufSpec != 0) return;
  bufSpec = heap.alloc(128);
  bufParams = heap.alloc(72);
  bufOut = heap.alloc(8);
}

function emitStr(s: string): i32 {
  let n: i32 = 0;
  for (let i: i32 = 0; i < s.length; i++) {
    let cp: i32 = s.charCodeAt(i);
    if (cp < 0x80) {
      store<u8>(bufSpec + n, cp as u8);
      n++;
    } else if (cp < 0x800) {
      store<u8>(bufSpec + n, (0xC0 | (cp >> 6)) as u8);
      store<u8>(bufSpec + n + 1, (0x80 | (cp & 0x3F)) as u8);
      n += 2;
    } else {
      store<u8>(bufSpec + n, (0xE0 | (cp >> 12)) as u8);
      store<u8>(bufSpec + n + 1, (0x80 | ((cp >> 6) & 0x3F)) as u8);
      store<u8>(bufSpec + n + 2, (0x80 | (cp & 0x3F)) as u8);
      n += 3;
    }
  }
  return n;
}

export function vera_init(): void {
  ensureBuffers();
}

// `~VTS1` + u16 x + u16 y, written by ui.wasm's client_send_message.
export function on_message(sender: i64, ptr: usize, len: i32): void {
  ensureBuffers();
  if (len != 9) return;
  if (load<u8>(ptr) != 0x7E || load<u8>(ptr + 1) != 0x56
      || load<u8>(ptr + 2) != 0x54 || load<u8>(ptr + 3) != 0x53
      || load<u8>(ptr + 4) != 0x31) return;
  let x = load<u16>(ptr + 5);
  let y = load<u16>(ptr + 7);
  let cellRef: i64 = ((2 as i64) << 48) | ((<i64>x) << 16) | <i64>y;

  for (let i: i32 = 0; i < 72; i++) store<u8>(bufParams + i, 0);
  store<i64>(bufParams + 40, sender); // ActionParams.house = the message sender

  for (let i: i32 = 0; i < SPECS.length; i++) {
    let textLen = emitStr(SPECS[i]);
    store<i32>(bufParams + 56, <i32>bufSpec); // ActionParams.text
    store<i32>(bufParams + 60, textLen);      // ActionParams.text_len
    store<i64>(bufOut, 0);
    simAction(ACTION_TEST_SPAWN, cellRef, bufParams, 72, bufOut);
  }
}
