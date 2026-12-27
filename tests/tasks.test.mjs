/* The tasks of the operator sheets, done with nothing but the names that the manual gives: whoever follows the help must find each button and field.
 * This does not replace the operators. Whether a person understands the manual, only a person can show. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runTasks } from '../tools/manual/tasks.mjs';

test('every task of the operator sheets can be done with the names that the manual gives', async () => {
  const done = await runTasks([], 3); assert.equal(done.length, 69); assert.deepEqual(done.filter(x => x[2]), []);
});
