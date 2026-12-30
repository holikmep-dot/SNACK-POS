import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateFEFO, summarize, toBase, today } from '../js/domain/rules.js';
const b = [{id:1,qty:5,cost:100,expiry:'2027-03-01'},{id:2,qty:5,cost:200,expiry:'2027-01-01'},{id:3,qty:9,cost:1,expiry:'2026-01-01'}];
test('FEFO skips expired, takes earliest first', () => assert.deepEqual(
  allocateFEFO(b, 7, '2026-12-30'), [{batchId:2,qty:5,cost:1000},{batchId:1,qty:2,cost:200}]));
test('shortage is rejected', () => assert.throws(() => allocateFEFO(b, 11, '2026-12-30')));
test('unit conversion', () => { assert.equal(toBase(2, 100), 200); assert.throws(() => toBase(1.5, 5)); });
test('profit excludes cancelled, applies returns and expenses', () => assert.deepEqual(
  summarize([{status:'completed',gross:1000,discount:100,cogs:500},{status:'cancelled',gross:999,discount:0,cogs:1}],
    [{refund:200,restockedCost:100}], [{amount:50}]),
  {net:700,profit:300,netProfit:250,count:1}));
test('day follows Jakarta time', () => assert.equal(today(new Date('2026-12-30T18:00:00Z')), '2026-12-31'));
