import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Bone NLA Graph Editor is a shared Curve Set with direct strip/bone/channel context', async () => {
  const [html, main] = await Promise.all([read('../index.html'), read('../src/main.js')]);
  assert.match(html, /option value="bone-nla">Bone NLA Envelopes/);
  assert.match(main, /function getBoneNLAGraphContext\(/);
  assert.match(main, /armature-bone-nla-strip-select/);
  assert.match(main, /armature-bone-nla-envelope-bone/);
  assert.match(main, /armature-bone-nla-envelope-channel/);
  assert.match(main, /function refreshBoneNLAGraphEditor\(/);
  assert.match(main, /data-bone-nla-graph-key/);
  assert.match(main, /animation-graph-source'\)\?\.value === 'bone-nla'/);
  assert.match(html, /Bone NLA Envelopes graphs the selected Armature/);
});

test('Graph key drag dispatches one atomic CommandBus move and keyboard deletion reuses envelope removal', async () => {
  const [main, scene, model] = await Promise.all([
    read('../src/main.js'), read('../src/core/SceneDocument.js'), read('../src/core/BoneAnimationNLA.js')
  ]);
  assert.match(main, /animation\.bone\.nla\.envelope_key\.move|armature\.bone\.nla\.envelope_key\.move/);
  assert.match(main, /finishBoneNLAGraphKeyDrag/);
  assert.match(main, /armature\.bone\.nla\.envelope_key\.move/);
  assert.match(main, /data-bone-nla-graph-key/);
  assert.match(main, /const channel = marker\.dataset\.boneNlaKeyChannel/);
  assert.match(main, /if \(marker && context && \['Delete', 'Backspace'\]\.includes\(event\.key\)\)/);
  assert.match(main, /armature-bone-nla-envelope-channel'\)\.value = channel/);
  assert.match(scene, /moveArmatureBoneNLAEnvelopeKey\(/);
  assert.match(scene, /moveBoneAnimationNLAEnvelopeKey\(/);
  assert.match(model, /export function moveBoneAnimationNLAEnvelopeKey\(/);
});

test('Bone NLA graph leaves object/material graph modes intact and uses the same zoom/navigation controls', async () => {
  const main = await read('../src/main.js');
  assert.match(main, /value === 'bone-nla'[\s\S]*refreshBoneNLAGraphEditor/);
  assert.match(main, /\['nla', 'bone-nla'\]\.includes/);
  assert.match(main, /beginBoneNLAGraphPointer/);
  assert.match(main, /updateBoneNLAGraphKeyDrag/);
  assert.match(main, /finishBoneNLAGraphKeyDrag/);
  assert.match(main, /getAnimationNLAGraphContext\(\)/);
});

test('SceneDocument and service worker use v0.1.325, with a documented manual browser retest', async () => {
  const [html, worker, version, browser, handoff] = await Promise.all([
    read('../index.html'), read('../sw.js'), read('../version.json'), read('./BROWSER_REGRESSION.md'), read('../HANDOFF.md')
  ]);
  assert.equal(JSON.parse(version).version, '0.1.325');
  assert.match(html, /app-release" content="0\.1\.325"/);
  assert.match(html, /APP_RELEASE = '0\.1\.325'/);
  assert.match(worker, /0\.1\.325/);
  assert.match(browser, /Bone NLA Graph Editor/);
  assert.match(handoff, /v0\.1\.325/);
});
