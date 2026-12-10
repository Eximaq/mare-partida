const test = require('node:test');
const assert = require('node:assert/strict');
const {validIntent} = require('../apps/account-client/game-session.js');

const attemptId = '11111111-1111-4111-8111-111111111111';

test('the online client accepts an ordered profession decision without accepting client rewards', () => {
  assert.equal(validIntent('profession.daily.step', {attemptId, sequence: 0, action: {type: 'seal'}}), true);
  assert.equal(validIntent('profession.daily.step', {attemptId, sequence: 255, action: {type: 'sail', cell: 34}}), true);
  for (const sequence of [-1, 256, 0.5, '0', NaN]) {
    assert.equal(validIntent('profession.daily.step', {attemptId, sequence, action: {type: 'seal'}}), false);
  }
  assert.equal(validIntent('profession.daily.step', {attemptId, sequence: 0, action: {type: 'seal', score: 100}}), false);
  assert.equal(validIntent('profession.daily.step', {attemptId, sequence: 0, action: {type: 'seal'}, awardedXp: 50}), false);
  assert.equal(validIntent('profession.daily.step', {attemptId: 'someone-else', sequence: 0, action: {type: 'seal'}}), false);
});

test('closing an official attempt sends its identity and leaves scoring to the server', () => {
  assert.equal(validIntent('profession.daily.finish', {attemptId}), true);
  assert.equal(validIntent('profession.daily.finish', {attemptId, score: 60}), false);
  assert.equal(validIntent('profession.daily.finish', {attemptId, awardedXp: 30}), false);
});

test('already open legacy attempts retain a bounded strict proof format', () => {
  assert.equal(validIntent('profession.daily.finish', {attemptId, actions: [{type: 'seal'}]}), true);
  assert.equal(validIntent('profession.daily.finish', {attemptId, actions: []}), false);
  assert.equal(validIntent('profession.daily.finish', {attemptId, actions: [{type: 'seal', score: 100}]}), false);
  assert.equal(validIntent('profession.daily.finish', {attemptId, actions: Array.from({length: 257}, () => ({type: 'seal'}))}), false);
});
