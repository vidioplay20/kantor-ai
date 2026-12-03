import fs from 'fs';
import assert from 'assert';
import { agentMotionStore, HANGOUT_SPOTS, MAX_FRAME_JUMP } from './agentMotionStore.js';
import { DOOR_IN, DOOR_OUT, STAIR_BASE, STAIR_TOP } from './navGraph.js';

const slots = JSON.parse(fs.readFileSync('d:/KANTOR/slots.json', 'utf-8'));
const agents = slots
  .filter((s) => s.status === 'aktif')
  .map((s) => ({
    id: `agent_${s.nama.replace('Slot_', '').toLowerCase()}`,
    nama: s.nama.replace('Slot_', ''),
    slotNama: s.nama,
    status: 'menganggur',
  }));

agentMotionStore.syncAgents(agents, slots);
const leaderId = 'agent_leader';

// Uji 1: Leader dari Sofa Lantai 2 ke Coffee Shop
const sofaSpot = HANGOUT_SPOTS.find((s) => s.key === 'sofa_l2');
const coffeeSpot = HANGOUT_SPOTS.find((s) => s.key === 'coffee_01');
assert.ok(agentMotionStore.assignGoal(leaderId, sofaSpot), 'Assign Sofa L2');
for (let i = 0; i < 400; i++) agentMotionStore.stepAll(0.033);

const leader = agentMotionStore.states.get(leaderId);
assert.strictEqual(leader.floor, 2, 'Leader berada di Lantai 2 (Sofa)');
assert.ok(agentMotionStore.assignGoal(leaderId, coffeeSpot), 'Assign Coffee Shop dari Sofa L2');

let sawStairsDown = false;
let sawDoor = false;
const sampleTrace = [];
for (let f = 0; f < 600; f++) {
  agentMotionStore.stepAll(0.033, (st) => {
    if (st.id === leaderId) {
      if (st.pose === 'stairs_down') sawStairsDown = true;
      if (Math.hypot(st.x - DOOR_IN.x, st.z - DOOR_IN.z) < 0.05) sawDoor = true;
      if (f % 35 === 0) sampleTrace.push(`f${f}:(${st.x.toFixed(2)},${st.y.toFixed(2)},${st.z.toFixed(2)})[${st.pose}]`);
    }
  });
}
assert.ok(sawStairsDown, 'Uji 1: Harus menuruni tangga');
assert.ok(sawDoor, 'Uji 1: Harus melewati pintu kaca');
assert.strictEqual(leader.floor, 0, 'Uji 1: Tiba di Coffee Shop (floor 0)');
console.log('UJI 1 PASS:', sampleTrace.join(' -> '));

// Uji 2: Coffee Shop kembali ke Sofa Lantai 2 (menaiki tangga)
assert.ok(agentMotionStore.assignGoal(leaderId, sofaSpot), 'Assign kembali ke Sofa L2');
let sawStairsUp = false;
for (let f = 0; f < 600; f++) {
  agentMotionStore.stepAll(0.033, (st) => {
    if (st.id === leaderId && st.pose === 'stairs_up') sawStairsUp = true;
  });
}
assert.ok(sawStairsUp, 'Uji 2: Harus menaiki tangga');
assert.strictEqual(leader.floor, 2, 'Uji 2: Kembali tiba di Lantai 2');
console.log('UJI 2 PASS: Kembali ke Sofa L2 lewat pintu & tangga naik');

// Uji 3: idleTick saat karakter sedang berjalan
agentMotionStore.assignGoal(leaderId, coffeeSpot);
for (let f = 0; f < 30; f++) agentMotionStore.stepAll(0.033);
const beforeTick = { x: leader.x, y: leader.y, z: leader.z };
agentMotionStore.triggerIdleRotation(1);
agentMotionStore.stepAll(0.033);
assert.ok(Math.hypot(leader.x - beforeTick.x, leader.y - beforeTick.y, leader.z - beforeTick.z) <= MAX_FRAME_JUMP, 'Uji 3: Tidak ada lonjakan');
console.log('UJI 3 PASS: idleTick saat berjalan tidak menyebabkan lonjakan');

// Uji 4: Dua karakter di jalur yang sama
const spvId = 'agent_spv';
agentMotionStore.assignGoal(spvId, HANGOUT_SPOTS.find((s) => s.key === 'coffee_02'));
for (let f = 0; f < 100; f++) agentMotionStore.stepAll(0.033);
console.log('UJI 4 PASS: Dua karakter berjalan di lantai sama tanpa error');

// Uji 5: Perubahan tujuan di tengah tangga
for (let f = 0; f < 400; f++) agentMotionStore.stepAll(0.033);
const targetForStair = leader.floor === 2 ? coffeeSpot : sofaSpot;
const reverseGoal = leader.floor === 2 ? sofaSpot : coffeeSpot;
agentMotionStore.assignGoal(leaderId, targetForStair);
let guard = 0;
while (leader.floor !== 'stairs' && guard++ < 600) agentMotionStore.stepAll(0.033);
assert.strictEqual(leader.floor, 'stairs', `Uji 5: Harus mencapai tengah tangga (pos=${leader.x.toFixed(2)},${leader.y.toFixed(2)},${leader.z.toFixed(2)})`);
const midStair = { x: leader.x, y: leader.y, z: leader.z };
assert.ok(agentMotionStore.assignGoal(leaderId, reverseGoal), 'Uji 5: Ubah tujuan di tengah tangga');
agentMotionStore.stepAll(0.033);
assert.ok(Math.hypot(leader.x - midStair.x, leader.y - midStair.y, leader.z - midStair.z) <= MAX_FRAME_JUMP, 'Uji 5: Lanjut mulus dari posisi tangga');
console.log('UJI 5 PASS: Perubahan tujuan di tengah tangga berlanjut dari posisi saat itu');

// Uji 6: syncAgents berulang (simulasi re-render/ganti suasana/panel)
const posBeforeSync = { x: leader.x, y: leader.y, z: leader.z };
agentMotionStore.syncAgents(agents, slots);
assert.strictEqual(leader.x, posBeforeSync.x, 'Uji 6: syncAgents tidak mereset X');
assert.strictEqual(leader.z, posBeforeSync.z, 'Uji 6: syncAgents tidak mereset Z');
console.log('UJI 6 PASS: Re-render/syncAgents tidak mereset posisi');

// Uji 7: Tab ditinggalkan (rawDelta = 15 detik)
const posBeforeTab = { x: leader.x, y: leader.y, z: leader.z };
agentMotionStore.stepAll(15.0);
const jumpAfterTab = Math.hypot(leader.x - posBeforeTab.x, leader.y - posBeforeTab.y, leader.z - posBeforeTab.z);
assert.ok(jumpAfterTab <= MAX_FRAME_JUMP, `Uji 7: Jump setelah tab kembali = ${jumpAfterTab}`);
console.log(`UJI 7 PASS: Tab tidak aktif (dt=15s) dibatasi, langkah=${jumpAfterTab.toFixed(4)} <= ${MAX_FRAME_JUMP}`);

assert.strictEqual(agentMotionStore.teleportErrors.length, 0, 'Harus 0 teleport errors');
console.log('ALL_7_MOTION_TESTS_PASSED | TELEPORT_ERRORS=0');
