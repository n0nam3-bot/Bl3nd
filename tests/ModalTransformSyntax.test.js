import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const modalTransformSource = await readFile(new URL('../src/operators/ModalTransform.js', import.meta.url), 'utf8');

test('ModalTransform parses as a native browser ES module', () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, ['--input-type=module', '--check'], {
    input: modalTransformSource,
    encoding: 'utf8'
  }));
});
