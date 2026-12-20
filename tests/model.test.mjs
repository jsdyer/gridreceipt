import test from 'node:test';
import assert from 'node:assert/strict';
import {matchRows,statistics,csv} from '../web/model.mjs';
const receipt={entity:'x',captured_at:'2026-11-22T00:00:00Z',items:[{target:'2026-11-22T01:00:00Z',value:3}]};
test('missing and suspect gauge observations never become zero errors',()=>{assert.equal(matchRows(receipt,{},'tide')[0].error,null);assert.equal(matchRows(receipt,{'x|2026-11-22T01:00:00Z':{value:2,quality:'3'}},'tide')[0].error,null);});
test('exact station and timestamp matching with forecast-minus-observation sign',()=>{const rows=matchRows(receipt,{'x|2026-11-22T01:00:00Z':{value:2,quality:'1'},'y|2026-11-22T01:00:00Z':{value:100,quality:'1'}},'tide');assert.equal(rows[0].error,1);assert.equal(rows[0].lead,1);assert.equal(statistics(rows).mae,1);});
test('transit requires later sightings and reports minutes after prediction',()=>{const r={entity:'bus',captured_at:'2026-11-22T00:00:00Z',items:[{target:'trip|date|stop',target_time:'2026-11-22T00:05:00Z',value:Date.parse('2026-11-22T00:05:00Z')/1000}]};assert.equal(matchRows(r,{'bus|trip|date|stop':{value:Date.parse('2026-11-21T23:59:00Z')/1000}},'transit')[0].error,null);assert.equal(matchRows(r,{'bus|trip|date|stop':{value:Date.parse('2026-11-22T00:07:00Z')/1000}},'transit')[0].error,2);});
test('scores exclude unmatched points and keep signed bias distinct from MAE',()=>{assert.deepEqual(statistics([{error:2},{error:-4},{error:null}]),{count:2,total:3,mae:3,bias:-1});assert.equal(statistics([]).mae,null);});
test('historical issues use source issue time, never a negative retrieval lead',()=>{const r={...receipt,issued_at:'2026-11-21T01:00:00Z',captured_at:'2026-11-23T00:00:00Z',provenance:'published_archive'};assert.equal(matchRows(r,{},'grid')[0].lead,24);});
test('CSV escapes source labels and keeps missing observations empty',()=>{const value=csv([{target:'x',label:'a,"b"',value:3,observed:null}]);assert.match(value,/"a,""b"""/);assert.ok(!value.includes('undefined'));});

import {receiptChoices, hourChoices, deliveryStart} from '../web/model.mjs';
test('delivery labels use the start of the IESO interval', () => {
  assert.equal(deliveryStart({delivery_hour:1}), '00:00');
  assert.equal(deliveryStart({delivery_hour:24}), '23:00');
});
test('complete days require 24 different hours with observations from the same issue', () => {
  const observations = {};
  const grid = (day, issue, count) => ({
    entity:'ontario',issued_at:issue,captured_at:issue,
    items:Array.from({length:count},(_,i)=>{
      const target=day + '-' + (i + 1);
      observations['ontario|' + target]={value:i};
      return {target, delivery_date:day, delivery_hour:i+1, value:i};
    })
  });
  const old = grid('2026-11-24','2026-11-22T19:00:00Z',24);
  const later = grid('2026-11-24','2026-11-23T21:00:00Z',24);
  const partial = grid('2026-11-25','2026-11-23T22:00:00Z',23);
  partial.items.push({...partial.items[22]});
  const pending = grid('2026-11-26','2026-11-23T23:00:00Z',1);
  delete observations['ontario|2026-11-26-1'];
  const result = receiptChoices([pending,partial,later,old],observations);
  assert.equal(result.complete,later);
  assert.equal(result.recent,partial);
  assert.equal(result.newest,pending);
  assert.equal(receiptChoices([pending], observations).complete,undefined);
  assert.equal(receiptChoices([pending], observations).recent,undefined);
});
test('largest gap uses the magnitude and peak compares collected hours only', () => {
  assert.deepEqual(hourChoices([{observed:null,error:null}]), {largest:-1,peak:-1});
  assert.deepEqual(hourChoices([
    {observed:11,error:-9}, {observed:15,error:7}, {observed:null,error:null}
  ]),{largest:0,peak:1});
});
