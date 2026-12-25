// Kiểm thử logic cử chỉ bằng bàn tay giả lập: node tests/gesture.test.js
import assert from 'node:assert/strict';
import { GestureController } from '../js/gesture-controller.js';
import { ModeMachine } from '../js/mode-machine.js';
import { hand, heartHands } from './synthetic-hands.js';

function rig() {
  const c = new GestureController(), m = new ModeMachine();
  let t = 1000;
  const log = [];
  return {
    c, m, log,
    feed(hands, ms, aspect = 4 / 3) {
      for (let end = t + ms; t < end; t += 33) {
        const out = c.update(typeof hands === 'function' ? hands() : hands, t, aspect);
        for (const e of out.events) { log.push(e); m.apply(e); }
      }
      return this;
    },
    count: type => log.filter(e => e.type === type).length
  };
}
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('✓', name); };

test('xòe tay → SCATTER, nắm tay → TREE', () => {
  const r = rig().feed([hand('open')], 600);
  assert.equal(r.m.mode, 'SCATTER');
  r.feed([hand('fist')], 600);
  assert.equal(r.m.mode, 'TREE');
});
test('không phụ thuộc khoảng cách tới camera', () => {
  for (const size of [0.07, 0.15, 0.28]) {
    const r = rig().feed([hand('open', { size })], 600);
    assert.equal(r.m.mode, 'SCATTER', 'size ' + size);
    r.feed([hand('fist', { size })], 600);
    assert.equal(r.m.mode, 'TREE', 'size ' + size);
  }
});
test('chụm ngón → FOCUS một lần, thả ra → về chế độ trước', () => {
  const r = rig().feed([hand('open')], 600).feed([hand('pinch')], 1500);
  assert.equal(r.m.mode, 'FOCUS');
  assert.equal(r.count('pinchStart'), 1);
  r.feed([hand('rest')], 600);
  assert.equal(r.m.mode, 'SCATTER');
});
test('mất tay khi đang FOCUS → quay lại chế độ trước', () => {
  const r = rig().feed([hand('pinch')], 500).feed([], 800);
  assert.equal(r.m.mode, 'TREE');
});
test('nhiễu 1–2 frame không đổi chế độ', () => {
  const r = rig().feed([hand('open')], 600);
  let x = 0.5;
  const moving = () => { x += 0.008; return [hand('open', { x })]; };   // tay đang cử động
  for (let i = 0; i < 5; i++) r.feed([hand('fist')], 66).feed(moving, 200);
  assert.equal(r.m.mode, 'SCATTER');
  assert.equal(r.count('pose'), 1);
});
test('rớt nhận diện ngắn không kích hoạt lại', () => {
  const r = rig().feed([hand('pinch')], 500).feed([], 150).feed([hand('pinch')], 500);
  assert.equal(r.count('pinchStart'), 1);
});
test('hai tay trái tim → HEART, giữ được, bỏ ra → về chế độ trước', () => {
  const r = rig().feed(heartHands(), 1500);
  assert.equal(r.m.mode, 'HEART');
  assert.equal(r.count('heartStart'), 1);
  assert.equal(r.count('pose') + r.count('pinchStart'), 0);
  r.feed([], 900);
  assert.equal(r.m.mode, 'TREE');
});
test('hai tay xòe tách xa không bị nhầm thành trái tim, có zoom', () => {
  let x = 0.3;
  const r = rig().feed(() => { x = Math.max(0.15, x - 0.004); return [hand('open', { x }), hand('open', { x: 1 - x })]; }, 1000);
  assert.equal(r.count('heartStart'), 0);
  assert.ok(r.log.some(e => e.type === 'zoom' && e.factor > 1));
});
test('vẫy nhanh → đúng một lần đổi ảnh, đúng hướng', () => {
  for (const dir of [1, -1]) {
    let x = 0.5 + dir * 0.2;                 // toạ độ ảnh chưa lật gương
    const r = rig().feed([hand('open', { x })], 500);
    r.feed(() => { x -= dir * 0.07; return [hand('open', { x })]; }, 200).feed(() => [hand('open', { x })], 300);
    assert.equal(r.count('swipe'), 1);
    assert.equal(r.log.find(e => e.type === 'swipe').dir, dir);
  }
});
test('di chuyển chậm → xoay, không vẫy', () => {
  let x = 0.7;
  const r = rig().feed([hand('open', { x })], 500).feed(() => { x -= 0.01; return [hand('open', { x })]; }, 1000);
  assert.equal(r.count('swipe'), 0);
  assert.ok(r.log.filter(e => e.type === 'move').reduce((s, e) => s + e.dx, 0) > 0.15);
});
test('1–4 ngón → đúng ảnh, đổi số trực tiếp, mỗi lần một sự kiện', () => {
  const r = rig();
  for (const n of [1, 2, 3, 4]) {
    r.feed([hand('n' + n)], 900);
    assert.equal(r.m.mode, 'FOCUS');
    assert.equal(r.log.filter(e => e.type === 'photo').at(-1).number, n);
  }
  assert.equal(r.count('photo'), 4);
  assert.equal(r.count('photoEnd'), 0);
  r.feed([hand('fist')], 900);
  assert.equal(r.m.mode, 'TREE');
});
test('xòe 5 ngón → bung trước, giữ yên → ảnh 5, di chuyển → SCATTER', () => {
  let x = 0.5;
  const r = rig().feed([hand('open', { x })], 700);
  assert.equal(r.m.mode, 'SCATTER');
  r.feed([hand('open', { x })], 1200);
  assert.equal(r.m.mode, 'FOCUS');
  assert.equal(r.log.filter(e => e.type === 'photo').at(-1).number, 5);
  r.feed(() => { x += 0.02; return [hand('open', { x })]; }, 300);
  assert.equal(r.m.mode, 'SCATTER');
});
test('lướt qua số ngón rất nhanh không mở ảnh', () => {
  const r = rig().feed([hand('fist')], 600).feed([hand('n1')], 150).feed([hand('n3')], 150).feed([hand('open')], 600);
  assert.equal(r.count('photo'), 0);
});
test('🤘 và 👍 kích hoạt đúng một lần', () => {
  assert.equal(rig().feed([hand('rock')], 1500).count('rock'), 1);
  const r = rig().feed([hand('thumbUp')], 1500);
  assert.equal(r.count('thumbUp'), 1);
  assert.equal(r.count('pose'), 0);
});
console.log(`${passed} bài kiểm thử đạt`);
