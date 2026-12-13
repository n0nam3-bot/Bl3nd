import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Graph Editor exposes per-channel curves and draggable incoming/outgoing handles', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of ['animation-graph-editor-panel', 'animation-graph-channel', 'animation-graph-status', 'animation-graph-canvas', 'animation-graph-reset-handles']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(html, /Graph Editor · Editable Bezier Curves/);
  assert.match(main, /beginAnimationGraphHandleDrag/);
  assert.match(main, /updateAnimationGraphHandleDrag/);
  assert.match(main, /finishAnimationGraphHandleDrag/);
  assert.match(main, /animation\.graph\.handle\.set/);
  assert.match(main, /animation\.graph\.handles\.reset/);
});

test('SceneDocument persists graph edits on transform or material key records through normal setters', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /setAnimationGraphHandle\(object,/);
  assert.match(source, /buildAnimationGraphCurveHandle\(current, frame, channel, side, handle\)/);
  assert.match(source, /this\.setTransformKeyframes\(object, result\.keyframes\)/);
  assert.match(source, /this\.setMaterialAnimationTracks\(object, tracks\)/);
  assert.match(source, /resetAnimationGraphHandles\(object,/);
});

test('graph handle data is included in transform and material key normalization and evaluation', () => {
  const graph = read('src/core/AnimationGraphEditor.js');
  const transforms = read('src/core/AnimationTimeline.js');
  const materials = read('src/core/MaterialAnimation.js');
  assert.match(transforms, /normalizeAnimationGraphCurveHandles\(input\.curveHandles\)/);
  assert.match(materials, /normalizeAnimationGraphCurveHandles\(input\.curveHandles\)/);
  assert.match(transforms, /evaluateAnimationGraphChannel\(keyframes, value, `location\.\$\{axis\}`\)/);
  assert.match(materials, /evaluateAnimationGraphChannel\(keyframes, value, 'roughness'\)/);
  assert.match(graph, /curveHandles/);
});

test('Graph Editor help documents supported channels, handle editing and quaternion limitation', () => {
  const html = read('index.html');
  assert.match(html, /drag its incoming\/outgoing circular handles/);
  assert.match(html, /Rotation remains shortest-path quaternion SLERP/);
  assert.match(html, /Reset restores automatic Bezier handles/);
});

test('Graph Editor helper is in the offline app shell and all v0.1.318 release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json')).version;
  assert.match(worker, /\.\/src\/core\/AnimationGraphEditor\.js/);
  assert.match(worker, /0\.1\.318/);
  assert.match(html, /app-release" content="0\.1\.318"/);
  assert.match(html, /APP v0\.1\.318/);
  assert.match(html, /APP_RELEASE = '0\.1\.318'/);
  assert.equal(version, '0.1.318');
});


test('Graph Editor exposes grouped multi-channel overlays while keeping handle edits scoped to the active channel', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  const css = read('src/styles.css');
  assert.match(html, /id="animation-graph-overlays"/);
  assert.match(main, /getAnimationGraphChannelsInGroup\(channelType, channel\)/);
  assert.match(main, /data-graph-overlay/);
  assert.match(main, /visibleChannels/);
  assert.match(main, /class: `animation-graph-curve channel-\$\{channelClass\}/);
  assert.match(main, /'data-channel': channel/);
  assert.match(graph, /export function getAnimationGraphChannelGroup/);
  assert.match(graph, /export function getAnimationGraphOverlayValueRange/);
  assert.match(css, /animation-graph-curve\.channel-location-x/);
  assert.match(css, /animation-graph-curve\.channel-color-r/);
});

test('Graph Editor supports direct multi-key vertical value transforms and touch-friendly nudges', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  const scene = read('src/core/SceneDocument.js');
  assert.match(html, /data-graph-value-step="-1"/);
  assert.match(html, /data-graph-value-step="1"/);
  assert.match(html, /vertically to shift its values/);
  assert.match(main, /Math\.abs\(deltaY\) > Math\.abs\(deltaX\) \? 'value' : 'time'/);
  assert.match(main, /transformAnimationGraphKeyframeValues\(keyDrag\.keyframes, keyDrag\.frames, keyDrag\.channels, keyDrag\.deltaValue\)/);
  assert.match(main, /if \(!contextChanged && \(draft \|\| svg\._graphViewOverlaySignature !== overlaySignature\)\)/);
  assert.match(main, /animation\.graph\.keys\.value_transform/);
  assert.match(main, /data-graph-value-step/);
  assert.match(scene, /transformAnimationGraphKeyValues\(object, \{ slotIndex = null, frames = \[\], channels = \[\], valueDelta = 0 \}/);
  assert.match(scene, /buildAnimationGraphKeyframeValues\(track\.keyframes, frames, channels, valueDelta\)/);
  assert.match(graph, /export function transformAnimationGraphKeyframeValues/);
  assert.match(graph, /compatible unit family/);
  assert.match(graph, /minimumDelta = Math\.max/);
});

test('Graph Editor exposes transient time/value navigation, anchored wheel zoom and direct touch controls', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const css = read('src/styles.css');
  const browser = read('tests/BROWSER_REGRESSION.md');
  assert.match(html, /id="animation-graph-navigation"/);
  for (const action of ['fit', 'reset', 'time-in', 'time-out', 'value-in', 'value-out']) {
    assert.match(html, new RegExp(`data-graph-view-action="${action}"`));
  }
  assert.match(main, /panAnimationGraphView\(navigation\.startView/);
  assert.match(main, /zoomAnimationGraphView\(svg\._graphViewState, anchor, factors/);
  assert.match(main, /fitAnimationGraphView\(keyframes, visibleChannels, bounds\)/);
  assert.match(main, /addEventListener\('wheel',[\s\S]*?passive: false/);
  assert.match(main, /event\.shiftKey \? \{ timeFactor: 1, valueFactor: factor \}/);
  assert.match(main, /event\.ctrlKey[\s\S]*?valueFactor: factor/);
  assert.match(main, /if \(cancel && svg\) svg\._graphViewState = navigation\.startView/);
  assert.match(css, /\.animation-graph-navigation button\{min-height:30px/);
  assert.match(css, /\.animation-graph-navigation button\{min-height:38px/);
  assert.match(browser, /v0\.1\.287 — Graph Navigation/);
});


test('Graph Editor exposes safe box selection and multi-key timing controls on desktop and touch', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  const css = read('src/styles.css');
  for (const id of ['animation-graph-key-tools', 'animation-graph-box-select', 'animation-graph-clear-selection', 'animation-graph-selection-status']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(main, /data-graph-key-frame/);
  assert.match(main, /selectAnimationGraphKeysInBox\(getAnimationGraphKeyframes\(track\), visibleChannels/);
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.move'/);
  assert.match(main, /animationGraphBoxSelectMode/);
  assert.match(main, /classList\.toggle\('is-box-selecting', animationGraphBoxSelectMode\)/);
  assert.match(main, /keyDrag\.deltaFrames = Math\.round/);
  assert.match(scene, /moveAnimationGraphKeys\(object, \{ slotIndex = null, frames = \[\], deltaFrames = 0 \}/);
  assert.match(scene, /buildAnimationGraphKeyframesMove\(track\.keyframes, frames, deltaFrames, bounds\)/);
  assert.match(graph, /export function selectAnimationGraphKeysInBox/);
  assert.match(graph, /export function moveAnimationGraphKeyframes/);
  assert.match(css, /\.animation-graph-key-tools button\[aria-pressed="true"\]/);
  assert.match(css, /\.animation-graph-key-hit-target\{[^}]*pointer-events:all/);
  assert.match(css, /\.animation-graph-key-marker\{[^}]*pointer-events:none/);
  assert.match(css, /\.animation-graph-key-selected\{[^}]*pointer-events:none/);
  assert.match(css, /\.animation-graph-key-hit-target:focus/);
});

test('graph key moves use a single command transaction and keep selection attached to moved frame IDs', () => {
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  assert.match(main, /run\('animation\.graph\.keys\.move',[\s\S]*?frames, deltaFrames/);
  assert.match(main, /selectedAnimationGraphFrames = new Set\(result\.destinationFrames\)/);
  assert.match(read('src/core/AnimationGraphEditor.js'), /destinations\.some\(frame => frame < minimum \|\| frame > maximum\)/);
  assert.match(scene, /setTransformKeyframes\(object, result\.keyframes\)/);
  assert.match(scene, /setMaterialAnimationTracks\(object, tracks\.map/);
});

test('Graph Editor value transforms commit through one default branch-sensitive undo command', () => {
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const commandBus = read('src/core/CommandBus.js');
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.value_transform'/);
  assert.match(main, /sceneDocument\.transformAnimationGraphKeyValues\(object, \{ slotIndex, frames, channels, valueDelta \}\)/);
  assert.match(main, /sceneDocument\.applyTransformAnimation\(animationCurrentFrame\);[\s\S]*?refreshAnimationTimelineUI\(\);[\s\S]*?refreshAnimatedMaterialControls\(\);[\s\S]*?Shifted/);
  assert.match(scene, /transformAnimationGraphKeyValues\(object, \{ slotIndex = null, frames = \[\], channels = \[\], valueDelta = 0 \}/);
  assert.match(scene, /this\.setTransformKeyframes\(object, result\.keyframes\)/);
  assert.match(scene, /this\.setMaterialAnimationTracks\(object, tracks\.map/);
  assert.match(commandBus, /const recordUndo = options\.recordUndo !== false/);
  assert.match(commandBus, /branchSensitive: options\.branchSensitive \?\? recordUndo/);
});

test('Graph Editor exposes transactional multi-key duplication for transform and material tracks', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  assert.ok(html.includes('id="animation-graph-duplicate"'));
  assert.match(html, /Duplicate Keys still copies within the current track into the next free adjacent frame block/);
  assert.match(main, /async function duplicateSelectedAnimationGraphKeys/);
  assert.match(main, /run\('animation\.graph\.keys\.duplicate',[\s\S]*?frames/);
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.duplicate'/);
  assert.match(main, /selectedAnimationGraphFrames = new Set\(result\.destinationFrames\)/);
  assert.match(scene, /duplicateAnimationGraphKeys\(object, \{ slotIndex = null, frames = \[\] \}/);
  assert.match(scene, /buildAnimationGraphKeyframesDuplicate\(track\.keyframes, frames, bounds\)/);
  assert.match(scene, /buildAnimationGraphKeyframesDuplicate\(this\.getTransformKeyframes\(object\), frames, bounds\)/);
  assert.match(graph, /export function duplicateAnimationGraphKeyframes/);
  assert.match(read('tests/BROWSER_REGRESSION.md'), /v0\.1\.289.*Multi-key Graph Duplicate/i);
});



test('Graph Editor exposes transactional multi-key deletion and clears stale selection safely', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  assert.ok(html.includes('id="animation-graph-delete"'));
  assert.match(html, /Delete Keys to remove only the selected complete records/);
  assert.match(main, /async function deleteSelectedAnimationGraphKeys/);
  assert.match(main, /run\('animation\.graph\.keys\.delete',[\s\S]*?frames/);
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.delete'/);
  assert.match(main, /result\.remainingFrames\.length[\s\S]*?setAnimationGraphSelection/);
  assert.match(main, /selectedAnimationDopeKey = null;[\s\S]*?selectedAnimationGraphTrackId = null;[\s\S]*?selectedAnimationGraphFrames = new Set\(\)/);
  assert.match(scene, /deleteAnimationGraphKeys\(object, \{ slotIndex = null, frames = \[\] \}/);
  assert.match(scene, /buildAnimationGraphKeyframesDelete\(track\.keyframes, frames\)/);
  assert.match(scene, /buildAnimationGraphKeyframesDelete\(this\.getTransformKeyframes\(object\), frames\)/);
  assert.match(scene, /tracks\.filter\(item => item\.slotIndex !== slot\)/);
  assert.match(graph, /export function deleteAnimationGraphKeyframes/);
  assert.match(read('tests/BROWSER_REGRESSION.md'), /v0\.1\.290.*Multi-key Graph Delete/i);
});


test('Graph Editor retains a lone key marker so single-key tracks can still be selected and deleted', () => {
  const main = read('src/main.js');
  assert.match(main, /if \(!track \|\| graphKeys\.length === 0\)/);
  assert.match(main, /key selected · no adjacent curve handles/);
  assert.match(main, /selectedIndex >= graphKeys\.length - 1/);
  assert.match(main, /animation-graph-delete/);
});

test('Graph Editor exposes transient cross-track copy/paste controls and guidance', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  const scene = read('src/core/SceneDocument.js');
  const browser = read('tests/BROWSER_REGRESSION.md');
  for (const id of ['animation-graph-copy', 'animation-graph-paste', 'animation-graph-clipboard-status']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(html, /another compatible track/);
  assert.match(main, /let animationGraphClipboard = null/);
  assert.match(main, /copyAnimationGraphKeyframes\(getAnimationGraphKeyframes\(track\), frames\)/);
  assert.match(main, /animation\.graph\.keys\.paste/);
  assert.match(main, /animationGraphClipboard\.sourceTrackId !== track\.id/);
  assert.match(main, /family !== clipboard\.trackType/);
  assert.match(main, /anchorFrame = Math\.round\(animationCurrentFrame\)/);
  assert.match(scene, /pasteAnimationGraphKeys\(object, \{ sourceTrackType = 'transform'/);
  assert.match(scene, /buildAnimationGraphKeyframesPaste\(current, normalizedSource, anchorFrame, bounds\)/);
  assert.match(scene, /this\.getAnimationTrackCount\(\) \+ 1 > ANIMATION_MAX_TRACKS/);
  assert.match(graph, /export function copyAnimationGraphKeyframes/);
  assert.match(graph, /export function pasteAnimationGraphKeyframes/);
  assert.match(graph, /overwrite an existing destination key/);
  assert.match(browser, /v0\.1\.292.*cross-track Graph Editor copy\/paste/i);
});

test('cross-track paste uses one default Undo/autosave command and never serializes its clipboard', () => {
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const commandBus = read('src/core/CommandBus.js');
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.paste'/);
  assert.match(main, /sceneDocument\.pasteAnimationGraphKeys\(object, \{[\s\S]*?keyframes: clipboard\.keyframes, anchorFrame/);
  assert.match(main, /setAnimationGraphSelection\(refreshedTrack, result\.destinationFrames, preferredActive\)/);
  assert.match(scene, /sourceTrackType !== destinationTrackType/);
  assert.match(scene, /this\.setTransformKeyframes\(object, result\.keyframes\)/);
  assert.match(scene, /this\.setMaterialAnimationTracks\(object, nextTracks\)/);
  assert.match(commandBus, /const recordUndo = options\.recordUndo !== false/);
  assert.match(main, /let animationGraphClipboard = null/);
});



test('Dope Sheet supports compatible cross-track selection and one-command grouped operations', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  assert.match(main, /event\.shiftKey && selectedAnimationGraphGroupSelection\.length/);
  assert.match(main, /selectedFamily !== clickedFamily/);
  assert.match(main, /animation\.graph\.keys\.move_batch/);
  assert.match(main, /animation\.graph\.keys\.delete_batch/);
  assert.match(main, /setAnimationDopeKeyGroupSelection/);
  assert.match(main, /const reanchor = activeResult\?\.remainingFrames\?\.length \? activeResult/);
  assert.match(main, /moveButton\.disabled = !hasSelection \|\| blocked \|\| groupStats\.multiTrack/);
  assert.match(scene, /moveAnimationGraphKeyGroups\(groups = \[\], deltaFrames = 0\)/);
  assert.match(scene, /deleteAnimationGraphKeyGroups\(groups = \[\]\)/);
  assert.match(scene, /buildAnimationGraphKeyGroupsMove\(prepared, deltaFrames/);
  assert.match(scene, /buildAnimationGraphKeyGroupsDelete\(prepared\)/);
  assert.match(graph, /export function moveAnimationGraphKeyGroups/);
  assert.match(graph, /export function deleteAnimationGraphKeyGroups/);
  assert.match(html, /Shift-click Dope Sheet keys on additional tracks to create a cross-track group/);
});

test('cross-track Duplicate Group and Value Group controls dispatch atomic compatible-family operations', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const graph = read('src/core/AnimationGraphEditor.js');
  assert.match(html, /id="animation-graph-duplicate"/);
  assert.match(html, /data-graph-value-step="-1"/);
  assert.match(html, /data-graph-value-step="1"/);
  assert.match(main, /animation\.graph\.keys\.duplicate_batch/);
  assert.match(main, /animation\.graph\.keys\.value_transform_batch/);
  assert.match(main, /await run\('animation\.graph\.keys\.duplicate_batch', \{ groups \}\)/);
  assert.match(main, /await run\('animation\.graph\.keys\.value_transform_batch', \{ groups, channels, valueDelta \}\)/);
  assert.match(main, /Duplicate Group · \$\{groupStats\.keyCount\}/);
  assert.match(main, /Value Group/);
  assert.match(main, /setAnimationDopeKeyGroupSelection\(nextSelection, preferredActive\)/);
  assert.match(scene, /duplicateAnimationGraphKeyGroups\(groups = \[\]\)/);
  assert.match(scene, /transformAnimationGraphKeyValueGroups\(groups = \[\], \{ channels = \[\], valueDelta = 0 \} = \{\}\)/);
  assert.match(scene, /commitAnimationGraphKeyGroupCandidates/);
  assert.match(graph, /export function duplicateAnimationGraphKeyGroups/);
  assert.match(graph, /export function transformAnimationGraphKeyValueGroups/);
  assert.match(graph, /const appliedDelta = requested > 0[\s\S]*Math\.min/);
  assert.match(html, /Duplicate Group creates complete copies across all selected tracks at one shared free frame offset/);
  assert.match(html, /Value Group applies one shared, bounded delta/);
});

test('cross-track duplicate and value transform keep source selection family, Undo and autosave boundaries', () => {
  const main = read('src/main.js');
  const scene = read('src/core/SceneDocument.js');
  const commandBus = read('src/core/CommandBus.js');
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.duplicate_batch'/);
  assert.match(main, /commandBus\.register\('animation\.graph\.keys\.value_transform_batch'/);
  assert.match(main, /sceneDocument\.duplicateAnimationGraphKeyGroups\(groups\)/);
  assert.match(main, /sceneDocument\.transformAnimationGraphKeyValueGroups\(groups, \{ channels, valueDelta \}\)/);
  assert.match(scene, /prepareAnimationGraphKeyGroupTargets\(groups = \[\], action = 'editing'\)/);
  assert.match(scene, /Cross-track selection contains a stale or duplicate animation track/);
  assert.match(scene, /Transform keys and Material keys cannot be combined in one cross-track operation/);
  assert.match(scene, /for \(const restore of rollback\.reverse\(\)\)/);
  assert.match(commandBus, /const recordUndo = options\.recordUndo !== false/);
});
