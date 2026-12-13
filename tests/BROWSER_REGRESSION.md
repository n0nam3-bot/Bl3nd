## Startup smoke check (v0.1.315)

- Confirm the header reports `APP v0.1.315`; System reports the same running/repository release after the version check.
- Confirm the new service-worker cache namespace replaces v0.1.314 and startup completes without module/export errors.

## Property Driver Scene Sources (v0.1.315)

- Select an editable mesh as the driver owner. Add another mesh, a scene Camera, and Point/Spot/Area Lights; verify all appear in the Source Scene Object selector with their type labels.
- Drive mesh Location/Rotation/Scale from Camera Location X/Y/Z and Rotation X/Y/Z. Repeat with Light transform sources. The values are local TRS; cameras/lights are scene-root items so their local transforms are their authored scene transforms.
- With a Camera or Light selected as source, verify the Material Slot property group is disabled and no material-slot selector is shown. Mesh sources retain Roughness, Metalness and Normal Detail Strength bindings.
- Animate a camera or light transform using the existing Timeline/Action/NLA paths and verify the driven mesh updates during playback/scrubbing. Try two-level dependency chains where a camera/light drives one mesh and that mesh drives another mesh.
- Export animated GLB and glTF and verify camera/light transform channels remain present and driven mesh dependent channels are included. Confirm sampling limits remain enforced.
- Delete a Camera/Light used as a source: its driver records must be removed, not reconnected to a later scene item with a reused ID. Undo the deletion and verify the source and driver return together.
- Verify driver records survive scene refresh/local recovery, Undo/Redo, source visibility changes, owner Duplicate/Separate Selection, and continue to use one normal CommandBus history step. Check mesh material-source drivers and existing mesh-to-mesh driver chains remain unchanged.

## Startup smoke check (v0.1.314)

- Load the deployed app in a new tab and confirm the workspace reaches the viewport without a module-linking error.
- Confirm the header reports `APP v0.1.314`; System reports the same running/repository release after the version check.
- Open DevTools Console where available and verify no missing named-export error appears. Scene → Property Drivers must open and respond.
- For an existing install, allow the v0.1.314 service worker to activate or use the app's fresh-cache retry once; its cache namespace must differ from v0.1.313.

## Property Drivers (v0.1.314)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create three ordinary editable meshes. Select a receiver and add a driver from another mesh's Location X to the receiver's Location Z. Test positive/negative multiplier, offset, Influence 0/0.5/1, and optional Min/Max clamp. Move the source through the Scene fields and G/R/S; verify the driven property updates after source evaluation and returns to the authored base when disabled or removed.
2. Test Rotation X/Y/Z values in radians and Scale X/Y/Z. Confirm only the selected destination channel changes, source and destination are local-space values, non-finite input is rejected, and a destination property can have only one driver. Check duplicate names receive stable unique suffixes and stack Up/Down changes the record order.
3. Add material drivers between explicit source/destination slots: Roughness → Metalness, Metalness → Roughness and Normal Detail Strength → Roughness. Change the source slot through Material controls and verify only the requested destination slot changes. Test invalid/out-of-range slot restore. Remove/reorder a slot while a driver references that mesh and verify the operation rejects with a clear message; adding a slot must not change existing bindings.
4. Create a dependency chain A → B → C, including a material source, a transform intermediate and a material destination. Confirm source constraints are evaluated before drivers and chained owners update in dependency order. Attempt a driver self-reference, direct driver cycle, indirect cycle and a cycle involving an object constraint or parent; each must reject before mutation. Disable a driver or set Influence to zero and confirm it no longer creates an active dependency edge.
5. Test the eight-driver-per-owner and 256-driver-per-scene limits. Confirm duplicate and Separate Selection reject before mutation if their copied records would exceed the scene cap; restore an over-cap fixture and verify records are retained deterministically only up to the supported cap.
6. Undo/Redo add, edit, enable, disable, clamp, reorder and remove. Save/reload, refresh and local recovery; verify stable object IDs, source/destination properties, slot indices and formula settings persist. Duplicate and Separate Selection must create independent records; deleting a source mesh must prune affected drivers and restore their previous destination values when possible. Join participating/source-linked meshes must reject without mutation.
7. Animate source Transform and Material properties with direct keys, Actions and NLA. Confirm driven dependents follow live playback and sampled GLB/glTF export includes every transitive driver dependent, including material-slot channels. Test a material → transform → material chain and inspect KHR_animation_pointer output in a compatible viewer. Export must restore the exact authored scene pose and material values.
8. Confirm all instructions remain inside Scene → Help & controls and controls remain directly usable on touch and desktop. Record device/browser/backend, driver source/destination, slot indices, formula, clamp, Influence, dependency chain, cycle result, Undo/recovery and export results. Automated/source tests do not substitute for live device acceptance.

### Scope boundaries

- This stage uses explicit local mesh TRS channels and numeric material-slot Roughness, Metalness and Normal Detail Strength. Rotation channels are radians. There is no arbitrary expression/script evaluation, scene-global path, world-space transform source, Base Color/RGB driver, camera/light/bone/shape-key target or custom variable.
- One driver owns each destination property per mesh; limits are eight per owner and 256 per scene. Dependencies share the parent/constraint DAG and reject self/indirect cycles. Drivers are scene metadata and are baked into sampled GLB/glTF target channels, not preserved as native glTF driver graphs.
- Material slot removal/reordering is blocked while a mesh is used by a material-property driver. Add Slot remains safe because it appends without changing existing indices. Joining driver owners/sources remains blocked until references can be safely retargeted.

## Startup smoke check (v0.1.313)

- Load the deployed app in a new tab and confirm the workspace reaches the viewport without a module-linking error.
- Confirm the header reports `APP v0.1.313`; System reports the same running/repository release after the version check.
- Open DevTools Console where available and verify no missing named-export error appears. Scene → Object Constraints must open and respond.
- For an existing install, allow the v0.1.313 service worker to activate or use the app's fresh-cache retry once; its cache namespace must differ from v0.1.312.

## Object Constraints (v0.1.313)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Add Limit Location to a selected mesh without choosing a target. Enable independent X/Y/Z minimum and maximum bounds, set mixed bounds (for example, X min −2/max +2, Y max +1, Z min 0), and verify only the selected channels clamp. Test limits in Local and World space, Influence 0/0.5/1, enable/disable, and changing the bound order. Repeat for Limit Scale, including negative and non-uniform scale, and Limit Rotation using degree inputs around each axis.
2. Verify Limit Rotation uses XYZ Euler bounds and returns a normalized quaternion. Test ±180° boundaries, wrapped angles near ±180°, partial Influence, disabled axes, min-only/max-only combinations and simultaneous axes. Confirm values remain stable while scrubbing/playback and after refresh/recovery.
3. Add Child Of to a receiver and a different visible mesh. The initial capture must preserve the receiver's current world pose. Move/rotate/scale the target and confirm the receiver follows through the captured inverse. Test parented targets/owners, non-uniform scale, negative scale, singular target rejection, parent-world shear rejection, Influence 0/0.5/1 and disable/re-enable.
4. Use Set Inverse after moving both objects and confirm the currently visible receiver pose is preserved while subsequent target motion follows the new relationship. Check stack order with Copy/Track To/Limit/Child Of, target-before-owner/parent-before-child ordering and direct/transitive dependency cycle rejection. Child Of must remain World Space.
5. Undo/Redo add, each bound edit, toggles, space, Influence, Set Inverse, reorder and remove. Save/reload, refresh and local recovery; confirm targetless Limit records are not discarded during restore, Child Of inverse matrices persist, deleting a Child Of target removes that relation, and the eight-record limit remains intact.
6. Duplicate a mesh with Limit and Child Of records; Separate Selection from a constrained source. Verify deep-independent limit arrays and inverse-matrix arrays, retained target IDs and no cross-record mutation. Join must continue rejecting constrained participants/targets. Animate Child Of targets through direct keys/Actions/NLA and inspect sampled dependent GLB/glTF TRS export; limits should be applied consistently at each evaluated sample.
7. Confirm all guidance remains inside Scene → Help & controls and every constraint setting is directly usable on touch and desktop. Record browser/backend, constraint type, axes, bounds, space, Influence, parent transforms, Set Inverse behavior, Undo/recovery and export results. Automated regressions do not replace live device acceptance.

### Scope boundaries

- Limit Location/Rotation/Scale apply independently enabled per-axis minimum/maximum bounds to owner TRS in Local or World space. Rotation limits use XYZ Euler values shown in degrees. They do not provide legacy Blender transform-channel compatibility, transform-space mixing or per-axis influence.
- Child Of captures `targetWorld⁻¹ × ownerWorld` as a full inverse matrix and evaluates `targetWorld × inverse`. It is World Space only. Singular target matrices and results that require an unrepresentable parent shear fail closed; it is not a full Blender Child Of implementation with every channel toggle or inverse-space option.
- Maintain Offset and Track To from v0.1.312 remain supported. Camera/light targets, drivers, bone rigs, skinning and shape keys remain future work.

## Object Constraints (v0.1.310)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least three ordinary editable meshes. Select one receiver mesh in Object Mode, open Scene → Object Constraints, choose a different visible mesh as Target and add each of Copy Location, Copy Rotation, Copy Scale and Copy Transforms. Verify the new stack shows the target, enabled state, World/Local space, Influence and X/Y/Z controls.
2. Move/rotate/scale the target with Scene numeric controls and G/R/S. Verify the receiver follows after each committed transform and remains editable itself. Compare World and Local behavior under a translated/rotated/scaled parent. Verify each axis mask independently for Location, Rotation and Scale; test partial and full Influence, disable/re-enable, and two stacked constraints in order. Use each card’s Up/Down controls to change execution order; the first/last card must disable its outward move button, and Undo/Redo must restore the exact order.
3. Add a second constraint chain (A → B → C). Move A and confirm B and C evaluate in dependency order. Attempt C → A and a direct self-target through a restored/invalid scene fixture; the cycle must reject or be discarded without partial transforms. Try a parent/constraint cycle and confirm no object is moved. World-space conversion under a non-uniformly scaled/rotated parent may reject a shear-requiring result without changing the source.
4. Use Capture Base Pose, adjust the target, then remove constraints one at a time. Removing the final constraint must restore the captured base pose. Undo/Redo add, edit, reorder, enable, disable, remove and Capture Base Pose; save/reload and local recovery must retain IDs, stack order, targets, settings and base pose.
5. Duplicate a constrained mesh and Separate Selection from a constrained mesh. Confirm each created mesh receives a unique target ID and independent constraint record while retaining references to the original target. Delete a target and confirm surviving owners drop the invalid target link safely. Attempt Join Objects with a constrained participant or a constraint target; it must reject before changing the source meshes.
6. Animate a constraint target with direct Transform keys and with an assigned Action/NLA strip. Confirm the constrained dependent follows the same playback and is included in sampled GLB/glTF export even when it has no authored keyframes of its own. Compare playback and exported dependent TRS channels at keys/intermediate frames; ensure the live scene returns to the exact original transforms after export.
7. Confirm all help remains nested in Scene → Help & controls and every constraint action is available through the visible Scene panel on touch and desktop. Record browser/backend, parent hierarchy, space, type, axes, Influence, stack order, cycle behavior, Undo/recovery and export results. Automated regressions do not substitute for live device acceptance.

### Scope boundaries

- This first pass supports mesh-to-mesh Copy Location/Rotation/Scale/Transforms only, maximum eight constraints per owner. It does not provide maintain-offset, Track To, Limit, Child Of, drivers, camera/light targets, bones or shape keys.
- Local/World space, Influence and X/Y/Z masks are supported. Partial-axis Rotation uses XYZ Euler channel blending; full-axis rotation uses quaternion interpolation. A world result requiring an unrepresentable parent shear or singular parent conversion fails closed.
- Constraint relationships are saved Bl3nd scene metadata. Animated outputs are baked into standard glTF TRS channels through the existing sampled export; constraints are not exported as a native glTF constraint extension.

## v0.1.309 — Animated GLB / glTF Export

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Animation Timeline, choose GLB and export a scene with animated meshes. Repeat with glTF JSON. Confirm both files download, open in an independent glTF viewer, contain the full visible scene, and play Location / Rotation / Scale over the configured timeline at the selected FPS.
2. Repeat with scene cameras and Point / Spot Lights. Include a parented animated mesh and a spot light whose target direction changes. Verify hierarchy and local TRS animation; camera FOV and non-transform light properties are not part of this first pass.
3. Test ordinary Dope Sheet keys and assigned Transform Actions with non-default speed, offset and looping. Compare frames against live playback. Test multiple selected targets and ensure every exported target is sampled together.
4. Test NLA Transform and Material lanes with Replace and Add blending, repeated and reversed strips, Blend In / Blend Out, Meta Strip reverse/time scale, crossfade transitions and per-channel influence Bezier keys/handles. Check transitions and mapped key events around their boundaries against the live scene.
5. Animate Material Base Color, Roughness and Metalness. Test Normal Texture Strength on a material slot with a supported Normal map. The viewer must support `KHR_animation_pointer` for these material channels; viewers without it may display the first-sample material but will not animate those factors.
6. Change the shared Sampling interval through Every frame, Every 2, 4, 8, 12 and 24 frames. Verify authored keys, Action/NLA event boundaries, influence keys, fade points, transition start/end/midpoint and timeline endpoints remain represented. Required event sets that exceed 120 samples and scenes with more than 16 animated targets must reject with a clear status instead of silently dropping required events.
7. Verify the export is non-destructive: after success, inspect the current playhead pose, mesh/camera/light transforms, material values, Spot target direction, Action assignments, NLA lanes, Undo/Redo and local recovery. Repeat with an induced exporter failure if available; the source scene must still be restored. Export must not add an Undo entry or rewrite authored keys/Actions/NLA data.
8. Confirm existing static GLB / glTF / OBJ / STL export remains unchanged and all new guidance lives inside the existing Animation Help disclosure. Record browser/backend, device size, export format, viewer and KHR extension support, sample interval, target count, Transform/Material composition and restoration results. Automated source tests do not substitute for live browser/device and independent-viewer acceptance.

Animated Point/Spot Light transforms are supported. Animated Area Lights fail closed because glTF punctual lights do not represent Area Lights.

### Scope boundaries

- Animated export is a bounded sampled bake, not a lossless transfer of every editor concept. Transform animation uses core glTF TRS channels. Material animation uses `KHR_animation_pointer`; viewers must support that extension to animate PBR factors.
- Up to 16 animated scene targets and 120 samples are supported per export. Authored source events and endpoints are mandatory; optional regular samples are thinned to fit. A required-event set that cannot fit rejects before sampling.
- Drivers, constraints, bones, shape keys/morph targets, animated camera FOV, non-transform light properties, audio sync, animation rendering and guaranteed round-trip import of animation are not implemented by this increment.

## v0.1.308 — NLA Influence Graph Editor (includes the deployed v0.1.307 NLA model)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Upload the v0.1.308 package and confirm the deployed release marker shows `0.1.308`. Open Animation → Graph Editor, set **Curve Set** to **NLA Influence Curves**, select a Transform NLA strip, and confirm the graph displays that strip's child influence keys rather than ordinary Dope Sheet keys. Switch back to Dope Sheet Keys and verify the existing keyframe Graph Editor remains unchanged.
2. Select Location X/Y/Z, Rotation, Scale X/Y/Z and inspect the Location, Rotation and Scale channel groups. Toggle overlays, switch the active channel and verify the active curve/selected key remains clear. Repeat for Material Base Color R/G/B, Roughness, Metalness and Normal Detail Strength on a valid mesh slot. Empty influence curves should show no markers; unkeyed channels continue to use strip-wide Influence × Blend In/Out.
3. Insert/Update Linear, Smooth and Bezier influence keys from the NLA panel. Select key markers in the Graph Editor and verify the NLA influence channel, selected-key status and playhead synchronize. Drag outgoing and incoming handles separately; confirm the handle being changed modifies the correct adjacent segment, and changing an incoming handle does not overwrite that key's outgoing interpolation. Test Free, Aligned, Vector, Auto and Auto Clamped modes; Reset Handles must restore Auto.
4. Test mouse/pen/touch handle dragging and keyboard nudging with Arrow keys/Home/End. Confirm handles stay within the 2–50% segment-time and 0–1 influence bounds. Test a one-key curve, first/last keys, blocked playback, render capture, modifier jobs, modal operations, Edit Mode and hidden/locked mesh targets; unsupported edits must be disabled or rejected without mutation.
5. Create a Meta Strip and edit a child influence curve in Graph Editor. The horizontal graph axis must display mapped scene time while stored keyframes remain integer child-strip times. Repeat with Meta Strip reverse and time scale; marker selection, handle drag/nudge and key insertion/removal must map into the correct child frame. Test grouped and ungrouped states, fractional ungroup rejection and timing edits that would orphan keys.
6. Verify Bezier influence values in live Transform and Material playback, including Replace/Add, strip fade envelopes and NLA Crossfade transitions. Scrub across keys and endpoints; compare the selected keyed channel against the influence field and confirm unrelated/unkeyed channels are unchanged. Undo/Redo each key and tangent edit; refresh, save/reload and local recovery must retain curve values, interpolation, tangent coordinates and handle modes.
7. Bake Transform and Material NLA through Linear/Smooth/Bezier curve keys and Meta Strip mapped times. All in-range influence keys, fade boundaries, transition start/end/midpoint and range endpoints must remain mandatory bake events. Compare baked results to live playback; Motion Paths must retain the same key events. Reusable Actions and authored Dope Sheet keys remain unmodified.
8. Verify all new instructions live inside the existing Animation Help disclosure and no extra Help surface appears. Record browser/backend, device size, Transform/Material channel, Meta Strip direction/scale, interpolation, handle mode, Undo/recovery and bake results. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- NLA Influence Graph mode edits the selected child strip's persisted per-channel curves; the horizontal axis is shared scene time, with Meta Strip time scale/reverse mapping applied only for display and pointer-to-child conversion. Keys and handle metadata remain attached to child-strip frame records. Supported channels are the existing Transform and Material NLA influence channels, each capped at 64 keys.
- Influence curves support Linear, Smooth and cubic Bezier interpolation, with Free, Aligned, Vector, Auto and Auto Clamped handles. Incoming handle data belongs to the selected key but controls the segment immediately before it; outgoing handle data controls the segment immediately after it. NLA Graph mode is not a general scene-key editor and does not alter ordinary Action/Dope Sheet key records.
- Live Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 acceptance remains owner-pending. Full Blender NLA graph parity, GLB/GLTF animation export, drivers, constraints, bones, shape keys, audio synchronization and animation rendering remain future work.

---

## v0.1.307 — NLA Per-Channel Influence Curves (includes the pending v0.1.306 transition delta)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Upload the cumulative v0.1.307 package and confirm the deployed release marker shows `0.1.307`. Open the Animation panel and verify the existing NLA envelope, Meta Strip and Transition controls remain available, with all explanations nested in the existing Animation Help disclosure.
2. Create a Transform Action and add it as an NLA strip. Select Location X, insert influence keys with values 0, 0.5 and 1 at three child-strip frames, and scrub the shared timeline. Confirm only Location X follows its curve while Location Y/Z, Rotation and Scale continue to use the strip-wide Influence × Blend In/Out fallback. Repeat for Location Y/Z, Rotation and Scale X/Y/Z. Rotation must weight the quaternion as one channel, not split it into Euler components.
3. Test Linear and Smooth interpolation, endpoint holds, duplicate-frame update, current-key removal, invalid channel/value/frame rejection and the 64-key-per-channel limit. Verify a channel with no keys exactly retains the strip-wide influence and that setting a channel curve does not affect any other channel.
4. Repeat on a Material NLA strip and a supported material slot. Key Base Color R/G/B, Roughness, Metalness and Normal Detail Strength independently. Confirm byte-channel values are clamped/rounded safely and PBR scalar channels remain within their supported domains. Test Replace and Add blend modes plus a non-default strip Influence and Blend In/Out envelope.
5. Create a Meta Strip with multiple child strips, key channels on its children, and test grouped play, time scale and reverse. Ungroup only when all channel-key frames map to exact integer child frames; attempt fractional scale/reverse cases and confirm the operation rejects without modifying group or child keys. Attempt to retime a strip so an existing curve key would be clipped; the edit must reject before mutation.
6. Create an overlapping two-strip transition and assign different channel influence curves to the outgoing/incoming strips. Verify both child poses use their own keyed channel weights during the crossfade, transition mute restores ordinary strip composition, and muting either child disengages the transition while the remaining child evaluates normally. Test all four transition curves and invalid child-overlap edits.
7. Bake Transform and Material NLA across per-channel keyframes, transition boundaries and Blend In/Out boundaries. Confirm every per-channel influence key and every transition start/end/midpoint remains a mandatory bake event, values agree with live playback, and unrelated channels/tracks/material slots/actions/ordinary keyframes remain intact. Motion Paths must retain influence-key and transition events.
8. Exercise insert/update/remove, strip timing changes, transition create/update/mute/remove, Meta Strip group/ungroup, Undo/Redo, save/reload and local recovery. Confirm all edits use one expected CommandBus undo boundary, no child Action or Dope Sheet keys are rewritten, mobile controls remain touch-usable, and no separate Help panel appears.

### Scope boundaries

- Per-channel influence curves are stored per NLA child strip in child-timeline scene frames. Transform supports Location XYZ, quaternion Rotation and Scale XYZ; Material supports Base Color RGB, Roughness, Metalness and Normal Detail Strength. Each channel is capped at 64 integer-frame keys; v0.1.308 adds Bezier interpolation and editable Graph Editor handles. Unkeyed channels keep the strip-wide Influence × Blend In/Out result.
- The cumulative package includes v0.1.306 lane-level transitions/crossfades between two overlapping child strips. Meta Strip timing/reverse and transitions remain separate from Action assets and ordinary Dope Sheet keys. Bake and Motion Paths preserve curve and transition event frames.
- Live Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 acceptance remains owner-pending. Automated tests do not substitute for device testing. NLA influence curves now have Graph Editor overlays and editable Bezier handles; GLB/GLTF animation export, drivers, constraints, bones, shape keys, audio sync and animation rendering remain future work.

---

## v0.1.306 — Editable NLA Transition / Crossfade Strips

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create two Transform Actions and add their NLA strips to the same Transform lane. Place the outgoing strip first and the incoming strip so it overlaps the outgoing strip. Create a transition, then verify its default interval uses the overlap and its From/To selectors identify the intended child strips.
2. Scrub before, through and after the transition. Confirm the incoming pose is suppressed before the transition, both independently evaluated poses crossfade during it, and the incoming strip continues after the transition. Test Linear, Smooth, Ease In and Ease Out, plus boundary frames and a transition interval narrower than the full strip overlap.
3. Test both Replace and Add child blend modes, child influence envelopes, reverse strips and animation layered with ordinary keyed tracks. Confirm the transition blends the two child results over the same prior lane result, rather than applying the second Action on top of the first.
4. Mute the transition and verify ordinary strip-layer behavior resumes. Separately mute either child strip and verify the transition disengages without blending against an inactive pose. Remove a transition and verify both child Actions/strips remain. Attempt to retime either child so the overlap becomes invalid; the edit must reject before mutation.
5. Create a Meta Strip containing the transition's two child strips. Verify grouped playback preserves crossfade order, reversing the Meta Strip reverses the crossfade direction, and retiming preserves the mapped transition window. Ungroup only when all resulting child and transition frames remain representable; unsafe fractional conversions must reject without data loss.
6. Repeat with a Material NLA lane on a valid mesh slot. Verify Base Color, Roughness, Metalness and Normal Detail Strength crossfade together, including Material child influence envelopes and track/child mute behavior.
7. Bake Transform NLA and Material NLA through the transition. Confirm transition start, end and midpoint are mandatory source events and sampled values agree with live playback. Motion Paths must retain the same transition events. Confirm reusable Actions, ordinary keys, other material slots and unrelated NLA strips remain intact.
8. Test transition create/update/mute/remove with Undo/Redo, save/reload and local recovery. Verify the transition list restores the selected transition, default From/To controls choose a valid overlapping pair, touch targets remain usable on a phone, and all instructions remain inside the existing Animation Help disclosure.

### Scope boundaries

- A transition is a bounded, persisted reference between exactly two sequential overlapping child strips on one Transform or Material NLA track. It crossfades their independently evaluated results with one of four curves; it does not duplicate Actions or Dope Sheet keys. Each child may belong to only one transition.
- Muting the transition restores ordinary strip composition. Muting either child disengages the crossfade and leaves the other child to evaluate normally. Child timing edits that invalidate the overlap are rejected; transition event start/end/midpoint are retained by bake and Motion Path schedulers. Meta Strip time mapping and reverse are applied to the transition.
- Per-channel influence curves, full Blender NLA editor parity, drivers, constraints, bones, shape keys, audio synchronization and animation export remain future work. Browser/device acceptance remains owner-pending until performed on target devices.

---

## v0.1.304 — NLA Strip Blend Envelopes

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a Transform Action with multiple keys, add it as an NLA strip, and test Blend In / Blend Out at 0, short values and the 240-frame limit. Confirm the selected strip UI restores its own values after switching strips and refreshing the panel.
2. Test Linear, Smooth, Ease In and Ease Out independently. Scrub the shared scene timeline through the start, fade-in completion, middle, fade-out start and strip end. Confirm the configured base Influence is multiplied by the envelope, and zero-width fades exactly preserve the previous constant-influence behavior.
3. Use a repeated, time-scaled strip and confirm the envelope spans the full scene-time duration rather than restarting at each Action repeat. Test overlapping fade-in/fade-out widths, both Replace and Add, reverse playback, strip/track mute and layer ordering.
4. Repeat with a Material Action on a valid material slot. Confirm Base Color, Roughness, Metalness and Normal Detail Strength use the same envelope as Transform playback.
5. Update the selected strip's fade widths and curve; verify one normal Undo/Redo transaction, save/reload and local recovery. Confirm older scene strips with no envelope fields normalize to zero-width Smooth defaults.
6. Bake Transform NLA and Material NLA with multiple sample intervals. Confirm each in-range fade-in completion and fade-out start is retained as a mandatory authored event, values follow the live envelope evaluator, and unrelated tracks/slots/actions remain intact.
7. Exercise short strips, frame-1000 clipping, negative/non-finite/over-limit widths, invalid curve values, overlapping envelopes and the 120-key bake cap. Fade values must clamp to the effective strip duration and 0–240 frame safety bound.
8. Verify touch targets and responsive layout on a phone; all explanations remain nested in the existing Animation Help disclosure. Test playback/scrubbing while render capture, modifier work and modal transforms are active.

### Scope boundaries

- Each strip owns one persisted scene-time envelope shared by Transform and Material NLA evaluation. Fade widths are integer scene frames across the full repeated strip duration; the supported curves are Linear, Smooth, Ease In and Ease Out. Zero widths preserve the earlier constant Influence result.
- This does not add editable transition-strip objects, meta-strips, per-channel influence curves, constraints/drivers or animation export. Live device/browser acceptance remains owner-pending until performed on the target devices.

---

## v0.1.296 — Split Graph Editor Panes

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Open a keyed mesh Transform track and enable **Split Panes**. Confirm Location X/Y/Z and Scale X/Y/Z appear in separate panes with independent value axes and one shared selected track.
2. Use the secondary pane Fit and Reset controls, drag its empty area to pan, and use wheel / Shift+wheel / Ctrl+wheel to zoom its time and value axes. Confirm its view changes do not alter the editable pane's view. Switch the active channel group and confirm each graph pane restores its own prior view for that track/group.
3. Focus a key in the secondary pane with mouse, touch, Enter or Space. Confirm the playhead and selected key update, the tapped channel becomes active in the editable pane, and its Bezier handles remain editable only in the primary pane.
4. Repeat on a Material-slot track. Confirm Base Color RGB and PBR (Roughness / Metalness / Normal Detail Strength) appear in separate panes with independent value ranges. Verify the split layout stacks on a phone and remains side-by-side on wider screens.
5. Disable Split Panes and confirm the original single-pane controls, overlays, handle editing, key dragging, Box Select, grouped operations and Undo/Redo remain unchanged. Reload and confirm the local Split Panes preference is restored; it must not enter scene snapshots or Undo history.
6. Confirm the reference pane hides for an unkeyed or missing track, never renders mixed-unit channels, and cannot mutate key values directly. Test playback, render capture, modifier busy state, modal transforms, touch cancellation and pointer loss while navigating it.
7. Record device, browser/backend, track family, active/secondary groups, view fit/pan/zoom, key focus handoff, mobile layout and regression results. Automated source checks do not substitute for live browser acceptance.

### Scope boundaries

- The primary pane remains the editable Bezier/key pane. The second pane is a selectable, independently navigable reference pane; focusing one of its keys promotes that channel into the primary editor.
- Transform panes separate Location and Scale. Material panes separate Base Color and PBR. Time/value ranges are transient per pane; no animation data or scene snapshot fields are added.
- Multi-target Action assignment and per-target playback arrive in v0.1.297; a first NLA strip-composition layer arrives in v0.1.298. Full simultaneous edit tools in both graph panes, scalar rotation curves and animation export remain future stages.

---

## v0.1.295 — Named Animation Actions (first-stage reusable track library)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a mesh Transform track with multiple Location/Rotation/Scale keys and custom interpolation/Bezier handles. Select its Dope Sheet row, enter a name and choose **Create from Track**. Confirm the Action captures the complete track and appears in the library. Repeat for a keyed camera or light Transform track.
2. Create a keyed PBR Material slot (Base Color, Roughness, Metalness and Normal Detail Strength where supported), select that slot's Dope Sheet row and capture a Material Action. Confirm the stored record retains full PBR key values, interpolation, Bezier handle coordinates and handle modes.
3. Rename Actions, duplicate one and confirm names remain unique case-insensitively. Confirm duplicated keyframe objects and nested Bezier metadata are independent from the source Action. Delete an Action and confirm live scene tracks remain unchanged. Exercise blank names, long names, duplicate names, missing IDs and the 64-Action scene cap.
4. Apply a Transform Action to an empty compatible mesh, camera or light target. Confirm the complete key track is copied and the Dope Sheet selects its first key. Apply a Material Action to an empty compatible PBR-capable mesh slot. Confirm only that destination slot gains keys. Existing Transform or Material tracks must reject rather than be overwritten; mismatched Action/target kinds, invalid material slots and unsupported material capabilities must reject before mutation.
5. Verify Action application respects the 120-key track and 256-track scene limits, frame 1–1000 storage bounds, Object Mode requirement and hidden/locked mesh restrictions. Confirm a timeline end-frame extension is retained when the Action ends beyond the previous range.
6. Verify one Undo/Redo boundary for create, rename, duplicate, delete and apply. Reload and confirm the named Action library and counter survive scene snapshots/local recovery; a deleted Action stays deleted after recovery, and an applied destination track remains independent when either the Action or source track is later edited.
7. Confirm the Action library controls remain directly available from the Animation Dope Sheet and help remains nested in the existing Animation Help disclosure. The library remains a one-track reusable clip store; v0.1.297 adds independent target-owned assignments/playback, while v0.1.298 adds separate NLA strips that reference these Action assets.
8. Record device, browser/backend, source/target kinds, Action type/name, key count/frame range, metadata preservation, overwrite rejection, limits, undo/recovery and persistence results. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- One Action stores one complete Transform track or one Material-slot track, up to 120 keys. A scene stores at most 64 Actions.
- Applying an Action copies its keys into an empty compatible destination track; it never overwrites existing animation. Action assets persist in scene snapshots and local recovery.
- Live assignment of one Action to several objects, independent Action playback/ranges, layered blending, multiple graph panes, NLA strips, drivers, constraints, bones, shape keys, motion paths, animation rendering and GLB/GLTF animation export remain future stages.

---

## v0.1.294 — Cross-track Duplicate Group and Value Group

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create two or more compatible Transform tracks (mesh, camera and/or light) with multiple keys. Shift-click keys across rows, then use **Duplicate Group**. Confirm every selected track receives a complete duplicate at one shared integer-frame offset, preserving each key's relative timing, position, quaternion, scale, outgoing interpolation, custom Bezier handles and handle modes. The duplicate group becomes selected across the same tracks. Undo/Redo must remove/restore every copied record in one step.
2. Repeat with Material-slot tracks on one or more meshes. Confirm each selected slot receives keys at the same shared frame offset, retaining Base Color, Roughness, Metalness, Normal Detail Strength, interpolation and Bezier metadata. Other slots and unselected records remain unchanged.
3. Occupy the preferred destination block on one selected track and confirm Duplicate Group searches for another shared offset that is free on every selected track. If no common offset fits, any selected track would exceed 120 keys, or frame 1–1000 bounds cannot be met for all tracks, the operation must reject without partial copies. Mixed Transform/Material selections, stale track IDs, duplicate tracks, missing source keys, hidden/locked selected meshes and blocked editor states must reject.
4. With compatible keys selected across tracks, choose Location X/Y/Z or Scale X/Y/Z and use **Value Group − / +**. Confirm one identical additive value delta applies to the same visible channels on every selected Transform track, while frame numbers, quaternion Rotation, hidden channels, unselected keys and unrelated tracks remain unchanged. Repeat with Base Color RGB, Roughness/Metalness and Normal Detail Strength across Material slots.
5. Set selected values and Free/Aligned Bezier handles near channel limits on different tracks. Apply a value nudge larger than the remaining range on one track. Confirm the complete group receives one shared delta clamped against the tightest selected key or authored handle; no track may move by a different amount. RGB remains integer 0–255, Roughness/Metalness 0–1 and Detail Strength 0–2. A group with no legal non-zero common delta must reject atomically.
6. Verify selected Bezier handle values move with their owning keys while handle time fractions, handle modes, interpolation and unselected handles remain unchanged. Source key records and transient selection remain intact after Value Group; duplicated records become the new selected group after Duplicate Group.
7. Verify one Undo and Redo for each grouped operation, branch confirmation, scene refresh, autosave and local recovery. Confirm Copy/Paste remain disabled for cross-track groups; the existing single-track Duplicate Keys, Value +/- behavior, grouped retiming and Delete Group remain intact. Reload must clear only transient selection/clipboard state, not committed duplicated or transformed key data.
8. Record device, browser/backend, family, track kinds/slots, selected frames, duplicate shared frame offset, collision fallback, requested/applied value delta, tightest key/handle bound, metadata preservation and Undo/recovery results. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- Duplicate Group copies complete records across selected tracks of one family and applies one shared frame offset, preserving timing relationships between the selected tracks. It rejects a batch unless every destination is free and within 1–1000, and every track remains at or below 120 keys.
- Value Group applies one common delta to the currently visible compatible channel overlays across selected tracks of one family. The delta is clamped against all selected key and authored handle domains so every track changes by exactly the same amount.
- Cross-track Copy/Paste remains unimplemented. Material and Transform families remain separate; Rotation remains quaternion SLERP without scalar graph channels.

## v0.1.293 — Cross-track Dope Sheet selection and batched graph operations

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least two mesh Transform tracks and one camera/light Transform track with keys. Select one key in the first Dope Sheet row, then Shift-click keys in the other Transform rows. Confirm every selected marker receives the group highlight and the active key remains distinguishable. Shift-click an already selected key to remove it; the last selected key remains selected.
2. Use **Move Group −1** or **Move Group +1**. Confirm every selected key across all selected Transform tracks moves by the same integer frame delta, with complete Location/quaternion Rotation/Scale values, interpolation and Bezier handles/modes unchanged. Unselected keys and all other tracks must remain unchanged. The entire operation is one Undo; Redo restores every track.
3. Repeat across two Material-slot tracks on one mesh and across slots on different meshes. Confirm Material keys can be grouped only with Material keys. Attempt Shift-clicking a Transform key while Material keys are selected (and vice versa); the selection must reject the mixed family and leave the existing group unchanged.
4. Select keys on tracks that would cause a collision or frame 1–1000 overflow when moved. The whole operation must reject without changing any track. Confirm each track remains under 120 keys, each group has at most 120 selected keys in total, stale target/track IDs reject, and hidden/locked meshes are rejected.
5. Use **Delete Group** with selected keys across multiple compatible tracks. Confirm only selected complete records disappear; unrelated survivors, other objects and other material slots remain exact. Deleting every key from a material slot removes only that empty slot track. Undo/Redo must restore the complete group in one step.
6. Confirm Copy/Paste remain disabled when multiple tracks are selected. Duplicate Group and Value Group are now available for compatible cross-track selections; use them to duplicate complete records at a shared offset and shift visible channels by one common delta. The Dope Sheet Move Selected Key to Playhead remains disabled for grouped selection. Use Move Group −1/+1 controls for grouped retiming. Confirm Edit Mode, playback, render capture, modifier preview, modal operations and blocked mesh targets disable/reject group actions. Refresh/reload must clear transient multi-track selection; no selection data is written into scene snapshots/local recovery.

## v0.1.292 — Cross-track Graph Editor copy/paste

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create two animated mesh objects with transform keys. On the source object's Dope Sheet track, select one key and then Shift-select one or more additional non-adjacent keys. Use **Copy Keys** and confirm the clipboard status reports the source track and selected-key count. Switch to a different mesh Transform track by selecting one of its key markers.
2. Move the playhead to a free frame and use **Paste Keys**. Confirm the first copied key lands exactly on the playhead and later keys retain their original frame spacing. Confirm all Location, quaternion Rotation and Scale values, interpolation modes, Bezier handles and handle modes are preserved. Pasted keys should become the selected destination group; source keys and other destination keys remain unchanged.
3. Repeat between a mesh and a camera, then between a camera and a Point/Spot/Area light. Confirm transform keys paste only to Transform tracks and are interpreted in the destination target's existing local/scene-root coordinate space. The clipboard must not transfer object identity, parent references, material settings or target ownership.
4. Create two animated material slots on different meshes. Copy selected keys from one Material slot track and paste into the other slot at a free playhead frame. Confirm Base Color, Roughness, Metalness, Normal Detail Strength, interpolation, Bezier handles and modes are copied as complete records, with no source-slot or other-slot changes. Material keys must not paste into Transform tracks, nor Transform keys into Material slots.
5. Verify occupied destination frames reject the whole paste without overwriting or partially adding records. Check frame 1 and 1000 boundaries, the 120-key per-track cap, 256 animated scene-track cap when creating a previously empty destination track, invalid/stale clipboard records, hidden/locked mesh, Edit Mode, playback, render capture, active modal and modifier-busy rejection.
6. Verify one successful paste is one Undo step and one Redo restores the complete copied group. Confirm branch confirmation and local recovery retain pasted values and metadata. The clipboard is transient editor memory: reload clears it without changing saved scene animation. Copy itself must not change Undo history or scene recovery.
7. Record device, browser/backend, source/destination target kinds and track families, source frames, paste anchor, copied values/handles, collision/limit checks, Undo/Redo and recovery results. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- Copy captures selected complete records from one existing Transform or Material-slot track. Paste requires a different destination track in the same family; transforms can cross mesh/camera/light tracks, while material keys can cross mesh material slots.
- Paste aligns the first copied frame with the current playhead, retains relative spacing, rejects any collision, and never overwrites existing destination keys. Stored frame range remains 1–1000, with 120 keys per track and 256 total scene tracks.
- The clipboard exists only in current page memory and is cleared on reload. It is not included in scene snapshots, Undo history, local recovery or file export. Copy is non-destructive; each successful paste is one branch-sensitive CommandBus transaction.
- This does not add copy/paste across Transform/Material families, multiple source tracks, new object creation, Actions/NLA, drivers, constraints, bones, shape keys, audio sync or animation export.

## v0.1.291 — Multi-key Graph Value Transform

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a transform track with at least three keys. Select two or more non-adjacent keys, then drag one selected graph marker vertically. Confirm every selected record shifts by the same value delta while frame numbers remain unchanged. Drag horizontally afterward and confirm the existing whole-frame retime behavior remains distinct.
2. Enable Location X/Y/Z overlays. Vertically drag a selected key group and confirm each currently visible Location channel receives the same additive delta; hidden sibling channels, Scale, quaternion Rotation and all unselected keys remain unchanged. Repeat for Scale X/Y/Z. Test a mesh, camera and Point/Spot/Area light transform track.
3. On a material slot, enable Base Color RGB overlays and drag vertically. Confirm one integer delta is applied to every visible color channel, unrelated material slots remain unchanged, and byte values stay within 0–255. Repeat with PBR Roughness/Metalness/Normal Detail Strength; confirm one common delta, individual channel limits (0–1 / 0–2) and clamping against the tightest affected value.
4. Add custom Free and Aligned Bezier handles to selected keys. Shift their values vertically and confirm each stored handle value moves by the same delta as its owning key, handle time fractions and tangent modes remain unchanged, and adjacent unselected keys/handles stay untouched. Curves should retain their shape relative to the moved keys.
5. Use **Value − / Value +** on a touch device for small group nudges. Verify they act on the current selected frames and currently visible compatible channels, update the live viewport/material at the current frame, and do not retime keys. Test minimum/maximum domain clamping, including a group where only one selected key or handle is close to a bound.
6. Test zero, non-finite, stale frame, duplicate frame, unsupported channel, cross-family channel, hidden/locked mesh, Edit Mode, playback, render capture, active modal and modifier-busy rejection. No subset may partially move when a selected channel or handle would exceed its legal domain. The 1–120 selected-key and 120-key track limits remain enforced.
7. Confirm one valid drag or nudge is one Undo operation and one Redo restores the complete group. Verify branch confirmation, scene refresh and local recovery preserve all selected channel values, interpolation, Bezier handles, handle modes and unrelated tracks. Cancel pointer interaction before release and confirm no saved values change.
8. Record device, browser/backend, track type, visible channel group, selected frames, requested/applied delta, domain clamp, handle preservation, Undo/Redo and recovery results. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- Vertical movement applies one shared value delta to the currently visible channel overlays in one compatible unit family and only to the selected complete key records. It preserves interpolation, handle modes and tangent time offsets; selected Bezier handle values move with their owning keys.
- The common delta is clamped so every affected key and authored handle stays within its channel's legal range. RGB uses integer byte steps; roughness/metalness stay within 0–1 and Normal Detail Strength within 0–2. Transform Location/Scale values remain bounded to the graph's finite numeric limit.
- This does not add scalar quaternion/Euler rotation curves, cross-track copy/paste, multi-pane graphs, Actions/NLA, auto-key, drivers, constraints, bones, shape keys, motion paths, audio sync or animation export.

## v0.1.289 — Multi-key Graph Duplicate

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a transform track with at least two keys on a mesh, camera or light. Select one key, then use **Duplicate Keys**. Confirm a complete copy is created in the next available frame block, the original is unchanged, and the copied key becomes selected. Repeat with a Shift-click / Box Select group containing both adjacent and separated key frames; confirm every selected record is duplicated with the same relative timing.
2. For a copied key group, inspect Location X/Y/Z and Scale X/Y/Z overlays. Confirm all position, quaternion and scale values are identical to the source record, outgoing interpolation is preserved, and per-channel curveHandles / handleModes remain identical but independently cloned. Change one copied handle and verify the source handle does not change.
3. Repeat on a material-slot track with Base Color RGB and PBR channels. Confirm the copies preserve color, roughness, metalness, detail strength, interpolation, custom handle coordinates and handle modes, and remain attached to the same material slot.
4. Fill the first preferred adjacent block with unselected keys and confirm Duplicate Keys finds the next collision-free shift without overwriting any source or unselected record. Select keys near frame 1000 and confirm the duplicate is placed in the nearest available block before the selection. Confirm frame spacing is retained. If no valid shifted block exists, duplication rejects without a change.
5. Verify the 120-key per-track cap: duplication that would exceed the limit must reject without partial copies. Confirm invalid/missing selected frame IDs, malformed frame records, hidden/locked mesh targets, Edit Mode, playback and busy render/modifier/modal states cannot create copies.
6. Confirm the duplicated keys become the active graph selection and can immediately be dragged as a group. Undo once and verify every duplicate disappears while the original records/selection restore; Redo restores the full group. Refresh/local recovery must retain committed copies, interpolation and Bezier metadata. Declining a new Undo branch must leave scene data unchanged.
7. Record device, browser/backend, source/duplicate frame groups, transform or material target, full value/handle equality, collision search behavior, 120-key boundary, Undo/Redo and recovery results.

### Scope boundaries

- Duplicate copies complete key records on one existing transform or material-slot track. It prefers the next free adjacent time block after the selected span and searches before the selection when required; a nearest free spacing-preserving shift is used if neither adjacent block fits.
- The copied group is selected immediately and remains editable through existing group retiming. Source keys remain unchanged. One CommandBus operation commits the complete duplicate batch.
- This does not add key deletion, copy/paste across tracks, vertical value transforms, scalar rotation curves, animation actions/NLA or animation export.

## v0.1.288 — Graph key selection and group retiming

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Select an animated mesh, camera or light in Object Mode, open its transform track and select a key in the Graph Editor. Confirm every visible compatible Location or Scale channel has key markers at the shared frame positions, while only the active channel exposes editable Bezier handles. Repeat with material Base Color RGB and PBR channel groups.
2. Use **Shift-click** on graph key markers to add and remove complete key records from the selection. Use **Box Select Keys** and drag a rectangle around a subset of visible markers. Confirm the status count, selected marker styling and Dope Sheet active-key highlight update. On touch, verify the box-select control is discoverable and the target area does not conflict with graph pan or handle editing.
3. Select multiple non-adjacent keys, then drag one selected marker horizontally. Confirm the status preview reports an integer frame delta; on release every selected key record moves by the same delta and the graph/Dope Sheet selection follows the new frame IDs. Use **Move −1 / Move +1** and verify they use the same grouped operation. Values, interpolation modes, custom incoming/outgoing handle coordinates and handle modes must remain byte-for-byte equivalent apart from each key's frame.
4. Repeat on a material slot. Confirm moving a selected material key retimes its complete color, roughness, metalness and normal-detail record without changing any PBR value or another material slot's track. Test each supported overlay family and switching the active channel after selection.
5. Create an unselected key at a destination frame that a grouped move would occupy. Confirm the complete move rejects without changing any frame, curve, selection, autosave snapshot or Undo history. Also test moves beyond frames 1 and 1000, missing/stale selected keys and the 120-key per-track limit. One valid grouped move must be exactly one Undo step and one Redo restores every moved key.
6. Cancel a pointer drag with pointer-cancel/lost-pointer-capture before release. Confirm no key is retimed and the selection remains usable. Repeat key selection with keyboard focus (Tab, Enter/Space and Shift+Enter/Space) and inspect focus visibility. Verify playback/render capture/modifier/modal blocking disables key editing rather than mutating during a blocked state.
7. Test 120 keys on Android and desktop. Record browser/backend, track kind, overlay family, selected frames, attempted delta, collision/boundary rejection, Undo/Redo, touch/pen/mouse result and any visual/interaction defects. Automated source tests do not substitute for live device acceptance.

### Scope boundaries

- Selection and box/range state are transient Graph Editor state. Selected frame IDs refer to complete transform/material key records shared across the currently visible compatible channel family; selecting one marker does not split one saved key into channel-specific subkeys.
- Group retiming applies one integer frame delta to 1–120 selected records and rejects missing keys, frame-bound violations and destinations occupied by unselected keys before any track mutation. Values, interpolation, tangent coordinates and tangent modes are preserved; the existing CommandBus path supplies one Undo/autosave transaction.
- This increment moves keys horizontally in time only. It does not add vertical multi-key value transforms, duplicate/copy/paste, group deletion, direct multi-key graph handles, multi-pane graphs, scalar rotation curves, actions/NLA, drivers, constraints, bones, shape keys, audio sync or animation export.

## v0.1.278 — Camera Still PNG Output

- Create or select a scene Camera in List, adjust its world Location/Rotation and Field of View, then open Scene → Render Output. Confirm HD (1280 × 720) is available on Android; desktop PC should also offer Full HD (1920 × 1080) and QHD (2560 × 1440). Mobile must not offer larger sizes.
- Render a scene with Ground, Water, vegetation, mesh materials, scene lights and an environment map. Confirm the PNG downloads at the exact selected dimensions and shows the scene from the selected camera, not the free viewport camera. Verify the framing and scene-camera FOV/aspect ratio.
- Confirm viewport grids, axes, selection outlines, Edit Mode cages, camera frustums and light guides are absent from the PNG. Enter Local View before rendering and confirm the still includes the full scene; after capture, the original Local View filter and all editor helpers must be restored exactly.
- Render while Water waves, Tree/Grass wind and Ground Cover wind are enabled. The still should use stable source poses, and viewport motion should resume after capture. Verify no scene geometry, camera transform, visibility, selection, undo history or saved-work state changes.
- Resize the browser while rendering if practical. Confirm the live viewport returns at its current size, with its original pixel ratio, camera projection and navigation unaffected. Confirm another render can start after completion or an encoding error.
- Test a camera with a non-default name and confirm the downloaded PNG filename is sanitized. Test unsupported/missing camera and unavailable PNG encoding failure paths. Record device, browser/backend, output size, PNG dimensions/file size and any restoration/visual defects.
- This is a real-time renderer capture, not path tracing. Inspect whether current WebGPU/WebGL2 lighting, shadows, material maps, HDR environment and generated Ground Cover render acceptably; do not treat the automated source tests as visual/browser acceptance.

## v0.1.277 — Material slot management

- On an ordinary static editable mesh in Object Mode, select a slot and choose Duplicate Slot. Confirm a new independent slot is appended and becomes active. Change its Base Color, Roughness/Metalness and image maps; verify the source slot remains unchanged. Confirm the cloned image texture can be replaced/cleared without altering the original slot.
- Move the duplicated slot up and down. Assign several faces to different slots first, then reorder and confirm each face retains its original material appearance and the face material selector follows the moved slot.
- Remove a middle, first and last slot. Faces formerly using the removed slot must move to the adjacent remaining slot; higher slot indices must remap correctly. Confirm at least one slot remains and the 128-slot ceiling disables further duplicates.
- Verify one Undo/Redo per Duplicate/Move/Remove; refresh and local recovery preserve slot names, per-face assignments and image maps. Check duplicate object, Join, Separate Selection and GLB export. Test stale/corrupt face maps and render-group failures reject without changing materials or geometry.
- Confirm collection membership, object parenting, mesh topology and transforms are unaffected. Tree/Flower/Ground/Water/Structure/Grass/Rock, evaluated/modifier/cold meshes and unsupported material types must keep their specialized controls and reject slot management. Record device, browser/backend, mesh/material/face counts, image channels and any slot-label or export mismatch.

## v0.1.276 — Per-face material assignment on joined meshes

- Join two ordinary meshes with at least two supported material slots. Enter Edit Mode, switch to Face Select, select faces on both sides of the join, choose a material slot and use Assign Material. Confirm only selected faces change and the other assignments remain unchanged.
- Use Select by Material to replace the face selection with exactly the faces assigned to the current slot; use Deselect by Material to remove only those faces. Repeat with additive selection and across multi-object Edit Mode meshes that expose the requested slot index.
- Change slot Base Color/Roughness/Metalness after assignment and confirm all faces assigned to that slot update together. Test Undo/Redo, face assignment no-op, invalid slot, one-slot target, participant missing slot, invalid/stale face maps, and a later mesh render-rebuild failure. Rollback must restore every prior material map and geometry reference.
- Duplicate and Separate Selection after assigning multiple slots; confirm face assignments survive. Save/refresh/recover and export GLB; inspect the exported joined mesh for preserved material groups. Confirm topology-changing operations invalidate stale face IDs and the rebuilt mesh returns to slot zero.
- Procedural Tree/Flower material regions and evaluated/modifier meshes must reject assignment without changing material groups. Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 remain required.

## v0.1.276 — Join Objects

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create three ordinary static editable meshes. Give each a different world translation, rotation and non-uniform scale. Select all, then make a chosen target active last. Choose **Join** in Scene Explorer List. Compare every source vertex in world space before/after; geometry must not jump, the active object keeps its name/origin/world transform, and all source shells remain disconnected.
2. Include a mirrored source with one negative scale axis. Confirm its joined face winding remains outward/consistent and all faces still render and validate. Inspect scene object list: only the active joined object remains for the selected group, with unrelated meshes and collection membership unchanged.
3. Assign two material slots to one source with different per-face material indices. Join it with another differently colored source. Confirm combined material slots are independent, geometry groups render the correct source face colors, and the active Base Color panel begins at slot zero. Save/reload, Undo/Redo, Duplicate the joined object, and Separate Selection from a joined source face; verify every surviving face retains its mapped slot. A later topology-changing operation currently invalidates the per-face map and defaults rebuilt faces to slot zero; record that limitation rather than treating it as a renderer failure.
4. Parent an unselected child mesh under a source object that will be removed by Join. Confirm the child is reparented under the active result with its world transform unchanged. Test a nested grandchild, a child whose relative matrix requires shear and singular child/active transforms. Unsafe child preservation must reject the entire join without changing source parents, HEM refs, transforms, geometry, materials or selection.
5. Confirm safe rejection for selected parent+descendant pairs, selected meshes under different parents, hidden/selection-locked objects, modifiers/evaluated geometry, UV/custom vertex data, morph/skinned geometry, texture maps, Ground/Water/structures/vegetation and unsupported material classes. Confirm no source is removed and no Undo entry is added.
6. Test 128 and 129 selected mesh boundaries, 1,000,000 aggregate vertices/faces and the 128-slot material budget using bounded fixtures. Verify mirrored/rotated/scaled matrix handling, normal orientation, child count and material-group indexing in a larger scene. Confirm failure is non-destructive.
7. Undo and Redo; refresh/recover locally; switch modes; test collection move/rename and object parenting after Join; Duplicate and Separate Selection; export GLB and re-import it. Record object count before/after, active source, vertex/face counts, material slots/groups, child count, browser/backend, GLB material results and visual transform drift.

### Safety / implementation limits

- This first pass joins up to 128 loaded ordinary static editable mesh objects with 1,000,000 aggregate vertices, 1,000,000 faces and 128 combined material slots. Sources must share the same current Object3D parent; active mesh identity, transform, name, origin and collection remain.
- Each source mesh is transformed into active-local coordinates; negative-determinant transforms reverse polygon winding. Source topology stays disconnected and coincident points are not welded. Use Merge by Distance afterward when welding is intended.
- Only supported non-textured material slots and per-face assignments are preserved. Textured/custom-data/UV/deforming meshes, generated environments and modifier/evaluated meshes are rejected. Topology-changing edits invalidate the current face-material map and currently fall back to slot zero; material reassignment UI is future work.
- Surviving direct children of removed sources are transferred only if their exact world matrix can be represented by position/quaternion/scale under the active object without shear. Selected ancestors plus descendants are rejected rather than double-counted.
- CommandBus supplies one complete Undo/autosave snapshot. Candidate geometry/materials are prepared before mutation; render/source/child/object-list failures must restore original resources and hierarchy. Automated tests do not constitute Android/desktop or GLB-export acceptance.

## v0.1.274 — Multi-object Merge by Distance

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create two meshes that contain separate, geometrically coincident or near-coincident selected vertices. Select only the duplicate vertices in Vertex Select and run **Merge by Distance** from Edit Mesh or the mobile Merge action. Start at 0.001 local units and confirm the duplicates weld into shared topology at their averaged point.
2. Repeat in Edge Select and Face Select. Edge mode should resolve the selected edge endpoints; Face mode should resolve the selected face vertices. Confirm the post-operation component selection maps to surviving vertices/edges/faces, and unrelated selections on non-participating meshes are unchanged.
3. Change the distance to zero and verify only exact coordinate duplicates merge. Increase the distance around a small cluster, then use three points in a line where A–B and B–C are within the threshold but A–C is not; anchored clustering must not chain-bridge the full gap. Unselected nearby vertices must never be included.
4. Select two or more Edit Mode meshes with different local scales/transforms. Confirm each mesh uses the same mesh-local distance independently, candidates are built before any source is replaced, participating HEMs remain independent, and all successful changes share one History/Undo/Redo step. A selected mesh with no qualifying pairs remains untouched when another group member does merge.
5. Use selections that would create a self-touching face boundary, remove every source face, or produce an invalid/non-triangulatable candidate. Confirm the complete group rejects without changing positions, faces, HEM references, selection, geometry or History. A later invalid participant must prevent an earlier valid candidate from committing.
6. Verify collapsed/duplicate face cleanup and compaction where supported. Confirm successful topology merges clear stale UV corner overrides, seams, pins and mapping annotations; failed render rebuilds restore every original HEM reference, render geometry and annotation object. Modifier stacks re-evaluate only on changed meshes.
7. Test a large selected component set near the bounded 250,000-vertex cap, exact duplicate distance zero, distance maximum and malformed/invalid selections. Confirm the app remains responsive and fails safely when the explicit work cap is exceeded.
8. Undo/Redo, change selection mode, enter/exit Edit Mode, refresh/local recovery and GLB export. Verify no vertices are welded across different scene objects; multi-object mode performs one independent merge per object. Record distance, selected/merged vertex counts, removed faces, affected mesh count, device/backend and any frame hitch.

### Safety / implementation limits

- Merge candidates are built independently per selected Edit Mode mesh. Only vertices inferred from the active Vertex/Edge/Face selection participate; unrelated vertices are never pulled into a cluster and separate objects are never welded together.
- Clusters are anchored to their lowest source vertex ID and use averaged positions; a chain of near points cannot bridge an arbitrary span. The operation is bounded to 250,000 selected vertices per mesh and a 0–1,000 local-unit distance.
- Degenerate and duplicate face records generated by successful welding are removed, unused vertices are compacted, and every remaining face must pass topology/triangulation validation. Ambiguous/self-touching results reject the entire group before source mutation.
- UV topology annotations that no longer correspond to the merged source are cleared on successful commit. Any render rebuild failure restores the prior HEM references, render geometry and all captured UV annotations. CommandBus supplies one scene Undo/autosave boundary.
- Automated tests verify candidate construction, selection mapping, multi-object independence and rollback; live Android WebGPU and desktop WebGL2 behavior remains owner verification.

## v0.1.273 — Object Parenting and World-Transform Preservation

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least two ordinary mesh objects with visibly different locations, rotations and scales. Select the child objects, then make the intended parent active last. In the Scene Explorer List, choose **Parent**. Record world matrices/locations before and after; no child may visibly jump. Confirm the parent label/depth is reflected in the Outliner.
2. Move, rotate and uniformly scale the parent. Confirm the child follows. Test a nested chain with at least three levels, then repeat with a child having a different local rotation and non-uniform scale. Where the resulting relative matrix would require shear or a parent matrix is singular, Parent must reject the complete selection without changing any link or transform.
3. Select a child and choose **Clear Parent**. Confirm it becomes a root under the scene content with its world transform unchanged. Repeat with both a parent and child selected; descendants must detach deepest-first and remain visually stationary. Confirm Parent and Clear Parent each create exactly one History/Undo entry; Undo and Redo restore both the links and transforms.
4. Select both a parent and one or more descendants. Test G/R/S using Median, Bounds and Individual Origins, axis constraints and numeric entry. Confirm parent-first application prevents descendants receiving duplicate inherited movement/rotation/scale. Compare against selecting only the parent, and confirm unselected descendants continue to follow naturally.
5. Duplicate a selection containing both parent and child. Confirm the copies reproduce the same parent-child relationships while remaining independent from the originals. Duplicate only a child and confirm the new copy stays under the original parent. Run Separate Selection on a parented mesh and confirm the new object inherits that parent.
6. Hide a parent. Every descendant must become unpickable and unselectable, descendant component rows must not accept selection, and an active child must leave Edit Mode. Reveal the parent and confirm the child local visibility choice is preserved. Test selection locks independently.
7. Delete a parent while keeping its children. Confirm surviving child roots attach to the closest remaining ancestor and retain their world transforms. Repeat deleting a selected parent+child ancestor pair with a surviving grandchild. Deletion must reject before mutation if any surviving subtree cannot be represented safely.
8. Refresh/local recovery and export GLB. Confirm hierarchy and local transforms survive restore, Undo/Redo and export. Import the exported GLB and inspect parent-child movement; record device/browser/backend, parent/child transforms, hierarchy depth and any visual drift.

### Safety / implementation limits

- Parenting is an Object Mode relation between managed scene mesh objects. It never merges Half-Edge meshes or collection records. Cameras and lights remain independent scene objects.
- Parent relationships are serialized as object-array parent indices. Older snapshots without parentIndex restore all meshes as independent roots. Invalid/self/dangling/cyclic imported links are normalized deterministically; managed hierarchy depth is capped at 64.
- Parent/Clear Parent preflight every selected root against its current world transform. Singular transforms and relative matrices that require shear are rejected, not approximated. This is limited to the app's PRS transform representation, not a general arbitrary affine parent-inverse matrix.
- A selected descendant of a selected parent inherits that parent transform once. It is not independently scaled a second time in the same Object Mode group operation. Descendant visibility inherits from every ancestor.
- Live Android WebGPU and desktop WebGL2 acceptance is owner-run; Node tests do not prove browser behavior or export parity.

## v0.1.272 — Nested Mesh Collections and Outliner Hierarchy

1. Start a clean scene and verify the List tab shows one expanded **Collection** containing the starter mesh. Create an empty collection with **+ Collection**; verify its row appears, has a zero-object count and can be collapsed/expanded without selecting or moving scene objects.
2. Add two meshes, select both in Object Mode, and use **Move** on the new collection. Verify both move together, object transforms/materials/visibility/selection locks remain unchanged, and the old collection count updates. Use the collection pencil to rename it; duplicate names should receive a unique numeric suffix.
3. Create a third collection, move one object into it, then delete the non-empty collection and confirm the prompt. Verify its objects move into the adjacent collection rather than being deleted. Cancel the prompt once and verify no state changes. Verify the final remaining collection cannot be deleted.
4. Select a collection row to make it the active creation destination. Add a new primitive and verify it appears in that collection. Duplicate an object and use Separate Selection on a face; verify both outputs remain in the source object's collection.
5. Test collection search, object-name search, Vertex/Edge/Face typed search, empty collections, hidden objects, selection-locked objects, 100+ scene objects, and mobile narrow-width scrolling. Cameras and lights should remain in their existing separate Explorer sections.
6. Undo/Redo create, rename, move and delete. Refresh and restore local saved work; verify collection order/names/active destination and mesh membership survive. Import/export GLB and confirm collection data remains a Bl3nd scene organization feature, not mesh geometry or a claim of GLB collection round-trip support.
7. Create child collections with the row **+** control. Use **Nest** (↳) to place a root/sibling collection beneath its previous sibling, then **Outdent** (↰) to return it to the grandparent level. Confirm controls disable when the move would create a cycle, exceed eight total levels, or has no valid previous sibling/parent. Imported cyclic, stale-parent and over-depth records must sanitize without an infinite traversal or orphaned collection.
8. Build an eight-level hierarchy and confirm a ninth level is rejected without changing collection order, active destination, object membership or Undo history. Reparent a collection containing descendants and confirm the whole subtree moves while descendant parent links remain intact. Attempts to move a collection beneath itself or any descendant must be rejected.
9. Collapse a parent and verify every descendant collection/object row disappears; expand it and verify the original expanded children state returns. Search for a deeply nested collection name and an object inside a nested collection; matching ancestors should reveal the path. Verify direct versus recursive object counts and selected counts remain accurate.
10. Delete a populated nested parent and confirm its direct objects move to the parent collection while its child collections are promoted one level without changing their members. Delete a root with children and verify children become roots and direct members move to a safe surviving collection. Cancel each delete prompt once and verify no state changes.
11. Repeat on desktop Chrome/Edge and Android Chrome. Record browser, renderer backend, device tier and results. Automated tests do not substitute for browser acceptance.

## v0.1.270 — Multi-object Separate Faces

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, select at least three independent editable mesh objects and enter Edit Mode. Keep transforms/materials distinct so the results are easy to identify. Choose Face Select and select one or more supported complete face regions on two meshes; leave the third without selected components.
2. Run **Separate Selection** using the existing Edit Mesh panel button, mobile Separate action or `P`. Confirm one new editable object is created for each participating source, each source retains its unselected remainder, and the untouched mesh remains unchanged. The new objects should appear beside their source objects in the Scene Explorer, become selected together in Object Mode, and be framed as one group.
3. Repeat using Vertex Select with every vertex of each intended face selected, and Edge Select with every edge around each intended face boundary selected. Confirm each mesh independently infers its complete face set. Partial faces, partial edge paths, loose vertices/edges, extra unrelated selected elements and stale IDs must reject the complete group without changing any source or creating objects.
4. Include a valid first participant and a later participant whose selection covers its entire mesh or otherwise cannot be split. The operation must reject before any scene object, HEM, render geometry, selection or History entry changes. Meshes with no active-mode components remain non-participating.
5. Confirm cut-boundary vertices are duplicated independently between each source remainder and its separated object, and across separate source objects. Move/edit a new object and verify no source or other separated mesh follows. Confirm source objects are never merged and no cross-object vertices are welded.
6. Check that every new object inherits its source transform, material slots, texture/UV mapping settings, texture-space offset, applicable procedural surface/tree identity, render flags and modifier settings. Verify source remainder and separated-object modifier stacks are both re-evaluated after the split. New object names must remain unique even when several sources have similar names.
7. Confirm all new objects are selected together. One Undo must restore the exact original object list/order, source topologies, source selection set and Edit Mode; Redo must restore all new objects and group selection. Refresh and local recovery must retain the split object list. Export a GLB and confirm the source/remainder/new objects remain independent.
8. Inject or reproduce a late retained-source render rebuild failure and a later scene-object add failure. Verify all original source HEM references, userData/UV annotations, render-geometry references, source materials, object-list order, active object, selection set and mode are restored; no staged new object or cloned resource remains attached.
9. Record device/browser/backend, number of source meshes, selected mode, participants, selected face counts, new object count, Undo/Redo, modifier, recovery and GLB results. Automated rollback tests do not substitute for browser acceptance.

### Safety / implementation limits

- Each participant uses the established non-mutating `MeshSeparation` face-subset builder. A participant must provide a supported complete-face split; full-mesh selections are rejected because they would leave an empty source object. Vertex/Edge modes infer only complete face polygons, not arbitrary loose elements or partial paths.
- All split records and new render objects are built before source mutation. Source render rebuilds retain their old geometry until every source rebuild, scene attachment and selection transition succeeds. Any failure removes staged objects and restores the original scene object list, active/selected state, source HEM references, userData annotations, material and render-geometry references.
- Each source remainder and separated object owns compact independent topology; every cut-boundary vertex is duplicated. No objects are merged and no topology is welded across object boundaries.
- The command reuses the existing `mesh.separate_faces` CommandBus entry and desktop/touch controls, so it remains one scene Undo/autosave transaction. All created objects are selected together in Object Mode and framed as a group.

## v0.1.269 — Multi-object Safe Topology Repair

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, select at least three editable meshes and enter Edit Mode. Use a repair fixture set with one safely repairable mesh (duplicate face, isolated vertex and/or orientable winding conflict), one already-valid mesh, and one mesh containing an unsupported non-manifold or contradictory component.
2. Run the existing **Repair Safe Issues** control. Confirm every selected mesh receives its own before/after report, object names are shown beside their issue rows, and the group summary lists which objects changed. The safe mesh should be repaired; the valid and unsupported-only meshes should remain unchanged.
3. Confirm non-manifold fans, faces adjacent to non-manifold fans, contradictory/non-orientable components, non-planar faces, self-intersections and untriangulatable geometry are preserved and called out in the relevant object's report. Boundary edges are valid open-surface boundaries and must not cause repair rejection.
4. Add modifiers to two changed meshes. Confirm the modifier stack is re-evaluated for every changed object, while unchanged members are not needlessly rebuilt. Verify one Undo restores all repaired topologies and one Redo reapplies them; local recovery and refresh preserve the result.
5. Repeat with one valid mesh and one unsupported-only mesh. Safe Repair should report the no-change outcome without replacing source HEM references or creating an unnecessary geometry update. Confirm object names and face/edge IDs remain scoped to their own mesh report.
6. Record device/browser/backend, participant count, changed mesh count, issue counts before/after, preserved non-manifold/winding components, Undo/Redo and modifier results. Automated candidate-failure and render-rebuild rollback tests are separate and must also pass.

### Safety / implementation limits

- Each selected Edit Mode mesh is cloned and repaired independently. Every candidate is checked before any source HEM is replaced; an invalid report, exception or increased topology issue category rejects the entire group.
- Only changed candidates are committed, through the shared group commit helper. A render rebuild failure restores every original HEM reference, UV topology annotation and source render geometry. The CommandBus supplies one Undo/autosave boundary, and every changed modifier stack is re-evaluated.
- Safe Repair retains its established conservative policy: it can remove malformed/duplicate face records, compact unused vertices and reorient safe manifold components. Non-manifold fans, adjacent components that cannot be oriented safely, contradictory winding, non-planar/self-intersecting/untriangulatable faces remain preserved and reported. Boundary edge counts are diagnostic metadata, not errors.
- This does not implement a general mesh-healing kernel or Blender BMesh parity. Separate Faces remains active-mesh-only. Automated tests cover per-mesh reports, later-candidate rejection and atomic render/annotation rollback; real Android/desktop interaction remains manual owner acceptance.

## v0.1.268 — Multi-object Dissolve and Subdivide

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Select three editable meshes, enter Edit Mode, and choose Face Select. Select a separate supported planar patch on two meshes and leave the third without selected faces. Run Dissolve. Both selected meshes should dissolve independently; the non-participating mesh must remain byte-for-byte unchanged. Confirm one History/Undo entry covers both meshes and Redo restores both.
2. Repeat in Edge Select with an interior edge whose two incident faces form a supported simple planar region. Confirm the output boundary selection maps independently on each mesh. Boundary edges, invalid IDs, unsupported regions, holes, self-intersections, non-planar regions and inconsistent topology must reject the complete group before any mesh changes.
3. Repeat in Vertex Select with an interior selected vertex fan on multiple meshes. Confirm only selected vertices within supported interior regions dissolve; boundary vertices and incomplete/unsupported fans reject the group. Verify selection mapping after each successful operation.
4. Make one valid selection on the active mesh and an unsupported selected region on a later/non-active group member. Run Dissolve. Confirm neither mesh changes, History gains no entry, and the error identifies the rejected mesh. Also test a mesh without selected components; it must remain untouched.
5. Select a scene group containing two triangulated meshes and one quad/ngon-only mesh. Run Subdivide. Every triangle on eligible group members should split into four triangles using shared edge midpoints within that mesh; quads and n-gons remain intact. The quad-only object and its existing selection must remain unchanged. Confirm one Undo/Redo step covers the complete group.
6. Inject or reproduce an invalid/non-manifold later candidate and a render rebuild failure. The operation must reject the complete group. Confirm all original HEM references, UV seam/corner/pin annotations and original render geometry are restored, with no partially changed mesh.
7. Add modifiers to multiple group members. Confirm every affected modifier stack re-evaluates after successful Dissolve/Subdivide and no stale evaluated surface remains. Test switching Vertex/Edge/Face mode, inactive participant discovery, Undo/Redo, local recovery, refresh and GLB export. Exported scene objects remain separate; no cross-object vertex welding occurs.

### Safety / implementation limits

- Dissolve and Subdivide are immediate CommandBus operations, not modal previews. Every candidate is built from an independent clone before any source mesh is replaced; CommandBus supplies one scene-level Undo/autosave boundary.
- Dissolve requires every actionable selected component/region on every participating mesh to satisfy the existing simple, consistently wound, single-boundary planar-region constraints. Unsupported selections reject the complete group.
- Subdivide preserves the current triangle-only algorithm: each triangle is split into four, with a per-mesh shared midpoint cache. Quads and n-gons are left unchanged; meshes without triangles are non-participating and retain their selection.
- These operations do not merge objects or weld topology across objects. Topology repair and Separate Faces remain active-mesh-only. Automated tests cover candidate validation and rollback; real Android/desktop interaction remains manual owner acceptance.

## v0.1.267 — Multi-object Bevel

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, select two or more editable meshes with different transforms, enter Edit Mode, and select Edge components on at least two meshes. Start Bevel with the existing direct Scene/touch control or Ctrl+B. Confirm each participant receives an independent preview and a group summary; selected group members without bevel seeds remain unchanged.
2. Test a single edge, supported contiguous chains, independent paths and mixed supported edge templates across separate meshes. Adjust width, segments (1–8) and profile. Confirm the same values are applied independently in each mesh's own topology space and repeated preview changes are rebuilt from immutable sources. The eight-seed limit applies across the entire group, not per mesh.
3. Select closed Vertex fans on multiple meshes. Test supported valences 3–8, one and multiple segments, profile shaping and differently transformed objects. Confirm each mesh remains independent. An open, boundary, non-manifold, disconnected or unsupported fan on any participant must reject the complete group.
4. Switch to Face Select and test supported planar Connected Region, Multi-Region, Continuous Surface and Individual Faces cases across multiple meshes. Group mode shares width, height, segments and profile across participants. Per-face mode switching and individual per-face settings are disabled for the group; those remain available for a single mesh. An unsupported participant rejects the complete preview.
5. Include a mesh with no selected components; verify it remains unchanged. Then include an unsupported seed/region on a later participant and confirm no mesh receives a partial preview and all source HEM references remain unchanged.
6. Confirm one valid preview. History must contain one `Bevel · N meshes` entry; Undo restores every original topology/selection and Redo restores every result. Escape restores the complete source group with no Undo entry. Inject a later render-rebuild failure during Begin and during width/height/segment/profile adjustment; verify every HEM reference is restored and the last accepted preview/settings remain paired.
7. Add modifiers to multiple participating meshes. Confirm all participant modifier stacks re-evaluate after Confirm. Test refresh/local recovery and GLB export; all objects must remain separate with no cross-object welded vertices or temporary candidates.
8. Record device/browser/backend, participant count, selected seed count by component mode, operation mode, width/height, segments/profile, topology diagnostics and preview frame time.

### Safety / implementation limits

- Only visible editable meshes already in the selected Edit Mode set with non-empty selections in the shared Vertex/Edge/Face mode participate. Group members without selected components remain untouched. Edge and Vertex operations share a total cap of eight selected seeds across all meshes.
- Each mesh uses immutable source positions/faces and its own private `HalfEdgeMesh` candidate. Existing single-mesh edge-chain/miter, closed vertex-fan and supported face-region algorithms remain the geometry authorities; every candidate's topology and triangulation must validate before any group preview is shown.
- Group Face Bevel shares one width, height, segment count and profile across participants. Per-mesh/per-face mode switching is disabled while grouped; the existing single-mesh Individual Faces controls remain unchanged.
- A render rebuild failure restores original HEM references for every participant, including the currently failing mesh. Confirm is one complete scene Undo transaction and re-evaluates every participant's modifier stack; Cancel restores the complete pre-operation snapshot. No topology is welded across objects.
- v0.1.268 adds atomic multi-object Dissolve and triangle-only Subdivide; topology repair and Separate Faces remain active-mesh-only. Automated tests prove source-level candidate/rollback behavior; live Android WebGPU and desktop WebGL2 acceptance remains manual owner verification.

## v0.1.266 — Multi-object Loop Cut

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, select at least two separate editable mesh objects and enter Edit Mode. Switch to Edge Select. Select one valid quad-loop seed edge on each of two or more meshes; confirm the active selection can be on either participant.
2. Start Loop Cut with the existing direct Scene/touch control or Ctrl+R. Confirm each participating mesh receives its own private preview and the group summary reports the mesh and loop counts. Meshes in the Edit Mode group with no selected seed edges must remain unchanged.
3. Drag horizontally, use left/right nudges, and enter a numeric offset. Confirm every participant slides together using its own local edge orientation. Test one through eight cuts per loop using wheel/+/- controls; the same cut count is applied across the group. Confirm offsets stay strictly inside source edges and every preview is rebuilt from the original group source rather than accumulated.
4. Test multiple independent seed paths on one mesh and seeds on additional meshes. Duplicate seeds on the same path should deduplicate. A total of more than eight selected seed edges across the group must reject before preview. Paths crossing/overlapping within one mesh retain the existing rejection behavior.
5. Make one participant unsupported (for example, seed a boundary/non-quad/ambiguous-pole path or invalid source topology). Confirm the complete group preview is rejected and no other mesh's HalfEdgeMesh or render geometry changes. Use two supported loops and one unsupported loop to verify all-candidate preflight.
6. Confirm one valid group preview. History must contain one `Loop Cut · N meshes` entry; Undo restores every source topology/selection and Redo restores every result. Escape restores every source without an Undo entry. Test a forced render-rebuild failure and verify every original HEM reference is restored.
7. Add modifiers to multiple participating meshes. Confirm modifier stacks re-evaluate for all participants after Confirm and the restored source after Cancel. Refresh/local recovery and export GLB; confirm each object remains separate, no temporary candidate topology is saved/exported, and selected edge/cut topology is retained.
8. Repeat with different object transforms and at least one extraordinary-pole continuation. Record device/browser/backend, mesh count, selected seed count, loop count, cuts/offset, topology diagnostics and preview frame time.

### Safety / implementation limits

- Only visible editable meshes already in the selected Edit Mode set with non-empty Edge selections participate. Group members without seed edges remain unchanged. The total selected seed-edge count is capped at eight across all meshes; each Loop Cut still supports one to eight cuts per loop.
- Each mesh uses its own immutable positions/faces and independent private `HalfEdgeMesh` candidate. Its quad-strip/pole traversal, final topology and face triangulation must validate before any group candidate is previewed. The same normalized offset and cut count are passed to each mesh, but there is no shared/welded topology.
- A render rebuild failure restores the original HEM references for every participant, including the currently failing mesh. Confirm is one complete scene Undo transaction and re-evaluates participating modifier stacks; Cancel restores the complete pre-operation snapshot.
- v0.1.267 adds group Edge, Vertex and supported Face Bevel with independent candidate builds and atomic rollback. v0.1.268 adds atomic multi-object Dissolve and triangle-only Subdivide; topology repair and Separate Faces remain active-mesh-only. Automated tests prove source-level candidate/rollback behavior; live Android WebGPU and desktop WebGL2 acceptance remains manual owner verification.

## v0.1.265 — Multi-object Extrude and Inset

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, select at least two ordinary editable meshes with different transforms and enter Edit Mode. Switch to Face Select, select one or more faces on each of two or more meshes, and start Extrude. Confirm the preview updates every mesh that has selected faces while preserving each mesh's own active selection, topology and object identity.
2. Drag, nudge and type positive/negative Extrude values. Confirm each mesh's selected regions follow their own face-region normals and the same numeric value is applied in each mesh's local topology coordinates. Use meshes with different translations, rotations and non-uniform scales; record any visible world-distance differences caused by object scale rather than assuming a world-unit extrusion.
3. Select disconnected planar regions on multiple meshes, including concave planar patches. Confirm each mesh processes its own simple-boundary regions independently, totals are reported across the group, and every selected output face remains selected. A group member with no selected faces must remain completely unchanged.
4. Repeat with Inset at 0.005, typical and 0.9 amounts. Confirm the normalized amount remains relative to each region's shortest boundary edge and each mesh retains its own independent topology/selection. Test rotated planar regions, multiple islands and concave boundaries.
5. Test an unsupported region on one participating mesh (holes, connected non-planar patch, shared-vertex islands, invalid topology or unsafe boundary). The complete group preview must reject; no other mesh may keep a successful-looking partial preview. Change to a valid selection and confirm a complete preview then appears.
6. Preview several values in succession and confirm every rebuild uses immutable original topology, not the last preview. Enter a value that rejects, then restore a valid value. Verify no faces/vertices accumulate across repeated previews.
7. Confirm each operation once. History must contain exactly one group entry with all participating mesh names/count, Undo restores each original topology/selection, and Redo restores all results. Esc must restore all source meshes and create no Undo entry. Test repeated undo/redo after object switching and with active modifiers on multiple participating meshes; all affected modifier stacks must be re-evaluated after Confirm.
8. Refresh/local recovery and export GLB. Confirm topology, independent selections, transforms, materials and object separation persist; no temporary candidate, helper geometry or cross-object welded vertices are introduced. Record participating mesh count, face/region count per mesh, values, backend/device and frame time.

### Safety / implementation limits

- Only visible meshes in the existing Edit Mode group with non-empty Face selections participate. Group members with no selected faces remain unchanged. The operation does not pull unselected Object Mode meshes into the group.
- Each mesh is rebuilt from immutable positions/faces using the existing validated single-mesh Extrude/Inset algorithms. All candidate sources, selected regions, resulting topology and triangulation must pass before the group preview is applied. A failed candidate rejects the entire group.
- Extrude uses each region's local face normal and the common numeric amount in that object's local topology coordinates; Inset uses the common normalized amount against each region's own shortest boundary edge. This is not a shared/welded topology operation.
- Confirm records one complete scene Undo entry. Cancel restores the complete pre-modal snapshot. Modifiers are re-evaluated for participating meshes after Confirm and for the restored scene after Cancel.
- At the v0.1.265 baseline, Loop Cut and Bevel remain active-mesh-only; later multi-object Loop Cut and Bevel acceptance is covered in the v0.1.266 and v0.1.267 sections above. v0.1.268 adds group Dissolve and triangle-only Subdivide; topology repair and Separate Faces remain active-mesh-only. Automated tests prove source-level candidate/rollback behavior; live Android WebGPU and desktop WebGL2 acceptance remains manual owner verification.

## v0.1.264 — Multi-object Edit Mode Foundation

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. In Object Mode, create/select at least two separate editable meshes with different transforms and different topology sizes. Enter Edit Mode. Confirm the complete selected-object set remains present, each mesh has its own cage overlay, and no meshes or vertices are merged.
2. Change active mesh by tapping/clicking its cage. Confirm its orange active outline/state changes while the other selected meshes stay in Edit Mode. Tap an unselected visible mesh; it must not enter the set or receive component selection. Return to Object Mode to change object selection, then re-enter.
3. In Vertex, Edge and Face Select, verify each mesh retains its own selection IDs. Switch selection mode and confirm all meshes convert their own selections independently. Select All, Deselect and Invert must affect every mesh, respecting each mesh's different vertex/edge/face count. Repeat with Box, Circle and Lasso.
4. Exercise G/R/S with Median, Bounds, Cursor and Individual Origins. Use differently translated, rotated and non-uniformly scaled meshes. Test Global and Local axes, view-plane movement, axis/plane constraints, numeric entry, grid/target snapping, Fine 10% and Proportional Editing. Confirm the active mesh supplies the shared Local orientation reference, world-space motion is consistent and each mesh's local vertices are transformed correctly.
5. Confirm the viewport preview updates all selected mesh cages/render geometries while dragging. Apply once and check History has one group transform entry; Undo restores all original vertex coordinates, Redo reapplies all. Escape must restore every mesh exactly and create no history entry. Repeat after changing active mesh during a fresh modal.
6. Select components on at least two meshes and Delete. Confirm every affected mesh changes, unaffected meshes remain identical, and one Undo restores all independent source topology and selections. Test an invalid/unsupported selected element on one mesh; no other mesh may be partially deleted. Test empty selection and ensure no history entry is created.
7. Add active modifiers to multiple meshes. Confirm edit cages remain distinct, G/R/S modifies the underlying source cages, and accepting a transform re-evaluates every affected modifier stack. Confirm no concurrent modifier jobs or stale evaluated surfaces remain. Extrude and Inset gain multi-mesh support in v0.1.265; v0.1.266 adds multi-mesh Loop Cut with all-or-nothing candidate preview and one group Undo. v0.1.267 adds multi-object Edge, Vertex and supported Face Bevel with all-candidate preview/rollback. v0.1.268 adds group Dissolve and triangle-only Subdivide; repair and Separate Faces remain active-mesh-only. Verify each operation remains isolated per object.
8. Use Scene Explorer element rows to select a vertex/edge/face on a second selected mesh. Confirm the active mesh changes while the first mesh selection remains intact, and changing Vertex/Edge/Face mode converts the existing selections on every selected mesh. Attempt to choose an element from an unselected outsider; the request must be rejected without changing mode, active mesh, group selection or any component set. Return to Object Mode, change object selection, then re-enter Edit Mode and confirm the new group is respected.
9. Duplicate/rename/hide/show/Local View, refresh and use local saved-work recovery. Confirm the selected mesh set and each object's independent vertex/edge/face selection state restore correctly. Export GLB and confirm meshes remain separate objects with unchanged cross-object topology and correct transformed geometry.

### Safety / implementation limits

- Every object retains its own HalfEdgeMesh, object transform, material slots and independent topology indices. No automatic joining, vertex welding or shared scene-level topology is performed.
- Multi-mesh G/R/S uses one immutable source-position snapshot per mesh and one modal Undo transaction. World-space deltas are converted through each mesh's own transform; non-uniform world-axis shear limitations of the scene's TRS object transforms remain unchanged.
- Multi-mesh Delete validates every selected private candidate before the first source mesh is replaced. A failed candidate must leave all source meshes and selection data unchanged.
- v0.1.264 supports multi-mesh selection, overlays, region selection, G/R/S and Delete. v0.1.265 adds multi-mesh Extrude and Inset. v0.1.266 adds multi-mesh Loop Cut with independent per-mesh seed mapping, a total eight-seed cap, all-candidate validation/preview, full rollback and one group Undo transaction. v0.1.267 adds multi-object Edge, Vertex and supported Face Bevel with per-mesh candidates and atomic rollback. v0.1.268 adds multi-object Dissolve and triangle-only Subdivide; repair and Separate Faces remain active-mesh-only until their group policies are implemented.

## v0.1.263 — Shallow-Water Shoreline Color Gradient

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a flat Ground and Water with a visible overlap along the Ground boundary. Confirm a restrained cyan/teal depth tint appears smoothly in the shallow supported shoreline region and fades toward deeper water. The tint should be continuous rather than broken into the animated foam patches.
2. Create a gently sloped Ground contour beneath Water away from the Ground mesh edge. Confirm shallow coloration also follows the supported sloped near-water contour. Deep overlap (at or beyond the existing 0.42-unit depth limit), raised land above Water, and uniformly shallow interior overlap must retain the prior base Water color.
3. Compare flat, sloped and mixed-height Ground, then translate/rotate/scale Ground and Water within the supported horizontal/yaw transform envelope. Tint must follow the same sampled Ground/Water relationship as shoreline foam. Unsupported tilted or malformed pairs must safely opt out without changing source colors.
4. Change Crest Foam Strength, Shoreline Foam Strength, Foam Width, Patch Size and Current Direction/Strength. These controls may affect only their established foam layers/advection; the smooth shallow tint must stay stable and must not become patchy or disappear when foam strength is zero.
5. Verify wave movement still changes only the existing bounded local-Z preview. The ±0.04-unit displacement envelope, three-surface / 8,192-vertex / 20-Hz budgets, Ground clearance, baseline color capture and exact source-color restoration must remain unchanged.
6. Enter Edit Mode, pause/resume animation, hide/show Water/Ground, use Local View, duplicate Water, Undo/Redo, refresh/local recovery and export GLB. The exact source vertex colors/material maps and saved records must be restored; no tint mask, helper mesh, setting or generated data may be serialized/exported.
7. Repeat with up to four visible Ground fields and three Water surfaces. Record device/backend, Ground and Water sizes/transforms, Water vertex counts, frame time and observed tint quality. The new sampler may allocate only its bounded foam/tint arrays for the existing selected Water update; it must not add per-object UI or persistent state.

### Safety / implementation limits

- Shallow tint is a renderer-only, linear-space vertex-color multiplier computed from the same actual Ground height field, shallow depth, boundary distance and slope support used by shoreline foam. It is smooth and time-stable; crest/shoreline foam remains separately animated.
- The tint blends a restrained cyan bias from the immutable captured Water vertex-color baseline before the existing whitening pass. Omitted tint data preserves the old color path exactly; malformed masks reject before any color mutation.
- No Ground/Water source mesh, Half-Edge topology, Base Color/Roughness/Normal map, UV0/UV1, saved material record, scene setting, Undo record or GLB content changes. This is not depth-buffer refraction, physical water optics or fluid simulation.
- Automated tests establish bounded sampling and color-buffer behavior only; Android WebGPU and desktop WebGL2 appearance/frame-time acceptance remains manual owner verification.

## v0.1.262 — Natural Ground Cover Growth Patches

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create/select a Ground, enable Show Dense Ground Cover and compare Meadow, Alpine and Dry Grass at matching seed/density. Confirm grass tufts form irregular seeded patches with visible open clearings rather than evenly filling the surface. Flower and stone accents should concentrate in compatible patch regions without forming a separate uniform carpet.
2. Change only the Ground seed. Confirm the patch arrangement changes deterministically; restoring the previous seed reproduces the exact same grass, flower and stone positions, kinds, yaw, scales and colors. Reload the same saved Ground and confirm the arrangement is identical.
3. Test small/large and wide/tall Grounds, minimum/maximum density, Flat/Rolling Hills/Hills/Mountains, and Natural/Alpine/Arid/Rocky surface profiles. Confirm all accepted samples stay within Ground bounds and conform to sampled surface heights/normals; steep or invalid regions remain rejected.
4. Confirm grass retains its terrain/style tint and v0.1.261 root-to-tip vertex-color shading. Flower/stone accents retain their existing palettes. Do not expect a new UI setting: the patch field is deterministic from the existing per-Ground seed.
5. Test four enabled Grounds and the reduced shared budget on later Grounds. Grass + flowers + stones must remain at or below 512 combined instances per Ground and 2,048 globally; accents remain at or below 64 per Ground. Candidate generation is bounded to at most 1,224 cells per full-budget Ground and runs only when the existing 400 ms registry scan rebuilds a changed preview.
6. Verify the 20 Hz Breeze preview still affects grass only and returns exactly to its baseline matrices at zero strength and in Edit Mode. Confirm changing style, density, seed or terrain invalidates/rebuilds the preview without stale meshes.
7. Test Ground transforms, terrain painting/profile edits, Hide/Show, Local View, duplication, Undo/Redo, reload/local recovery and GLB export. Scene Explorer, Half-Edge topology, editable Grass objects, source Ground materials/maps, UV0/UV1 and GLB contents must remain unchanged; renderer-only instances must remain non-pickable and excluded from export.

### Safety / implementation limits

- Patch ranking uses deterministic smooth value noise over a bounded oversampled candidate grid. Each candidate cell is used at most once; output count remains governed by the existing requested density, slope filtering and instance reserves.
- This is a spatial distribution heuristic, not ecological simulation, real species competition, terrain growth or physical plant placement. It adds no scene objects, stored settings, persistent masks, geometry, dependencies or per-frame animation cost.
- Visual quality and frame pacing still require owner verification on the named browser/backend targets; automated tests only verify deterministic bounded layout behavior.

## v0.1.261 — Ground Cover Blade Color Variation

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create/enable Dense Ground Cover and compare Meadow, Alpine and Dry Grass in Material Preview at identical seed and density. Confirm blade roots have a restrained darker value and tapered tips a subtle brighter value; adjacent blades should show mild variation rather than identical flat ribbons.
2. Orbit close to the Ground and inspect from top, low and grazing angles. Confirm there are no bright/white tips, dark bands, visible color seams between the two ribbon sides, sudden per-section steps or flickering. The tint must remain subtle in both bright and dim studio lighting.
3. Change the Ground Cover style and seed. Confirm the existing Meadow/Alpine/Dry instance palette and deterministic layout variation remain visible beneath the vertex ramp; Breeze Strength must still affect only matrices and not recolor the blades over time.
4. Compare with Wildflower & Stone Accents enabled/disabled, Ground terrain profiles, Ground layer profiles and Ground Paint. Confirm the ramp applies only to the render-only grass geometry; flower/stone colors and all Ground Base Color/Roughness/Normal sources, UV0/UV1, masks and saved material records remain unchanged.
5. Verify color attribute count exactly matches position count for each shared geometry, all values remain finite and within the bounded shade range, and geometry stays <=64 vertices / <=48 triangles per style. The new color data must not add per-instance geometry, extra InstancedMeshes, animation updates, or change the 512-per-Ground / 2,048-global caps.
6. Repeat Ground transform, hide/show, Local View, terrain edits, duplication, Undo/Redo, reload/local recovery and GLB export. Confirm the color ramp is regenerated only with its shared renderer geometry, no source Ground/grass mesh or scene material data changes, and no cover instances appear in GLB.

### Acceptance limits

- The ramp is renderer-only vertex color on the existing shared tuft geometry. Existing per-instance palette color remains active and multiplies the vertex ramp.
- No new vertices/triangles, scene records, editable objects, material slots, saved settings, external textures, dependencies or export data are introduced.
- Automated regressions prove attribute structure and bounded values only; actual Android WebGPU/desktop WebGL2 shader appearance and frame-time parity remain manual owner acceptance.

---

## v0.1.260 — Distinct Ground Cover Tuft Silhouettes

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. On a medium and large Ground, compare Meadow, Alpine and Dry Grass at the same density and seed. Meadow should read as a fuller six-blade tuft, Alpine as a compact eight-blade upright tuft, and Dry as a four-blade sparse/swept tuft. Switch styles repeatedly; the preview should rebuild without adding Scene Explorer rows.
2. Inspect close-up silhouettes at low and high camera angles. Confirm no blade gaps expose a flat single plane, tips remain tapered, roots stay within the tuft footprint, and no style creates visible spikes, inverted faces or floating roots. Compare minimum/maximum Ground Cover Density.
3. Repeat on Flat, Rolling Hills, Hills and Mountains Grounds at minimum, middle and maximum terrain relief. Confirm positions/normals still follow terrain, steep-slope rejection remains style-specific, and Ground translation/rotation/non-uniform scale moves the full preview consistently.
4. Repeat each style with Natural, Alpine, Arid and Rocky Ground surface layers, Off/On layer blending, and an active Ground Paint mask. Confirm Ground Base Color, Roughness, Normal maps, UV0/UV1, layer masks and source material records are unchanged; the separate cover material must not tint or replace the Ground surface.
5. Verify the shared instance counts remain unchanged: <=512 combined grass/flower/stone instances per Ground and <=2,048 across four Grounds. The new shared style geometries must stay <=64 vertices / <=48 triangles each; the 400 ms registry scan and 20 Hz breeze update remain unchanged.
6. Set Breeze Strength to 0, then to its maximum, and enter Edit Mode. Confirm exact baseline matrix restoration at zero and in Edit Mode; all styles sway only through the existing bounded instance-matrix path. Exit Edit Mode and confirm the animation resumes without a jump.
7. Verify Local View, hide/show, Ground terrain edits, duplication, Undo/Redo, refresh/local recovery, selection/cursor/transform snapping safety and GLB export exclusion. Export must contain only the editable Ground and existing scene objects, never render-only cover instances.

### Acceptance limits

- This release changes shared source geometry only; it does not change instance placement, density, count, per-Ground/global caps, accents, wind settings, saved Ground data, materials, or export behavior.
- Meadow/Alpine/Dry geometry budgets are 48/64/32 vertices and 36/48/24 triangles respectively. All are shared once per style, not duplicated per instance.
- The appearance and frame-time checks remain manual owner acceptance; automated geometry and release-marker tests do not establish WebGPU/WebGL2 visual parity.

---

## v0.1.258 — Animated GPU-Instanced Ground Cover

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a Ground, enable **Show Dense Ground Cover**, and confirm Meadow, Alpine and Dry styles appear as terrain-conforming instances. Change Density and confirm placement rebuilds deterministically without creating Scene Explorer objects.
2. Adjust **Breeze Strength** through 0, 0.25, 0.5 and 1. Confirm sway is smooth, spatially varied and remains within a gentle lean; set it to 0 and verify the exact original instance transforms are restored without rebuilding the source Ground.
3. Change Breeze Strength while the cover remains enabled. Confirm it takes effect without changing instance count, random layout, selected object, terrain geometry, UVs or the setting's expected single CommandBus/Undo change.
4. Enter Edit Mode on another mesh and return to Object Mode. Confirm ground-cover wind pauses in Edit Mode and resumes without cumulative transform drift. Hide the Ground, exclude it via Local View, move/scale/rotate it, edit its terrain profile and delete it; the render-only cover must follow, rebuild or disappear within the existing registry refresh window.
5. Duplicate a Ground and confirm style, density, seed and Breeze Strength copy. Undo/Redo and reload/local recovery must restore the saved settings. Set Breeze Strength to 0 and confirm the cover remains static after reload.
6. Confirm no cover tuft is pickable, selectable, snappable or included in Scale/Move target acquisition; the source Ground selection and paint tools remain usable. Export GLB and confirm no InstancedMesh cover is exported and no source mesh positions/topology are modified.
7. Test four visible Grounds and the 2,048-instance total cap. Record device/browser/backend, frame pacing, visual sway, visibility/rebuild cleanup, Edit Mode pause, setting persistence and export behavior.

### Safety / implementation limits

- Wind is viewport-only and rotates bounded instance matrices around a fixed world breeze axis; it never deforms source Ground/Grass/Tree geometry. Each Ground's instance matrices are captured immutably and restored byte-for-byte when Breeze Strength is zero or Edit Mode pauses animation.
- Animation updates at no more than 20 Hz and is capped by the existing 2,048 total instance ceiling. Maximum lean is 0.18 radians at strength 1; strength defaults to 0.35 and is saved per Ground.
- No physics, collision, wind shadowing, gust simulation, tree interaction or export animation is added. Android WebGPU and desktop WebGL2 runtime/performance acceptance remains pending.

---

## v0.1.257 — GPU-Instanced Ground Cover

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Add a Ground, select it and open Scene → Ground Settings. Confirm **Show Dense Ground Cover** is off by default. Enable it and verify a low-poly tuft field appears over the terrain without adding rows to Scene Explorer or changing the Ground mesh's editable vertex/edge/face counts.
2. Cycle Meadow, Alpine and Dry Grass. Confirm the palette changes, placements remain deterministic for the same Ground/settings, and steep terrain samples are rejected rather than floating. Change density from 0.25× to 1.50× and verify the field responds. A single Ground must never exceed 512 instances; the viewport must never exceed 2,048 total instances across at most four enabled visible Grounds.
3. Set Rolling Hills, Hills and Mountains terrain profiles; confirm tufts follow the rebuilt height field instead of remaining at the old Z. Move, rotate and non-uniformly scale the Ground; verify positions and surface alignment follow its world transform. Confirm terrain edits that retain the same geometry UUID still trigger a cover rebuild.
4. Hide the Ground, enter/exit Local View with other objects, and delete the Ground. Its separate render-only cover must disappear promptly and must not remain visible over unrelated objects. Restore visibility/local view and confirm the enabled setting recreates the preview.
5. Duplicate the Ground and confirm both copies retain the same normalized style/density/enabled settings but own separate instance layouts. Toggle/style/density changes must each record through the normal CommandBus path; test Undo/Redo, reload and local recovery. Existing Ground snapshots without cover settings must restore with cover Off.
6. Enter Edit Mode and select/tap vertices, edges and faces under the cover. Confirm the instanced tufts do not intercept selection, cursor snap, transform-target raycasts or mesh visibility. Export GLB and verify neither the cover preview nor helper geometry is present; source Ground and manually added editable Grass clumps remain unchanged.
7. Compare Android/desktop frame time with cover Off/On at 0.25×/0.80×/1.50× density and on 4/20/200-unit Grounds. Record device/browser/backend, per-Ground instance count, frame time and visual quality. Renderer-only instances cast/receive no shadows and do not participate in vegetation wind.

### Safety / compatibility limits

- The render pass is one non-pickable `THREE.InstancedMesh` per eligible Ground, with shared per-style geometry/material and a hard limit of 512 instances per Ground. Unsupported/malformed Ground grids and steep cells opt out safely.
- The preview is viewport-only: it is not serialized as scene geometry, is absent from Scene Explorer and GLB exports, and never mutates Ground Half-Edge/render source buffers. Settings alone persist and are undoable/duplicated.
- No automatic dense tree forest, GPU grass shadowing, wind/collision, physical growth or editable per-tuft objects are implied. Actual WebGPU/WebGL2 visual quality and device performance must be owner-verified.

## v0.1.256 — Procedural Tree Foliage Detail

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Add one Pine, one Oak and one Cluster from Add → Surface → Trees. Confirm each is still one ordinary editable mesh and has 24 geometry-attached leaf/needle blades (eight per crown). Pine detail should read as narrow tapered needles; Oak and Cluster should have visibly broader leaf blades. Inspect the canopy from multiple angles and distances; no blade should float away from its crown or form a separate Scene Explorer object.
2. Rotate each tree through a full view orbit. Check that the new cards extend the silhouette without obscuring the underlying canopy, crossing the trunk/support branches excessively, or creating conspicuous one-sided gaps. Inspect materials in solid/material preview; bark must remain on trunk/supports and foliage slots on blades/crowns.
3. Enable Vegetation Wind and vary Speed/Strength. Confirm leaf/needle blades sway with the existing foliage preview while the trunk and branch supports remain rigid. Pause wind, enter Edit Mode, exit Edit Mode and export GLB; source/edit/export geometry must be stable and the preview must resume without a jump.
4. Duplicate, rename, transform, hide/show, Undo/Redo, save and reload a newly created tree. Confirm its detail is retained as ordinary source mesh topology and all existing object/material/recovery behavior remains intact. Existing trees saved before this release intentionally keep their previously stored geometry; they are not automatically rebuilt. Adding a new tree exercises the updated geometry.
5. Scatter a mixed grove at 2, 12 and 24 trees. Confirm each tree remains independent and editable, placement and one-step rollback remain unchanged, and the shared wind limits remain 48 objects / 12,000 vertices / 20 Hz. Compare memory/frame time on an actual Android device and desktop; do not infer live renderer performance from Node tests.
6. Record device/browser/backend, tree kind/count, renderer frame time, scene size, wind enabled/disabled behavior, Edit Mode/export, Undo/Redo and reload results. The source generator must remain at or below 5 geometry components / 320 vertices / 160 triangles per tree.

### Safety / compatibility limits

- Each newly generated tree adds 24 deterministic leaf/needle blades across its three crowns (two triangles per blade). Detail is attached to the existing merged editable mesh and uses the established foliage material groups and wind preview; it adds no objects, background services or new dependencies.
- Existing saved trees retain their serialized geometry. Rebuild/replacement is intentionally not automatic, avoiding changes to user-edited geometry. This is a staged low-poly silhouette enhancement, not physically simulated botanical foliage or a high-density leaf system.
- Automated geometry/material/wind regression coverage does not replace Android/desktop visual, interaction or performance acceptance.

## v0.1.255 — Joint UV Atlas Stretch Optimization

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Select a mesh with an authored multi-chart UV layout, run Analyze UV Quality and confirm the analysis is complete/current. Confirm **Optimize Atlas Together** remains disabled until analysis succeeds and is disabled for partial/invalid analysis, stale UV signatures, evaluated geometry and atlas sizes above 16 charts / 1,200 triangles / 6,000 used vertices.
2. Run Optimize Atlas Together on a small curved multi-chart atlas. Confirm the charts refine together in one shared atlas-density objective, all output triangles retain their original winding and non-zero area, the complete atlas score improves, and packing stays inside the 0–1 tile. Compare the result against repeated per-chart/large-atlas optimization; the joint solve should report one complete-atlas reduction rather than chart-by-chart partial progress.
3. Pin a whole island and a UV vertex on another chart, then analyze and optimize. Confirm the corresponding entire charts remain byte-exact while other eligible charts can move. Repeat with a mixed-winding chart and a chart with ambiguous per-vertex UV seams; both must remain exact fixed contributors to the global objective.
4. Confirm each eligible chart retains two deterministic gauge anchors and no chart drifts as a rigid component. The solve is bounded to four iterations, ten backtracking trials per step and 96,000 triangle evaluations. Check low/zero-budget and invalid/degenerate inputs reject without mutation.
5. Apply once, Undo once and Redo once. Verify the operation remains one CommandBus UV-corner override transaction, survives local recovery/reload, and does not alter mesh positions, indices, Half-Edge topology, material slots, image maps, seams, whole-island pins or UV vertex pins.
6. Record chart/triangle/vertex counts, fixed chart count, completed iterations, actual triangle evaluations, before/after atlas score, device/browser/backend, solve responsiveness, pack result and Undo/Redo/reload behavior.

### Safety / implementation limits

- Joint mode is a bounded heuristic across at most 16 charts / 1,200 triangles / 6,000 used vertices; it is not a global optimum. Every eligible chart is optimized in one shared-gradient solve, while each chart has two deterministic gauge anchors.
- Whole-island/vertex-pinned, mixed-winding, ambiguous-seam and otherwise unsupported charts remain fixed in both the objective and output. The complete result must repack around those charts, remain in 0–1 and measurably improve the complete atlas score.
- The existing independent per-chart and ranked large-atlas actions remain available and unchanged. No topology, material or scene-object data is modified.

## v0.1.254 — Bounded Larger-Atlas UV Stretch Optimization

1. Open a mesh with 9–16 UV charts and no more than 1,200 triangles / 6,000 used source vertices. Run **Analyze UV Quality** and confirm the current layout is completely analyzed. The action label should switch to **Optimize Larger UV Atlas**; small atlases should retain **Optimize Existing UV Stretch**.
2. Run the optimizer on a 16-chart atlas with several higher-distortion charts. Confirm only the three largest chart contributions are chosen for that run, the other eligible charts remain exact fixed obstacles, and the complete atlas score improves after packing. Record selected/deferred candidate counts, iteration count and estimated work; the latter must stay at or below 540,000 triangle evaluations and iterations at or below 8.
3. Pin one whole chart and one vertex-pinned chart, analyze again, then optimize. Confirm pinned charts, mixed-winding charts, ambiguous UV-seam charts and deferred candidates retain exact UV corner coordinates. Movable candidates may repack only into the available 0–1 tile space and must retain consistent triangle orientation/nonzero area.
4. Confirm one successful run creates one UV-corner CommandBus History entry. Undo, Redo and reload/local recovery must restore the complete layout. Mesh position/index buffers, Half-Edge topology, materials, image maps, seams and pin records must remain unchanged.
5. Confirm the small-atlas route is unchanged at 8 charts / 512 triangles / 4,096 used vertices. Larger-atlas mode must reject more than 16 charts, more than 1,200 triangles, more than 6,000 used vertices, partial/stale analysis, impossible fixed-obstacle packing, non-finite UVs and a candidate that fails the final complete-atlas improvement test without changing UVs or History.
6. Test Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record the chart/triangle/vertex counts, selected and deferred candidates, pin count, before/after score, budget estimate, responsiveness, Undo/Redo and reload results. Atlases above the medium tier remain intentionally unsupported by this action.

## v0.1.253 — Optimize Existing UV Stretch

1. Open a scene with an editable indexed mesh, choose Scene → Material → UV Editor, and ensure a UV layout already exists. Run **Analyze UV Quality** and confirm the analysis is complete (not sampled/partial) before using **Optimize Existing UV Stretch**.
2. On a small curved chart, run the new action. Confirm the current seams/chart boundaries remain unchanged, UV triangles remain non-degenerate and consistently oriented, the layout remains inside the 0–1 tile, and the reported complete-atlas stretch score decreases. This action must not invoke Smart UV Unwrap or regenerate the UV projection.
3. Pin one whole island and one UV vertex on another chart, analyze again, then optimize. Confirm their complete charts retain exact corner coordinates while eligible neighboring charts may refine/repack. Repeat with a chart that has mixed triangle winding, ambiguous per-vertex UV seams, and an already-optimal chart; each must stay fixed while supported charts may improve.
4. Confirm one successful action is exactly one Undo step and one Redo step. Undo, redo, reload the saved scene, and verify the accepted UV corner overrides remain intact. Mesh positions, indices, Half-Edge topology, material slots, image maps, seam records and pin records must not change.
5. Confirm safe rejection (no scene mutation) for more than 8 charts, more than 512 triangles, more than 4,096 used vertices, partial/invalid analysis, stale analysis after any UV edit, malformed/non-finite UV data, impossible packing around fixed charts, and a candidate whose final atlas-wide score does not measurably improve. Check that the UI disables the action until a complete current-layout analysis is available and that evaluated modifier previews remain excluded.
6. Test on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record chart/triangle/vertex counts, pinned and fixed chart counts, before/after score, execution responsiveness, and Undo/Redo/reload results. Larger atlas jobs remain outside this bounded first pass.

## v0.1.252 — Transform Gizmo Hover and Press Feedback

### Desktop Chrome / Edge WebGL2

1. Start Move, Rotate and Scale separately. Move the mouse over each X/Y/Z arrow or rotation ring, each XY/YZ/XZ plane square, and the center/free handle. Only the corresponding handle family should brighten; moving into blank viewport space should clear the hover glow without changing the transform.
2. Press and drag each handle. Confirm its visual group remains strongly highlighted for the full active drag, even while pointer capture retargets movement events to the SVG root. Pointer-up returns to the ordinary hover state if the pointer remains over the handle; pointercancel/lost capture/blur clears the active glow and keeps the existing transactional Cancel rollback.
3. Rebuild the guide by changing camera orientation, orbiting, zooming, resizing, or updating modal preview. Confirm the current hover/active identity is restored on the regenerated SVG without shifting guide geometry or hit regions.
4. Move the pointer over non-handle guide decorations, pivot labels, target markers and blank viewport space. Confirm none become interactive or acquire a highlight. Blank-area modal drags must continue to route through the canvas normally.

### Android Chrome / WebGPU and touch-capable devices

1. Start Move, Rotate and Scale. Tap/press an axis, plane, ring or center handle and confirm pressed feedback appears immediately and remains visible through the drag. Confirm no hover highlight is left behind after release or Cancel.
2. Use a second touch during an active gizmo drag. Existing single-primary-pointer arbitration must remain intact; the second touch must not change the highlighted handle, re-anchor the transform or start a competing gesture.
3. Confirm the expanded touch hit regions and visible gizmo geometry are unchanged. Try the blank area outside handles and verify ordinary viewport modal dragging still works.

### Safety / implementation limits

- Hover tracking is limited to unpressed mouse/pen pointer movement. Touch devices receive press feedback only; no synthetic hover is inferred.
- Highlighting is a DOM/SVG presentation state only. It does not alter handle coordinates, axis constraints, transform math, command snapshots, selection, scene data or serialized preferences.
- Only groups associated with explicit valid handles may highlight. Decorations and blank SVG space remain pointer-transparent.

## v0.1.251 — Scale-to-Target Element Policies

### Android Chrome / WebGPU and desktop Chrome / WebGL2

1. Confirm the app badge reads `APP v0.1.251`. Open Scene → Transform Snapping and leave Scale-to-Target set to Uniform; cycle the Element selector through Vertex, Edge (nearest point), Edge Midpoint and Face Center. Confirm Vertex remains the backward-compatible default.
2. In Object Mode, select one editable source mesh and start Scale with the pointer on each selected source element type. Drag to the matching element type on a different unselected mesh. Verify the source/target element types match, the correct distance ratio drives Scale, and the active pivot stays fixed.
3. In Edit Mode, repeat with a selected vertex, selected edge, selected edge midpoint and selected planar face. Confirm the corresponding element selection is required at Scale start; wrong/empty selection types disable only Scale-to-Target and leave ordinary Scale available.
4. Confirm Edge uses the screen-nearest point along a selected/target edge, Edge Midpoint uses the actual geometric midpoint, and Face Center uses the supported planar polygon centroid. Non-planar, degenerate, malformed and over-budget faces are omitted. Concave face centers must remain inside their polygon.
5. Verify target filtering excludes every moving object, selected ancestry, hidden/Local-View-excluded meshes, modifier/evaluated geometry, animated Water/vegetation and targets hidden behind nearer visible meshes. The 18 CSS px mouse / 27 CSS px touch radius and the existing candidate/occluder caps remain enforced.
6. Test Uniform and Local X/Y/Z with each element policy. Local modes must retain same-world-orientation requirements for multi-selection and reject zero, opposite-side or out-of-range distance ratios without introducing negative scale.
7. Enter an exact numeric Scale value; confirm target matching is bypassed and the exact value remains. Test misses, pointer movement, target switching, Apply, Cancel, Undo, Redo, refresh and local recovery. Saved Element preference must persist and legacy settings must default to Vertex.
8. With Scale active, confirm both Scale mode and Element selectors are disabled; changing Move Target modes must not alter Scale-to-Target policy.

## v0.1.250 — Scale-to-Target Distance Alignment

### Android Chrome / WebGPU

1. Confirm the visible app badge reads `APP v0.1.250`, and open Scene → Transform Snapping → Scale to Target Distance. Confirm Off is the default and Uniform / Local X / Local Y / Local Z can be selected without starting a modal operation.
2. Create two separate ordinary editable meshes. Select the source mesh and place the pointer on one of its visible vertices. Start Scale (`S`). Confirm the selected source vertex is acquired at 18 CSS px for mouse-like input or 27 CSS px for touch. Drag to a visible vertex on the other, unselected mesh. Uniform mode must scale so the source vertex's distance from the active pivot matches the target vertex's distance from that same pivot; the two points need not become coincident.
3. Repeat in Local X, Local Y and Local Z. Confirm only the chosen local scale component changes and the active pivot stays fixed. In Object Mode multi-selection, use objects with the same world orientation; mismatched orientations must reject the target constraint and leave ordinary Scale available. Switching axis/plane or orientation mid-modal must not silently change the selected target constraint.
4. Move the pointer over empty space, an occluded vertex, a hidden object, an excluded object or an unsupported target. Confirm the preview returns to neutral factor 1 (or no target) and never falls back to unrelated free Scale movement. The selected source and target meshes, topology, materials and selection must remain unchanged except for the selected transform preview.
5. Type an exact numeric Scale factor. Confirm target alignment is bypassed and the typed factor is applied exactly. Remove the numeric value and confirm pointer target acquisition resumes. Toggle Fine/Shift precision and confirm target distance remains exact rather than being sensitivity-scaled.
6. Test Edit Mode using selected vertices with Proportional Editing off. Confirm the source candidate is one of the selected vertices. Turn Proportional Editing on and confirm only the target constraint is rejected; standard Scale remains usable. Individual Origins, nested/child selected meshes, enabled modifiers/evaluated geometry and unsupported light contexts must also fail closed.
7. Apply once, Undo once, Redo once, then repeat and Cancel. Confirm one normal transform history entry, exact source restoration on Cancel, unchanged target geometry and local recovery after reload. Change the Scene preference and reload to verify the selected Scale-to-Target mode persists locally.

### Desktop Chrome / Edge WebGL2

Repeat the Android cases with mouse input. Check Local-axis scaling on rotated objects, mixed-orientation selection rejection, 3D Cursor pivot and Bounds pivot, and ensure the Scene select is disabled while a modal transform is active. Verify exact numeric input, neutral target misses, visibility/occlusion and Apply/Cancel/Undo/Redo.

### Safety / implementation limits

- This is a distance constraint from the active pivot, not arbitrary 3D point-to-point coincidence. Uniform uses Euclidean pivot distance; Local X/Y/Z uses signed projection along the active object's selected local axis.
- The source vertex is captured once at the initiating pointer. Target vertices come from a one-time bounded cache and must pass the existing nearest-candidate and front-most visible-ray checks. Moving selection is excluded.
- The setting defaults Off. Numeric input is exact and bypasses target acquisition. Misses remain at neutral factor 1. Invalid ratios and unsupported contexts fail closed to ordinary Scale.
- Individual Origins, proportional Edit Mode, nested/child selected objects, enabled modifiers/evaluated geometry, incomplete occlusion sets and mismatched Object Mode local-axis selection are not supported in this increment.

## v0.1.249 — Edge Midpoint and Face Center Move Targets (retains v0.1.248 startup repair)

### Android Chrome / WebGPU

1. Open the deployed app and confirm it still starts normally with `APP v0.1.249`; refresh twice. Confirm the previous `ModalTransform.js` syntax error does not return and local saved work remains present.
2. Create two separate editable meshes. Select one source mesh and begin Move. Cycle Target through Off → Vertex → Edge → Edge Midpoint → Face Center → Grid → Off. Confirm every label changes and no mode steals normal pointer ownership.
3. In Edge Midpoint mode, drag the moving pivot near a visible edge on the unselected target mesh. Confirm it snaps to the exact halfway point of that edge, not the closest arbitrary point. Test a short edge and an edge on a rotated/scaled target object.
4. In Face Center mode, snap to a planar quad and a planar concave n-gon. Confirm each target is the polygon's area centroid when that point lies within the source polygon; a concave face whose area centroid falls outside its boundary must be omitted. The target mesh must be front-most/visible, and the moving selection is excluded. Non-planar, degenerate or unsupported faces must not produce a target.
5. Put a second mesh in front of a target candidate and confirm occluded midpoints/face centers are skipped. Hide the target, enable a modifier, or move it into Local View exclusion; confirm it cannot be acquired. Test empty space and misses without changing the scene.
6. Check mouse/touch acquisition remains 18/27 CSS px. Test candidate caps, target-set truncation and the 512-mesh occlusion fail-closed rule. Axis/plane-constrained Move and numeric entry must bypass point-target modes; Grid behavior must remain unchanged.
7. Apply, Undo, Redo, Cancel and reload. Confirm source topology, target mesh, selection and cursor remain unchanged; the committed transform remains one history step and local recovery restores it.

### Desktop Chrome / Edge WebGL2

Repeat the Android cases, including mode cycling, exact edge midpoint, planar concave face centroid that remains inside its polygon, outside-centroid rejection, occlusion, disabled/non-planar target filtering, numeric bypass and Undo/Redo. Confirm the compact desktop target button does not clip the longer Face Center label.

### Safety / implementation limits

- Edge midpoint candidates share the existing 8,192 edge budget. Face-center candidates are separately capped at 4,096; faces with more than 256 corners or non-planar/degenerate source polygons are omitted.
- Target candidates are cached once per Move and all modes retain the existing nearest-eight visibility-probe and candidate-work limits. Incomplete occluder sets fail closed.
- No target surface, geometry, topology, selection, cursor, materials or scene settings are modified. This release does not yet implement scale-to-target distance alignment.

## v0.1.248 — Startup Syntax Repair (retains v0.1.247 Startup Recovery & Diagnostics and v0.1.246 Surface-normal Rotation Alignment)

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2

1. Open the deployed app online and confirm the workspace starts normally and the visible badge reads `APP v0.1.248`. Refresh twice to confirm startup does not loop through recovery.
2. Confirm the native module `src/operators/ModalTransform.js` loads without a SyntaxError; the previous failure was an unescaped apostrophe in a single-quoted status string at line 746.
3. For a controlled recovery check only, use DevTools/Application (desktop) or the browser's site storage controls to clear the app's Cache Storage/service-worker registration, then reload. Confirm the app installs the v0.1.248 worker and starts normally. Do not clear site data or IndexedDB; this test must preserve local saved scenes and Undo history.
4. Confirm the worker fetches external module/Wasm resources from the network while online and can still use its cached copy after a deliberate offline transition. Restore connectivity before evaluating startup success.
5. If a SyntaxError recurs, allow the one-shot automatic app-cache reset to reload the page. If it recurs after that retry, confirm the overlay shows the complete failing module URL, line/column and stack, and capture that diagnostic. The retry button may be used once more for investigation, but it must not clear local scene/Undo storage.
6. Confirm the startup-recovery URL marker is removed only after the workspace completes initialization. The app must not reload repeatedly, unregister service workers outside the `/Bl3nd/` scope or delete unrelated Cache Storage entries.

### Recovery boundaries

- Automatic recovery is limited to SyntaxError / the reported `missing ) after argument list` parser message and one retry per `0.1.248` release marker.
- It unregisters same-origin service workers whose scope is beneath the app path and deletes only Cache Storage names beginning `bl3nd-` or `forge-`.
- IndexedDB, OPFS, local scene recovery, model data, Undo/Redo files and browser preferences are not cleared.
- This hotfix improves diagnosis and removes a possible stale CDN module source; do not record the startup problem as resolved until this live browser test passes.

## v0.1.246 — Surface-normal Rotation Alignment

### Android Chrome / WebGPU

1. In Object Mode, select one ordinary mesh and choose Scene → Rotation Alignment → Local axis Z. Tap Align Rotation to Surface, then tap a broad visible face on a different unselected mesh. Confirm the selected object's local +Z points along that face's world-space normal, its Location and Scale remain unchanged, and the one-shot tool disarms.
2. Repeat with Local X and Local Y. Use a target face rotated around multiple world axes and a target mesh with non-uniform scale. Confirm the transformed face normal is used, not its untransformed local normal.
3. Select several objects with different positions and rotations. Align the active object's chosen local axis to the target normal. Confirm the same shortest world-space swing is applied to the complete selection, relative orientation offsets remain consistent, and every object origin/position/scale remains unchanged.
4. Select a mesh parent and a separately selectable deeper mesh descendant (including a grandchild with an unselected intermediate parent). Confirm the complete selection is rejected before any rotation changes; selecting only the parent or only the descendant remains valid.
5. Verify the operation creates one readable History entry. Undo and Redo must restore/reapply every selected quaternion. Refresh/local recovery must keep the final orientations.
6. Tap the selected object as the target and confirm the tool stays armed without changing any rotation. Repeat with empty space, an edge/line hit, a hidden object, an object outside Local View and a malformed/degenerate face normal; all must fail closed. If more than 512 visible mesh occluders exist, the tool must reject the scene rather than raycast an incomplete set.
7. While armed, introduce a second finger before lifting the first. Confirm the pending target pick cancels but the tool remains armed. Also interrupt a pending tap with pointercancel and lostpointercapture; the next fresh tap must still be accepted without stale pointer ownership. Verify normal Click/Box/Circle/Lasso selection, OrbitControls, Shift + right-click cursor placement and Camera View behavior are unchanged when the tool is off. Camera View entry and viewport disposal must cancel an armed tool.

### Desktop Chrome / Edge WebGL2

Repeat X/Y/Z alignment, non-uniformly scaled target normals, group alignment, selected-target rejection, one-step Undo/Redo, reload recovery, multi-touch cancellation and normal viewport interaction. Check the axis selector, direct Scene button and Command Search entry.

### Safety / implementation limits

- Surface Align is a one-shot Object Mode viewport pick. It accepts only the front-most visible mesh face on a scene object that is not part of the selected transform group.
- The active object's chosen local X/Y/Z axis determines one shortest world-space rotation delta. The same delta is applied to each selected mesh, preserving relative orientation and object origins; position, scale, mesh topology, materials, selection and target data do not change.
- The visible mesh pick is capped at 512 occluders and fails closed above that count. The tool rejects any selected ancestor/descendant pair at any hierarchy depth to prevent a selected child's world rotation from being applied twice through a selected ancestor. Pointer-cancel/lostpointercapture release pending tap ownership. The tool does not infer an intended target through an occluding selected mesh or support camera/light targets.

## v0.1.245 — Geometric Transform Snap Targets

### Android Chrome / WebGPU

1. Create two ordinary editable meshes separated in the viewport. Select one, start Move, and cycle **Target** to Vertex. Drag the moving pivot near a visible vertex on the other mesh. Confirm the pivot aligns to that vertex while the other mesh stays unchanged. Move within the target radius without selecting the target object or orbiting the camera.
2. Cycle to Edge and drag near the middle of a visible edge on the unselected mesh. Confirm the pivot aligns to the closest point along that edge, including a perspective view. Try edges viewed at steep angles and verify the target is still the actual 3D edge point.
3. Place another mesh in front of a candidate so the nearest projected vertex/edge is occluded. Confirm the hidden target is rejected and a farther visible candidate can win. Hidden objects and objects outside Local View must not be targets. The moving selection must never snap to itself.
4. Cycle to Grid. In free Move, axis-constrained X/Y/Z Move and a plane-constrained Move, confirm the preview steps in the configured Move increment across the active movement plane. Switch Global/Local orientation and edit each step size. Confirm changing the step updates the live preview. Grid snapping must work without enabling the legacy axis SNAP toggle.
5. Switch target mode Off and confirm continuous free Move returns. Vertex/Edge target snapping is available only on free view-plane Move; axis/plane Move does not use geometric targets. Grid mode snaps any Move constraint to the configured movement-plane increment. The legacy increment toggle remains for axis-constrained Move, Rotate and Scale. Type numeric Move values during each target mode and confirm they remain exact and bypass all snapping.
6. Test multi-object Move and Edit Mode proportional Move. The complete moving selection (or active edit mesh) is excluded from target candidates; the same target offset must be applied to the whole selected group. Confirm proportional influence, object visibility, mesh topology and target material data are unchanged.
7. Confirm targets beyond the touch radius do not snap; the touch radius is 27 CSS px. Repeat on desktop with an 18 CSS px fine-pointer radius. Test candidate-heavy scenes and confirm the bounded preview remains responsive. Start a transform drag with one pointer, then introduce a second finger; it must not steal/re-anchor the transform. Cancel through Escape and interruption/pointercancel paths; source transforms must roll back exactly.
8. Confirm one normal History/Undo record on Apply, Redo restoration, and no Undo record on Cancel. Refresh and verify local scene recovery. Verify Grid/Vertex/Edge preferences survive refresh on that browser but do not alter scene data or other devices.

### Desktop Chrome / WebGL2

Repeat Vertex/Edge target acquisition, perspective edge interpolation, occlusion, selected-object exclusion, Local View/visibility exclusion, Grid on free/axis/plane Move, Global/Local step sizes, exact numeric bypass, multi-object/Edit Mode Move, Undo/Redo, cancel and pointer interruption. Confirm the direct desktop Target control cycles all four modes without Command Search.

### Scope boundary

Target snapping is a bounded modal Move feature, not a continuous background snap system. A Move session captures at most 256 target meshes, 512 visible raycast/occluder meshes, 4,096 projected vertices and 8,192 projected edges, and inspects at most 12,288 candidates / eight nearest visibility probes. If the visible occluder list exceeds its cap, geometric snapping fails closed rather than accepting an unverified hidden target. The first pass excludes enabled-modifier/evaluated meshes and animated Water/vegetation targets. Vertex/Edge snapping aligns the pivot only during free view-plane Move; axis/plane constraints use the independent Grid/increment path. It is not surface projection, face/normal snapping, magnetic hysteresis, multi-target alignment or Blender's full snap-element/tool-settings parity. Live Android WebGPU and desktop WebGL2 acceptance remains pending.

## v0.1.244 — Cursor Snap to Visible Elements

### Android Chrome / WebGPU

1. In Object Mode, arm Scene → 3D Cursor → Snap to Element. Tap the middle of a visible editable mesh face. Confirm the 3D Cursor moves to the actual ray/surface hit point, no object selection changes, and the one-shot tool disarms. Tap empty space and confirm it stays armed so another target can be chosen.
2. Enter Edit Mode and choose Vertex Select. Arm Cursor Snap and tap near a visible corner of the front-most face. Confirm it snaps to the nearest vertex on that hit face only, with a touch-friendly radius. Tap far from every vertex and confirm the cursor does not move and the tool remains armed.
3. Repeat in Edge Select. Tap near the middle of a visible boundary edge and confirm the cursor lands on the interpolated point along that edge, not at an endpoint or edge midpoint. Try a near-degenerate edge and an edge viewed at a steep angle; perspective projection should still place the cursor on the true 3D edge.
4. In Face Select, confirm the click snaps to the visible surface point. Repeat with a concave polygon. With an evaluated modifier active, confirm snapping uses the displayed surface and does not guess at source-cage vertex/edge correspondence.
5. Confirm hidden objects, objects outside Local View and back-side occluded elements cannot win over the nearest visible ray hit. Confirm taps do not invoke Click Select, Box/Circle/Lasso selection or orbit the camera while Cursor Snap is armed.
6. Verify Undo/Redo and History for successful snaps, Command Search toggle, the Scene button active/cancel label, one-shot disarming, camera-view exclusion and pointercancel recovery. Confirm ordinary Shift + right-click and normal tap/orbit behavior are unchanged when Cursor Snap is off. While armed, introduce a second finger before lifting the first; the pending snap must cancel, the cursor must remain unchanged, and the tool must remain armed.

### Desktop Chrome / WebGL2

Repeat surface, vertex, edge and face snapping; screen-radius rejection; Undo/Redo; evaluated-modifier surface fallback; hidden/occluded objects; selection/orbit suppression; Command Search; and the normal Shift + right-click cursor placement path.

### Safety / implementation limits

- Cursor Snap is an explicit one-shot viewport tool. It uses the nearest ray-hit visible mesh surface as the owner face; vertex/edge candidates are restricted to that polygon and must be within 18 CSS pixels on a fine pointer or 27 CSS pixels on a coarse pointer.
- Face and Object Mode snapping use the actual visible ray/surface hit. Modifier-evaluated geometry also uses that visible surface hit rather than guessing at editable-cage correspondence.
- Vertex/edge snapping requires valid source topology and a source face mapping; unsupported/malformed targets reject without changing the cursor. It changes only the world-space 3D Cursor position, through one branch-sensitive CommandBus snapshot.

## v0.1.243 — Cursor to Selected

### Android Chrome / WebGPU

1. Create or select several ordinary mesh objects with different world positions. In Object Mode, tap Scene → 3D Cursor → Cursor to Selected and confirm the cursor moves to the arithmetic mean of the selected object origins in world space. Confirm the current selected set and object transforms remain unchanged.
2. Enter Edit Mode and test Vertex, Edge and Face Select separately. Select an asymmetric set: multiple vertices, two connected edges that share an endpoint, and multiple faces with different areas. Cursor placement should use the mean of selected vertices, edge midpoints, or area-weighted face centers respectively, transformed through the object's complete world transform.
3. Test rotated, translated and non-uniformly scaled objects. Confirm the cursor coordinates match the world-space selection center rather than local coordinates. A concave selected face should use its triangulated area centroid.
4. Undo and Redo the cursor move. Confirm the previous cursor coordinate, reticle and displayed X/Y/Z values restore together. Then refresh and verify local recovery retains the latest cursor position.
5. Try empty selections, stale element IDs, degenerate faces, a selected camera/light context, and an active modal operation. The command must be disabled or reject without changing the cursor or creating a History entry.
6. Open Command Search and run Cursor to Selected. Confirm the same command and Undo behavior as the direct Scene control. Use Cursor pivot and Object Origin → 3D Cursor to verify the moved point is available to the existing workflows.

### Desktop Chrome / WebGL2

Repeat Object Mode, Vertex/Edge/Face Edit Mode, world transforms, concave face center, Undo/Redo, History, reload recovery and Command Search. Confirm selection picking, modal G/R/S and ordinary Shift + right-click cursor placement continue working.

### Safety / implementation limits

- The command is one branch-sensitive CommandBus transaction; scene and Undo snapshots include the new cursor point.
- Object Mode averages selected visible mesh object origins. Edit Mode averages the centers of selected elements: vertex coordinates, edge midpoints, or area-weighted triangulated face centroids.
- The cursor is set in world space. No mesh positions, transforms, material data, UV coordinates, selection sets or visibility values are mutated.
- Edit Mode cold topology hydrates before the Undo snapshot. Missing/invalid selection data and degenerate selected faces fail closed.

## v0.1.242 Object Origin Operations

- In Object Mode, create or import ordinary editable meshes with off-center geometry. Set Origin → Geometry Center and verify each selected object's local bounds center becomes its origin while its world-space vertices, silhouette, shading, and world transform stay visually stationary. Repeat with rotated and non-uniformly scaled objects, a parented mesh where available, and a multi-selection whose members have different offsets.
- Set Origin → 3D Cursor with the cursor away from each object's current origin. Confirm the cursor's world position becomes each selected object's origin independently and the meshes do not jump. Check Location changes to the new origin while Rotation and Scale remain unchanged.
- Use Undo/Redo, refresh/local recovery, and History navigation. Confirm the original or recentered vertex coordinates, object transforms, selected set and active object all return together.
- Apply a non-default UV projection and image/procedural material before moving the origin. Trigger an Edit Mode mesh rebuild, then verify the texture placement and UV image remain stable. Mark a manual UV seam and pin an island/vertex before changing the origin; confirm valid seam, corner and pin annotations survive because their topology signatures are retargeted to the translated source. Duplicate the recentered object and Separate Selected Faces; confirm both retain the same local texture placement and world alignment. Export GLB and inspect the visible model and textures.
- Confirm generated Ground, Water, Trees, Grass, Flowers, Rocks and Structures, objects with modifier stacks/evaluated geometry/children, zero-scale transforms, invalid positions and unsupported cold records are rejected without partial mutation. Multi-selection must preflight all members before changing any one object. A cold eligible mesh should hydrate first, then complete the origin operation as one Undo step.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record object count, selected count, mapping type, renderer/backend, origin mode and any material/UV drift.

## v0.1.241 Local View / Isolate Selection

- In Object Mode, select one visible mesh and tap **Isolate** in the viewport toolbar. Confirm only that selected mesh remains rendered and pickable; the grid, scene cameras and scene/studio lights remain visible. Verify the View label shows `Local ·` and the button changes to **Exit**.
- Add a second selected mesh through Scene Explorer while Local View is active. It should appear immediately. Deselect either isolated mesh; it should remain visible until Local View exits. Add a new object and confirm the new selected object is included automatically.
- Verify Local View changes only Three.js layer masks: the ordinary Object Visibility eye, `Object3D.visible`, saved scene state, Undo/Redo and local recovery remain unchanged. Hide one isolated mesh with the normal visibility control, exit Local View, and confirm that object remains hidden while every other object's exact prior visibility/layer state is restored.
- Enter and exit with **Numpad Divide (/)** on desktop. Modified keypad shortcuts must not toggle Local View. Verify the Command Search `Toggle Local View` command and the direct touch toolbar button both work.
- Test Water and wind-enabled vegetation outside the isolated set: their viewport previews should stop updating while hidden and resume after exit without a pose jump. Ground and Water are ordinary mesh objects for Local View; cameras and lights remain outside the isolated mesh collection.
- Enter Camera View and use Workspace → Reset while Local View is active; both actions must exit Local View cleanly. Refresh and local recovery must never restore a stale temporary layer mask. Check a saved object-visibility state through Undo/Redo and GLB export.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record object count, selected/included count, renderer/backend, whether Water/wind resumes correctly, and whether any hidden object remains pickable/rendered. iOS Safari acceptance remains pending.

## v0.1.240 OPFS-Backed Inactive Editable-Topology Cache

- On Android Chrome/WebGPU and desktop Chrome/Edge WebGL2, create at least six regular mesh objects with 192+ vertices and 96+ faces (for example, subdivided/duplicated primitives or imported triangle meshes). Keep one object active, collapse the inactive objects' Scene Explorer rows, wait for idle work, then confirm viewport appearance, transforms, materials, shadows and object selection remain unchanged. Verify the Scene Explorer still shows correct `#V · #E · #F` counts while a mesh is cold.
- Expand a cold object in Scene Explorer; it must hydrate before the element rows appear. Run a typed Vertex/Edge/Face search, select the object from the viewport/List, enter Edit Mode, make a small edit, and verify one Undo/Redo, Duplicate, Delete, GLB export and local recovery all operate on complete topology. No command may fail with an undefined HalfEdgeMesh access.
- Check multi-select transforms with non-active cold objects, Duplicate for multiple selected cold objects, selection lock, visibility, rename and Delete. Active objects, meshes selected while hot, expanded/search-protected rows, Ground, Water, modifier-bearing/evaluated meshes and Edit Mode scenes must remain resident. A cold non-active member added by bulk selection may stay cold until activated or duplicated; selection appearance and transforms must still work.
- Exercise the Mobile caps (12 MiB per object, 48 MiB aggregate, at most 3 objects per idle batch) and PC caps (24 MiB per object, 128 MiB aggregate, at most 8 objects per idle batch). Test objects below 192 vertices / 96 faces, OPFS unavailable, quota/write failure, malformed/truncated sidecar, and a selection/expand request racing an in-flight write. Every failure must retain or restore editable source data and never remove a sidecar while a scene snapshot may still be reading it.
- Trigger autosave/Undo snapshots during hydration; verify snapshots contain complete positions/faces/selection but no transient OPFS references. Reload/close-reopen to confirm the scene restores complete hot topology and stale sidecars are swept. Repeat in offline mode after the v0.1.240 service-worker shell is installed. Record object/vertex/face counts, sidecar bytes, browser/backend, memory before/after, idle batch duration and long tasks. Live device/performance acceptance remains pending until owner-tested.

## v0.1.239 Bounded Atlas-Global UV Stretch Refinement

- Use Smart UV Unwrap on a triangle-backed mesh that produces 2–8 charts and no more than 512 aggregate triangles. Confirm the new atlas-global mode is reported, using one shared surface-to-UV texel-density reference across charts. The optimizer may refine eligible unpinned, single-boundary charts and uniformly resize them toward the density of the remaining atlas. Uniform chart scaling must preserve that chart’s shape and winding; every candidate is accepted only when the complete atlas score improves.
- Repeat the same unwrap with identical source geometry, seam angle, pins and settings. UV output, improved-chart count, before/after score and reported work budget must be deterministic. Check finite UVs, 0–1 bounds, unchanged mesh positions/topology, and consistent nonzero triangle winding.
- Use two planar charts with different initial UV scales. Confirm the movable chart scales uniformly toward the other chart’s area-weighted texel density, reducing the cross-chart mismatch without changing its internal edge-length ratios or triangle winding. The common atlas scale itself need not equal 1; compare per-chart densities rather than absolute UV scale.
- Pin a vertex on one chart. Confirm that chart contributes to the shared measurement but its anchor coordinates remain bit-exact; other eligible charts may refine only when the full atlas score does not worsen. Include a chart with mixed triangle orientation and confirm it remains fixed while still contributing to measurement.
- Exercise the strict limits: up to 8 charts, 512 aggregate triangles, 4,096 vertices, 180,000 estimated triangle evaluations and at most 36 iterations per candidate chart. A deliberately tiny evaluation budget must return unchanged coordinates. More than 8 charts, more than 512 triangles, invalid/degenerate input or unsupported layouts must use the established per-chart refinement/fallback without partial atlas mutation.
- Confirm Smart UV Unwrap remains one Undo/Redo step, Reset Island Edits restores the original UV state, subsequent overlap diagnostics remain correct, texture orientation/material maps remain valid, and GLB export preserves source geometry.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record chart/triangle/vertex counts, atlas score before/after, improved chart count, reported evaluation budget, elapsed unwrap time and renderer/backend. Live visual/performance acceptance remains pending until owner-tested.

## v0.1.238 Multi-Order Arbitrary-Angle UV Packing

- In Scene → Material → UV Editor, create or Smart-Unwrap an unpinned mesh with 2–8 UV islands and no more than 512 aggregate triangles. Pack UV Islands compares three deterministic chart orders and the 15° full-circle orientations. Equal-scale angular candidates should prefer the smaller occupied atlas bounding area without reducing the common uniform island scale.
- Repeat Pack UV Islands and confirm deterministic output. Check every island's original shape, winding and uniform scale, plus 0–1 tile bounds and the requested exact triangle-to-triangle padding. Texture direction is allowed to rotate with the chart.
- Exercise the cumulative 180,000 exact-distance / 350,000 broadphase budget, 10 scale iterations and 160 candidates per orientation. Any budget exhaustion must discard the entire angular candidate and preserve the shelf / MaxRects / orthogonal polygon result. Test 9+ charts, more than 512 triangles and pinned charts to verify the established fallback and exact pin preservation.
- Confirm one Undo restores the exact original UV coordinates and Redo restores the packed result. Test Reset Island Edits, manual seams, overlap diagnostics, texture orientation and GLB export; mesh positions/topology and material-image bytes must remain unchanged.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record chart/triangle counts, packing time, whether a non-orthogonal orientation was used, final overlap diagnostics and backend. Live device performance/visual acceptance remains pending until owner-tested.

## v0.1.237 Bounded Arbitrary-Angle UV Atlas Packing

- In Scene → Material → UV Editor, create or Smart-Unwrap a small unpinned mesh that produces 3–8 UV islands (at most 512 aggregate triangles). Use **Pack UV Islands** and inspect the resulting charts. The polygon-silhouette candidate should consider 15° rotations through the full 360° circle; a fixture with a narrow concave chart gap should demonstrate a non-orthogonal orientation when it improves the feasible layout.
- Verify each island keeps its shape, winding and uniform scale. Confirm no UV triangle overlap and at least the requested edge-to-edge separation (default Pack UV Islands padding is 0.018 UV units). All coordinates must remain inside the 0–1 tile. Repeat Pack UV Islands to verify deterministic output.
- Compare with the orthogonal fallback by using a fixture above the 8-chart / 512-triangle angle-search limits. Confirm large/unsupported searches retain the existing shelf, MaxRects and orthogonal polygon paths instead of changing pin behavior. Pin one island and verify its coordinates remain exact while the existing fixed-obstacle packer places only the remaining islands.
- Confirm one Undo restores the original UV coordinates and Redo restores the packed result. Test Reset Island Edits, manual seams, texture image orientation, and GLB export; no Half-Edge positions, topology or material-image bytes may change.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record island/chart and triangle counts, time spent in Pack UV Islands, whether a non-orthogonal rotation was used, final overlap diagnostics, and the browser/backend. Live device performance and visual acceptance remain pending until owner-tested.

## v0.1.236 Water Wave Phase Offset

- In Scene → Water Settings, set Wave Speed to a fixed value and compare Wave Phase Offset at 0°, 45°, 90°, 180°, 270° and 360°. The 0° and 360° surfaces/crest foam must match exactly; intermediate offsets should shift the animated swell, cross-ripples, choppy oscillations, turbulence and crest-foam pattern without changing playback rate.
- Keep Current Strength at 0×, then enable current and vary Current Direction/Strength. Confirm the phase offset does not alter the current vector/advection distance. Vary Wave Direction separately and rotate the Water object to confirm both remain object-local and independent.
- Exercise Phase Offset with Wave Turbulence at 0%/50%/100% and Choppiness at 0×/1×/2×. Confirm the existing controls retain their individual roles; all wave heights remain within ±0.04 units and Ground clearance is retained.
- Test multiple Water objects, per-object phase settings, duplicate independence, History labels, Undo/Redo, refresh/local recovery, legacy objects (missing phase defaults to 0°), Animate Waves OFF/ON, Edit Mode freeze, exact source-pose restoration and GLB export. Record renderer/backend, browser, Water dimensions/subdivisions, phase/speed values and frame time.

## v0.1.235 Wave Turbulence

- In Scene → Water Settings, confirm **Wave Turbulence** defaults to 0% on new and legacy Water objects and is disabled for non-Water selections. Test 0%, 25%, 50%, 75% and 100%; 0% must reproduce the v0.1.234 profile exactly, while higher values add slowly evolving irregularity to the underlying swell/cross-ripple pattern and its crest-foam breakup.
- Keep Wave Amplitude at 1× and hold Wave Speed, Wave Direction, Current Direction/Strength, Wave Length, Choppiness and Profile Sharpness constant. Confirm Turbulence changes only the local spatial domain warp, not the current vector, directional orientation, choppiness axis, temporal rate or spatial-frequency setting. Rotate the Water object and confirm its local pattern follows.
- Confirm the animated height remains within ±0.04 units at all settings. Crest foam must sample the same warped field; shoreline foam depth bands, width, patch size and independent strength controls must remain unchanged. Ground clearance, Edit Mode freeze, exact source-pose restoration and GLB export must remain intact.
- Set different turbulence values on two Water objects; verify independent settings, duplication, History, Undo/Redo, refresh/local recovery and legacy default 0%. Confirm 0% has exact prior-profile parity and no new Water geometry or material data is serialized.
- Confirm the existing three-surface / 8,192-vertex / 20-Hz CPU preview budget is unchanged. Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record browser/backend, Water dimensions/subdivisions, turbulence and other active wave settings, frame time and visible irregularity.

## v0.1.234 Wave Amplitude

- In Scene → Water Settings, confirm **Wave Amplitude** defaults to 1.00× for new and legacy Water objects and is disabled for non-Water selections. Test 0×, 0.5×, 1×, 1.5× and 2×; 1× must reproduce the v0.1.233 wave/crest-foam profile exactly, 0× must remove animated vertical displacement, and stronger values should increase crest/trough height only until the existing ±0.04-unit envelope clamps it.
- Confirm crest foam samples the same amplitude-adjusted wave profile. Shoreline foam strength, shallow-depth band, boundary width and patch size must remain independent; any visual interaction at the boundary should come only from the changed visible Water surface height, not a modified shoreline algorithm.
- Combine amplitude with Wave Speed, Wave Direction, Current Direction/Strength, Wave Length, Choppiness and Profile Sharpness. Hold every other setting constant while changing amplitude to prove the control does not change temporal rate, spatial spacing or directional phase. Rotate the Water object and confirm local wave/current axes continue to behave as before.
- Set distinct amplitudes on two Water objects; switch selection, duplicate, undo/redo, refresh and recover. Confirm values remain per-object, the default for older scenes is 1×, and each adjustment creates one readable History entry. Check slider/readout synchronization and modal-command guards.
- Confirm the existing three-surface / 8,192-vertex / 20-Hz CPU preview budget remains unchanged. Disable/re-enable Animate Waves, enter Edit Mode and export GLB; source Half-Edge positions/topology, material maps and exported mesh geometry must return to the exact baked source pose. Test Ground clearance at 0×/1×/2× and check no displacement exceeds ±0.04 units.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record browser/backend, Water dimensions/subdivisions, amplitude and other active wave settings, frame time and visible crest/trough response.

## v0.1.233 Wave Direction

- In Scene → Water Settings, confirm Wave Direction defaults to 0° for new and legacy Water objects and is disabled for non-Water selections. Test 0°, 90°, 180°, 270° and 360°; 360° must match 0°. The whole swell/cross-ripple/choppy pattern and crest-foam breakup should rotate around local Z, while current advection direction remains independently controlled.
- Keep Current Strength at 0× and compare each angle to prove Wave Direction does not move the sampled pattern. Then enable Current Strength and verify current drift follows Current Direction without rotating the stored wave orientation. Rotate the Water object and confirm both local axes rotate with it.
- Confirm Wave Direction changes only the transient viewport profile: displacement remains within ±0.04 units, shoreline depth/foam weighting is unchanged, editable Half-Edge positions/topology/material maps and GLB export remain stable. Check multiple Water objects, duplicate independence, one History action, Undo/Redo, refresh/local recovery, Animate Waves OFF/ON, Edit Mode freeze and export restoration.
- Repeat on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record device/backend, Water size/subdivisions, wave/current directions, Choppiness, Wave Length, Sharpness and frame time.

## v0.1.232 Wave Profile Sharpness

- In Scene → Water Settings, confirm **Wave Profile Sharpness** defaults to 0% for new and legacy Water and is disabled for non-Water selections. Test 0%, 25%, 50%, 75% and 100%; higher values should concentrate both crests and troughs toward their peaks while keeping the same spatial spacing and phase. 0% must exactly reproduce the v0.1.231 profile.
- Combine with Wave Length 0.5×/1×/2×, Choppiness 0×/1×/2× and Current Direction 0°/90°/180°/270°. Confirm each control has a distinct effect: sharpness changes amplitude profile, Wave Length changes spacing, Choppiness adds directional fine ripples and Current changes directional phase advection.
- Confirm the animated height remains within ±0.04 units at all settings, Ground clearance remains, and crest foam tracks the shaped profile. Shoreline Foam Strength/Width/Patch Size stay independent.
- Set different values on two Water objects; verify switch/duplicate independence, History, Undo/Redo, refresh/local recovery and legacy default 0%. Disable/re-enable animation, enter Edit Mode and export GLB; source Half-Edge positions/topology/material maps and exported geometry must remain the baked source state.
- Check the existing three-surface / 8,192-vertex / 20-Hz budget on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2. Record browser/backend, Water subdivision count, sharpness value, frame time and visible crest/trough quality.

## Previous acceptance — v0.1.229 Directional Water Current

Test Current Direction at 0°, 90°, 180°, 270° and 360°, and Current Strength at 0×, 0.5×, 1× and 2×. Direction is measured in the selected Water object's local XY plane (0° +X, 90° +Y); rotating Water rotates the current axes. Zero strength must reproduce the v0.1.228 wave and foam patterns exactly. Non-zero current should advect animated wave height, crest-foam breakup and shoreline-foam breakup in the selected direction while leaving shallow-depth and boundary weighting, foam strengths, Water/Ground geometry, material maps and exported source pose unchanged. Verify multiple Water objects, duplicate independence, Undo/Redo, refresh/local recovery, legacy defaults and Animate Waves OFF/ON. The feature is a bounded visual preview, not a physical current or fluid solver.

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2
1. With a Ground/Water overlap, compare 0°, 90°, 180° and 270° at 1× strength. Confirm flow follows Water-local XY and rotates with the Water object.
2. Compare 0×, 0.5×, 1× and 2×. At 0×, the prior pattern must be unchanged; stronger values should advect waves and foam without changing Wave Speed or shoreline band width.
3. Create two Water objects with distinct directions/strengths. Switch selection, duplicate, Undo/Redo, refresh and recover; each must retain its own settings, and legacy Water defaults to 0×.
4. Confirm current affects wave height, crest foam and shoreline breakup only. Ground depth fields, shoreline boundary/slope weighting, foam strength controls, source maps and Half-Edge geometry must remain unchanged.
5. Enter Edit Mode and export GLB while current/animation are active. Verify exact source Z/color buffers, materials and exported geometry. Record browser/backend, Water/Ground vertex counts and frame time.

### Scope boundary
Current is deterministic, CPU-bounded, render-only texture advection in Water-local XY. It changes sample coordinates for existing wave/foam functions; it does not apply horizontal mesh displacement, change Ground height, move objects, apply forces, solve fluid dynamics or simulate physical flow.


## Previous acceptance — v0.1.230 Wave Choppiness

- In Scene → Water Settings, verify the new per-Water **Wave Choppiness** slider reads `0.00×` on new and legacy Water and is disabled when a non-Water object is active.
- At `0×`, compare the wave surface and crest-foam pattern against v0.1.229: the prior profile should be visually unchanged. Test `0.5×`, `1×` and `2×`; increasing values should add sharper, finer directional ripples without changing the overall Water footprint or the existing ±0.04-unit displacement envelope.
- Set Current Direction to `0°`, `90°`, `180°` and `270°`; confirm the choppier ripple alignment rotates in the Water object's local XY plane. Rotate the Water object and confirm its local pattern rotates with it. Current Strength may remain `0×`; the direction still controls choppiness orientation independently of advection strength.
- Confirm crest foam follows the changed animated peaks, while Shoreline Foam Strength/Width/Patch Size remain independently adjustable. Check Ground clearance and all three animated Water surfaces / 8,192 total vertices / 20-Hz preview bounds.
- Change Choppiness and verify History/Undo/Redo, duplicate independence, reload/local recovery and legacy default `0×`. Disable/re-enable Animate Waves, enter Edit Mode and export GLB; source Half-Edge geometry and exported geometry must remain at the exact baked source pose and resume without a jump.
- Record device/browser/backend, Water size/subdivisions, choppiness/current direction, frame time and visible crest response. Android WebGPU and desktop Chrome/Edge WebGL2 acceptance remains pending until tested.

## Previous acceptance — v0.1.228 Shoreline Foam Patch Size

Test Shoreline Foam Patch Size at 50%, 75%, 100%, 150% and 200%. Smaller values should make the procedural broken-foam islands finer; larger values should make the islands broader. The 100% default must reproduce the v0.1.227 spatial breakup exactly. Patch Size changes only spatial breakup frequency: it must not change shallow-depth band width, shoreline strength, crest strength, wave height or wave speed. Verify per-Water values, active-object slider/readout synchronization, duplicate independence, Undo/Redo and local recovery. Test with different shoreline widths, both strengths at 0/50/100%, flat/sloped Ground, supported XY/yaw/non-uniform scaling and the existing unsupported-transform/geometry fallback. Edit Mode and GLB export must restore exact source buffers, saved materials and editable topology.

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2
1. With a flat Ground and Water overlap, compare 50%, 100% and 200% Patch Size. Confirm the number/size of broken foam islands changes spatially while the occupied shallow-water band remains the same.
2. Repeat at Shoreline Foam Width 25%, 100% and 200%, then change Shoreline Foam Strength and Crest Foam Strength independently. The patch-size control must not change either strength or ribbon width.
3. Create at least two Water surfaces and set different patch sizes. Switch active objects, duplicate, Undo/Redo, refresh and recover; each surface must retain its own value and the old-scene default remains 100%.
4. Animate waves at 0.25×, 0.70× and 2×. Patch pattern should advect at the same temporal rate; only spatial patch size changes. Animate Waves OFF, enter Edit Mode and export GLB to confirm no patch-size-derived geometry or color data is saved.
5. Record browser/backend, Water/Ground vertex counts, slider values, frame time and visible patch quality.

Test the Shoreline Foam Width control at 25%, 50%, 100%, 150% and 200%. Narrow values should tighten the ribbon around shallow boundaries/contours; wider values should extend the foam band farther into shallow water and from boundaries without whitening deep water, uniformly shallow interiors or raised land. A fresh/legacy Water object defaults to 100%, which must exactly preserve the v0.1.226 look. Change one Water while another has a different width, then exercise Undo/Redo, duplicate, local recovery, Ground/Water transforms, terrain edits, Crest/Shoreline strength sliders, Edit Mode and GLB export. Verify width affects only shoreline sample generation and never crest foam, waves, saved material/maps, vertex source colors, baked positions or topology. All earlier shoreline geometry/transform checks remain required.

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2
1. Add a flat Ground and Water at the same cursor location. Confirm a narrow, broken foam ribbon appears along the overlap boundary rather than whitening the whole Water surface. Compare Ground smaller than Water, Water smaller than Ground, and equal footprints.
2. Switch Ground among Flat, Rolling Hills, Hills and Mountains. Confirm sloped near-water contours can gain foam, regions above the Water surface do not, and deep overlap remains clear. Move/rotate/scale Ground and Water in XY and around world Z; the sample must follow their relative transforms. Tilt either surface away from horizontal and confirm the shoreline preview safely skips it.
3. Add multiple visible Grounds/Water objects. Confirm each Water samples only supported overlaps and unsupported, malformed, invisible or over-budget Ground is ignored without blocking crest foam or waves. Verify a maximum of four Ground height fields / 10,000 Ground source vertices and the existing three-Water / 8,192-vertex / 20-Hz animation limits.
4. Set Crest Foam Strength to 0% while Shoreline Foam Strength stays at 100%; only moving peak foam should disappear while shoreline ribbons remain. Set Crest to 100% and Shoreline to 0%; only shoreline ribbons should disappear while peak foam remains. Check 50% on each control independently, then restore both to 100%. Change Water Base Color and Ground material/profile/paint settings; saved source maps, scene materials and masks must remain unchanged.
5. Move or resize the Ground and Water, change terrain shape/height, duplicate, Undo/Redo and refresh/local-recover. Confirm shoreline sampling rebuilds from current editable Ground positions and transform matrices without stale height fields.
6. Enter Edit Mode and export GLB while animation runs. Confirm exact source Water Z/color buffers and source Ground Half-Edge positions/topology are restored; no shoreline data or helper meshes are serialized or exported.

### Scope boundary
Shoreline foam is a CPU-bounded viewport vertex-color preview, sampled from a small regular-grid height field built only from editable Ground half-edge positions. It supports horizontal planes, including XY translation, yaw and positive non-uniform scale; tilted Ground/Water and irregular/non-grid Ground are deliberately skipped. It does not deform either mesh, add a foam object/texture, change material source maps or simulate fluid flow.

## Previous acceptance — v0.1.224 Adjustable Water Crest Foam

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2
1. Add Water at 4, 20 and 200 units. Confirm the normal teal Water material remains intact, with sparse bright foam flecks following higher wave crests rather than a uniform white tint.
2. Compare Animate Waves ON/OFF and Wave Speed at 0.25×, 0.70× and 2.0×. Foam should advect with the crests and remain deterministic for the same saved scene/time phase; it should not flicker randomly between frames.
3. Set Crest Foam Strength to 0%, 25%, 50%, 75% and 100%. At 0%, the foam disappears while wave motion continues; 100% must match the v0.1.223 default appearance. Confirm the value/readout stays synced and changing it creates one readable Undo step; Undo/Redo must restore the exact setting and preview.
4. Create or duplicate a second Water surface and give each a different strength. Select each in turn and confirm the setting is per-object, survives duplicate, refresh and local recovery, and never changes another Water surface.
5. Change Water's Base Color and confirm foam still blends toward white without rewriting the chosen material color. Confirm the Material panel continues to show the saved color and Undo/Redo restore color edits correctly.
6. Enter Edit Mode and confirm both wave displacement and foam return to the exact baked source pose. Exit Edit Mode and confirm the preview resumes. Export GLB while waves are moving; exported geometry/material must contain only the baked source pose and neutral vertex-color multipliers.
7. Resize Water and test refresh/local recovery. Confirm generated color buffers are rebuilt for replaced geometry; no Half-Edge positions/topology, UVs, saved material image records or custom map bytes change.
8. Test 1–3 visible Water surfaces and confirm the existing 8,192-vertex / 20-Hz budget still applies to combined wave/foam updates. Record browser/backend, vertex count, frame time, foam visibility and memory.

### Scope boundary
Crest foam is a transient viewport effect derived from the existing deterministic wave height and a bounded advected breakup field. Per-object Crest Foam Strength scales only that preview from 0–100%; 100% preserves the previous foam appearance. It uses render-only vertex-color multipliers and leaves the Water's source material color, editable topology, saved mesh positions and exported static shape unchanged. It is not shoreline foam, fluid simulation, wind coupling, refraction, buoyancy or physical foam transport.

## Previous acceptance — v0.1.222 Profile-Driven Ground Normal Detail

### Android Chrome / WebGPU and Desktop Chrome / Edge WebGL2
1. Add a Ground with its default procedural Soil maps. Set Terrain Surface Layers to Natural, Alpine, Arid and Rocky in turn. Confirm each active profile changes fine surface response as well as color/roughness, while Off restores the preset-only source maps. Repeat on Flat, Rolling Hills, Hills and Mountains, at multiple Layer Detail Scale and Blend Strength values.
2. Paint and erase the active profile mask. The normal detail must appear only in painted regions; erased coverage must preserve the source Normal map at those pixels. Switch profiles and confirm their independent masks and normal responses remain separate. Check Alpine Snow Line and Rock Exposure adjustments.
3. Import a custom Normal image, then Base Color and Roughness images. Confirm the generated Normal composite begins with the custom source, retains its direction/alpha, and adds profile microdetail without replacing the stored image. Replace or clear each source image and verify the generated maps rebuild from the new underlying map.
4. Toggle the layer Off and back on. Confirm the original color/roughness/normal source maps are restored, and repeated profile/strength/texture-scale changes do not accumulate filtering or damage the source images. Confirm UV0 and the mesh Half-Edge positions/topology remain unchanged; generated composites use UV1.
5. Duplicate Ground, paint each copy differently, and test Undo/Redo, scene refresh/local IndexedDB recovery, terrain changes, profile switches, custom material changes and deletion. Each Ground's source maps and four profile masks must remain independent; restore must regenerate transient maps rather than serialize generated DataTextures.
6. Test a readable preset map, custom map, unavailable/unreadable image, malformed geometry and raster-budget fallback. The original source maps and existing vertex-color fallback must remain safe when compositing cannot run. Record visible strength, browser/backend, triangle count, update latency and memory behavior.

### Scope boundary
The generated profile Normal map is a bounded 256×256 UV1 DataTexture made from a deterministic, profile-aware height field over the current editable Ground triangles. Natural, Alpine, Arid and Rocky respond to terrain height/slope and existing blend controls; the current profile's paint mask gates coverage. The generated map composes into the existing Normal image, preserves the source image and material image record, and is transient/rebuilt on edits, Undo/Redo and local recovery. This is tangent-space microdetail, not extra Half-Edge geometry, displacement, erosion, or a physical terrain simulation. Automated tests pass; live Android/desktop appearance and performance acceptance remains pending.

## Current candidate acceptance — v0.1.220 G/R/S Fine Pointer Sensitivity

### Android Chrome / WebGPU
1. Select a mesh and start Move, Rotate and Scale separately. Tap **FINE 10%** on the modal numeric pad. Drag the free viewport area, each X/Y/Z handle, each Move/Scale plane and each Rotate ring. Confirm the pointer response is approximately one tenth of normal and the readout/button visibly reports the active state.
2. Toggle Fine 10% off and repeat the same gestures. Normal sensitivity must return immediately without jumping or accumulating preview error. Repeat in Edit Mode with Vertex, Edge and Face selections, proportional editing on/off, and with multiple selected objects in Object Mode.
3. Enable transform snapping, constrain Move/Rotate/Scale to an axis and toggle Fine 10%. Confirm the configured snap increment is first applied, then reduced to one tenth (for example, a 1-unit Move increment becomes 0.1 units). Fine mode must not change the stored Global/Local snap steps.
4. Enter typed numeric Move, Rotate and Scale values while Fine 10% is on. Confirm typed values remain exact and bypass both pointer sensitivity and pointer snapping. Clear the numeric entry and confirm pointer-driven fine sensitivity resumes.
5. Tap the control repeatedly and use the F key where a hardware keyboard is available. Confirm the state stays synchronized. Shift+X/Y/Z still select plane constraints; F must not activate outside a G/R/S modal.
6. Apply, Undo/Redo and Esc-cancel with Fine 10% on and off. Confirm one normal History entry for Apply, exact rollback for Cancel, and the existing selection, camera navigation, proportional-editing and transform-pointer recovery paths remain unchanged.

### Desktop Chrome / Edge — WebGL2
Repeat free/axis/plane/ring gestures using the visible **FINE 10%** viewport control and F shortcut. Verify snap-then-precision behavior, exact numeric input, Shift+axis planes, multiple-object/Edit Mode transforms and Apply/Undo/Redo/Cancel. Confirm the button remains clickable without intercepting blank-area drags or SVG gizmo handles.

### Scope boundary
v0.1.220 adds a modal-only precision toggle that reduces pointer-driven Move/Rotate/Scale sensitivity to 10%. Axis snapping is quantized first and then scaled to the finer response; free and plane transforms use reduced pointer deltas/rotation. Typed numeric input remains exact, does not inherit Fine 10%, and is still independent of pointer snapping. The mode is transient, resets on each new modal and does not alter saved preferences, scene data, Undo snapshots or geometry algorithms. Live Android WebGPU and desktop Chrome/Edge WebGL2 acceptance remains pending.

## Current candidate acceptance — v0.1.219 Profile-Driven Ground Roughness Detail

### Android Chrome / WebGPU
1. Create a Ground and enable Natural, Alpine, Arid and Rocky in turn with a preset that has a Roughness map. Under a directional/grazing light or bright environment reflection, compare each profile's subtle surface response. Roughness changes should be profile-specific and should not look like a new color tint or mesh displacement.
2. Change Layer Blend Strength and Layer Detail Scale across their ranges. Confirm both Base Color variation and roughness frequency/intensity respond to the same controls. The roughness response should stay bounded and deterministic; the 256×256 raster work remains subject to the existing 50,000-vertex, 100,000-triangle and 4,000,000-pixel-bound-work limits.
3. Paint/erase a distinct region in each profile. Roughness variation must follow only that profile's sparse mask, just like Base Color. Switching profiles, toggling Off/On, and undoing/redoing strokes must restore the correct roughness and color composites without stale maps or accumulated modulation.
4. Import a custom Roughness image into Material → Roughness for the Ground. Confirm the generated linear composite samples its green channel, preserves the original source image record/map, and restores the exact source map when the layer is turned Off. Replace and clear the image, switch Surface Presets, and verify each rebuild uses the current source map rather than stale pixels.
5. Confirm the source Normal map and primary UV0 remain unchanged. Generated Base Color and roughness composites use UV1; roughness is a linear/no-color-space DataTexture and uses the material's green roughness channel. The generated composite must not become the saved source map or be serialized as user image data.
6. Repeat with a missing/unreadable Base Color source but a readable Roughness source, and with a Roughness source that cannot be read. Confirm each rendering path fails closed safely: roughness can rasterize independently when needed, and no source material data is mutated. Ground terrain positions/topology, transforms, shadow receiving, and unrelated materials remain unchanged.
7. Duplicate the Ground, edit each copy independently, change profile/mask/roughness image, and confirm Undo/Redo, scene snapshots and IndexedDB recovery rebuild both composites from each Ground's own saved settings and source image records. Test Flat/Rolling Hills/Hills/Mountains and rotated/scaled Grounds.

### Desktop Chrome / Edge — WebGL2
Repeat the Android profile, control, paint-mask, custom Roughness image, source restoration, UV0/UV1, duplicate, Undo/Redo and recovery checks. Compare PBR roughness response with Android WebGPU, inspect the console for shader/texture warnings, and record Ground triangle count plus rebuild latency for preset and image-backed sources.

### Scope boundary
v0.1.219 adds a subtle deterministic roughness multiplier field for Natural, Alpine, Arid and Rocky terrain profiles. It modulates only an existing source Roughness map's green channel in a new linear 256×256 DataTexture on UV1; the source Roughness map, source Normal map, Base Color source and UV0 are retained independently. The selected profile's paint mask and existing Blend Strength/Layer Detail Scale apply to both generated fields. When both source maps are readable, color and roughness fields share a single bounded triangle-raster pass; color-only callers do not allocate the extra roughness buffer. This is render-only material response, not displacement, physical erosion, or a separate freely painted roughness layer. Live Android/desktop appearance and performance acceptance remains pending.

## Previous candidate acceptance — v0.1.218 Independent Per-Profile Ground Masks

### Android Chrome / WebGPU
1. Load an existing v0.1.217 scene that already has erased Ground coverage. Confirm its legacy shared mask migrates identically to Natural, Alpine, Arid and Rocky so the initial visible appearance is unchanged.
2. On a Ground, select Natural and erase a clearly visible region. Switch to Alpine and erase a different region. Switch to Arid and Rocky and erase distinct shapes. Return to every profile and confirm its mask is independent; a stroke in one biome does not change any other biome's coverage.
3. Paint coverage back into only one profile and verify the other three remain erased exactly as before. Toggle Layer Blend Off, change presets/strength/rock exposure/snow line/softness/detail scale, then return to each profile. Masks must remain stored while Off or while another profile is active.
4. Change the selected profile while not in Paint Mode and confirm brush settings/cursor/session state exit cleanly. Enter Paint Mode and confirm the current profile is the one changed. History labels should identify Paint/Erase plus the affected biome and Ground name.
5. Undo/Redo strokes from different profiles in alternating order. Each released stroke must restore only the affected profile, preserve the others, and remain one History step. Escape/pointer cancel must change no profile. Verify duplicate Ground copies all four masks but subsequent edits are independent between source and duplicate.
6. Refresh and restore from IndexedDB; confirm every profile mask returns in both the 256×256 composite and vertex-color fallback. Check serialized snapshots include a sparse profile map and a legacy single-mask field representing the currently selected profile for older-client compatibility. Missing profile entries mean full coverage.
7. Test Flat/Rolling Hills/Hills/Mountains, transformed Grounds, imported Base Color images, and over-budget texture fallback. Confirm painting never changes Ground topology, terrain heights, UV0/UV1, source material maps or non-Ground objects.

### Desktop Chrome / Edge — WebGL2
Repeat profile independence, legacy migration, paint/erase restoration, Off/profile switching, alternating Undo/Redo, duplicate isolation, refresh recovery and both rendering paths. Compare mask alignment and stroke behavior against Android WebGPU.

### Scope boundary
v0.1.218 replaces the v0.1.217 shared Ground coverage mask with four sparse independent 256×256 profile masks. Paint/Erase changes only the active Natural, Alpine, Arid or Rocky mask. Existing v0.1.217 shared masks migrate as copies to all four profiles to preserve appearance; missing masks mean full coverage. Scene snapshots persist all changed masks while retaining a single active-profile compatibility field for older clients. Each released stroke remains one atomic CommandBus/Undo step; terrain geometry, topology, UVs and source PBR maps are unchanged. This is still procedural layer coverage, not arbitrary RGBA texture painting or separate physical material stacks. Live Android/desktop appearance and performance acceptance remains pending.

## Previous candidate acceptance — v0.1.217 Manual Ground Layer Mask Painting

### Android Chrome / WebGPU
1. Create a Ground, select it in List, and enable Natural, Alpine, Arid or Rocky in Scene → Ground Settings → Terrain Surface Layers. Confirm Manual Layer Mask controls are enabled only for a visible, selected, unlocked Ground with no active modifiers.
2. Tap **Paint Layer Mask**. Confirm viewport orbit/selection is suspended and a soft circular brush cursor follows the surface. Drag on the Ground and release. Only the current layer's coverage should be painted; the existing Ground Base Color, imported image, normal/roughness/metalness maps, terrain height, UV0/UV1 and Half-Edge topology remain unchanged.
3. Change Brush Action to **Erase Coverage** and drag over a painted region. It should reveal the selected base Surface Preset/image underneath while retaining the same Ground geometry and material maps. Switch back to Paint and restore that same region. The cursor changes to an erase tint, and coverage has a smooth radial falloff rather than a hard circle.
4. Adjust Brush Radius from 0.15 to 8 local Ground units and Brush Strength from 5% to 100%. Check small detail strokes, broad strokes, slow drags and quick long drags. Interpolated brush stamps must leave no gaps. A single release creates exactly one readable History step regardless of pointer-move count; Undo restores the exact previous mask and Redo restores the stroke. Escape during an active stroke must cancel it without adding History.
5. Paint several separated regions and switch between Natural, Alpine, Arid and Rocky. The coverage mask is shared across profiles: painted/erased regions stay in the same place while the palette changes. Turning Layer Blend Off restores the original preset-only appearance but retains the mask for when a profile is enabled again.
6. Duplicate a painted Ground. The duplicate starts with an independent copy of the mask; further painting or erasing on either Ground must not affect the other. Save, refresh and recover the scene; the mask must rebuild through both the 256×256 Base Color composite and the vertex-color fallback. Older Ground snapshots with no mask must retain full default layer coverage.
7. Test rotated/scaled Ground and uneven Rolling Hills/Hills/Mountains. Painting must follow the visible transformed mesh and map to local Ground UV space, not screen-space positions. Misses outside the Ground, clicks on other objects, hidden/locked Grounds and active modifier results must not change the mask. Disable modifiers before painting. Switching selection or leaving the scene must exit Paint Mode and restore viewport navigation.
8. Exercise slow/large strokes that approach the 512-point, 8,192-stamp and 1,500,000-pixel-work caps. Over-budget or malformed strokes must roll back atomically, keep the source mask unchanged, and not stall the browser. Verify mobile scrolling, Scene panel controls and brush pointer capture do not conflict.

### Desktop Chrome / Edge — WebGL2
Repeat Paint/Erase, brush radius/strength, cursor projection, transformed Ground sampling, profile switching, Cancel, one-step Undo/Redo, duplicate independence, reload recovery, modifier rejection and work-cap rollback. Confirm normal viewport orbit/selection returns immediately after Stop Painting/Escape and ordinary tools work after exiting. Compare brush radius and softness with Android WebGPU.

### Scope boundary
v0.1.217 adds one 256×256, 8-bit coverage mask per Ground for the active deterministic terrain-layer profile. Paint restores coverage; Erase removes it locally. The v0.1.217 shared mask is migrated into all four profile masks by v0.1.218; the current renderer applies only the active profile mask to the 256×256 Base Color composite or the v0.1.214 vertex-color fallback. It is copied/serialized with each Ground and changed through one CommandBus/Undo transaction per released stroke. Strokes are bounded to 512 input points, 8,192 interpolated stamps and 1,500,000 raster pixel visits; invalid/over-budget edits reject without mutation. This is not independent paint layers per biome, multi-channel texture painting, a general sculpt brush, or a change to the editable terrain mesh. Live Android/desktop appearance and performance acceptance remains pending.

## Previous candidate acceptance — v0.1.216 Ground Surface Layer Controls

### Android Chrome / WebGPU
1. Create Ground, enable each Natural/Alpine/Arid/Rocky profile, and confirm all four controls appear below Blend Strength. Compare default settings against v0.1.215: Rock Exposure 0.50, Snow Line 79.5%, Boundary Softness 1× and Layer Detail Scale 1× must reproduce the prior look.
2. Set Rock Exposure to 0, 0.50 and 1.0. Higher values should increase exposed rock along slopes without changing the Ground mesh or base surface texture.
3. Set Snow Line to 55%, 79.5% and 95% while Alpine is selected. Lower values should move snow bands down; higher values should move them up. Switch to Natural/Arid/Rocky and verify Snow Line is disabled but its saved value remains unchanged; return to Alpine and confirm it is restored.
4. Set Boundary Softness to 0.5×, 1× and 2×. Narrow transitions should be sharper and broad transitions softer. Set Layer Detail Scale to 0.5×, 1× and 2.5×; coarse/fine terrain variation should change frequency without creating hard seams or unstable pixels.
5. Exercise all four controls with the 256×256 composite active and with a deliberately over-budget/unreadable base-map case that uses the vertex-color fallback. The same normalized controls must influence both rendering paths.
6. Change one control at a time and confirm the other readouts/values remain unchanged. Undo/Redo each change; duplicate a Ground and tune each copy independently; refresh/IndexedDB recovery must restore all four values. Older scene records without the new fields must receive the exact defaults.
7. Switch profiles, Surface Presets and Custom Base Color while controls are active. Confirm no accumulated tint, stale source image or unexpected changes to source Base Color, Normal, Roughness, Metallic maps, UV0, UV1 mapping, editable Ground topology, transforms or shadow reception.
8. Repeat on Flat/Rolling Hills/Hills/Mountains and min/max relief, with rotated/scaled/multiple Grounds. Record backend, Ground vertex/triangle count and control-update latency.

### Desktop Chrome / Edge — WebGL2
Repeat the Android control-range, profile-gating, default-equivalence, partial-update, Undo/Redo, duplicate, recovery, texture-composite/fallback, source-map, UV0/UV1 and maximum-geometry checks. Compare appearance and update latency with Android WebGPU.

### Scope boundary
v0.1.216 adds four per-Ground controls to the existing deterministic surface-layer field: Rock Exposure shifts the slope-to-rock threshold, Alpine Snow Line shifts the snow elevation threshold, Boundary Softness changes transition widths, and Layer Detail Scale changes the coarse/fine noise frequencies in both rendering paths. Defaults preserve v0.1.215 exactly. This is still deterministic, render-only material layering rather than freeform texture painting or dynamic biome simulation. Live Android/desktop appearance and performance acceptance remains pending.

## Previous candidate acceptance — v0.1.215 Texture-Driven Ground Surface Masks

### Android Chrome / WebGPU
1. Create Ground with Flat, Rolling Hills, Hills and Mountains profiles. In Scene → Ground Settings, enable Natural, Alpine, Arid and Rocky one at a time. Confirm the 256×256 mask follows the actual edited mesh rather than a fixed height formula and blends below the editable vertex spacing without hard triangle seams.
2. Compare each layer against the six built-in Surface Presets and Custom. The selected Base Color source remains visible beneath its elevation/slope tint. Repeat with a locally imported Base Color image; confirm that replacing/removing the image or choosing another preset rebuilds the mask from the new base source rather than retaining stale pixels.
3. Set Blend Strength to 0, 0.5, 1.0 and 1.5. Strength 0 must match Off exactly. Toggle Off/On and switch profiles repeatedly; old masks must not remain, tint must not compound across rebuilds, and the original source map must not be modified.
4. Adjust Material → Texture Scale from 0.25× through 8× while layers are active. The base pattern/image sampling and terrain tint must remain aligned with the Ground footprint. Confirm generated normal/roughness maps and any imported Normal/Roughness/Metallic images continue using their original UV channel and remain active; the layer map uses the separate normalized UV1 channel only.
5. Edit Ground vertices to change elevation and slope, then rebuild the mesh. Confirm the mask follows updated triangles and normals. Source Half-Edge positions, XY coordinates, vertex IDs, faces, UV0, selection IDs, object transforms and shadow reception must remain unchanged. Confirm no layer UV or composite-map state is serialized as mesh topology.
6. Change profile/strength, then Undo/Redo. Each completed change remains one readable History step. Duplicate the Ground and verify each copy receives an independent generated mask and keeps its selected profile/strength. Change the source and duplicate independently. Refresh/IndexedDB recovery must rebuild each mask from the saved Ground mesh and saved material image records.
7. Repeat with preset Base Color maps and local imported images at several dimensions. If the browser cannot read a source image or the rasterizer rejects malformed/oversized terrain, confirm the app falls back to the bounded v0.1.214 vertex-color tint without throwing or corrupting the source map. Dense or highly stretched Ground geometry must exceed the CPU raster budget safely rather than blocking the page.
8. Turn layers Off after using them and verify the original source Base Color map is restored, composite texture resources are released, no generated tint remains, and Ground/Water/structure/vegetation materials remain unaffected. Test rotated/scaled Grounds, multiple Grounds, min/max size and a high-subdivision Ground. Record renderer/backend, Ground triangle count and refresh/frame time.

### Desktop Chrome / Edge — WebGL2
Repeat profile/preset/image changes, strength zero/off equivalence, Texture Scale, custom Base Color map replacement, PBR-channel preservation, Edit Mode geometry rebuild, UV0/UV1 independence, duplicate, Undo/Redo, recovery, source-map restoration and dense-geometry fallback. Compare visible gradients and material colors against Android WebGPU. Record the maximum Ground vertex/triangle count and observed regeneration time.

### Scope boundary
v0.1.215 rasterizes the current editable Ground triangles into a deterministic 256×256 layer field, composites its bounded tint into a new sRGB DataTexture, and assigns that map to a normalized secondary UV channel. The currently selected Base Color map/image is retained as a separate source and sampled into the composite; normal/roughness/metalness maps and editable Half-Edge topology remain unchanged. Source-map read failures, malformed geometry or work-budget overruns fall back to the v0.1.214 render-only vertex-color path. Rasterization is bounded to 50,000 vertices, 100,000 triangles and 4,000,000 pixel-bound checks per rebuild. This is still a stylized material blend, not texture painting, physical biome growth or dynamic erosion. Live Android/desktop appearance and performance acceptance remains pending.

## Previous candidate acceptance — v0.1.214 Ground Terrain Surface Layers

### Android Chrome / WebGPU
1. Create Ground and test Flat, Rolling Hills, Hills and Mountains at several relief strengths. Under Scene → Ground Settings, confirm **Layer Blend** offers Off, Natural, Alpine, Arid and Rocky, and **Blend Strength** ranges from 0 to 1.5×. Off is the default for newly created and older restored Ground.
2. Compare each layer profile on a neutral Ground and on Grass, Sand, Concrete, Asphalt and Snow Surface Presets. Natural should produce greener lower areas and soil/stone at higher or steeper regions; Alpine adds cooler exposed rock and pale upper bands; Arid favors sand/earth tones; Rocky emphasizes exposed rock. Boundaries should blend smoothly without hard region lines or obvious per-vertex speckling. This is a stylized color blend, not physically simulated biome ecology.
3. Set strength to 0, 0.5, 1.0 and 1.5. Strength 0 must match Off; higher strengths should intensify the same palette without introducing non-finite/oversaturated color multipliers. Switch profiles repeatedly and verify no stale colors remain after Off.
4. Confirm chosen preset Base Color, generated color/normal/roughness maps, local Base Color/Normal/Roughness/Metallic images, Texture Scale and Detail Strength continue to work beneath the tint. Manual Base Color/material edits remain independent and must not reset the layer profile. Test both preset and Custom base colors.
5. In Edit Mode, deform Ground vertices and confirm the visual layer field follows the updated heights/normals after rebuild while source vertex IDs, XY, face topology, UVs, selection IDs and Ground transform remain unchanged. Check shadow reception and visible mesh shading before/after.
6. Change profile and strength, then Undo and Redo. Each change must be one readable History step. Duplicate the Ground and verify the copy keeps its own layer profile/strength; changing one Ground must not affect another. Refresh/IndexedDB recovery must restore each Ground's settings. Old snapshots without the new fields must restore Off at 1.0× strength.
7. Test rotated/scaled Ground, multiple Grounds at different elevations, minimum/maximum sizes, Flat with minimum relief and Mountains at 16 units. Turn a profile Off and confirm the render vertex-color attribute/material mode is removed. Non-Ground materials and geometry must be unchanged.

### Desktop Chrome / Edge — WebGL2
Repeat all four profiles, five base Surface Presets plus Custom, strength range, edit/rebuild, layer Off, multiple-Ground independence, duplicate, Undo/Redo and recovery tests. Compare the rendered color gradients and normal response against Android WebGPU. Record Ground vertex count and frame time at 24, 36 and 48 subdivisions per side.

### Scope boundary
v0.1.214 added deterministic render-only per-vertex color multipliers from normalized local elevation, local surface slope and tiled noise. v0.1.215 retains that path as a fallback when the texture composite cannot be generated.


## Previous candidate acceptance — v0.1.213 Reground slope alignment

### Android Chrome / WebGPU
1. Create Rolling Hills or Mountains Ground and add/scatter several Trees, Grass, Flowers and Rocks. Move selected props vertically and rotate Grass/Flowers/Rocks to visibly different azimuths before re-grounding.
2. Leave **Align Grass, Flowers & Rocks to slope** unchecked and tap **Reground Vegetation & Rocks**. Confirm the previous v0.1.212 vertical-only behavior remains unchanged and exact local/world rotations are retained.
3. Check **Align Grass, Flowers & Rocks to slope** and run the action. Confirm Grass, Flowers and Rocks rotate so local +Z follows the sampled world-space Ground normal; their previous local +X heading projected onto the new tangent plane remains their heading. Trees must remain upright. Also test a prop whose anchor height is already correct so rotation alone is committed.
4. Test near-flat, steep and near-vertical sampled normals, rotated/translated Ground, a second Ground at another elevation and parented props. Confirm heading fallback remains deterministic when the prior +X axis is nearly parallel to the new normal; invalid targets must reject before any object is changed.
5. Run the action twice with alignment enabled. The second run must be a no-op with no extra History entry. Undo once must restore all previous locations and rotations exactly; Redo and refresh/local recovery must restore the slope-aligned result. Scale, topology, material, visibility and vegetation wind settings must remain unchanged.
6. Confirm outside-footprint objects are skipped, and structures, Water, Grounds, cameras/lights and imported meshes remain unchanged. Trees remain upright regardless of checkbox state.

### Desktop Chrome / WebGL2
Repeat all vertical-only and slope-aligned cases, including parented props, steep/vertical normal handling, rotation-only corrections, no-op repeat, Undo/Redo and reload recovery. Compare heading stability, surface contact, object tilt and frame time with Android WebGPU. Record renderer/backend and approximate object count.

### Scope boundary
The optional feature is explicit, one-shot re-grounding. It aligns Grass, Flowers and Rocks to the sampled normal while preserving projected heading; Trees stay upright. It does not deform prop geometry, continuously follow Ground edits, reorient Structures/Water/imported models or implement slope-aware tree growth.

## Previous candidate acceptance — v0.1.212 Reground Vegetation & Rocks

### Android Chrome / WebGPU
1. Create a Ground, set Rolling Hills or Mountains, then add or scatter Trees, Grass, Flowers and Rocks at several cursor locations. Move a few props vertically with G so their anchors are visibly above or below the terrain.
2. Select the Ground in List → Scene → Ground Settings and tap **Reground Vegetation & Rocks**. Confirm each supported prop's root/origin is placed at the selected Ground's actual world-space height under its existing X/Y anchor. The operation must preserve world X/Y, rotation, scale, mesh topology, materials, visibility and per-object wind settings.
3. Include a prop outside the selected Ground footprint and confirm it is skipped without moving. Include a second Ground at a different height and confirm the action samples only the Ground currently selected in Scene. Repeating the action with everything already aligned must create no additional History entry.
4. Confirm one Undo restores every moved object's exact prior transform and one Redo reapplies the complete batch. Refresh and verify local scene recovery preserves the final transforms. Selection and Scene Explorer rows must remain unchanged throughout.
5. Confirm structures, Water, Ground objects, cameras/lights and imported meshes are not modified. Hidden supported props may be repositioned and remain hidden. With no eligible or no movable props, the command must leave the scene/history unchanged.

### Desktop Chrome / WebGL2
Repeat the same multi-object, outside-footprint, multi-Ground, no-op, Undo/Redo and refresh checks. Record renderer/backend, object count and any visible frame-time issue for large scenes. The operation is a one-time explicit vertical-anchor correction; it does not rotate plants to new surface normals or dynamically follow later terrain edits.

## Previous candidate acceptance — v0.1.211 editable Ground terrain profiles

### Android Chrome / WebGPU
1. Create a Ground and select it in List. Confirm Scene → Ground Settings shows Flat, Rolling Hills, Hills and Mountains plus a Relief Height control. Flat should retain the legacy subtle micro-topography; the relief slider is disabled for Flat.
2. Switch through Rolling Hills, Hills and Mountains. Confirm terrain rises smoothly, profiles remain deterministic, the selected height changes the relief and the outer Ground boundary fades to the original plane. Test heights near 0, 1.5, 4 and 16 units.
3. Compare the profile before/after in Edit Mode. Applying another profile must change only vertex Z; vertex count, IDs, XY coordinates, face topology and selection IDs remain intact. Ground still receives shadows, retains its surface PBR pattern and transforms normally.
4. Change profile/height, then Undo and Redo. Duplicate Ground and confirm both copies retain profile/height. Refresh/local recovery and clear/reload must preserve saved terrain heights; old Ground snapshots without new metadata must remain compatible and restore Flat.
5. With a selected Ground, edit a vertex height manually, then apply a profile. Confirm the profile intentionally rebuilds all Z values from the selected procedural shape without changing topology. Existing vegetation/rocks/structures must not move automatically after a terrain edit.
6. Scatter a biome over Rolling Hills and Mountains. New objects must sample the visible terrain mesh at each point and align to the new surface; outside-footprint points remain skipped. Verify steep Mountain intersections and reposition Water/structures where necessary; higher terrain can overlap other objects by design.

### Desktop Chrome / Edge — WebGL2
Repeat the profile/height range, boundary taper, geometry identity, shadow/material response, Undo/Redo, duplicate, save/recovery and biome terrain-placement checks. Compare surface normals and visible relief with Android WebGPU.

### Scope boundary
v0.1.211 adds deterministic Flat/Rolling Hills/Hills/Mountains relief to the existing editable Ground mesh, with a bounded 0–16 local-unit intensity. It changes only local vertex Z values and does not change topology. Relief is a baked procedural height field, not a live simulation, erosion solver, texture displacement or automatic re-grounding system. Existing props remain fixed when Ground changes; Mountain profiles may overlap Water or structures and may require repositioning.

## Previous candidate acceptance — v0.1.210 biome scatter presets

### Android Chrome / WebGPU
1. Open Scene → Biome Scatter. Check Meadow, Forest Edge, Rocky Field and Alpine. Change Density through 0.5×/1.0×/1.5× and Radius through 6/18/48; the estimated object count must match the preset composition and never exceed 48.
2. Create each preset at a moved 3D Cursor. Confirm the single distribution interleaves Trees, Grass, Flowers and Rocks rather than stacking four separate circles. Each object must be a normal Scene Explorer row with the correct kind, stable individual geometry/materials and applicable wind settings.
3. On rotated, scaled and Edit Mode-modified Ground, confirm each new object uses the actual visible world-space surface. Points outside Ground are omitted; hidden Ground is ignored; with no visible Ground, the cursor-plane fallback creates the full batch. Status displays actual per-species counts and the omitted count.
4. Undo once and confirm the complete biome disappears; Redo and refresh/local recovery restore every object. Confirm the full set is selected/framed and group G/R/S works. Then rename, recolor, transform, hide, duplicate, edit and delete one member without affecting siblings.
5. Force an all-miss case near/outside Ground and confirm there are no new objects and the original selection/mode remain unchanged. Exercise a deliberately failing geometry creation path in a development fixture and confirm every partial mesh is disposed/removed, selection/mode and name counter are restored, and no incomplete History step remains.
6. Stress all four presets at 1.5× density on a sufficiently large Ground. Measure raycast time, Scene Explorer responsiveness, frame rate and memory with 48 generated objects plus any pre-existing scene objects. Verify the shared vegetation wind registry remains capped at 48 objects / 12,000 vertices / 20 Hz; objects beyond the budget remain static.

### Desktop Chrome / Edge — WebGL2
Repeat every preset, density/radius estimate, per-point Ground sampling, all-miss/failure rollback, group selection/transform, independent object editing, Undo/Redo/recovery and maximum workload checks. Compare silhouettes, normals, materials, ground contact and wind preview with Android WebGPU.

### Scope boundary
v0.1.210 creates a deterministic composition of existing independent Tree, Grass, Flower and Rock meshes. It does not create a collection hierarchy, procedural terrain, GPU instancing, density-field simulation or automatic re-conformance when Ground is later edited. Maximum requested batch size is 48; do not raise it before Android/desktop profiling.

## Previous candidate acceptance — v0.1.209 editable wildflowers and scatter

### Android Chrome / WebGPU
1. Open Add → Surface → Flowers. Add Daisy, Tulip and Poppy individually. Each should create one planted, Z-up low-poly flower with a separate Stem & Leaves, Petals and Flower Center material slot.
2. In Scene → Wildflowers, scatter Mixed, Daisy-only, Tulip-only and Poppy-only sets at 4/16/36 flowers and 3/18/48 unit radii. Confirm seeded layouts are repeatable, count/radius bounds are respected and the result is one selected/framed multi-object set.
3. On visible rotated, sloped or Edit Mode-modified Ground, confirm the stalks align to the sampled world-space surface normal. Points outside every visible Ground footprint are skipped and status/history report the actual created count. Hidden Ground is ignored; with no visible Ground, cursor-plane fallback remains. If every point misses, no partial flowers or selection changes remain.
4. Select one flower and edit Stem & Leaves, Petals and Flower Center independently. Recolor, adjust roughness/metalness/texture scale, rename, transform, hide/show, duplicate, enter Edit Mode, export and delete it. Confirm sibling materials/meshes are unaffected and the three groups survive duplicate, Undo/Redo and refresh/local recovery.
5. Enable Animate Wind. Only petal tips should move; each petal root, stalk, leaves and flower center remain fixed. Change Speed/Strength, pause/resume, and verify the rest pose is exact when disabled. Enter Edit Mode and export while the preview is moving; both must use the exact saved source mesh, then the preview may resume without a jump.
6. Stress 36 flowers alongside Grass and Trees. The shared wind preview remains capped at 48 visible objects, 12,000 total vertices and 20 Hz; objects beyond the budget remain static.

### Desktop Chrome / Edge — WebGL2
Repeat all three flower types, individual material slots, mixed/single-type scatter, terrain alignment/skipping, group transform, all-miss behavior, Undo/Redo, recovery and wind/Edit Mode/export checks. Compare petal silhouette, material separation, normal response and wind motion with Android WebGPU.

### Scope boundary
v0.1.209 adds bounded stylized low-poly flower meshes (Daisy, Tulip and Poppy) and terrain-aware 4–36-object scatter. Petal-only motion reuses the CPU viewport wind preview; stalks/leaves/centers remain rigid and the source Half-Edge mesh never deforms. Flower placement samples Ground only at creation time; it does not dynamically follow later terrain edits. This is not a botanical growth model, flower-field instancer, particle system, or animated model export.

## Previous candidate acceptance — v0.1.208 editable rocks and stone scatter

### Android Chrome / WebGPU
1. Open Add → Surface → Rocks. Add Boulder, Stone Slab and Pebble individually; each should create a faceted, ground-contacting editable mesh with a Stone surface pattern and normal cast/receive shadows.
2. In Scene → Rocks & Stones, scatter Mixed, Boulder-only, Slab-only and Pebble-only sets at 2/10/24 rocks and 4/18/48 unit radii. Confirm deterministic seed behavior in repeatable test fixtures, bounded radial placement, varied silhouette/scale/yaw and terrain contact.
3. With visible transformed or edited Ground, confirm rocks sample the actual world-space surface, align to its normal and skip points outside the Ground footprint. Hidden Ground is ignored; with no visible Ground the original cursor-plane fallback remains.
4. Confirm the full created set is selected/framed and one Undo removes the whole batch; Redo and refresh/local recovery restore it. When all candidates fall outside Ground, no partial objects or selection changes remain.
5. Select a single rock and independently rename, recolor, texture-scale, transform, duplicate, hide/show, enter Edit Mode, export and delete it. Confirm sibling rocks remain unchanged and rock shape/seed/material survives save/restore.

### Desktop Chrome / Edge — WebGL2
Repeat shape creation, mixed/single-type scatter, group transform, terrain placement, all-miss behavior, Undo/Redo and recovery. Compare faceting, material response, normals and contact with Android WebGPU.

### Scope boundary
v0.1.208 adds 42-vertex / 80-triangle faceted Boulder, Slab and Pebble meshes plus bounded 2–24-object scatter. Rocks remain individual editable meshes, are terrain-aware only at creation time, and use generated stone PBR detail. This is not GPU instancing, geology/erosion simulation, dynamic terrain following or rock clustering.

## Previous candidate acceptance — v0.1.207 vegetation wind preview

1. Open a newly created and a restored Tree (Pine, Oak and Cluster) and Grass Tuft. Confirm Scene → Trees & Vegetation reveals Animate Wind, Wind Speed and Wind Strength for either type and hides the controls for non-vegetation objects.
2. Let Grass animate at its default settings. Confirm every blade root stays planted, tips sway smoothly, and changing Speed/Strength visibly changes the preview. Disable Animate Wind and confirm it returns to the exact rest shape; re-enable and confirm motion resumes without a jump.
3. Test each tree type. Foliage should move gently while the trunk and Oak/Cluster support branches remain rigid. Different object names/seeds should not all sway in perfect synchrony. Test negative/non-uniform object scales and moved/rotated trees.
4. Enter Edit Mode while wind is active. The editable cage and rendered geometry must use the exact source pose; edit a vertex, leave Edit Mode and confirm the preview resumes from the updated geometry. Undo/Redo must preserve the committed mesh and per-object wind settings.
5. Export GLB and OBJ while vegetation is moving. Exported positions must match the stable saved mesh, not the moving preview. Re-import the export and compare with the visible rest pose. Test cancelling/failed export recovery so animation resumes.
6. Duplicate, rename, save/reload local recovery and clear/restart scenes. Wind enabled/speed/strength must persist per object; a duplicate should receive a stable independent phase seed. Legacy snapshots without wind fields default to enabled at the normalized defaults.
7. Stress 24 trees plus 32 grass clumps and add more vegetation. Preview work must stay bounded to 48 visible objects, 12,000 vertices and 20 Hz; objects beyond the budget remain static rather than causing a frame stall. Check Android WebGPU and desktop Chrome/Edge WebGL2.

v0.1.207 is a CPU viewport-only vertex preview. It does not alter Half-Edge source positions, add wind physics, collide with other objects, bend tree trunks/branches, deform terrain or animate exported models. Live Android/desktop performance and visual acceptance remains pending.

# Bl3nd Desktop / Mobile Browser Regression

## Previous candidate acceptance — v0.1.206 terrain-aware vegetation placement

### Android Chrome / WebGPU
1. Create a new Ground at the 3D Cursor, then move/rotate/scale it. Add one Grass Tuft and one tree at a point on the surface. Each base must meet the actual visible Ground mesh rather than use a fixed cursor-plane elevation.
2. Use Edit Mode to raise/lower a small Ground area, return to Object Mode and add new vegetation there. Confirm ray sampling uses the currently edited render mesh, not a stale procedural height formula. Repeat after refresh/local recovery.
3. Scatter grass with 4/16/32 clumps and trees with 2/12/24 objects. Place the 3D Cursor near the center of Ground, then near an edge. Confirm points that hit Ground are snapped to its world-space elevation, grass leans to the sampled surface normal, and points outside every visible Ground footprint are omitted rather than floating. The actual created count and omitted count must appear in status feedback and the Undo history label.
4. Hide Ground and repeat. Hidden Ground must not receive scatter or affect single-object placement. With no visible Ground, retain the prior cursor-plane placement and create the full requested batch.
5. Add two overlapping Ground meshes at different elevations and confirm vegetation snaps to the upper visible intersection. Transform Ground after the scatter and confirm existing vegetation remains normal independent mesh objects; only newly added vegetation samples the new surface pose.
6. Undo/Redo, duplicate, rename, hide/show, recolor and refresh. Confirm no Ground or existing vegetation is modified by placement. Group G/R/S must still act on the created set. Test scatter near/partly beyond the Ground edge and confirm no partial selection or failure if every candidate is outside.

### Desktop Chrome / Edge — WebGL2
Repeat single and batch placement, edited Ground surface sampling, rotation/scale, overlapping/hidden Ground behavior, edge omission, no-Ground fallback, Undo/Redo and local recovery. Compare world-space contacts and grass lean between WebGPU and WebGL2.

### Scope boundary
v0.1.206 samples the actual visible transformed Ground mesh with bounded downward raycasts for each new vegetation point. Existing visible Ground surfaces become the placement authority; outside-hit scatter points are skipped, and the no-Ground fallback preserves prior cursor-plane behavior. Grass aligns to the sampled normal; trees remain upright. This is point placement, not terrain deformation, density/biome painting, instancing, wind, collision or dynamic re-grounding of existing vegetation. Android WebGPU and desktop WebGL2 acceptance remains pending.

## Previous candidate acceptance — v0.1.205 editable grass ground cover

### Android Chrome / WebGPU
1. Open Scene → Trees & Vegetation. Move the 3D Cursor onto an open Ground area. Use **Add One Grass Tuft** and confirm a low-poly clump appears upright with its base at the cursor's Ground contact plane, without changing an unrelated existing object.
2. Use **Clump Count** 4, 16 and 32 with **Scatter Radius** 3, 18 and 48. Generate each batch and confirm every tuft lies within the chosen XY radius around the 3D Cursor. Tufts should have slightly different silhouettes, lean, yaw and scale while retaining a consistent low-poly grass appearance.
3. Confirm the entire batch becomes the active multi-object selection and the viewport frames all clumps. Use group G/R/S, then select one tuft in List and rename, hide/show, recolor, duplicate and delete it. Sibling clumps must remain independent.
4. Undo once and confirm one Scatter Grass Tufts action removes the entire batch; Redo restores it. Refresh/local recovery must preserve grass geometry, position, rotation, scale, names, visibility and material settings. Duplicate a tuft and confirm its geometry and foliage material survive recovery.
5. Repeat a 32-tuft scatter and watch creation time, Scene Explorer responsiveness, frame rate, shadows and memory. Confirm each object remains an ordinary editable mesh with a bounded 60-source-vertex / 40-source-triangle blade geometry before Half-Edge conversion; no instancing or dense lawn is claimed.
6. Test Add → Surface → Grass → Tuft and → Scatter. Confirm both radial-menu commands use the same Scene controls and CommandBus paths. Trigger Undo once after scatter; no partial tuft batch or unrelated selection changes should remain after a failed create.

### Desktop Chrome / Edge — WebGL2
Repeat single-tuft creation, 4/16/32 batch sizes, radius controls, multi-selection, group G/R/S, single-step Undo/Redo, List editing and refresh recovery. Confirm all tufts remain independently selectable and the full batch is framed.

### Scope boundary
v0.1.205 adds ten tapered, gently curved ribbon blades per tuft and bounded scatter of 4–32 independent editable grass meshes within a 3–48 unit radius. Each tuft has a fixed 60-vertex / 40-triangle source geometry budget and a seeded silhouette. It is stylized clump geometry, not a dense terrain grass system, GPU instancing, procedural ground coverage, wind or animated foliage. Android WebGPU and desktop WebGL2 appearance and maximum-batch performance remain live acceptance items.

## Previous candidate acceptance — v0.1.204 editable vegetation scatter

### Android Chrome / WebGPU
1. Open Scene → Trees & Vegetation. Move the 3D Cursor to a clear area and generate Mixed, Pine-only, Oak-only and Cluster-only groves. Confirm the Tree Type, Tree Count (2–24) and Scatter Radius (6–48 units) controls remain accessible with no tree selected.
2. Test counts 2, 12 and 24 at radii 6, 18 and 48. Confirm every tree is inside the requested XY radius around the cursor, rests on the same Ground contact plane as individually added trees, receives a unique name and has its expected kind/material slots. Confirm mixed output contains valid Pine/Oak/Cluster kinds.
3. Confirm the created grove becomes the complete active multi-object selection and the viewport frames the full group. Use G/R/S and the existing Median, Bounds, Cursor and Individual pivot modes; verify every tree stays separately editable and no Half-Edge topology is shared between separate tree objects.
4. Undo once and confirm the entire grove is removed. Redo restores all members, transforms, types and selection. Refresh/local recovery must preserve all trees. Then rename, hide/show, recolor, duplicate and delete one tree; siblings must remain unchanged and selectable.
5. Repeat a fixed-kind 24-tree scatter and watch Scene Explorer responsiveness, creation time, frame rate, shadows and memory. The layout must stay within the selected radius and every scale must remain between 0.82× and 1.18×. Do not raise the 24-tree operation limit based only on automated tests.
6. Confirm a partial creation error leaves no partial trees and restores the original selection/mode. Test the Add → Surface → Trees → Scatter route and ensure it uses the same visible Scene panel settings and CommandBus transaction as the Scene button.

### Desktop Chrome / Edge — WebGL2
Repeat count/radius/kind selection, placement, multi-selection, group G/R/S, single-step Undo/Redo, individual List edits, duplicate and recovery. Confirm the full grove is framed and the desktop Add menu reaches the same scatter operation.

### Scope boundary
v0.1.204 creates 2–24 ordinary editable Half-Edge tree meshes from a deterministic seeded golden-angle radial layout, with bounded 6–48 unit radius and per-tree yaw/scale variation. The new trees use the existing Pine/Oak/Cluster builders, materials, selection, transform, visibility, History and local-recovery behavior. It does not use `THREE.InstancedMesh`, create a persistent collection/group object, conform tree roots to terrain height or implement wind, animated foliage, LOD or an unbounded brush. Android WebGPU and desktop WebGL2 appearance, multi-object manipulation and 24-tree performance remain live acceptance items.

## Previous candidate acceptance — v0.1.203 animated Water surfaces

### Android Chrome / WebGPU
1. Open a scene with an existing Water object or add one through Add → Surface → Water. Confirm the existing editable wave mesh remains the source shape and the Water Settings panel exposes **Animate Waves** plus **Wave Speed** (0.25×–2.00×, default 0.70×).
2. With Animate Waves enabled, watch crests and troughs move smoothly at normal viewport distance. Compare 0.25×, 0.70× and 2.00×; confirm speed changes the motion rate rather than changing the wave height/footprint. Pause animation and confirm the surface settles at its exact saved source-mesh pose; resume and confirm motion continues.
3. Confirm animation is a viewport-only geometry preview: Water remains a normal editable mesh, its Half-Edge positions and scene snapshot geometry do not change as time passes, and no new Undo entry is generated by animation frames. Changing Animate Waves or Wave Speed should create one readable History action per completed control change; test Undo/Redo for both settings.
4. Duplicate Water and confirm the duplicate retains its own Animate Waves and Wave Speed settings. Change one object's speed/toggle and confirm the other object is unaffected. Refresh/reopen the scene and confirm both objects recover their settings. Also load a pre-v0.1.203 scene and confirm legacy Water defaults to animation enabled at 0.70×.
5. Resize Water to 4 and 200 units, and use G/R/S. Confirm the animation remains centered on the mesh, the square footprint is unchanged, the ±0.04-unit height envelope is retained, and the lowest trough keeps at least 0.01 units of Ground clearance. Confirm visibility hide/show stops rendering hidden Water and resumes the proper animated state when shown again.
6. Enter Edit Mode while Water is moving. Confirm the animation pauses at the stable pose so vertices and edges can be selected/edited; leave Edit Mode and confirm animation resumes without altering the accepted edit. Repeat while the Water panel is open and while another object is active.
7. Export GLB, GLTF, OBJ and STL if available. Confirm Water is exported at its exact saved source-mesh pose rather than an arbitrary animation frame, the viewport resumes motion after export, and export does not add an Undo step or mutate the editable Half-Edge source.
8. Add multiple Water surfaces. Confirm the preview never animates more than three surfaces or more than 8,192 position vertices in total, and the viewport update is capped at 20 Hz. Exceeding the budget must leave additional surfaces at their stable saved source shape, not freeze interaction or grow mesh geometry. Watch frame time, battery/thermal behavior and memory on a longer scene.

### Desktop Chrome / Edge — WebGL2
Repeat all settings, motion, pause/resume, per-object independence, Undo/Redo, duplicate/recovery, Edit Mode, visibility, export and work-budget checks. Confirm the same motion envelope and behavior as Android WebGPU; desktop/browser backend acceptance remains independent from automated source tests.

### Scope boundary
v0.1.203 animates only the rendered position buffer for up to three visible Water objects and 8,192 vertices total, updating at no more than 20 Hz. The mesh's Half-Edge topology/positions and serialized geometry remain static; Animate Waves and Wave Speed are per-object, persisted settings. Entering Edit Mode and exporting restore/freeze the preview at each object’s exact saved source-mesh pose, preserving legacy flat and newer baked-wave objects. This is layered moving surface geometry, not a fluid solver, wind/boat interaction, shoreline, buoyancy, physical refraction, physical reflection or final render. Android WebGPU and desktop WebGL2 visual/performance acceptance remains pending.

## Current candidate acceptance — v0.1.201 local HDR environment

1. Open Scene → Studio Lighting. Confirm **Environment Reflections** appears below Studio Light Colors with a strength slider from 0 to 1.5 and default 0.35.
2. Add a material with a bright metallic surface and low Roughness, or use an existing reflective material. Confirm the viewport shows soft studio-panel reflections and a smooth sky/ground environment contribution; the dark viewport background remains unchanged.
3. Set Environment Strength to 0. Confirm the procedural reflection/ambient contribution disappears without disabling the direct Hemisphere/Key/Fill lights. Restore 0.35, then compare 0.7 and 1.2 without changing geometry.
4. Change Key Color to warm orange and Fill Color to cool blue. Confirm their broad reflected panels update; change Sky/Ground tints and confirm the environment gradient changes. Undo/Redo the environment strength and color changes independently.
5. Refresh/reopen the scene and confirm Environment Strength and all four studio colors are restored. Load a scene snapshot created before v0.1.200 and confirm it receives the neutral 0.35 default. Reset Studio Lighting must restore all original colors, intensities, Key position and environment strength in one Undo step.
6. Confirm Point/Spot/Area scene-light colors and Point/Spot shadow toggles remain independent; the studio Key still does not cast a duplicate shadow. Confirm switching Environment Strength to 0 does not alter any scene-light shadow map state.
7. Repeat on Android WebGPU and desktop WebGL2. Watch for initial environment-conversion stutter, reflection correctness, viewport frame time and mobile memory. Confirm changing only intensity does not rebuild the pixel texture and closing/disposal releases it.

Scope: the generated map is a bounded 256×128 LDR equirectangular studio environment with two broad softboxes. It is not an imported HDRI, physical global illumination, ray-traced reflection, a changed viewport background or final render/export. Cross-backend appearance and device performance remain live acceptance items.

## Current candidate acceptance — v0.1.201 local HDR environment

1. Open Scene → Studio Lighting → Environment Reflections. Confirm Import HDR and Clear HDR controls appear beside the existing Environment Strength slider.
2. Import a valid Radiance `.hdr` or `.rgbe` equirectangular environment no larger than 1 MB and 1024 × 512. Confirm the current filename and dimensions appear, PBR metallic/low-roughness surfaces receive image-based reflections, and the viewport background remains the existing dark solid color.
3. Compare Environment Strength 0, 0.35 and 1.0. At 0, environment contribution must disappear while Hemisphere/Key/Fill direct lighting remains. Import a replacement HDR and confirm only the replacement is active.
4. Undo the import and confirm the previous environment returns; Redo restores the new map. Clear HDR, Undo/Redo, then use Reset Studio Lighting and verify the default procedural studio environment returns.
5. Reload and confirm the local HDR map and its filename/dimensions restore without another file picker action. Clear Saved Work must still remove the local scene recovery record as before.
6. Try a non-HDR file, unsupported encoding, missing resolution line, truncated RGBE payload, file over 1 MB and image over 1024 × 512. Each must be rejected without changing the active map or creating an Undo entry.
7. Repeat on Android WebGPU and desktop WebGL2. Inspect horizon/seam/pole orientation, first-use PMREM conversion, replacement disposal, frame time and mobile memory.

Scope: source files are parsed locally in-browser, capped at 1 MB / 1024 × 512 and stored inside the local scene snapshot. This is image-based environment/reflection support, not physical global illumination, a skybox/background change, animated lighting or final render/export.

## Previous candidate acceptance — v0.1.200 procedural studio environment

## Current candidate acceptance — v0.1.199 studio lighting colors

1. Open Scene → Studio Lighting and verify Sky Tint, Ground Tint, Key Color and Fill Color controls are available on desktop and mobile.
2. Set Sky Tint to pale blue, Ground Tint to warm brown, Key Color to orange and Fill Color to cool blue. Confirm ambient direction and key/fill illumination visibly change without moving geometry or adding scene objects.
3. Adjust intensities and Key Light X/Y/Z after changing colors; confirm color selections remain intact.
4. Undo and Redo each color-only adjustment. Confirm a reload/local recovery restores all four colors and intensities.
5. Reset Studio Lighting and confirm neutral white/gray color defaults and the original intensity/direction values return.
6. Add Point/Spot lights and verify their independent color/intensity/shadows remain unchanged; studio Key still does not cast a duplicate shadow.
7. Compare mobile frame rate and desktop viewport behavior under warm/cool tints; confirm color controls are tappable and do not overflow the Scene panel.

## Current candidate acceptance — v0.1.198 natural tree geometry

### Android — Chrome / Samsung Internet

1. Add new Pine, Oak and Cluster trees. Inspect each from front, side and three-quarter views under grazing light. Their foliage silhouettes should be subtly irregular but remain recognizable low-poly forms.
2. Inspect Oak from the front and both sides. Confirm the flared trunk foot meets Ground cleanly and two brown supports fork from the trunk into the left/right side crowns. No branch should look detached or float above the foliage.
3. Inspect Pine and Cluster. Confirm their root flare is subtle, the tiered Pine remains conical, and Cluster keeps its central foliage leader and existing forked trunk supports. Ensure no bark-colored patches appear across lower foliage.
4. Open Scene → Material and change Bark / Foliage / Foliage Accent independently. Oak's forked supports must follow Bark; crown surfaces must follow the foliage slots. Existing image maps, roughness, metalness, texture scale and detail-strength controls must still work.
5. Enter Edit Mode and select geometry near the roots, branches and crowns. Confirm each tree is still one editable mesh. Test Move/Rotate/Scale, a supported topology edit, duplicate, Undo/Redo and Cancel.
6. Reload and confirm newly created tree geometry persists. Load a scene saved before v0.1.198 and confirm its existing trees remain unchanged; newly added trees should use the revised profiles.
7. Add all three tree kinds and inspect mobile frame/memory cost. Each tree must remain within four geometry components, 192 vertices and 96 triangles. No scatter instances or high-resolution textures are added.

### Desktop — Chrome / Edge

Repeat all tree types, Oak branch attachment/material grouping, root-to-ground contact, material-slot edits, Edit Mode, transforms, duplicate, Undo/Redo and reload. Inspect from multiple angles and compare mobile and desktop renderer results.

### Scope boundary

v0.1.198 modifies only newly generated base mesh geometry: bounded root flare, deterministic low-amplitude crown variation and two Oak support branches. Oak supports are separate disconnected topology shells inside the same editable mesh; they are not welded into trunk/canopy topology. This is not branch instancing, a foliage scatter brush, animated foliage, detailed bark texture or a complete botanical model. Existing saved tree meshes are not rebuilt. Automated geometry/material regressions do not replace live visual and device-performance acceptance.

---

## Previous candidate acceptance — v0.1.197 Ground micro-terrain mesh

### Android — Chrome / Samsung Internet

1. Create a new Ground surface at the 3D Cursor. Confirm its broad, low-amplitude terrain variation is visible under grazing light and does not produce sharp spikes, holes, or obvious grid facets. The default 20-unit Ground uses 24 subdivisions per side; the maximum 200-unit footprint is capped at 48.
2. Add a cube, tree, structure and Water near the Ground. Confirm the Ground's highest point remains at the former flat-ground contact plane and the Water's lowest trough retains at least 0.01 units of clearance above it. Ground must receive Point/Spot shadows and must not cast its own shadow.
3. Change Neutral/Grass/Sand/Concrete/Asphalt/Snow presets and tune Material Texture Scale/Detail Strength. Confirm the baked terrain remains while only the procedural material changes.
4. Resize from 4 to 200, move/rotate/scale, hide/show, rename and duplicate Ground. Enter Edit Mode and confirm the terrain vertices are ordinary editable mesh geometry. Check Undo/Redo, save/reload and Clear Saved Work behavior.
5. Open a scene saved before v0.1.197 with an existing flat Ground. Confirm it remains flat and intact. Add a new Ground object to compare; existing Ground is not silently rebuilt.
6. Test large Ground footprints and several environment objects on a mid-range phone. Orbit with shadows on/off and watch frame pacing/memory; the terrain mesh must never exceed 48 segments per side (2,401 vertices before Half-Edge conversion).

### Desktop — Chrome / Edge

Repeat terrain inspection, all material presets, Ground/Water clearance, shadow reception, resize, transform, Edit Mode, duplicate, Undo/Redo, reload recovery and old-scene compatibility. Confirm the surface remains smooth under the current viewport lighting and no console errors occur.

### Scope boundary

v0.1.197 adds deterministic broad-to-fine, upward-only Ground relief capped at 0.02 units. The Ground origin is lowered by the same amount so its highest points remain on the old flat contact plane; Water keeps its minimum 0.01-unit clearance. This is a bounded baked mesh, not terrain sculpting, displacement painting, procedural biomes, scatter, erosion or a heightfield editing tool. Existing saved Ground objects are unchanged and must be recreated to get the new geometry. Live Android/desktop visual and performance acceptance remains pending.



## Previous baseline acceptance — v0.1.196 static Water wave mesh

### Android Chrome / WebGPU
1. Add Ground, then use Add → Surface → Water. Confirm the Water surface has visible, smoothly shaded wave crests and troughs rather than a perfectly flat silhouette. The raised relief must remain above Ground without z-fighting or being clipped beneath it.
2. Repeat with Water added before Ground, at the default size and at the minimum/maximum sizes (4 and 200). Confirm subdivisions stay bounded, the square footprint and wave profile remain stable, and the surface remains a separate editable object.
3. Resize, move, rotate and scale Water. Enter Edit Mode and inspect/modify its vertices; confirm the baked relief is actual mesh geometry and is not regenerated or flattened by object transforms.
4. Duplicate Water, undo/redo creation and resize, save/reload, and export/re-import a GLB. Confirm the geometry, smooth normals, type, material, visibility and size survive the existing scene/object pipeline.
5. Load a scene created before v0.1.196 with an existing flat Water object. Confirm it remains intact and is not silently rebuilt; delete and add a new Water object to compare the updated wave mesh.
6. Inspect close-up and at normal viewport distance with Solid, Material and Rendered shading. Check for visible faceting, z-fighting, shadow artifacts, excessive relief or mobile frame/memory cost.

### Desktop Chrome / Edge
Repeat creation, Ground ordering, size bounds, Edit Mode, transforms, duplicate, Undo/Redo, export/reload and legacy-scene checks. Verify WebGL2 fallback as well as WebGPU where available.

### Scope boundary
v0.1.196 bakes deterministic, centered crest/trough relief (±0.04 units) into new Water mesh geometry and recomputes smooth vertex normals. The object origin is lifted by 0.04 units, keeping the complete surface 0.01–0.09 units above the Ground plane. Subdivision is capped at 48 segments per side (2,401 vertices before the Half-Edge conversion); maximum displacement from the lifted center plane is ±0.04 units. This v0.1.196 step established the deterministic baked mesh shape; v0.1.203 adds a separate viewport-only animated preview to existing and new Water objects without changing the saved/editable Half-Edge geometry. Android/desktop visual and performance acceptance remains pending.

---

## Previous candidate acceptance — v0.1.195 interrupted G/R/S gesture recovery

### Android Chrome / WebGPU
1. Start Move on a selected mesh and begin a blank-viewport drag. While the finger is still down, switch to another app or lock the screen, then return. The partial preview must roll back to the exact starting transform; no Undo entry should be created.
2. Repeat with an axis arrow, plane square, rotation ring and center handle. Interrupt each drag by switching apps/locking the screen. The same original-state rollback must occur for SVG-handle and blank-area entry paths.
3. Trigger browser/pointer cancellation where possible. Confirm only the currently owning pointer can cancel the gesture; a second contact or unrelated pointer ID must not affect it.
4. After each interruption, confirm the numeric pad still works, the transform can be started again, and one-finger orbit plus two-finger pan/zoom work immediately. Verify no stale pointer capture blocks the next gesture.
5. Repeat Move, Rotate and Scale in Object Mode and Edit Mode, with proportional editing on/off and multiple selected objects. Confirm normal pointer release, Enter Apply, Esc Cancel, Undo and Redo remain unchanged.
6. Open the page in another tab and return while a transform drag is active. The interrupted transform must not resume when the document becomes visible again.

### Desktop Chrome / Edge
1. Begin a blank-area G/R/S drag and an SVG-handle drag separately. While holding the mouse button, Alt+Tab to another application or change browser focus. Return and confirm the preview is restored and no transform remains active.
2. Repeat with the tab backgrounded and restored. Confirm focus/visibility recovery does not trigger when no transform pointer is currently owned.
3. Recheck normal axis/ring/plane/center drags, numeric entry, snapping, Apply, Esc, Undo/Redo and free viewport navigation.

### Scope boundary
v0.1.195 routes matching pointercancel / lostpointercapture, window blur and hidden-document transitions through one pointer-owner cleanup and the existing transactional transform.modal_cancel command. Pointer ownership is cleared before capture release, preventing recursive loss events. Normal pointerup, handle taps, numeric input and idle modal states do not invoke interruption recovery. Live-device acceptance remains pending.

---


## Current candidate acceptance — v0.1.177 touch-friendly G/R/S gizmo hit targets

### Android Chrome / WebGPU
1. Select a mesh and start Move. Drag each colored X/Y/Z arrow from its outer half; the hit region should be easier to acquire than the visible line width suggests, while each operation remains constrained to its named axis. Repeat with the three Move/Scale plane squares.
2. Start Rotate and drag each axis ring. Confirm the larger invisible hit region tracks the visible ring without changing its appearance. Drag the center handle and confirm free trackball rotation still works.
3. Repeat center, axis and plane drags in Edit Mode with a selected vertex/edge/face, then with proportional editing enabled. Confirm the same modal transaction and one-step Apply/Undo or full Esc cancel.
4. With a transform active, start a drag on blank viewport space away from the guide. Confirm it still drives free Move/Rotate/Scale by the initiating pointer, does not orbit or pick, and continues when crossing the guide. Add a second finger during a drag; it must not take ownership.
5. Tap a handle without dragging. Confirm it only selects the constraint and the numeric pad remains usable. After Apply or Esc, one-finger orbit and two-finger pan/zoom must work immediately.
6. Confirm the visible arrow, ring, plane-square and center-guide artwork is unchanged; only transparent hit regions grow on touch-capable hardware.

### Desktop Chrome / Edge
Repeat axis, ring, plane, center, blank-area drag, numeric input, snapping, Apply, Esc and Undo/Redo using mouse input. Confirm the non-touch desktop hit-target dimensions remain at their previous values and no blank-area click is claimed by the SVG overlay.

### Scope boundary
v0.1.177 sizes invisible SVG hit targets according to coarse-pointer / touch capability. It does not alter transform math, visible gizmo geometry, pointer ownership, or modal commit/cancel behavior. This usability refinement does not close live-device acceptance; blank-area drag and full desktop parity remain to be verified by the owner.

---

## Previous candidate acceptance — v0.1.176 Smart UV Unwrap

### Android Chrome / WebGPU
1. Add a cube, select it and open Scene → Material → UV Editor. Leave the object in Object Mode, set Smart Unwrap Seam Angle to 45° and press **Smart UV Unwrap**. Confirm the UV preview shows six separate face charts packed into the 0–1 tile and the status reports Smart unwrap plus the chart count.
2. Import a checker image into Base Color. Inspect all six cube sides. Confirm edges remain distinct UV seams and the image is not collapsed into a single planar projection. Check the overlap status after packing.
3. Change the seam angle to 90° and run again; confirm the number of charts decreases or stays stable. Change to 25° and run again; confirm additional edges can become seams and chart count may increase. Each successful unwrap must be one readable Undo/Redo history action.
4. Mark a manual seam on an open mesh in Edit Mode → Edge Select, then run Smart UV Unwrap. Confirm the manual edge is respected even when its normal angle is below the threshold. Clear the manual seam and run again to compare.
5. Test a flat Plane, Cylinder, Sphere and one irregular imported mesh. Confirm the tool accepts base meshes with no prior UV layer. Single-boundary charts should use conformal flattening; closed/multi-loop charts may use the documented cylindrical fallback. Inspect red overlap diagnostics and manually add seams/reduce angle where the fallback shows distortion.
6. Duplicate a smart-unwrapped object and confirm the layout copies independently. Change U/V scale/offset/rotation and individual island transforms; confirm the corner UV coordinates retarget without changing topology. Undo/Redo and reload; mapping type, seam angle stats and custom coordinates must restore.
7. Perform a topology-changing Edit Mode action. Confirm stale corner layouts are discarded rather than applied to changed triangles; the source safely falls back to Planar UVs and can be Smart Unwrapped again.
8. Use a mesh above 6,000 triangles on mobile. Confirm the Smart UV button is disabled or reports the safety limit without starting an expensive operation. Confirm no more than 2,048 charts are accepted.

### Desktop Chrome / Edge
Repeat cube, plane, cylinder, sphere, manual seam, threshold, overlap, duplicate, transform, Undo/Redo and reload checks. Verify the 12,000-triangle desktop cap and WebGL2 fallback. Check the conformal solve remains responsive and the UV panel stays interactive while the rest of the scene remains unchanged.

### Scope boundary
The first Smart UV pass uses dihedral-angle segmentation plus manually marked seams, a bounded least-squares conformal solver for single-boundary charts and a deterministic cylindrical fallback for closed/multi-boundary charts. It is not globally optimal and can still stretch/overlap on difficult topology. Seam pins, distortion heatmaps, geodesic seam suggestions and interactive seam painting remain future work. Live Android/Desktop acceptance is not implied by automated geometry tests.

---

## Previous candidate acceptance — v0.1.175 manual UV seam workflow

### Android Chrome / WebGPU
1. Select a UV-mapped cube or multi-sided mesh, enter Edit Mode and switch to **Edge Select**. Select one or more surface edges in the viewport or Scene List. Confirm **Mark Selected Edges as Seams** becomes enabled only when edge selection is active.
2. Mark the selected edges. Confirm the UV seam count increases, the corresponding UV edge appears cyan/dashed in the UV preview, and the action is one Undo/Redo history item. Change selection and confirm marked seam edges remain recorded.
3. Select previously marked edges and use **Clear Selected Seams**. Confirm only those selected marks are removed, the status count updates, and Undo restores them.
4. Mark a path across a cube (enough edges to open its closed surface), then use **Cut & Pack Marked Seams**. Confirm the seam boundaries split connected UV islands and the new islands are packed into the 0–1 tile. Check overlap diagnostics after packing. Geometry, vertex count, face count and Half-Edge selection data must not change.
5. Undo/Redo the cut-and-pack and mark/unmark operations. Duplicate the mesh and confirm the seam set follows the duplicate independently. Refresh/reload and confirm marked seams and the custom packed layout restore.
6. Perform a topology-changing action such as Separate Selection on a test mesh. Confirm stale seam IDs are discarded rather than reassigned to unrelated edges. A topology change that preserves the exact source signature may retain the seam set.
7. Confirm seam controls are disabled for modifier-evaluated previews, Object Mode edge states, non-Edge selection modes and meshes with no UV layer. Existing Planar/Box/Cylinder/Sphere mapping, image maps and island transforms must remain available.

### Desktop Chrome / Edge
Repeat the complete mark/unmark/cut/pack, cyan preview, Undo/Redo, duplicate, local-recovery and stale-topology checks. Verify the selected edge path is the one stored and no browser pointer/OrbitControls interaction is intercepted by the UV-panel buttons.

### Scope boundary
Manual seams currently control island connectivity and deterministic packing of the active UV projection; they do not calculate an angle-aware geodesic flattening, minimize stretch, or infer an optimal seam path. Seam state is stored as source Half-Edge endpoint pairs plus a topology signature and is discarded when that topology no longer matches. v0.1.176 now builds bounded Smart UV charts from these persistent cut boundaries and automatic dihedral-angle cuts.

### v0.1.172 — cylinder and sphere UV projections

#### Android Chrome / WebGPU
1. Add a Cylinder and select it. Open Scene → Material → UV Editor and choose **Generate Cylinder UVs**. Confirm the preview shows one tall side strip and two separated circular cap islands, with the side angular seam staying narrow at the left/right edge rather than cutting through the strip.
2. Import a checker image into Base Color. Confirm the cylinder side wraps continuously around the wall, the top and bottom use their own cap islands, and no cap bleeds into the side strip. Adjust U/V Scale, Offset and Rotation, then Undo/Redo. Reset Mapping must restore generated UVs; Planar and Box must remain selectable.
3. Add a UV Sphere and choose **Generate Sphere UVs**. Confirm the preview forms one longitude/latitude rectangle with seam duplicates at opposite U edges; the top and bottom poles should not create large triangular spikes across the tile. Apply a checker image and orbit around the sphere to inspect the seam and poles.
4. Apply either mapping to a non-primitive mesh. Confirm malformed/degenerate geometry is rejected without clearing its previous UVs or material. For valid geometry, confirm triangle order, material groups, normals and Edit Mode topology remain intact.
5. Duplicate each mapped object, enter/exit Edit Mode, Separate a face region where supported, Undo/Redo and reload. Confirm mapping type, original local bounds, image assignment and UV transforms remain consistent on source, duplicate, separated piece and recovered scene.
6. Switch mapping types repeatedly (Planar, Box, Cylinder, Sphere, Generated). Confirm the UV preview and status update, the active button disables only its current mapping, Reset Mapping becomes available for all explicit projections, and no command/startup errors appear.

#### Desktop Chrome / Edge
Repeat the cylinder side/cap seam, sphere longitude/pole, checker-image, mapping switching, transform, duplicate, Separate Selection, Undo/Redo and reload checks. Confirm WebGL2 fallback retains the same coordinates and there is no visible material-group or normal regression.

#### Scope boundary
Cylinder mapping is a single side strip with two fixed cap islands; sphere mapping is a longitude/latitude projection around local Z. Neither performs topology-aware Smart UV Unwrap. Irregular meshes can still stretch or overlap. Interactive seam placement, island selection/manipulation, island packing and pins remain future work. Real-device appearance and performance acceptance must be recorded separately from automated geometry tests.

### v0.1.171 — material panel initialization hotfix

1. Open the deployed app in a fresh tab after the v0.1.171 service worker takes control. Confirm startup completes and the starter scene is usable; the status area must not report `hasMaterial` or another initialization exception.
2. Open Scene → Material with no mesh selected. Confirm all material/image controls render disabled with the selection hint, without throwing.
3. Add/select a mesh. Confirm Base Color, Roughness, Metalness, Detail Strength, Image Map selector, Import Image and Clear Image controls update normally. Switch all four image channels; controls must remain available according to the active material's capabilities.
4. Change selection between a mesh, camera/light and empty scene state. Confirm the panel refresh does not throw and existing scene content/history remain intact.
5. Repeat after a page refresh and with the browser offline after the new app shell has been installed.

### v0.1.160 — low-poly tree objects

1. From Add → Surface → Trees, add Pine, Oak and Cluster one at a time. Confirm each creates a distinct low-poly silhouette, is selected as a normal mesh object, and rests on the Ground plane at the 3D Cursor. Check the tree can be framed without hiding its canopy or trunk.
2. Enter Edit Mode on each tree. Confirm the trunk and foliage remain separate editable components in one mesh, with valid selectable vertices/edges/faces. Check each generated form stays within the code-enforced 192-vertex / 96-triangle source-geometry budget.
3. Verify ordinary object workflows: List rename, hide/show, lock/unlock, G/R/S, material edits, duplicate, confirmed delete, Undo/Redo and reload recovery. Duplicates and restored scenes must retain the original tree kind and material.
4. Add several individual trees and move them apart. Confirm there is no auto-scatter, background generation or unexpected geometry growth. Check the trees cast shadows onto Ground/Water and receive lighting/shadows as normal meshes.
5. Confirm older scenes without tree metadata still restore unchanged. Test Android WebGPU and desktop WebGL2 separately; do not claim cross-device acceptance from the automated geometry tests.
6. Recheck the v0.1.159 single-source shadow correction: the studio Directional Key Light must illuminate without adding a second offset silhouette. Compare independent Point/Spot Cast Shadows ON/OFF; keep device parity, artifacts and performance as separate checks.

### v0.1.159 — single-source viewport shadows

1. Use one Point or Spot light with Cast Shadows enabled, a cube/Structure as the occluder, and Ground or Water as the receiver. Confirm there is one projected shadow silhouette from that enabled scene light, not an extra offset duplicate from the studio rig.
2. Change Scene → SCENE LIGHTING Key intensity and X/Y/Z direction. Confirm studio illumination/highlights still change but no second studio-key shadow appears or moves.
3. Turn the Point/Spot Cast Shadows control off. Its projected shadow should disappear while the studio rig and scene light still illuminate surfaces normally.
4. Enable two separate Point/Spot shadow casters intentionally. Their different shadow contributions are expected; the fix only removes the always-on studio Key Light as an extra source.
5. Repeat on the owner-tested browser, Android WebGPU and desktop WebGL2 where available. Check Ground, Water and Structure receivers, reload/recovery and the active Renderer label.

### v0.1.154 — adjustable independent-light shadow quality

1. Select a Point light and confirm the Shadow Quality preset plus Bias, Normal Bias and Softness Radius controls appear beneath Cast Shadows. Repeat with Spot. Confirm Area has neither the Cast Shadows nor advanced shadow controls and retains its unsupported explanation.
2. Choose Low, Standard and High. On PC confirm Point maps resolve to 128/256/512px and Spot to 256/512/1024px. On Mobile confirm High is clearly reported as capped to 256px Point / 512px Spot while the saved selection remains High. No requested preset may exceed these limits.
3. Change Bias, Normal Bias and Radius through their slider limits. Confirm clamping to Bias −0.01…0.01, Normal Bias 0…0.2 and Radius 0…8, values update on release, and each completed setting change is one readable History action. Undo/Redo and refresh/local recovery must restore each value and quality selection exactly.
4. Change quality and artifact controls while Cast Shadows is off, then enable/disable casting. Confirm controls do not alter light color/intensity or studio Ambient/Key/Fill settings. Verify the selected quality/resolution note matches the effective device cap.
5. The Ground receiver is now available through Add → Surface → Ground, and the owner has confirmed a projected Point/Spot shadow there. Continue with cast-on/cast-off, light movement/rotation, contact artifact, acne and softness checks using Ground or Water on both WebGPU and WebGL2.
6. Test Point and Spot at each permitted quality on Android and desktop. Observe frame time and memory, especially Point's six-face map. Confirm the mobile cap prevents High from raising the map budget. Area remains non-shadow-casting regardless of imported settings.

### v0.1.153 — Point/Spot independent-light shadows

1. On Android Chrome and desktop Chrome/Edge with WebGPU, create one Point light and one Spot light, select each, and confirm Scene shows **Cast Shadows** unchecked by default.
2. Place a cube and a floor-like Plane so both can receive a visible shadow. Enable Point Cast Shadows and confirm the light still illuminates the scene while producing shadows around the cube; disable the toggle and confirm illumination remains but its shadow disappears. Repeat with Spot and confirm the shadow follows its local negative-Z cone direction and updates when the light is moved/rotated.
3. Confirm Point uses the bounded 256px six-face map and Spot uses a bounded 512px cone map. Do not enable many Point shadow maps at once on a low-memory phone; note any frame-rate drop, device heating or renderer fallback.
4. Undo/Redo each toggle and refresh the scene. Confirm `castShadow` state persists and restores with the light; older Point/Spot records without the field remain shadows-off. Confirm disabling shadows does not alter light color, intensity, Distance, Decay, Spot Angle or Soft Edge.
5. Select an Area light. Confirm the Cast Shadows checkbox is absent and the note says Area shadow maps are unavailable in this first pass. A legacy/imported record requesting Area shadows must restore as non-shadow-casting.
6. Repeat Point/Spot tests using WebGL2 fallback where available. Confirm startup, light illumination, mesh rendering, studio illumination and ordinary mesh editing remain functional. Test Camera View, Undo branch confirmation, and local recovery after changing the shadow setting.

### v0.1.153 — first-pass shadow limits

Point and Spot shadows are opt-in. Point uses a 256px six-face cube map (six render directions); Spot uses a 512px cone map. Shadow maps can affect GPU time and memory, especially Point lights on mobile. Area/RectAreaLight does not expose a shadow-map toggle. Map resolution, bias, normal-bias and radius are fixed conservative defaults for this increment; adjustable quality controls and final render/export are future work. WebGPU and WebGL2 live-device parity still requires manual acceptance.

### v0.1.152 — viewport light selection and modal transforms

1. On Android Chrome and desktop Chrome/Edge, create Point, Spot and Area lights from Add → Light. Confirm each has a visible guide, the active guide is highlighted, and all lights remain separate from mesh counts and mesh selection. Tap/click each guide and confirm its corresponding light becomes active in Scene and List. Hide a light from List and confirm its guide cannot be picked.
2. Place a light guide behind a visible cube and click/tap the guide through the cube. The mesh should receive the selection instead; move the guide into visible space and confirm it becomes pickable. A guide in empty viewport space should also be selectable.
3. Select Point and Spot lights by guide and List. Use G to move and R to rotate, test X/Y/Z constraints and numeric entry, then apply. Confirm the guide follows the light, the Spot cone/target follows local negative Z, and each completed operation creates one readable History step. Undo/Redo should restore the exact light transform. Repeat with Esc and confirm the preview is fully discarded without a history entry.
4. Select an Area light and use S. Confirm the guide rectangle updates live. Test free/uniform scale, X for Width, Y for Height, and Shift+X / Shift+Y plane constraints. Z should report that Area lights have no depth dimension without changing the preview. Apply, Undo/Redo, then repeat and Esc-cancel. Refresh and confirm the final Width/Height and transform recover.
5. Try S on Point and Spot. Confirm the operation is rejected with a clear explanation and the lights remain unchanged; use the Scene Distance/Angle controls instead. Select a mesh after a light and confirm normal mesh G/R/S and multi-selection behavior still work. Enter Edit Mode and confirm G/R/S continue to target mesh elements.
6. Enter Camera View and try G/R/S. The operation should be rejected without enabling orbit controls or changing the active Camera View. Exit Camera View and confirm ordinary viewport navigation is restored. Verify selecting a light while in Edit Mode returns to Object Mode before transforming it.
7. Save a scene with all three light types and distinct transforms; include a Spot rotation and scaled Area dimensions. Refresh, use History Undo/Redo and confirm light instances, guides, targets and settings restore. Repeat the transform Apply/Cancel checks at phone width using the mobile G/R/S actionbar.

### v0.1.152 — first-pass limits

The guides are directly selectable, but use the existing generic transform guide rather than dedicated light-specific arrow/handle geometry. Move and Rotate work for all three independent light types. Modal Scale is limited to Area lights and changes their rectangular Width/Height; Point and Spot scale is rejected intentionally. Point, Spot and Area still do not cast shadows. There is no final render-settings/output pipeline. Real Android and desktop acceptance remains pending.

### v0.1.151 — independent Point, Spot and Area scene lights

1. On Android Chrome and desktop Chrome/Edge, open the existing Add wheel and choose **Light**. Confirm the light-type submenu offers Point, Spot and Area and its center Back action returns to Add. Create one of each; each should appear after mesh and camera rows in List and remain outside mesh selection counts. Confirm the created light appears at the current viewport camera position/orientation.
2. Select each light row. Confirm Scene enables its name, color, intensity, world-space Location and Rotation controls. Change each and verify the actual viewport illumination/guide updates. Rename from the List pencil; toggle the circular visibility control and confirm both the light and its guide hide/show without affecting cameras or mesh selection. Delete each light from List; cancel one confirmation and verify it remains, then confirm another deletion and Undo/Redo it.
3. For Point, change Distance (0 means unlimited) and Decay and verify the light's reach/falloff. For Spot, change Rotation, Angle and Soft Edge; the cone should point along local negative Z and rotate with the light. For Area, change Width/Height and confirm its rectangular guide and illumination dimensions update; expect no independent-light shadows in this first pass.
4. Save a scene with all three light types, distinct transforms/colors/intensities, one hidden light and at least one renamed light. Refresh and verify each light, active-light row, settings, visibility and type-specific controls recover. Use Undo/Redo and a History jump around Add/Adjust/Hide/Rename/Delete steps; the correct light types and settings must restore. Confirm older scene snapshots with no `lights` field still restore normally.
5. Change the existing Scene → SCENE LIGHTING Ambient/Key/Fill controls after adding independent lights. Confirm those studio controls remain separate and undoable; independent lights add to the rig rather than replacing it. Go offline after a successful install once and verify `SceneLightObject.js` is available from the versioned service-worker shell. Confirm all light instructions remain inside the existing Scene → Help & controls disclosure; no standalone help controls should appear.

### v0.1.151 — first-pass limits (superseded by v0.1.152)

The original v0.1.151 release selected lights through List and edited transforms numerically in Scene. v0.1.152 adds direct guide picking and modal transforms. Spot lights use local negative Z as their forward axis. Point, Spot and Area lights still do not cast shadows; Area uses Three.js RectAreaLight shader support. There is no final render-settings/export pipeline yet.


## v0.1.133 — Mobile History panel scrolling and bottom-bar clearance

1. On a phone-sized viewport, create at least 12 distinct edits so the History list extends beyond the drawer height. Open **More → History**.
2. Scroll to the final entry. Confirm the entire title, timestamp and Undo/Redo state label are visible and the row can be tapped without the bottom quick-action bar covering it.
3. Scroll back to the top and confirm the History heading/summary stay readable while the entry list scrolls independently. The final row should leave a clear blank scroll tail below it.
4. Repeat with the browser's bottom navigation visible and, where available, on a device with a display cutout/safe-area inset. Confirm touch scrolling remains vertical and tapping an entry restores the intended state.
5. Switch between History and List/Scene/Sculpt/Mods/System tabs. Confirm other panel contents still scroll normally and the mobile actionbar remains usable.
6. Repeat on a short landscape viewport. No History row may be trapped underneath the actionbar or become impossible to read/tap.

# Bl3nd Desktop / Mobile Browser Regression

## Current candidate acceptance — v0.1.174 UV island transforms and overlap diagnostics

### Android Chrome / WebGPU
1. Add a cube and choose Generate Box UVs. Tap one of the six islands; confirm the selected island is outlined in amber and the scale/rotation controls become enabled. Confirm other islands remain unchanged.
2. Set Selected Island Scale to 1.5× and rotation to 45°. Apply Island Transform. Confirm only the selected face island scales and rotates around its own center, its new coordinates update the preview, and a single **Edit UV Islands** History action appears.
3. Undo/Redo the transform, then refresh and confirm the accepted island coordinates recover. Drag the same island and apply a second transform; confirm both operations compose without unexpectedly moving the remaining islands.
4. Generate Cylinder UVs and Sphere UVs. Confirm the selected side/cap/surface island can be rotated/scaled independently. Apply a transform to one cap or one sphere region and verify neighboring islands do not change.
5. Intentionally move one island over another. Confirm both affected UV regions receive a red highlight and the status reports overlapping island/triangle pairs. Move the island away or use Pack UV Islands; confirm the warning clears when there is no positive-area intersection.
6. Confirm mere edge contact is not reported as overlap. On a dense mesh, confirm overlap analysis clearly reports when it samples or reaches its comparison budget rather than freezing the Scene panel.
7. Confirm **Reset Island Edits** restores the selected projection, including the pre-transform layout. Change global U/V Scale/Offset/Rotation after island edits; confirm the custom UV corner layout follows the object transform. Duplicate, Separate Selection, Undo/Redo and local recovery must retain valid custom UV data only when the source topology signature matches.
8. Confirm modifier-evaluated geometry disables island editing. Confirm image import/clear, material-slot selection, mapping changes and ordinary modeling commands remain available and do not mutate source Half-Edge topology when only UV islands are transformed.

### Desktop Chrome / Edge
Repeat island selection, scale, rotation, drag, overlap warning/clear, packing, reset, global transform rebasing, Undo/Redo and reload with a mouse. Verify WebGL2 fallback and check that overlap analysis stays responsive on a dense mesh.

### Scope boundary
v0.1.174 adds per-island uniform scale/rotation around each island's bounds center and bounded positive-area triangle-overlap diagnostics. Overlaps are warnings, not automatic corrections; the detector checks at most 6,000 evenly sampled triangles and 120,000 candidate pairs and clearly marks partial results. Manual edge seam marking/unmarking, pinning and Smart UV Unwrap remain future work.


## Current candidate acceptance — v0.1.173 UV island editing and packing

### Android Chrome / WebGPU
1. Add a Cube, select it and open Scene → Material → UV Editor. Generate Box UVs. Confirm the preview shows six face islands and the status reports the island count.
2. Tap one face island in the preview. Confirm only that island highlights. Drag it within the tile and confirm the preview follows the finger; release and confirm the material image on that face moves with it. The action should create one History entry named **Edit UV Islands**.
3. Undo and Redo the island move. Confirm the image and preview return to the exact prior positions. Refresh and confirm the moved coordinates restore from local scene recovery.
4. Select **Pack UV Islands**. Confirm all detected islands are arranged inside the 0–1 tile with visible spacing and without stretching their shapes. Confirm material placement updates, then Undo/Redo and refresh.
5. Select **Reset Island Edits**. Confirm the original Box projection returns while material maps, material-slot settings and global U/V transform values remain intact. Confirm the button disables again.
6. Change global U/V Scale, Offset and Rotation after moving an island. Confirm the custom island layout follows the global transform instead of being overwritten or double-transformed.
7. Duplicate an edited object. Confirm the duplicate retains the custom UV layout independently. Perform a topology-changing Edit Mode operation and confirm stale per-corner overrides are discarded safely rather than attached to unrelated triangles.
8. On a dense mesh above 25,000 triangles, confirm island editing/packing reports its safety limit while the ordinary sampled UV preview remains responsive.

### Desktop Chrome / Edge
Repeat selection, drag, automatic packing, Reset Island Edits, global transform, Undo/Redo, duplicate and local recovery. Confirm pointer/mouse interactions work and material groups remain intact. Verify WebGL2 fallback as well as WebGPU where available.

### Scope boundary
v0.1.173 adds island detection based on shared geometric edges with matching endpoint UVs, selection, drag translation, shelf packing with padding and persistent per-triangle-corner overrides. It does not yet add manual seam marking/unmarking, per-island rotation/scale controls, pinning, overlap diagnostics or a full Smart UV unwrap. Topology-changing edits intentionally invalidate custom corner overrides when the source triangle signature changes.


## Current candidate acceptance — v0.1.172 Cylinder and Sphere UV projections

This is the current manual browser pass. Automated geometry tests do not verify the actual Three.js renderer, pointer/touch path, image appearance, or mobile memory behavior. Run on Android Chrome with the WebGPU renderer where available, then Desktop Chrome/Edge.

1. Add a Cube and open **Scene → Material → UV Editor**. Confirm the preview and mapping controls are enabled for the selected mesh. Import a square checker or labeled test image into the active material slot's Base Color channel.
2. Select **Generate Box UVs**. Confirm the UV preview shows six distinct face regions arranged as a cross-shaped cube net, not one overlapping planar projection. Rotate the cube and inspect each side; each face should use the corresponding region of the imported image without adjacent faces sharing the same seam coordinates.
3. Change U/V Scale, Offset and Rotation. Confirm the image updates, Undo/Redo restores each committed transform, and **Reset UV Transform** restores the original alignment. Confirm **Reset Mapping** returns to generated environment UVs, and **Generate Planar UVs** still works as it did before this release.
4. Duplicate the mapped cube. Confirm both objects retain the Box projection and image placement independently. Enter Edit Mode, separate a selected face region, and confirm the separated mesh and remaining source keep their UV mapping, material slots and textures. Undo/Redo and reload; local recovery must restore both objects and the mapping state.
5. Apply Box UVs to a flat Plane and confirm it remains mapped as one broad face without errors. Try a UV Sphere or irregular curved mesh; fragmented or overlapping regions are an accepted limitation of this first-pass dominant-triangle projection, but the operation must not freeze, corrupt topology or break subsequent editing.
6. On a multi-material object, confirm seam vertex splitting retains the correct material groups. Inspect the viewport and UV preview after image import, Box mapping, duplicate, Separate Selection and reload. Verify the image remains local and no network/API request is required for processing.
7. At phone width, scroll the Scene panel to the UV Editor, tap every mapping and transform control, and confirm the preview remains readable without clipping or bottom-actionbar overlap. Repeat the mapping, Undo/Redo and refresh checks on desktop with a mouse. Record Android WebGPU and Desktop Chrome/Edge acceptance separately.

## Historical browser acceptance

This is a manual acceptance run for the deployed Bl3nd app. It checks the real browser input path and cannot be replaced by a successful GitHub Pages deployment or by the Node topology tests.

## Historical build context

Current candidate is v0.1.172; the current acceptance steps above cover cylinder and sphere projections layered on the v0.1.170 Box projection, v0.1.169 per-slot image maps and v0.1.168 UV inspection/planar tools. The earlier v0.1.154 section below is retained as historical coverage for the adjustable Point/Spot independent-light shadow quality and artifact controls, built on the v0.1.153 bounded shadow-toggle foundation, v0.1.152 viewport guide picking and modal transforms, and the v0.1.151 Add/List/Scene settings and persistence foundation. The existing Ambient/Key/Fill studio rig remains separate and additive. Camera rows have two separate controls: an open/closed eye for entering/exiting Camera View on that specific camera, and a filled/open circle for hiding/showing only that camera frustum guide. The Camera View eye is transient and follows the actual viewport camera; frustum-guide visibility is undoable and persists in snapshots/local recovery. Camera selection locks were removed; old saved lock flags are ignored. v0.1.148 adds confirmed row-level Delete, v0.1.147 adds Camera in the desktop/mobile Add wheel, and v0.1.145 introduced independent scene Camera Objects, camera transform/FOV controls, Camera View with free-viewport restoration, scene snapshot/Undo/Redo persistence, a searchable List row and nested Scene Help guidance. All Camera instructions remain inside Scene → Help & controls. v0.1.144 clarifies the Key Light coordinate controls and aligns the direction heading with the other Scene panel sections. v0.1.143 fixes the v0.1.142 missing-import startup error. v0.1.142 adds undoable scene-level Ambient/Key/Fill lighting controls and Key Light direction with snapshot persistence. v0.1.141 fixes a startup-breaking missing named import for adaptive grid detail selection; v0.1.140 uses adaptive grid density: 2-unit spacing above the XY work plane and 10-unit spacing below it, retaining visibility and the same world extent. v0.1.139 recalculates selected-object bounding outlines only after scene transforms instead of on every rendered frame; v0.1.138 fixes selection-safe Base Color and keeps the grid visible from all camera angles. v0.1.136 adds object-level PBR material controls with snapshot/Undo/Redo persistence. v0.1.137 adds neutral studio lighting, sRGB material color handling and no tone mapping. v0.1.138 restores the grid from all camera angles and replaces selection-driven emissive tinting with separate object outlines. The owner reports v0.1.135 probably worked but was unsure which focused checks to run. The current browser acceptance steps are listed at the top of this file. Earlier operator, renderer, modifier and input checks below are historical acceptance records; unresolved items are called out in the matching release sections and in the root HANDOFF.md. This document also retains historical v0.1.78 update-delivery and Mirror regression instructions.


### v0.1.150 — independent Camera View eye control

1. Add two cameras from the desktop Add button or mobile Add action. Open List and confirm each row has a name/select target, pencil Rename, a closed-eye Camera View control, the separate filled/open-circle frustum-guide control, and Delete. There must be no camera Lock button; mesh object Lock buttons must remain unchanged.
2. Tap the closed eye for Camera A. Confirm Camera A's eye opens and the viewport looks through Camera A. Camera B's eye remains closed. Tap Camera A's open eye again and confirm the previous free viewport/navigation returns and the eye closes.
3. Enter Camera A view, then tap Camera B's closed eye. Confirm the viewport switches directly to Camera B, Camera B's eye opens, and Camera A's eye closes. Exit from Scene and confirm the previous free viewport is restored.
4. While looking through Camera A, hide its frustum guide using the separate circle. Confirm the guide hides but Camera View remains active and its eye remains open. Show the guide again without exiting Camera View. Confirm the circle and eye never affect one another.
5. Confirm cameras can always be selected and Location/Rotation/FOV edited without unlocking. Rename and Delete remain available; deleting the currently viewed camera exits Camera View safely. Undo restores deleted cameras and settings.
6. Refresh. Confirm camera transforms and each guide's visible/hidden state recover, but Camera View does not auto-enter and all camera-view eyes start closed. Verify mobile tap targets remain independently tappable. All camera explanations must remain nested under Scene → Help & controls.


### v0.1.149 — compact camera guide visibility control

1. Add a camera and open List. Confirm its row uses the same compact circular eye control as mesh rows, with a filled/open-circle visible state and no text **View** button.
2. Tap the circle. Confirm only that camera's wireframe frustum guide disappears; the camera stays in List, remains selectable when unlocked, and its Camera View action still works. Tap the hollow circle to restore the guide.
3. Toggle guide visibility while the camera is selection-locked. Confirm the guide can still be hidden/shown, while the lock continues to block selection and transform/lens edits.
4. Undo and Redo each visibility change. Confirm the frustum guide returns to the exact previous visible/hidden state. Refresh and confirm local scene recovery preserves it; jump through History and verify each snapshot matches.
5. Create two cameras and hide only one guide. Confirm the other camera guide remains visible and camera selection/View state are unaffected. Hide both, then reveal each independently.
6. At phone width, confirm the camera row is shorter and matches mesh row control spacing: Select/name, Rename, Lock, circular visibility, Delete. Verify all targets remain independently tappable and the only detailed camera instructions remain inside Scene → Help & controls.

### v0.1.148 — direct camera-row deletion and reliable selection target

1. Add two cameras from the desktop Add button and mobile Add action. In List, tap an unlocked camera name. Confirm the row becomes active and Scene camera settings show that camera's Location, Rotation and FOV values without changing mesh selection.
2. Use that camera row's **Delete** (×) action. Confirm a named confirmation appears. Cancel it and verify the camera remains. Repeat and confirm; only that camera is removed, the mesh scene and selection remain unchanged, and Undo restores the exact camera and its settings.
3. Lock the remaining camera. Confirm the name/select control is disabled, the filled lock is visible, and View/ Rename/ Delete remain available. Delete it directly from its row without first unlocking or selecting it; confirm Undo restores its locked state. This direct row Delete is an explicit targeted action, not viewport selection.
4. Verify the Select/name area takes the available row width and remains easy to tap beside Rename, Lock, circular guide visibility and Delete at phone width. On desktop, verify the same row controls work with a mouse. Camera frustums are visual helpers and are selected through List, not by clicking their wireframe in the viewport.
5. Confirm the Delete confirmation's Cancel action creates no History entry. Confirm successful deletion is one readable **Delete Camera** History step and camera-view deletion exits Camera View cleanly.
6. Open **Scene → Help & controls** and verify camera explanations remain nested under the existing Help button; no standalone help buttons are introduced.

### v0.1.147 — Camera radial Add entry and independent Camera Objects

1. Tap the desktop **Add** button or mobile bottom-bar **Add** action. Confirm **Camera** appears as its own tappable item in the radial wheel alongside the mesh primitives, then tap it. Confirm a camera is created at the current viewport position and orientation, and a separate camera row appears after the mesh rows in **List**. There should be no duplicate Add Camera button in the Scene properties panel. Adding/selecting a camera must not change the active mesh, mesh selection count or mesh transforms.
2. Select the camera row. Confirm it exposes row-level Rename, an outline Lock icon and a separate View action. Use Rename to change the camera name without changing mesh selection. Confirm the Scene tab enables its Location X/Y/Z, Rotation X/Y/Z and Field of View controls. Change each axis independently; Location is in world units, Rotation is in degrees and Field of View is in degrees. The camera frustum should follow the camera transform.
3. Press **Camera View**. Confirm the viewport looks through the selected camera and the view label identifies it. Change the camera transform/FOV from Scene and confirm the camera view updates without moving any mesh.
4. Exit Camera View. Confirm the previous free viewport camera, projection and OrbitControls target/navigation state are restored. Re-enter Camera View and use a different camera row's **View** action; confirm switching between camera views works and Exit returns to the same free viewport.
5. Lock the camera from its List row. Confirm the icon becomes filled, the row cannot be selected, and transform/FOV controls are disabled; its **View** and Rename actions should remain available. Unlock it and select it again. Adjust location/rotation/FOV. Confirm History shows **Add Camera**, **Rename Camera**, **Change Camera Lock** and **Adjust Camera** as readable entries. Undo and Redo each edit, then undo camera creation and redo it; camera rows, names, lock state, frustums and settings must match each restored state.
6. Delete a camera and confirm the delete is undoable. Delete the camera currently being viewed; confirm Camera View exits cleanly before the camera disappears. Mesh objects and their selection/transforms must remain unchanged.
7. Refresh after creating and editing cameras. Confirm local scene recovery restores every camera, its transform/projection settings and active-camera choice. History navigation across camera changes must restore the corresponding scene camera collection.
8. Repeat on Android Chrome. Confirm the mobile Add action opens the same menu with Camera, the camera row's Rename/Lock/visibility targets are easy to tap, the Scene camera controls fit without horizontal overflow, and the properties drawer can scroll to them. Expand **Scene → Help & controls → Camera objects** and confirm all camera instructions are nested there; no separate camera-help block should appear elsewhere.

### v0.1.144 — Key Light direction labels and guidance

1. Open **Scene → SCENE LIGHTING**. Confirm **KEY LIGHT DIRECTION** uses the same typography and spacing style as headings such as **PIVOT POINT**.
2. Confirm the coordinate labels read **X LEFT / RIGHT**, **Y FRONT / BACK**, and **Z DOWN / UP**. The note should explain that the values position the Key Light around world origin (0, 0, 0), which it points toward; they do not move the model.
3. Change X from positive to negative while leaving Y/Z unchanged. Confirm the light comes from the opposite side of the X axis. Repeat for Y and Z. The object must remain stationary.
4. Confirm each change remains one Undo/Redo action, Reset restores the neutral default, and refresh restores the last committed lighting.
5. Repeat at phone width and confirm the axis descriptions remain readable without horizontal overflow or overlap.

### v0.1.142 — scene lighting controls

1. Open **Scene → SCENE LIGHTING**. Move Ambient, Key Light and Fill Light sliders. Confirm the viewport updates and the readouts match the controls.
2. Change Key Light X/Y/Z direction values separately. Confirm surface illumination/highlights shift while mesh transforms and topology remain unchanged; the studio Key Light no longer adds a cast shadow.
3. Use Undo after a lighting change and confirm the previous lighting returns; Redo must restore the changed setup. Confirm each completed adjustment creates one readable History entry.
4. Select Reset Studio Lighting. Confirm the neutral default appearance returns in one Undo step.
5. Refresh the page and confirm the latest lighting values are restored. Jump to older/newer History states and confirm the corresponding lighting values follow the restored scene.
6. Repeat on Android Chrome. Confirm Scene panel controls remain reachable by scrolling, the sliders and direction fields have touch-friendly targets, and the mobile bottom bar does not cover Reset.
7. Load an older recovery snapshot that has no `lightingSettings` field. Confirm the app uses the neutral default lighting rather than failing restore.

### v0.1.141 — adaptive grid startup import hotfix

1. Open the deployed app after Pages succeeds. Confirm the viewport initializes without a `chooseGroundGridDetail is not defined` error and the starter scene appears.
2. Orbit below the XY work plane. Confirm the 10-unit coarse grid remains visible; orbit above and confirm 2-unit detail returns.
3. Confirm Add Object, selection, transforms, Base Color, Undo/Redo and refresh still work.

Open the deployed app only after the latest Pages workflow succeeds:

`https://n0nam3-bot.github.io/Bl3nd/`


### v0.1.140 — adaptive underside grid density

1. On PC, delete all scene objects and orbit until the camera is below the XY work plane looking upward. Confirm the grid remains visible but is visibly coarser (10-unit spacing) and camera orbit is smoother. This isolates grid cost from mesh rendering.
2. Keep the camera below the plane and orbit through several angles, including nearly face-on and oblique views. Confirm the coarse grid remains stable and does not flicker or disappear.
3. Orbit back above the XY plane. Confirm the detailed 2-unit grid returns after crossing the small hysteresis band. Orbit around the plane a few times and confirm the detail does not rapidly flicker.
4. Repeat with one dense selected mesh and multiple objects. Confirm the same underside responsiveness, selection outline tracking, and grid visibility.
5. Repeat the above/below transition on Android Chrome. Scene geometry, Base Color, Undo/Redo and refresh behavior must remain unchanged.

### v0.1.139 — event-driven selection outline updates

1. On PC, select one dense mesh and orbit around it, including underneath the XY grid. Confirm the grid remains visible and camera movement stays responsive.
2. Leave the camera still for several seconds, then orbit again. Selection outlines should remain visible without being recalculated every idle frame.
3. Move, rotate and scale the selected object with G/R/S and with the Scene numeric transform fields. Confirm the orange/cyan outline follows each transform and remains correctly aligned.
4. Multi-select two objects, transform the group, then Undo/Redo. Confirm each outline follows its corresponding object and no material Base Color/emissive value changes.
5. Enter Edit Mode, modify geometry and return to Object Mode. Confirm the outline hides in Edit Mode and returns with updated bounds afterward.
6. Repeat the orbit/move/rotate checks on Android Chrome. The grid must remain visible from above and below; the outline must track transforms and touch controls must remain responsive.

### v0.1.138 — selection-safe Base Color and all-angle grid

1. On desktop Chrome/Edge, orbit above, below and through the XY floor-grid plane. Confirm the grid stays visible from every angle and has the same readable 2-unit spacing. The world extent is shorter than before, but the grid must not disappear when viewed from underneath.
2. Repeat the above/below/above orbit sequence on Android Chrome. Confirm the grid remains visible, navigation stays responsive and touch selection/camera controls still work.
3. Select a cube in Object Mode and set Base Color to vivid red `#ff2020`. Confirm the face remains red rather than being shifted orange by the active-selection indicator. Repeat with green `#20e040` and blue `#2050ff`; neither should be pushed yellow or purple by selection.
4. Add a second object and multi-select it. Confirm the active object has an orange bounding outline and the secondary selected object has a cyan outline, while neither material surface changes color. Deselect and reselect both objects; their Base Colors must remain unchanged.
5. With an object selected, move and rotate it. Confirm its outline follows the object. Enter Edit Mode and confirm the Object Mode bounding outline hides while edit overlays remain visible; return to Object Mode and confirm the outline returns.
6. Undo and Redo the Base Color change, then refresh. Confirm each object's stored six-digit sRGB Base Color returns exactly. If an imported material has authored emissive color, selection must not overwrite it.
7. Adjust Roughness and Metalness. Confirm they still change the material's lighting response without changing its saved Base Color. Compare front-facing faces to reduce differences caused by shadows and surface orientation.
8. Record PC and Android acceptance separately. The Node tests verify that selection never writes emissive channels and the grid has no camera-height visibility rule, but only live browser testing can confirm displayed colors and GPU performance.


## v0.1.132 — Cooperative scene and Undo snapshot creation

### Android — Chrome
1. Open a scene with several meshes. Subdivide a mesh multiple times to create a relatively dense cage, then make a few edits so Undo history contains several large snapshots. Keep the viewport visible while edits commit.
2. During a large edit commit and while the footer autosave runs, verify the page remains responsive: scroll a panel, tap a UI control, and orbit the viewport after the command finishes. Snapshot work should yield between bounded batches rather than freezing the page for one large serialization call.
3. Wait for Undo history to finish saving. Refresh and confirm the latest scene and the History timeline restore as before. Undo several steps, Redo them, and refresh again.
4. Repeat with Live Local Detail and a Sculpt stroke. Confirm brush preview remains responsive, the stroke creates exactly one history entry, and Undo/Redo restores the full sculpt + topology result.
5. Test a scene near the device's Undo snapshot limit. If a snapshot exceeds the configured budget, the existing safe history-limit message/clear behavior must remain; no partial snapshot or broken timeline may appear.
6. Repeat with OPFS unavailable where practical. The smaller bounded in-memory fallback should remain functional for snapshots that fit its budget and reject oversize history safely.

### Desktop — Chrome / Edge (deferred)
1. Repeat with one large subdivided mesh and a multi-object scene. Confirm UI input remains responsive during history capture and local autosave.
2. Use browser performance tools to compare the old monolithic serialization behavior with the new bounded slices; no single snapshot-copy/JSON-encoding task should monopolize the main thread for the full scene traversal.
3. Verify persistent Undo/Redo, History timeline jumps, branching confirmation, Cancel and refresh recovery remain unchanged.

## v0.1.89 — Pointer/touch multi-position modifier reorder

### Android — Chrome / Samsung Internet
1. Open **More → Mods** and add at least four modifiers to a supported low-complexity mesh. Confirm every card has a visible grip (⠿), while the existing **↑**/**↓** buttons remain available.
2. Press and drag the grip on the last card to the first position. Confirm the source card dims, a highlighted insertion edge follows the touch, and the card moves only after release. The order summary and stage labels must update.
3. Drag a middle card across two or more positions, including to the very top and bottom. Confirm the chosen position is exact and the viewport remains independently scrollable when the drag does not start on the grip.
4. Drag a disabled/bypassed modifier. Confirm it remains in the stack at its new position and continues to be labeled bypassed.
5. Start a reorder that triggers a failed or over-budget evaluation, then one that is cancelled while the worker runs. Confirm the old order and previously displayed valid geometry return, and all controls re-enable.
6. Undo and Redo a successful drag reorder. Wait for `LOCAL · SAVED`, refresh and verify the new order recovers. Repeat using the Up/Down fallback buttons.

### Desktop — Chrome / Edge (deferred)
1. Drag a grip with the mouse through several positions, confirming before/after insertion highlighting and exact placement when released.
2. Verify a click without movement does not change order, a pointer cancel/Escape/blur leaves the stack unchanged, and dragging over the source card is a no-op.
3. Repeat with enabled and bypassed modifiers; test full-stack evaluation failure/cancellation and Undo/Redo/reload recovery. Confirm ordinary input editing and card selection do not start a drag unless the grip is used.

## v0.1.88 — Saved-work clearing and compact Help hubs

1. Open the Scene tab. Confirm there is only one visible **Help & controls** entry, and the detailed snapping, Extrude/Inset, Loop Cut, Bevel and Proportional Editing explanations are hidden until Help is opened and a topic is selected.
2. Open the Mods tab. Confirm there is only one visible **Help & modifiers** entry; open it and inspect the Stack, Subdivision, Mirror, Array and Solidify topics. Confirm individual modifier cards no longer add separate help buttons.
3. Create and edit a scene, reload, and confirm local recovery still restores it. Open System → Local Saved Work and press **Clear saved work & start fresh**; cancel the confirmation once and verify the current scene remains unchanged.
4. Press the clear action again and confirm. The scene should be replaced by one fresh cube, the previous objects/modifiers should be gone, and Undo/Redo should not recover the deleted scene. Wait for the fresh scene's local autosave, then reload and confirm only the fresh cube is restored. Downloaded GLB exports must remain unaffected.
5. Repeat the clear flow on Android. Confirm the confirmation dialog and System action are reachable without the panel overflowing the screen.

## Desktop — Chrome or Edge

1. Open the app in a normal browser window. Wait for the startup overlay to disappear. Confirm the 3D canvas is visible, the footer says `Ready` (or an appropriate object status), and no startup error overlay remains.
2. Drag with the left mouse button to orbit. Right-drag to pan. Scroll to zoom. Confirm the camera responds in the direction of the pointer and a stationary click still selects rather than orbiting.
3. Press `Tab` to enter Edit Mode and `2` for Edge Select. Click one edge, then use Shift-click to add a neighboring edge. Confirm the overlay and selection count update.
4. Open `Select ▾` and test all three region tools: (a) Circle click/short drag centered on a visible corner, (b) a narrow Box crossing an edge at a point between the old fixed samples, and (c) a Lasso around an L-shaped two-edge corner. Both visible incident edges should highlight when they intersect the region. Repeat Box in the reverse drag direction. Confirm hidden back-side edges are not selected.
5. Select exactly two adjacent edges at one supported corner and press `Ctrl+B`. Confirm the corner miter preview opens. Drag horizontally and confirm width changes continuously while camera orbit stays paused.
6. Press `+` and `-` to change segment count. Press `]` and `[` to change profile. Confirm the readout and mesh preview update without gaps or lost miter joins.
7. Press `Esc`. Confirm the exact original cube topology and selection return, with no Bevel undo entry. Start Bevel again, adjust width/segments/profile and press `Enter`; confirm one committed operation.
8. Undo and redo with the visible controls or `Ctrl+Z` / `Ctrl+Shift+Z`. Confirm both mesh states restore correctly.
9. Create a three-edge branch around a single vertex using a region gesture. Bevel must reject it and leave source positions/faces unchanged. Also confirm a cycle or unsupported selection rejects safely.
10. Repeat Bevel using numeric width and arrow-key nudges. Confirm invalid/unsupported values do not mutate the source mesh.
11. Switch to Face Select (`3`), select one cube face, and press `Ctrl+B`. Confirm the FACE BEVEL readout appears and the selected patch rises with one continuous perimeter transition. Drag horizontally and type a value to adjust width; press `H` to switch to height, then drag/type again. The world-space width and height readouts must update independently. Segment/profile controls remain available.
12. Cancel and confirm the original positions, faces and selection return with no undo entry. Start again and apply; confirm one Face Bevel undo entry and exact Undo/Redo restoration.
13. Select a connected two-face planar region and confirm the shared internal seam remains welded after Face Bevel. Then select a concave L-shaped region and a U-shaped region with two reflex corners; use a small amount and confirm each produces a continuous, valid transition when the inner boundary remains simple. An acute reflex notch that requires an excessive miter, a hole/multiple-loop region, disconnected selection or non-planar region must reject before source mutation; no rejected case may leave a partial preview.
14. While Face Bevel is active, test 1, 2, 4 and 8 segments and profile values 0, 0.50 and 1. Confirm the row count, readout and geometry update; Undo/Redo must still treat the final result as one operation.
15. Before starting a modal, choose Box, Circle or Lasso selection. After Apply and after Cancel, confirm Bl3nd automatically returns to Click Select and viewport orbit/pan/zoom work immediately without switching Object/Edit Mode or manually changing the selection tool.

Record each step as Pass / Fail / Not tested. If a region-tool result is unexpected, note the tool, drag direction, shape, viewport orientation and whether the missed edge was visible.

## Android — Chrome

1. Open the same deployed URL in Chrome on the phone. Reload after the deployment. Confirm the loading overlay disappears, the viewport fills its intended area, the properties panel and bottom action bar remain usable, and no startup error is shown.
2. Use one finger to orbit. Use two fingers to pan/zoom. Confirm gestures do not become stuck after lifting either finger.
3. Enter Edit Mode and switch to Edge Select. Open `Select ▾` and try each region tool. For Circle, a single tap centered on a visible corner should select nearby incident edges using the 25px brush radius. For Box or Lasso, draw one narrow region across a visible L-shaped pair or simple connected edge path; all visible edge segments intersecting that region should highlight, even when the region crosses between the old fixed sample positions. A selection of exactly two adjacent edges can start the supported corner miter. A longer selection must form one simple path. Three edges radiating from one vertex are a branch: the region tool may select them, but Bevel must reject them without changing the mesh. Vertex-only Bevel is not implemented.
4. Switch to Face Select and tap one visible cube face. Start Extrude from the bottom action bar or Edit Mesh panel. Drag vertically, then enter an exact distance with the numeric pad. Confirm the mesh previews the new position; Cancel must restore the original. Start it again and Apply; Undo/Redo must restore both states. Then add a Plane, subdivide it once, select three faces in an L-shaped connected region, and Extrude. Confirm one continuous side-wall boundary surrounds the concave region, the selected top faces remain joined along their original internal seams, and the preview readout shows the face/boundary counts and signed distance. Cancel and repeat with Apply/Undo/Redo.
5. Start Inset on one face. Drag vertically or enter an amount between 0.005 and 0.9. Confirm the inner face and border preview update. Cancel once, then repeat and Apply. Undo/Redo must restore both states. Also test a connected multi-face region: add a Plane, enter Edit Mode, subdivide it once, then select two adjacent faces with Box/Lasso or Shift-click on desktop. Start Inset and confirm the entire region gets one continuous offset border, the internal seam remains shared, and no cracks appear. Try a disconnected selection or a region with a hole and confirm it is rejected without changing the source. A concave L-shaped planar region should preview when the offset remains simple; a collapsing offset must reject non-destructively.
6. Start Bevel. Drag horizontally to adjust width. Use the on-screen segment and profile `+` / `−` controls. Confirm the numeric pad/readout reflects the settings and the model preview updates.
7. Cancel once with the on-screen Cancel/Escape control. Confirm the original mesh returns. Start Bevel again and apply it with the on-screen Apply/Enter control.
8. Tap Undo, then Redo. Confirm the mesh returns to the expected pre- and post-Bevel states.
9. Switch to Face Select and tap one cube face. Open **Bevel** from the Edit Mesh panel. Confirm Face Bevel starts, its width/height readout is visible, and horizontal drag plus numeric-pad entry update the active preview parameter. The 1–8 segment, profile and Height rows must be visible.
10. Try 1, 2, 4 and 8 segments. Try profile 0, 0.50 and 1. Confirm the model, count readout and profile readout update without cracks or invalid geometry. Use the Edit Height button, adjust height with +/- and numeric entry, then switch back to Edit Width; confirm one dimension changes without changing the other.
11. Cancel and verify the exact original mesh returns without an undo entry. Start again, set multiple segments/profile, and Apply; verify one undo step, then Undo/Redo.
12. Select two adjacent coplanar faces and repeat. Confirm the common inner seam stays welded and the transition walls form one continuous perimeter. Then select a planar 2×2 and 3×3 face grid; both must bevel successfully, retain every internal seam and pass topology validation without isolated vertices. Repeat with a concave L region and confirm the transition remains valid.
13. On a sphere, select a small connected group of faces that span different face planes. If it forms one simple boundary and adjacent normals vary smoothly, Face Bevel should enter **Continuous Surface** mode and preserve the shared raised top seams. If the patch contains a sharp crease, a hole, disconnected faces or excessive curvature, it must use Individual Faces when possible or reject without source mutation. A single individual polygon should remain bevelable through the existing Region path.
14. Before launching Face Bevel, set Box/Circle/Lasso selection. After Apply or Cancel, verify Click Select is restored automatically and orbit/pan work immediately without changing Object/Edit Mode or manually selecting Click Select.
15. Repeat one-finger orbit and two-finger pan/zoom after Extrude, Inset and Face Bevel have ended. Confirm viewport controls are re-enabled.

16. Open the **More** properties drawer from the bottom action bar. While it is open, start Face Bevel from Edit Mesh. Confirm the drawer slides closed as soon as the modal starts and does not cover the viewport adjustment controls/numeric pad. Apply or Cancel; the drawer must stay minimized. Tap **More** to reopen it. Repeat with Extrude, Inset, Loop Cut and a G/R/S transform. A modal that fails to start must not close the drawer.

17. In Face Select, select two adjacent cube faces and start Face Bevel. Confirm the camera recenters on the selected area and rotates to show both selected planes as clearly as possible. Cancel, then select all six cube faces and start Face Bevel again; confirm the camera chooses a corner angle that exposes the greatest combined selected-face area instead of staying on a front-only view. A single view cannot show opposing front/back faces at the same time, so orbit to inspect hidden sides as needed. Confirm camera framing does not change topology, selection IDs or the modal preview. Repeat with two adjacent edges for Edge Bevel and a Loop Cut seed edge; single-face/single-edge operations should not cause an unnecessary camera jump.

18. On a curved/non-planar object, select a group of at least three faces and start Face Bevel. It should enter Individual Faces mode when the selection is not one supported planar region, and the camera must rotate/center on the first active face. Tap Next Face repeatedly: the camera must reorient to each newly active face so it can be edited even when it was on the back/side of the object. Previous Face must do the same in reverse. Change width, height, segments and profile on the current face; the camera should stay on that face while parameters change. Toggle Region/Individual mode where allowed and confirm each mode frames its actual target. The operation's geometry, face IDs, per-face settings, Cancel and one-step Apply/Undo must remain unchanged by camera movement.

## Owner-reported Android acceptance — v0.1.31 through v0.1.40 (2026-11-27)

- The owner reports Pass for connected-region Extrude, concave L-region Extrude, single-face Inset, connected-face Inset, convex Face Bevel, concave Face Bevel, Cancel restoration, Apply and Undo/Redo.
- Before the v0.1.35 input-recovery fix, post-operation viewport gestures were recoverable only after switching to Object Mode or choosing Edit Mode → Click Select. This earlier build behavior was a UX defect; the owner later confirmed the v0.1.35 automatic recovery passes.
- The owner confirms Pass for the v0.1.35 1–8 segment control, profile 0/0.50/1 controls and immediate post-modal Click Select/orbit recovery on Android.
- The owner confirms that the v0.1.36 multi-row/multi-column planar Face Bevel fix works. The owner asked how to adjust multiple selected faces individually; v0.1.37 adds an explicit Individual Faces mode with per-face settings. Android verification of that new mode remains pending. v0.1.38 adds mobile More drawer auto-minimize when a modal starts; Android acceptance is pending.
- The owner confirms v0.1.40 active-face camera focus works on Android: the view follows the active face target when switching faces.
- The owner confirms all six v0.1.41 Continuous Surface acceptance checks passed on Android for the tested small selected sphere patch. The entire sphere was not tested and is not within the supported curvature envelope.
- Device model, Android version and Chrome version were not supplied.

## Recorded mobile run — v0.1.26 (user-reported, 2026-11-26)

- Step 1 startup/layout: **Pass**.
- Step 2 one-finger orbit and two-finger pan/zoom: **Pass**.
- Step 3 region selection: **Partial**. A straight edge could be selected; corner-dot and multi-edge region selection did not work as expected.
- Steps 4–7 Bevel controls, cancel, apply, undo/redo and restored viewport navigation: **Pass**.

## Mobile retest — deployed v0.1.27 (user-reported)

- Region selection correction: **Pass**. The user confirmed corner and multi-edge selection now work on mobile after the v0.1.27 deployment.
- The earlier v0.1.26 startup, navigation, Bevel controls, cancel, apply and undo/redo passes were not changed by this selection-only update and remain the recorded results.
- Three-edge branch rejection was requested as an additional safety check but was not explicitly confirmed in the user's report; keep it **Not tested** until checked.
- Device model, OS and exact browser/version were not supplied. Desktop Chrome/Edge regression remains untested.

## Recorded mobile run — v0.1.27 (user-reported, 2026-11-26)

- Startup/layout: **Pass**.
- One-finger orbit and two-finger pan/zoom: **Pass**.
- Circle corner selection and Box/Lasso multi-edge region selection after v0.1.27: **Pass**.
- Bevel controls, cancel, apply, undo/redo and restored viewport navigation: **Pass**.
- Device/browser details were not supplied. The user cannot run the desktop regression soon; desktop testing is deferred and must not block continued modeling work. The browser-specific PC checklist remains unverified.

## Face-operation regression — v0.1.31 (automated; Android run pending)

- Node tests cover modal Extrude and Inset preview, numeric input, negative Extrude, connected planar-region Extrude, concave and rotated face regions, single-face inset, cancel restoration, one-step commit, safe rejection of invalid/disconnected selections, and drag anchoring on the actual pointer-down.
- The v0.1.30 Inset regressions cover constant-offset miters, connected two-face regions, concave L-shaped regions, rotated-plane world-distance consistency, reversed winding, disconnected regions, holes, collapsing offsets, excessive miters and non-planar faces. The v0.1.31 Extrude regressions cover concave L regions, tilted-plane world normals, reversed winding, shared interior seams, invalid distance/mode, holes and disconnected selections. v0.1.32 adds ten read-only boundary-analysis regressions for convex/concave loops, annular holes, disconnected and nested-independent islands, non-planar regions, inconsistent winding and non-manifold edges. These automated tests do not replace real touch/browser validation.
- On Android Chrome, verify connected-region Inset on a subdivided Plane and concave L-region Extrude. Confirm shared internal seams stay welded, previews update, Cancel restores the original, Apply creates one undoable operation, and Undo/Redo restores both states. This is still pending owner/device acceptance; automated boundary analysis is not evidence of browser interaction correctness. Desktop pointer behavior remains deferred until the user can access a PC; it does not block continued modeling work.

## Face-region Bevel regression — v0.1.33–v0.1.37 (automated; latest browser run pending)

## Selection-aware view regression — v0.1.39–v0.1.40 (automated; active-face Android focus confirmed)

- `tests/SelectionView.test.js` verifies planar face alignment, two-plane compromise orientation, a corner view for all six cube faces, face-area weighting and safe fallback for invalid/empty normals.
- v0.1.39 tests the best-view direction for planar, multi-plane, six-sided and area-weighted face sets. v0.1.40 adds a focused-face regression showing that one active Individual Faces target overrides a balanced whole-selection view.
- The owner confirmed on Android that v0.1.40 active-face focus follows the face when switching targets. v0.1.39 whole-selection framing had previously failed to move for a balanced eight-face selection; v0.1.40 addresses Individual Faces focus specifically. Desktop browser testing remains deferred.


## Transform orientation regression — v0.1.43 (automated; browser acceptance pending)

- `tests/TransformOrientation.test.js` verifies Global axes remain world-aligned, Local axes follow a rotated object's quaternion, the resulting basis stays normalized/orthogonal, and invalid quaternion data falls back safely.
- On a rotated object, start Move with `G`, press `X`, then `,` to switch Global → Local. The constrained direction must change from world X to the object's starting local X direction. Repeat for `R` and `S`; confirm `Shift+X/Y/Z` uses the selected orientation's plane normal. Toggle back to Global and confirm the world-axis behavior returns.
- On mobile, use the **GLOBAL AXES · SWITCH TO LOCAL** button in the numeric pad, then confirm it changes to **LOCAL AXES · SWITCH TO GLOBAL** and the readout names the active orientation. Axis constraints must update without a new modal start.
- Confirm free movement still follows the camera-facing view plane and free rotation still uses the camera-oriented trackball. Local axes must remain anchored to the object's orientation at modal start while pointer previews update; Cancel restores the original transform and Apply creates one undoable operation.
- Object-mode Global axis scaling retains its documented TRS approximation; Local axis scaling follows the object's local scale components. This update does not add snapping, proportional editing or exact multi-object pivot aggregation.

## Mobile transform Apply pointer isolation — v0.1.44 (browser acceptance pending)

- Start Move (`G`) on Android, drag inside the 3D viewport until the preview reaches a clear position, then lift your finger. Tap the numeric-pad Apply/Enter button. The object must remain exactly at the last visible preview position; moving your finger to the keypad must not become another transform drag.
- Repeat while selecting Global X/Y/Z, Local X/Y/Z, and the YZ/XZ/XY plane buttons. Axis/plane previews must still respond to drags inside the viewport, and changing orientation must not disturb the current preview.
- Repeat once in Edit Mode with a selected vertex/edge/face region. Confirm Apply preserves the preview, Cancel restores the source, and one Undo/Redo step restores the pre-/post-transform states.
- Move a finger over the numeric pad without pressing a key while a transform is active. The preview must not change. Then drag again inside the viewport and confirm it updates normally.
- This regression specifically guards against the former window-wide pointer listener treating finger travel over the numeric pad as a new viewport drag. Desktop pointer behavior should remain unchanged.

## Curved-surface Face Bevel regression — v0.1.42 (automated; Android retest pending)

- `tests/CurvedFaceBevel.test.js` covers a triangulated spherical-cap patch, welded raised top seams, triangulated transition strips at 1–8 segments and all profile endpoints, planar-path separation, sharp-crease rejection and modal fallback to Individual Faces, invalid controls, modal preview/commit, mode switching and Cancel restoration. v0.1.42 adds an intentionally intersecting detached triangle that must reject atomically and a distant disconnected triangle that must not block a valid patch.
- The supported prototype is intentionally limited to one connected non-planar patch with one simple projected boundary, stable area-weighted vertex normals, and adjacent face-normal changes no greater than 55 degrees. The complete private candidate must pass topology validation; top triangles must retain their source-facing orientation; transition triangles must face outward without fold/inversion. v0.1.42 additionally uses a spatial hash/AABB broad phase and triangle/triangle tests for intersections involving changed top and transition triangles, while allowing expected shared topological contacts. This remains partial collision screening, not a proof of global self-collision/occlusion freedom; whole-sphere/high-curvature bevels remain unsupported.
- On Android, use step 19 above and repeat the small-patch acceptance once on v0.1.42. The owner already confirmed all six v0.1.41 checks for the tested small sphere patch. A whole-sphere bevel was not tested and is not expected to work in this narrow prototype. Automated tests establish the operator's geometric envelope but do not replace browser interaction, rendering, touch-control or visual quality acceptance. Desktop Chrome/Edge remains deferred.

- v0.1.33 automated tests cover convex single-face and connected multi-face regions, welded internal seams, rotated-plane normals, reversed winding, miter limits, numeric bounds, modal amount updates, Cancel and one-step commit/undo metadata.
- v0.1.34 adds concave L-shaped and two-reflex U-shaped regions, rotated and reversed concave regions, retained internal seams, modal preview/Cancel/Apply and an acute reflex notch that must reject for excessive miter without source mutation. Holes, multiple loops, disconnected islands, non-planar input and invalid amounts remain rejected.
- Face Bevel Region mode accepts one connected, consistently wound planar region with one simple boundary. Supported reflex/concave corners are accepted only when the inward offset remains inside/simple and every miter and transition wall passes candidate validation. v0.1.35 adds 1–8 segments/profile shaping; the owner confirms these and automatic post-modal Click Select/orbit recovery pass on Android.
- v0.1.36 fixes orphaned interior source vertices in multi-row/multi-column planar face grids and decouples width from height. Automated coverage includes 2×2, 3×2 and 3×3 grids, shared seams, 1–8 segments/profile geometry and independent height controls. The owner confirms the planar grid case works on Android.
- v0.1.37 adds Individual Faces mode with per-face width, height, segments and profile. It rebuilds one private candidate by applying the validated single-face path to each selected face; adjacent selected faces become separate raised panels with grooves at shared base edges. Connected non-planar groups auto-select this mode if all individual polygons pass. On Android Chrome, verify `I` / the mobile mode button, previous/next face navigation, deliberately different settings across two faces, automatic selection for a curved sphere patch, topology validity, Cancel and one-step Apply/Undo/Redo. Unsupported individual polygons and invalid candidates must reject atomically. Desktop Chrome/Edge remains deferred until the owner can access a PC.

## Record results

For each device, record:

- Device model and OS version.
- Browser name and exact version.
- Whether cold startup completed and the 3D canvas appeared.
- Whether orbit, pan, zoom and selection behaved as expected.
- Whether Edge Bevel and Face Bevel width, independent height, 1–8 segment count and profile 0–1 controls updated the previews; Face Bevel height can be selected with `H` or the mobile Edit Width/Height toggle.
- Whether Cancel restored the original mesh without an undo entry.
- Whether Face-region Inset and concave multi-face Extrude previewed correctly, Cancel restored the original, Confirm created one undoable operation and Undo/Redo restored both states.
- Whether Face Bevel Region mode previewed/applied for supported convex and concave planar regions and multi-row/multi-column grids; internal seams stayed welded, width and height changed independently, segment/profile changes updated geometry, Cancel restored the source, one undo operation was recorded, and Undo/Redo restored both states.
- Whether Individual Faces mode allowed targeting each selected face and assigning different width, height, segment and profile values; whether curved groups auto-entered Continuous Surface or safely fell back to Individual Faces; and whether welded continuous patches / separate panels passed topology validation and restored correctly through Cancel/Apply/Undo/Redo.
- Whether Click Select was restored after each modal operation and viewport orbit/pan worked immediately without switching Object/Edit Mode.
- Any visible error text and the first app-owned console error, if available.
- Whether mobile G/R/S preview remains fixed when the finger leaves the viewport to tap Apply/Cancel/numeric controls, for Global/Local axis and plane constraints.

Mark each step as **Pass**, **Fail**, or **Not tested**. Do not interpret extension-injected console messages as Bl3nd errors without confirming their source. Do not change topology validation to make a failing geometry case appear to pass; unsupported or invalid candidates must leave the source mesh unchanged.

## Scope and limitations

This procedure validates browser interaction for the starter cube. The automated mixed-fan matrix in `tests/MixedFanBevel.test.js` separately covers terminal/internal valences four through six, rotated geometry and the guarded skewed cases. `tests/ScreenRegion.test.js` validates pure 2D segment/region intersection math; it does not replace the real browser raycast/touch check. Real-device results must be recorded before the handoff can describe desktop/mobile browser regression as complete.

19. On a UV Sphere, select a small connected patch of approximately 4–12 adjacent faces away from a pole/seam. Start Face Bevel. Confirm it enters **Continuous Surface** (not Individual Faces), moves the whole raised patch as one welded surface, and creates one continuous triangulated transition band without separate grooves along internal selected seams. Adjust width, height, 1–8 segments and profile; the preview must remain topologically valid and must not develop inverted/folded transition triangles. Cancel and confirm exact source restoration; repeat Apply and verify one Undo/Redo step. Increase the selected patch until adjacent-normal or offset safety checks reject; the source must remain unchanged or switch to the Individual Faces fallback. Try a selection crossing a sharp crease and confirm it does not force a continuous bevel. A whole-sphere bevel is outside the current support envelope and should not be used as an acceptance criterion.
20. After the v0.1.42 deployment, repeat the same small sphere-patch test once. Confirm the new collision screen does not reject the known-safe patch or change the welded transition, parameter controls, Cancel or Apply/Undo/Redo behavior. The automated detached-triangle collision tests cover the rejection path; no manual collision fixture is required for this mobile retest.


## Live Move readout regression — v0.1.46 (browser acceptance pending)

- On Android, place an object at a non-zero location (use the Transform Location fields), start Move with `G` or the mobile Move action, then press `Z`. Drag up and down inside the viewport. The large value must continuously show the resulting world Z coordinate (not `0` or only the movement distance), and the title must say `WORLD Z POSITION`. The viewport modal readout must also show the live `TO X/Y/Z` destination.
- Confirm the compact two-row readout shows all three world-space displacement components (`Δ X/Y/Z`) and the resulting destination (`TO X/Y/Z`). The prominent value shows the destination coordinate aligned with a constrained axis (for example, the final world Z coordinate while moving on Global Z); the viewport readout shows that destination as well. In Edit Mode, the destination row is labeled `PIVOT` and tracks the selected region's transform pivot.
- Repeat Global X/Y/Z, Local X/Y/Z and YZ/XZ/XY. Global-axis moves must show the final coordinate on that world axis. Local-axis moves must show the dominant world coordinate plus the complete XYZ destination; plane/free movement must show displacement magnitude plus all destination coordinates. Near-zero components display as `+0.000`, never negative zero.
- Type a numeric value after dragging. The numeric entry remains visible as the entered amount while the detailed displacement and target coordinates update to the active numeric preview. Clear/backspace/cancel must continue to work.
- Tap Apply and verify the final object/pivot position matches the displayed `TO`/`PIVOT` coordinates. Cancel restores the exact starting state; Apply creates one undo step and Undo/Redo restores both states.
- Confirm the detail block is hidden for Rotate, Scale, Bevel, Extrude, Inset and Loop Cut, and existing numeric controls for those operations remain unchanged. Desktop G/R/S behavior remains unchanged.


## Axis-constrained Move snapping regression — v0.1.48 UI and interaction acceptance (pending)

- Confirm Move snapping is disabled on a fresh browser profile. With it off, Global/Local X/Y/Z pointer drags must behave exactly as before. Free view-plane movement and Shift+axis plane movement must remain unsnapped even when the preference is enabled.
- Confirm the mobile More/Scene drawer does not contain a separate snapping section. Start Move, press `Z`, and use **STEP SIZE** in the numeric pad to set Global `1.0` and Local `0.25`; closing STEP SIZE must leave the Move pad usable. The settings must persist after reload.
- With Move constrained to `Z`, confirm the pad shows **SNAP OFF** initially. Drag slowly and verify the object follows smoothly. Tap **SNAP OFF**; it must change to **SNAP ON · 1**, and the viewport readout must show `SNAP 1`. Continue dragging: the destination should change only in 1-unit increments, while the displayed position/readout remains steady between thresholds.
- Switch Global/Local during the same modal operation. The button must show the active step (Global `1`, Local `0.25`), and pointer movement must advance in the selected orientation's increments without resetting the original transform or pointer origin. Change step size while the operation is active and verify the preview immediately recomputes from the same pointer position.
- While snapping is enabled, type a precise value such as `0.137`. The viewport readout must say `EXACT INPUT (SNAP BYPASSED)` and the exact typed amount must be previewed; snapping must not round explicit numeric input. Backspace and replacing the value must remain exact. Clear the numeric field before resuming snapped pointer movement.
- Test positive and negative drags, values near half-step boundaries, non-unit starting locations, rotated Local orientation, Object Mode and Edit Mode selection pivots. Preview positions must remain stable and the `TO` / `PIVOT` coordinates must match the snapped destination.
- Cancel after several snapped changes and confirm the exact original object/mesh state is restored with no undo entry. Repeat and Apply; confirm one undo entry, then Undo/Redo both restore the corresponding states. Confirm snapping preferences persist after reload, remain disabled by default for a fresh profile, and do not affect Rotate, Scale, Bevel, Extrude, Inset or Loop Cut.


## Axis-constrained Rotate and Scale snapping regression — v0.1.49 (browser acceptance pending)

- Confirm the existing snap preference remains disabled on a fresh browser profile and that saved v0.1.48 Move increments are preserved after upgrading. Move continues to use its existing Global/Local world-unit steps.
- Start Rotate (`R`), press `X`, and enable snapping from the transform pad. Drag slowly in both directions. The preview must advance in Global rotation increments (default 15 degrees), and the pad must show the active step with a degree symbol. Switch to Local orientation and confirm the Local rotation increment is used without resetting the pointer origin or original transform.
- Expand STEP SIZE while Rotate is active. Set different Global and Local rotation increments (for example 30° and 5°). Confirm the mobile labels say GLOBAL ROTATION / LOCAL ROTATION, changing a step immediately rebuilds the preview, and the viewport readout displays the correct active step.
- Start Scale (`S`), press `X`, enable snapping and drag both larger and smaller than the starting factor. With the default 0.1 factor step, previews must land on values around 1.0 (for example 0.9, 1.0, 1.1, 1.2), never cross through zero, and use independent Global/Local increments. Edit Mode selection transforms must follow the same constraint behavior.
- Expand STEP SIZE while Scale is active. Set different Global and Local scale steps (for example 0.25 and 0.05); verify the displayed step and preview use the active orientation's value.
- Type precise numeric Rotate and Scale values while snapping is enabled. The entered angle/factor must remain exact and the viewport readout must state EXACT INPUT (SNAP BYPASSED). After clearing the numeric field, pointer-driven snapping must resume.
- Confirm free Rotate trackball and unconstrained Scale remain unsnapped. Shift+axis plane Scale remains unchanged; this increment targets explicit X/Y/Z axis constraints only.
- Toggle snapping on/off during an active Rotate and Scale preview. Turning it off must immediately restore continuous pointer movement; turning it back on must quantize from the same immutable modal start. Apply creates one undo record; Cancel restores the original transform; Undo/Redo restore both states.
- Confirm the More drawer remains free of snap settings on mobile. The active pad contains the compact toggle and operation-specific STEP SIZE panel. Desktop Scene properties expose Move (world units), Rotate (degrees), and Scale (factor delta) Global/Local increments.


## Passive transform guide — v0.1.50 (browser acceptance pending)

- Start Move (`G`) with no constraint. Confirm the viewport shows a centered pivot marker, three labeled world axes, and a translucent camera-facing movement plane. Drag in the viewport: the guide's pivot marker must follow the moved object/selection while the plane and axis directions remain stable.
- Press `X`, `Y` or `Z`. Confirm the selected axis becomes visually emphasized and the others remain visible but dimmed. Toggle Global/Local with `,`; the guide axes must rotate with the captured object orientation when Local is active, then return to world alignment in Global.
- Press `Shift+X/Y/Z` during Move. Confirm the highlighted movement plane is perpendicular to that selected Global/Local axis and updates when orientation changes. The guide must remain pointer-transparent: viewport drag, numeric pad input, Apply and Cancel behave exactly as before.
- Start Rotate (`R`) unconstrained. Confirm a camera-facing ring surrounds the pivot. Constrain to `X/Y/Z` and confirm the ring plane is perpendicular to the active axis and the corresponding axis is emphasized. Free trackball rotation, snapped axis rotation and exact numeric rotation must remain unchanged.
- Start Scale (`S`). Confirm the three scale directions and endpoint handles are visible; Shift+axis plane scale displays the active plane. Scale previews, snapping and numeric entry must be unchanged.
- Apply each transform and confirm the guide disappears immediately. Cancel each transform and confirm it disappears while the source transform/mesh is restored. Starting Bevel, Extrude, Inset or Loop Cut must never leave a stale transform guide visible.
- Orbit/pan/zoom before starting G/R/S from several camera angles. The guide must align with the actual projected world axes/pivot and remain clipped within the viewport. Normal camera navigation remains disabled during the modal transform; the SVG guide must not block viewport drags, touch gestures or modal controls. Confirm the marker stays at the cursor when the active pivot mode is 3D Cursor.
- Desktop Chrome/Edge follows the same visual checks when the owner next has PC access; desktop acceptance remains deferred until then.


## Transform pivot Bounding Box Center regression — v0.1.51 (browser acceptance pending)

- In Edit Mode, select an asymmetrical set of vertices (for example, two close together and one much farther away). Choose **Median Point**, start Rotate or Scale, and note the guide pivot. Cancel, choose **Bounding Box Center**, and repeat. The pivot must now sit at the center of the selected vertices' local-space minimum/maximum extents, not at their arithmetic average.
- Repeat with a flat selection and a single selected vertex. The bounding-box pivot must remain finite and sit at the middle of the selected extents; a single vertex must use that vertex position.
- In Object Mode, choose Bounding Box Center and transform a mesh whose local geometry is offset from its object origin (or an imported mesh with an off-center origin). The guide pivot must sit at the center of the mesh's world-space bounds, and Rotate/Scale must operate around that point. The object origin must remain distinct.
- Switch between Median Point, Bounding Box Center and 3D Cursor. The dropdown must reflect the active mode after a refresh/undo restore. 3D Cursor remains fixed while the object/selection moves; the Median and Bounding Box pivots remain anchored to the transform's starting geometry during Rotate/Scale previews.
- Confirm the guide remains pointer-transparent, snapping still uses the same increments, numeric input stays exact, and Apply/Cancel/Undo/Redo remain transactional. Individual Origins is a documented limited mode and is not part of this acceptance. Desktop Chrome/Edge remains deferred.


## Edit Mode Individual Origins by connected selected region — v0.1.52 (browser acceptance pending)

- On a subdivided cube/grid, select two adjacent faces sharing an edge, choose **Individual Origins**, then Rotate or Scale. Both faces must move together around one shared region pivot; the shared edge/vertices remain welded with no seam or duplicate points.
- Select a second face island separated by unselected faces/edges. Rotate or Scale: each disconnected selected island must turn/scale around its own median pivot. The passive guide must show a marker at each region origin and the badge must report the connected-region count.
- Select two edge paths that meet at an endpoint. They must share one pivot; a separate edge path must have its own pivot. Repeat with vertex selection and confirm only selected vertices connected by actual mesh edges are grouped.
- Select faces that meet at a shared vertex. They must be treated as one region so the shared vertex is transformed only once and topology remains welded. Undo/Redo must restore both islands exactly.
- Confirm Move applies the same world delta to every region, Global/Local axis constraints and snapping remain consistent across all regions, numeric entry stays exact, and Cancel/Apply remain one transactional operation. Repeat Free Move/Rotate/Scale and X/Y/Z constraints on Android. Desktop Chrome/Edge remains deferred.

## Touch additive selection — v0.1.53 (browser acceptance pending)

- On Android, enter Edit Mode and choose Face Select. Open `Select ▾`; confirm the menu contains `Add to Selection · OFF`. Tap it. Confirm the menu closes and the toolbar button changes to `Select+ ▾` (or displays a visible `+` beside the active selection tool).
- Tap one visible cube face, orbit the camera to expose a different face, then tap that face. Both faces must remain highlighted. Repeat with a third face. The mode must work even though no Shift key is available.
- Open `Select+ ▾` and tap `Add to Selection · ON` to turn it off. Confirm the toolbar loses the `+`. Tap another face and confirm normal click selection replaces the previous selection.
- Turn Add to Selection back on and tap an already selected face. It must toggle off without clearing the other selected faces. Tap an unselected face and confirm it is added.
- Switch to Box, Circle and Lasso from `Select ▾`. With Add to Selection on, each region gesture must extend the existing selection; with it off, the gesture must replace the selection. Confirm the toggle state remains visible while a region tool is active.
- Confirm ordinary one-finger orbit still works with Add to Selection on, a stationary tap selects, and long-press still places the 3D Cursor. Confirm the toggle automatically resets when leaving Edit Mode.
- Repeat desktop Shift-click and Shift-drag selection with the touch toggle unavailable or off; keyboard behavior must be unchanged.
- Desktop Chrome/Edge G/R/S and selection acceptance remains deferred until the owner has PC access.


## Multi-Region face operations — v0.1.54 (browser acceptance pending)

- On Android, enter Edit Mode and Face Select. Turn **Add to Selection** on from `Select ▾`; select one planar face, orbit to expose a separate face that shares no vertices with the first, and tap it. Confirm both remain selected. Repeat on a subdivided plane by selecting two separated planar islands.
- Start Extrude. Confirm the preview status reports the number of selected regions. Drag/type a positive value: every island must move along its own face-region normal by the same signed distance, with separate perimeter walls and no shared/duplicated vertices between islands. Cancel and verify exact topology/selection restoration; repeat Apply and check one undo step plus Undo/Redo.
- Start Inset on the same islands. Confirm every island gets its own inward boundary ring and remains selected on its new inner face. The same normalized amount should be used, while actual world offsets may differ when island edge lengths differ. Cancel/Apply/Undo/Redo must behave as one transaction.
- Start Face Bevel. Confirm `MULTI-REGION` appears in the preview/readout and both islands bevel with the same width, height, segment count and profile while seams inside each connected island remain welded. Change segments/profile/height, then use `I` or the mobile mode button to switch to Individual Faces and back to Multi-Region while settings match. Cancel once and confirm the original mesh is restored; repeat and Apply, then Undo/Redo.
- On a cube, additive-select opposite faces and repeat Extrude, Inset and Face Bevel. Each should process the two disjoint planar islands separately. Do not expect several adjacent, non-coplanar cube sides to be treated as separate planar islands: they form one connected non-planar group and Extrude/Inset must reject it safely. Face Bevel may use Individual Faces when every polygon independently validates.
- Select two faces that touch only at one shared vertex, or select islands containing a hole/multiple boundary loops. Extrude, Inset and Multi-Region Face Bevel must reject the complete operation without a partial preview or source mutation.
- Turn Add to Selection off and confirm ordinary click selection again replaces the old selection. Verify a single connected planar region and existing multi-row/multi-column Face Bevel still work as before. After Apply/Cancel, one-finger orbit and two-finger pan/zoom must recover immediately. Desktop Chrome/Edge remains deferred.


## Warped neighboring faces after Edit Mode rotation — v0.1.55

- On a cube, select one face and choose **Individual Origins**. Rotate it around its normal by approximately 45°, then 90°. The selected face and every adjacent side face must remain visible; no whole side quad may disappear as a false opening. The adjacent faces are expected to warp because they share the rotated vertices.
- Repeat with two opposite faces selected using mobile Add to Selection. Rotate with Individual Origins and inspect all four connecting side faces. Confirm the selected faces remain welded to their side walls and the passive guide still shows one origin per disconnected selected face.
- Confirm a normal 3D boundary crossing is not incorrectly accepted by the warped-quad fallback: use the automated bow-tie fixture, which must still return no triangles.
- Orbit around the object and inspect both sides of folded walls. The modeling material is now two-sided, so a folded face should remain visible from either side; this does not repair the shape or prevent extreme self-intersections. Cancel and verify original topology/positions, then Apply and verify one Undo/Redo step.
- Desktop Chrome/Edge remains deferred until PC access is available.


## Face Bevel transition topology after rotation — v0.1.56 (browser acceptance pending)

- On a cube, select one face, run Face Bevel in Region mode, and apply it. Select the raised cap and rotate it around its normal by 45°, then 90°. Confirm the bevel perimeter remains connected, no warning badge or Safe Repair issue count appears, and another edit operation can be started normally.
- On a subdivided plane, select a connected 2×1 or 2×2 face region and bevel it in Region mode. Rotate the complete raised region by 45° and confirm the shared inner seams stay welded and the transition strips remain clean.
- Repeat with a multi-face selection using Individual Faces mode. Bevel the selected panels, rotate the selected caps, then change selection mode and start another operation. The app must not become blocked by non-planar/self-intersecting transition-wall warnings.
- Enable touch Add to Selection and select two opposite cube faces. Confirm Face Bevel chooses Multi-Region, apply it, rotate the two raised caps, and start another mesh operation. Both islands must remain valid and editable.
- Repeat with three or more bevel segments and a non-default profile. Confirm the transition bands remain visually continuous and the topology validator reports zero non-planar, self-intersecting or triangulation-failure faces.
- Confirm Cancel restores the pre-bevel mesh. Confirm Apply followed by Undo/Redo restores the beveled/rotated result transactionally. Desktop Chrome/Edge remains deferred until PC access is available.


## v0.1.57 — Proportional Editing

1. In Edit Mode, select one vertex on a cube, press `O`, and confirm the Select menu shows Proportional Editing ON. Start `G`, move the vertex, and confirm nearby connected unselected vertices move by smaller amounts while selected vertices move fully. The readout shows the active radius and influenced-vertex count.
2. Change the radius with the desktop mouse wheel during a transform, or with the mobile Proportional radius slider in the numeric pad. Confirm the preview changes immediately without accumulating drift. A smaller radius should influence fewer vertices; a larger radius should influence more.
3. Test `R` and `S` with proportional editing enabled. Confirm nearby vertices follow a smooth partial rotation/scale rather than snapping to the full transform. Confirm the same operation without proportional editing behaves as before.
4. Select a face or edge and repeat; the full selected region must remain weight 1 while surrounding connected vertices receive falloff. Repeat in Vertex, Edge and Face Select.
5. Select two disconnected islands on one mesh with Add to Selection. Confirm each island influences only vertices reachable along its own mesh-edge paths; nearby vertices on a disconnected shell must not move. Repeat with Pivot Point set to Individual Origins and confirm the islands retain independent pivots.
6. Toggle proportional editing off with `O` or `Select ▾`; confirm the transform returns to selected-only behavior. Confirm the preference remains after refreshing the page.
7. Cancel with `Esc` and verify every source vertex is restored. Apply with `Enter`, Undo once and Redo once; verify the complete proportional deformation is one transaction.
8. Confirm Object Mode `G/R/S` is unchanged, and radius changes never alter topology, vertex count, face count or edge connectivity.


## Mobile proportional-edit controls — v0.1.58 visibility fix

- Enter Edit Mode on a phone. Confirm a dedicated **Prop OFF** button appears in the bottom actionbar without opening More, Scene Properties or Select. In Object Mode, the button must be hidden.
- Tap **Prop OFF**. Confirm it changes to **Prop ON**, receives the active styling, and a **PROPORTIONAL EDITING · ON** panel appears immediately above the bottom actionbar with the current radius value and slider.
- Drag the radius slider before starting a transform. The value must update continuously and persist after leaving/re-entering Edit Mode or reloading the page. Tap Prop ON to disable; the panel must close and the actionbar button return to Prop OFF.
- With Prop ON, select one or more vertices and use the mobile Move, Rotate and Scale actions. Confirm the modal numeric pad still includes its proportional toggle and radius slider, and adjusting the radius rebuilds the preview without drift. Cancel restores the exact source; Apply is one undo step.
- Confirm the existing `Select ▾` toggle and `O` keyboard shortcut remain synchronized with the bottom actionbar button. Desktop keyboard/mouse controls remain unchanged. Desktop Chrome/Edge acceptance remains deferred until PC access is available.

## v0.1.59 — Proportional falloff selector

- In Edit Mode on desktop, enable Proportional Editing in Scene Properties. Confirm the Falloff shape selector offers Smooth, Linear, Sharp, Root and Sphere, with Smooth selected by default.
- Change the shape to Linear, then to Sharp, Root and Sphere. Confirm each selection updates the same preference without changing the radius or enabled state. Start Move, Rotate and Scale and confirm the viewport readout identifies the active falloff curve.
- On a phone, enter Edit Mode and enable Prop from the bottom actionbar. Confirm the same five choices appear in the panel above the actionbar. Change the falloff and confirm the desktop/Scene control reflects the same value after reopening More.
- Start a mobile G/R/S transform. Confirm the transform pad exposes the same falloff selector while the always-available panel is hidden. Change the curve during the preview and verify the geometry rebuilds from the immutable source rather than accumulating drift.
- With the same selection, radius and transform amount, compare the five curves: Smooth is the default, Linear fades evenly, Sharp falls off more quickly, Root retains broader influence, and Sphere has its rounded curve. Disconnected mesh islands must remain unaffected for every curve.
- Cancel and confirm exact source restoration. Apply, Undo and Redo; confirm one transform transaction. Reload the page and confirm the chosen falloff remains selected in every control. Repeat with Proportional Editing OFF to confirm the saved falloff does not activate the feature by itself.
- Desktop Chrome/Edge acceptance remains deferred until PC access is available; live Android acceptance is pending.

## v0.1.60 — Mesh operations after proportional editing

- Create a 3×3 face grid. In Face Select, select the center face, enable Proportional Editing, and move the face along its normal with a radius that reaches the diagonal neighboring faces. Confirm the selected center face remains planar while some surrounding quads become gently warped.
- Apply the transform. Without undoing or rebuilding the mesh, run Extrude on the selected center face, then Undo. Run Inset, then Undo. Run Face Bevel, then Undo. Each operation must enter its normal modal preview and complete/cancel transactionally.
- Confirm the surrounding warped quads remain visible and safely triangulated through every operation. `Validate Mesh` may still report those non-planar faces because the public diagnostic remains strict; that warning alone must not globally block unrelated planar operations.
- Select a warped neighboring face itself and try an operation that requires a planar face region. Confirm the operation rejects it non-destructively with the existing geometry-specific explanation. A quad with a true 3D boundary crossing, a degenerate triangle, a non-manifold edge or inconsistent winding must never be waived by the operation-safe validator.
- Repeat with each proportional falloff curve and with Proportional Editing turned off. Confirm ordinary flat-mesh operations and existing rejection boundaries are unchanged. Android acceptance is pending; desktop Chrome/Edge remains deferred.



## v0.1.61 — Surface-aware proportional editing guards

- On a subdivided cube, enter Face Select and select one small face on a flat side, away from the cube's outer boundary. Enable Prop and choose a radius large enough to reach across that side. Start Move and deform the face slightly. Confirm nearby coplanar faces on the same side receive a smooth falloff, while unselected vertices on the perpendicular side do not receive influence around the 90° cube crease. The shared crease vertices may still move because they belong to the selected face; the guard prevents influence from spreading through those vertices into the opposite surface fan. Cancel and confirm the mesh restores exactly.
- Repeat with a small selected face farther from the crease and a larger radius. Confirm the influence follows the surface's connected edge paths and remains on the same smooth side. Try Rotate and Scale as well as Move, then Apply and Undo.
- Change to Vertex Select, select a vertex on the crease and start Move with Prop enabled. Explicitly selected shared vertices seed their incident surface fans, so both sides may receive influence from that selected vertex. Confirm this differs from the face-selection side-context behavior and that the selected vertex itself still moves once.
- Automated topology regressions cover sub-55° smooth joins, sharp creases at/above 55°, edges with more than two incident faces, two face fans that meet only at one vertex, and inconsistent winding. Invalid or ambiguous neighborhoods must be isolated rather than silently bridged.
- Recheck all five falloff curves, radius changes during a modal preview, Individual Origins, disconnected islands, Cancel/Apply and Undo/Redo. Desktop Chrome/Edge acceptance remains deferred until PC access is available.

## v0.1.62 — Explicit safe topology-repair policies

- On an imported or test mesh with three faces sharing one edge, run **Validate Mesh** and confirm the non-manifold edge is reported. Run **Repair Safe Issues**. The notification must say that the non-manifold edge was preserved, and the detailed command result in the console must include the source edge key, all incident source face IDs and each directed edge use. Run Validate Mesh again; the non-manifold edge must remain rather than having a face silently deleted or an arbitrary sheet chosen.
- On a non-orientable strip (for example, a Möbius strip with a same-direction seam), run Repair Safe Issues. It must report the contradictory winding-conflict component and its source face IDs, leave that component's face winding unchanged, and retain the inconsistency in the next Validate Mesh report.
- Include a separate, ordinary orientable component with a locally reversed face. Repair Safe Issues must still reorient that independent component even when the same mesh contains a preserved non-manifold or non-orientable component.
- Confirm malformed and duplicate faces are still removed, isolated vertices are compacted, and planar/non-planar geometry is not moved by repair. The result's `policies` map must identify the keep/remove behavior. Undo must restore the pre-repair document; redo must restore the repaired-safe result.
- Ambiguous non-manifold sheets and non-orientable components intentionally remain manual-repair work. Desktop Chrome/Edge acceptance remains deferred until PC access is available.


## v0.1.63 — Loop Cut through supported extraordinary poles

- On a closed all-quad surface with a six-valence pole, select one edge in Edge Select where the quad-opposite traversal reaches two edges sharing that pole. Confirm the pole fan has a unique near-antiparallel reciprocal pair (at least 155° apart with a clear best match). Start Loop Cut; it must continue through the pole and split the complete quad strip on both sides.
- Try one cut, then two or more cuts. Drag to slide and change the cut count. Every crossing quad must split into `cuts + 1` quads, the newly selected cut edges must form separate unbranched cut paths, and the mesh must have no new non-manifold edges or inconsistent winding. Apply, Undo and Redo; Cancel must restore the exact original mesh and selection.
- Create or use an extraordinary pole whose two candidate directions are not sufficiently opposite or have tied/ambiguous best matches. Loop Cut must show a clear rejection and preserve positions, faces and selection.
- Repeat with an open fan, a fan containing a triangle/ngon, and a non-manifold spoke. All must reject without partial preview or topology mutation.
- Confirm regular quad strips and closed cube loops still cut normally; boundary stopping, offset orientation, 1–8 cuts, numeric/drag slide and modal Cancel/Apply behavior must remain unchanged. Desktop Chrome/Edge remains deferred until PC access is available.


## v0.1.64 — Radial pie menus and directional selection

### Desktop — Chrome or Edge

- Move the pointer to a safe interior point of the viewport. Hold `Z`, move the pointer toward the top/right/bottom/left sector of the radial wheel, then release `Z`. Confirm the highlighted direction activates the corresponding Solid/Wireframe/Material/Rendered shading mode. Repeat with `Shift+A` and confirm the requested Add action runs. Diagonal directions must activate their matching sector as well.
- Press and release `Z` without moving the pointer. Confirm the Shading wheel remains open; click a sector to select it. Reopen it and use arrow keys to highlight directions, `Enter` to activate and `Esc` to close. `Backspace` must also close the wheel.
- Repeat at viewport positions near each edge. The wheel must move to a safe centered position rather than clipping off-screen; it remains usable by click or keyboard navigation when the pointer-flick origin cannot be safely placed. Clicking outside the wheel closes it without also orbiting/selecting the mesh on that same pointer-down.
- Press `Shift+A` and test Cube, UV Sphere, Cylinder, Plane, Edit Mode and 3D Cursor. Confirm each still invokes its original command and the menu closes after selection.
- Enter Edit Mode and open `Select ▾`. Confirm the eight-direction wheel contains Select Tools, Proportional, Edge Loop, Edge Ring, Select All, Deselect, Invert and More Actions. Select Tools opens a second radial wheel with Click/Box/Circle/Lasso and a center Back button. More Actions opens Validate Mesh, Safe Repair, Delete and Dissolve with the same Back behavior.
- In the main Select wheel, confirm Proportional ON/OFF text and enabled styling reflect the current preference when the wheel is reopened. Run Edge Loop/Edge Ring only with valid Edge Select input; these must continue to use their existing topology commands.
- Confirm arrow keys move the highlight to the nearest available direction in both nested wheels. `Enter` activates the highlighted sector. `Esc` closes and does not trigger a viewport command. Direct clicking on each visible sector must still work.

### Android — Chrome

- Open the Add wheel from the bottom actionbar. Confirm the radial wheel fits in portrait mode without clipped/overlapping sectors. Tap each sector; verify Cube, Sphere, Cylinder, Plane, Edit Mode and 3D Cursor actions work. Tap outside the wheel; it should close without accidentally orbiting/selecting the viewport.
- In Edit Mode, open `Select ▾`. Confirm the Add to Selection ON/OFF control remains centered in the wheel. Tap it and confirm the menu closes, the mode changes, and the toolbar still shows the `+` state. Reopen the wheel; the center label must display the current ON/OFF state.
- Open Select Tools and tap Click, Box, Circle and Lasso. Confirm each tool works as before and Back returns to the main Select wheel. Open More Actions and confirm all four action sectors remain reachable; Back returns to Select.
- Recheck the wheel in a narrow portrait viewport and landscape orientation, and with the More drawer open. Every sector must remain tappable; the wheel must not block direct actionbar Move/Rotate/Scale/Extrude/Prop controls after it closes.
- Confirm existing touch orbit, two-finger pan/zoom, selection additive mode, modal controls, Undo/Redo and the `O` proportional action are unchanged. Desktop pointer-flick behavior is not applicable to touch; tapping sectors is the mobile selection path.

Full Blender keymap parity is not claimed by this build. Android touch acceptance is pending; desktop Chrome/Edge remains deferred until PC access is available.


## v0.1.65 — Numpad viewport navigation and shortcut conflict audit

### Desktop — full-size keyboard with a numeric keypad

- In Object Mode, press Numpad `1`, `3` and `7`; confirm front, right and top cardinal views. Press `Ctrl+Numpad 1/3/7`; confirm back, left and bottom views. These are still perspective-camera cardinal views; no orthographic projection toggle is claimed.
- Press Numpad `4` and `6` to orbit left/right by 15° per keypress, and `8` / `2` to orbit up/down by 15°. Press `9` to rotate the current view 180°. Confirm the camera keeps the same target and distance and that repeated vertical steps stop at the pole instead of flipping through it.
- Enter Edit Mode, select a single face, then press Numpad `.`. Confirm the selected region is centered/framed even though only one face is selected. Repeat with one edge, one vertex, and multiple selected elements in each selection mode. In Object Mode, Numpad `.` frames the active object. `Home` continues to frame the full active object regardless of Edit Mode selection.
- In Edit Mode, press the top-row `1/2/3` keys and confirm they still change Vertex/Edge/Face Select. Press Numpad `1/2/3` and confirm they navigate the view instead. With NumLock off, press Numpad `.` (which some browsers report as `Delete`); it must frame selection and must not delete geometry. The dedicated `Delete` key must still delete the selected topology/object.
- The former v0.1.65 expectation that Numpad `5` is unavailable is superseded by v0.1.66 below. Use the v0.1.66 projection-toggle procedure instead; browser-modified Numpad 5 combinations remain unhandled by Bl3nd.
- Confirm navigation shortcuts are ignored by the active text fields and do not create undo records. Reopen the radial wheels and confirm their keyboard navigation still takes priority while a wheel is open.

### Android — Chrome

- No new hardware-keyboard requirement is introduced. Confirm the existing bottom actionbar, one-finger orbit, two-finger pan/zoom, touch selection and radial menus still work. PC/numpad acceptance remains deferred until a physical keyboard is available.


## v0.1.66 — Perspective / orthographic projection toggle

- On desktop, press unmodified Numpad `5` from the current perspective view. Confirm the camera switches to orthographic without shifting the view target, changing the view direction or visibly jumping the target-plane framing. Press Numpad `5` again and confirm perspective returns with the same target-plane scale and orientation.
- On desktop and Android, tap the `P` / `O` control beside the viewport axis buttons. Confirm the button changes to `O` in orthographic mode and back to `P` in perspective mode; its title/accessible pressed state must match the active camera.
- Press Ctrl/Meta/Alt+Numpad `5` and confirm Bl3nd does not consume those browser-modified shortcuts. In orthographic mode, orbit and pan normally and use the mouse wheel or two-finger gesture to zoom. Confirm parallel edges remain parallel while zooming. In perspective mode, confirm normal depth perspective is restored.
- Resize the browser between portrait/landscape or narrow/wide dimensions while orthographic. Confirm the vertical framing remains stable and the horizontal view widens/narrows with aspect ratio. Then return to perspective and confirm the same visual framing is retained.
- In both projection modes, use Front/Right/Top axis buttons and the Numpad cardinal/orbit shortcuts. Frame the active object with Home and the selected Edit Mode elements with Numpad `.`. Confirm object/selection framing fits the object without a mode-specific jump.
- Pick visible faces/edges/vertices and place the 3D Cursor in both modes. Confirm ray picking and cursor placement target the visible geometry rather than a stale camera.
- Start Move, Rotate and Scale in orthographic mode. Confirm pointer-driven screen movement uses the orthographic world-units-per-pixel scale and is independent of pivot depth; numeric entry, axis constraints, snapping, Apply/Cancel and Undo/Redo remain unchanged. Then switch back to perspective and confirm depth/FOV movement scaling returns.
- Start Bevel, Extrude, Inset or Loop Cut. Confirm projection switching is not performed during the active modal operation; Apply/Cancel and Undo/Redo remain unaffected.
- On Android, confirm one-finger orbit, two-finger pan/zoom, selection taps, radial pie menus and the bottom actionbar remain available with the P/O button visible. Desktop numpad hardware acceptance remains pending until a physical keyboard is available.


## v0.1.67 — Mobile P/O projection control access

- On Android, confirm the small P/O button beside the X/Y/Z view axes is hidden at the mobile breakpoint. A dedicated **P/O View** control must be visible in the bottom actionbar beside the existing quick actions, with a comfortably tappable 48px height.
- Tap **P**. Confirm the viewport switches to orthographic, the button changes to **O**, its active styling appears, and the view label reports User Orthographic. The button must remain visible after switching to Edit Mode and when the More panel is closed.
- Tap **O**. Confirm perspective returns, the button changes back to **P**, active styling clears, and the label reports User Perspective. Repeat several times; each tap must perform exactly one toggle.
- Tap the P/O button while close to the viewport edge. Confirm the action changes projection without rotating the view, selecting mesh elements, placing the 3D cursor or opening another panel.
- During an active Move/Rotate/Scale, Bevel, Extrude, Inset or Loop Cut modal, confirm the mobile actionbar is disabled/visually dimmed per existing modal rules and projection switching remains blocked. Confirm Cancel/Apply restores the button's usable state.
- Verify the desktop P/O button remains beside the X/Y/Z axes and continues to synchronize with the same mobile/keyboard camera state. Desktop Numpad 5 acceptance still requires a physical keyboard.


## v0.1.68 — Command search launcher

### Desktop — Chrome / Edge
- Click the **⌕** button in the top bar. Confirm a modal Command Search panel opens, focuses its search field and displays commands available in the current Object/Edit Mode.
- Type a complete label, partial label and a multi-word synonym. Confirm results update immediately, require every query term, rank direct label matches first and show a useful empty state for unmatched queries.
- Use Up/Down to move the active result, Enter to run it, and Esc to close. Confirm the active row is visibly highlighted and announced through its selected option state.
- Search for Add Cube, Move, Front View, Projection, Frame Selection, Pivot, Bevel, Extrude, Loop Cut and a modifier. Confirm each result dispatches its existing named command, opens the expected modal where relevant, and preserves existing undo behavior.
- Enter Edit Mode and search for Delete. Confirm Delete Selected Geometry is offered and Delete Active Object is hidden; return to Object Mode and confirm the reverse. Confirm Edit Mesh commands are hidden from Object Mode.
- Press `/` with the viewport focused. Confirm Command Search opens. Press `/` while an input, textarea, select or contenteditable field is focused; confirm the character is typed normally and the palette does not open.
- Confirm Ctrl/Meta/Alt/Shift combinations are not captured by the search shortcut. Test Ctrl/Meta+Z/Y, Ctrl+B, Ctrl+R, Shift+A, Z, Tab and numpad view/projection shortcuts to confirm existing behavior and browser-reserved combinations remain unchanged.
- During G/R/S, Bevel, Extrude, Inset or Loop Cut, press `/` and confirm the palette does not open or steal modal input. Confirm the header launcher is inaccessible while the existing modal overlay rules are active. Open a radial pie menu and confirm slash does not cover it.
- Click the backdrop outside the panel to close. Confirm focus returns to the launcher and the palette can be opened again.

### Android — Chrome
- Confirm the **⌕** header button remains visible and tappable at narrow phone widths without clipping Object/Edit, Undo/Redo, Export or Import controls.
- Tap the launcher, type a search query and tap a result. Confirm the correct command runs and the palette closes. Verify the panel scrolls and result targets remain comfortably tappable.
- Confirm Android keyboard typing, text selection, scrolling, Back/Esc close behavior and touch viewport navigation remain usable after closing the palette.


## v0.1.69 — Object Mode multi-selection and pivot aggregation

### Desktop — Chrome / Edge
- In Object Mode, click one object, then Shift+click a second. Confirm both remain highlighted, the second becomes active, and the footer reports the selected count. Shift+click the active object to remove it; the remaining selected object becomes active. Shift+click the final object to clear the group, then click empty viewport space to clear a normal selection.
- Create or import at least three objects at distinct positions and with different dimensions. Select two or more objects. Confirm the selected group persists through a scene serialize/restore path and Undo/Redo of a subsequent transform.
- Set Pivot Point to Median Point. Start Move, Rotate and Scale. Confirm every selected object moves together; rotation and scale use the arithmetic mean of selected object origins as the shared pivot. Compare a selection with a deliberately offset origin to distinguish the mean from the bounding-box center.
- Set Pivot Point to Bounding Box Center. Rotate and scale a selection containing differently sized and rotated objects. Confirm the pivot is centered on the union of their world-space mesh bounds, not the active object bounds.
- Set Pivot Point to 3D Cursor. Move the cursor away from the objects, then rotate/scale the selection. Confirm the cursor stays fixed and every selected object's origin orbits around it.
- Set Pivot Point to Individual Origins. Rotate and scale multiple objects. Confirm each object's origin stays fixed while its orientation/size changes. Confirm the viewport guide marks every object origin and labels the count as OBJECTS. Move in Individual mode and confirm all origins receive the same translation.
- Test Global and Local axis constraints. Local orientation uses the active selected object as the shared reference; confirm every selected item responds to the same constrained world axis. Test snapping and numeric input.
- Apply a multi-object transform and confirm exactly one undo step restores every object's transforms and the complete selection; Redo restores all of them. Cancel a transform and confirm every object returns to its original state with the same selection.
- Delete with multiple objects selected. Confirm all selected objects are deleted together, the remaining scene is valid and one Undo restores all deleted objects. Enter Edit Mode with multiple objects selected and confirm only the active object remains selected/edited. Return to Object Mode and verify ordinary single-object selection still works.

### Android — Chrome
- In Object Mode, confirm the **Multi OFF** actionbar button is visible in the same slot used by Proportional Editing in Edit Mode. Create a second object at a visible offset. Tap Multi ON, then tap the second object. Confirm the button turns green and reads `ON · 2`, the footer says `Selected: 2`, the active object is amber and the other selected object is blue.
- Tap empty viewport space while Multi is ON; the two-object selection must remain. Tap one selected object again; it must be removed and the remaining object becomes active, with the button/footer count changing to 1. Tap Multi OFF; the next object tap must replace the selection and the button reads `Multi OFF`.
- Enter Edit Mode and confirm Multi disappears while Prop controls take its place. Return to Object Mode and confirm Multi returns OFF.
- With at least two objects selected, start G/R/S from the bottom actionbar. Confirm the operation applies to all selected objects, mobile numeric entry and Apply/Cancel work, and camera orbit returns immediately after completion.
- Test Median, Bounding Box, Individual and Cursor pivots with Move/Rotate/Scale. Confirm individual-origin guide markers remain visible and controls do not select geometry or place the cursor accidentally.
- Confirm two-finger viewport pan/zoom, one-finger orbit, P/O View, Add, More and the mobile properties drawer remain functional.


## v0.1.71 — Draggable G/R/S gizmo

### Android — Chrome
- With an object selected in Object Mode, tap Move. Confirm the colored gizmo appears at the active pivot. Drag the red X, green Y and blue Z arrows one at a time; each drag must move the object/group only on the named Global axis and apply on finger release. Undo must restore each move in one step.
- Tap an axis handle without dragging. Confirm the operation stays active and its numeric readout names that axis. Enter a numeric amount and apply; confirm the same constrained axis is used. Esc must cancel and restore the original transform.
- Tap the center handle and drag. Confirm free Move follows the camera-facing view plane. Repeat with Scale: the axis arrows constrain scale and the center handle performs uniform scale. Scale on multiple objects should preserve the complete selection and undo as one transaction.
- Tap Rotate. Confirm red/green/blue rings appear. Drag each ring and confirm rotation is around its matching Global axis; use the center handle for the existing free trackball rotation. Release must apply one undoable transform. Verify Esc cancels.
- Repeat in Edit Mode with a vertex, edge and face selection; proportional editing on/off; and Individual Origins. Confirm the same underlying modal operator is used and no topology or selection changes occur from starting/dragging the gizmo.
- During a gizmo drag, confirm the camera does not orbit, the viewport does not pick another object, and movement outside the visible ring/arrow still updates until release. After apply/cancel, one-finger orbit and two-finger pan/zoom work immediately again. Confirm the numeric pad remains tappable while a transform is active.

### Desktop — Chrome / Edge (deferred)
- Repeat axis-arrow Move/Scale and axis-ring Rotate with a mouse. Confirm a drag-release is one transaction, a click-only selects a constraint without committing, and the center handle provides free transforms. Confirm ordinary viewport dragging, Shift plane constraints, numeric input, Enter/Esc, snap settings, Undo/Redo and object picking are unchanged.

## v0.1.72 — Mobile viewport drag passthrough during G/R/S

### Android — Chrome
- Tap Move, Rotate or Scale from the bottom actionbar. Without touching a gizmo arrow/ring/center, press on an ordinary empty area of the viewport and drag. Confirm the object preview updates continuously from the finger movement; numeric keypad entry is optional, not required.
- Repeat the blank-area drag on top of the grid, in front of/behind the selected object, and near the viewport edges. Confirm the camera does not orbit and normal object picking does not occur while the modal is active.
- Drag the red/green/blue arrow or rotation-ring handle. Confirm the gizmo remains interactive and commits on release. Tap a handle without dragging and confirm it only selects the constraint.
- Confirm the numeric pad still accepts typed values, Enter applies, Escape cancels, and after Apply/Cancel one-finger orbit and two-finger pan/zoom work again.

### Desktop — Chrome / Edge
- Confirm ordinary viewport drags still adjust an active G/R/S modal while visible SVG gizmo handles independently capture axis/center drags. Clicks outside the handles must reach the renderer canvas; clicks on handles must reach only the gizmo action.



## v0.1.73 — Free viewport G/R/S pointer ownership

### Android — Chrome / Samsung Internet
- With an object selected, tap Move. Touch an ordinary empty grid area well away from the center/axis handles and drag in two different directions. Confirm the object preview follows the finger freely in the camera-facing view plane; it must not require an arrow or numeric entry.
- Repeat for Rotate: drag an ordinary empty viewport area and confirm the free trackball preview responds. Repeat for Scale and confirm uniform scaling responds from the same blank-area gesture.
- Repeat all three operations in Edit Mode with a selected vertex/edge/face. Confirm proportional settings still apply and no camera orbit or picking happens during the modal drag.
- Start a blank-area drag and move across the projected gizmo/guide area and toward the viewport edge. Confirm the same initiating pointer continues to update the transform even if the browser changes the event target. Release the finger, then use Apply/Enter to commit or Cancel/Esc to restore.
- Confirm axis arrows/rings remain constrained to X/Y/Z and still release-to-apply. The center handle remains the direct free-transform handle. Verify one undo restores each committed operation and orbit resumes after Apply/Cancel.

### Desktop — Chrome / Edge
- Repeat blank-viewport free Move, trackball Rotate and uniform Scale with a mouse. Move the pointer across the visible guide and outside the canvas before releasing; confirm the initiating pointer still updates the modal. Confirm axis arrows/rings and keyboard numeric input remain unchanged.


## v0.1.74 — Move/Scale plane-square gizmo handles

### Android — Chrome / Samsung Internet
- Start Move and confirm three small square handles appear between the corresponding axis arrows. Drag XY, YZ and XZ separately; motion must remain within only the selected plane and the selected square must highlight.
- Repeat with Scale; each square must scale in its named plane and leave the perpendicular component unchanged. Confirm a square remains easy to grab on a phone and does not prevent dragging a nearby axis arrow or center handle.
- Repeat with Global and Local orientation, in Object Mode and Edit Mode, including a multi-object selection and proportional Edit Mode selection. Confirm the squares follow the current orientation and still operate on the existing modal transform transaction.
- Confirm release commits one undo step, Undo restores the prior state, Esc cancels, and a blank-area drag still performs free Move/Rotate/Scale. Rotate should continue showing only its three axis rings (no plane squares).

### Desktop — Chrome / Edge (deferred)
- Repeat each Move/Scale plane square with a mouse and compare with Shift+X/Y/Z keyboard plane constraints. Verify plane hit targets do not steal neighboring axis/ring/center handle clicks and verify numeric entry, snapping, Enter/Esc, Undo/Redo and viewport navigation.

## v0.1.75 — Scene Explorer object and face selection

### Android — Chrome / Samsung Internet
- Tap **List** on the bottom actionbar. Confirm the side panel opens on the List tab and shows the current scene object(s), active/selected highlight and face count.
- Add a second mesh. Expand each object row and confirm its **Faces** group lists numbered faces. Tap the second object name and confirm the active object changes without entering Edit Mode.
- Tap a face row while in Object Mode. Confirm the selected object becomes active, Edit Mode opens, Face selection is active and only the tapped face is selected.
- With Add to Selection enabled in **Select ▾**, tap another face row and confirm it adds/toggles that face without clearing the previous selected face. Disable Add to Selection and confirm a face tap replaces the selection.
- Search an object by name, then search `Face 003` (or another face number). Confirm matching faces remain nested under their object and no unrelated face IDs are shown. Clear search and confirm the full list returns.
- While in Edit Mode, select a face under a different object. Confirm Bl3nd returns to Object Mode, activates the new object, re-enters Edit Mode and selects the requested face. Confirm normal viewport face picking and selection overlays remain synchronized.
- Create or import a mesh with more than 250 faces. Confirm the tree renders a bounded first page/list and displays the search hint; search for a higher numbered face and confirm it can still be selected.
- Confirm Object Mode Multi selection from List adds/removes objects, and leaving the List drawer does not clear object or face selection.

### Desktop — Chrome / Edge
- Use the List tab to select objects; verify Shift-click adds/removes objects and active/secondary highlights match the viewport.
- Expand an object and select individual faces. Verify a face click from Object Mode enters Edit Mode; Shift-click in Edit Mode adds/removes faces; switching to a different object's face returns through Object Mode safely.
- Verify name/face-number search, clear-search recovery, scroll position, empty-scene state and the 250-row safety limit. Confirm the existing Scene, Modifiers and System tabs still work.


## v0.1.76 — Remembered transform-tool selection

### Android — Chrome / Samsung Internet
- Tap **Move** on the bottom actionbar. Confirm the existing Move modal still opens immediately and the Move button receives the active amber highlight.
- Apply one Move, then tap **Rotate** and **Scale** in turn. Confirm the active highlight moves to the newly chosen tool and each button still starts its existing modal immediately.
- Reload the page. Confirm the last selected Move/Rotate/Scale button is highlighted again. Change to another transform tool, reload, and confirm the newest choice is restored.
- With no modal active, drag blank viewport space and confirm it still orbits the camera. Start Move/Rotate/Scale and confirm blank-area drags still adjust only the active modal; center, axis and plane handles remain unchanged.
- Confirm Apply makes one Undo step, Cancel restores the source, and switching the highlighted tool never starts or leaves a background transform active.

### Desktop — Chrome / Edge
- Click Move, Rotate and Scale in the tool rail. Confirm one active highlight, immediate modal start, and persistence after reload.
- Press `G`, `R` and `S` separately. Confirm each updates the selected tool highlight before starting the same modal as before. Press `Q` and confirm Select is highlighted and any Box/Circle/Lasso selection tool returns to Click Select.
- Confirm the selected tool state is restored from browser storage, the existing numeric input / snapping / Global-Local / center-axis-plane gizmo / pointer-ID paths still work, and ordinary blank-area drags outside a modal remain viewport navigation.
- With browser storage blocked, confirm the app starts normally and falls back to Select for that session without a startup error.

## v0.1.77 — Local scene autosave and refresh recovery

### Android — Chrome / Samsung Internet
- Open a fresh Bl3nd session. Confirm the footer begins with `LOCAL · READY` and changes to `LOCAL · SAVED` after the starter scene is written.
- Add a second object, move it, rotate it and scale it. After each short pause, confirm the footer returns to `LOCAL · SAVED`. Reload the page and confirm both objects, their geometry and transforms return; the starter cube must not be added on top of the recovered scene.
- Enter Edit Mode, select multiple faces, perform a committed Extrude or Inset, and wait for `LOCAL · SAVED`. Reload and confirm the mesh topology, face selections and Edit Mode state return.
- Add/change a modifier, toggle its visibility or edit its parameters, wait for the saved indicator, then reload and confirm the modifier stack and evaluated appearance are restored.
- Change object selection, pivot and 3D Cursor. Reload and confirm the saved selection/pivot/cursor state returns. Camera orientation and undo/redo history are intentionally not restored.
- Start Move/Rotate/Scale, drag a preview without applying, then reload. Confirm the last committed scene is recovered and the preview is discarded. Repeat with Bevel, Loop Cut and Extrude/Inset previews. Apply an operation and reload; confirm the committed result is recovered.
- Refresh immediately after a committed edit (without waiting for the debounce) and confirm the page-hide/hidden-tab flush still restores it. Confirm the footer state is visible and does not block the viewport or mobile actionbar.
- In a separate browser test profile with IndexedDB blocked or unavailable, confirm Bl3nd still starts, displays `LOCAL · UNAVAILABLE`, and the manual Export button remains usable. Do not clear the normal profile's site data while testing.

### Desktop — Chrome / Edge
- Repeat object add, object transforms, edit-mode topology changes, modifiers, undo/redo and immediate reload recovery. Confirm the footer state and that the app never creates a duplicate starter cube when a recovery record exists.
- Begin each modal type and reload before Apply; confirm only the last committed scene is restored. Apply and reload to confirm the committed version is saved.
- Verify the save state survives service-worker activation and normal browser refresh. Confirm GLB export remains independent and portable.


## Release update delivery — v0.1.78

- With an older Bl3nd tab already open, deploy a newer app release and wait for the Pages workflow to finish. Return to the open tab or reload it. Confirm the new release-versioned worker installs, takes control, and reloads the page once without entering a reload loop.
- Open the app in a fresh tab while online. In browser developer tools where available, verify the navigation request is made without HTTP-cache reuse and the app-shell precache is populated from fresh requests. The app should display the newest successfully deployed UI, not the prior shell cache.
- Switch away from the app for more than one minute and return, or refocus the tab after a deployment. Confirm the app performs an update check and applies the new worker when one is available.
- After the update is installed, reload once more. Confirm there is no extra reload and the active service-worker cache names match the current release version.
- With the device offline, open/reload the app. Confirm the last cached app page remains available. Reconnect and return to the app; confirm the update check resumes and a deployed update can install.
- Repeat scene recovery: confirm the locally saved scene remains intact across the service-worker upgrade and automatic page reload. Service-worker updates must not clear IndexedDB scene recovery.
- Note that this mechanism fetches the newest version deployed to GitHub Pages. It cannot make a not-yet-deployed or failed Actions run available.


## v0.1.79 — Catmull–Clark Subdivision modifier

### Android — Chrome / Samsung Internet
- Select a cube or a simple open quad surface, open Modifiers, and add Subdivision. Confirm the result becomes visibly smoother rather than merely producing four flat child triangles per source triangle.
- Set Levels to 1, 2 and 3. Confirm the surface becomes progressively smoother, updates after each change, and the input cannot exceed the 1–3 range.
- Toggle the modifier Off and On. Confirm the original cage returns when disabled and the evaluated smooth surface returns when enabled. Remove the modifier and confirm the original mesh is restored.
- Add Subdivision to a cube and confirm the corners round consistently without cracks along shared edges. Add it to an open plane/quad and confirm the outer boundary stays open and smooths using the boundary rule.
- Try an imported mesh with a non-manifold edge or two surfaces touching only at a vertex. Confirm the modifier reports a clear error and does not replace the previous valid evaluated geometry or modify editable source topology.
- Combine Subdivision with Mirror, Array or Solidify in both stack orders. Confirm supported combinations evaluate without a startup error and the active modifier card remains responsive.
- Undo/Redo the modifier addition/removal and confirm the stack and rendered result return together. Reload after LOCAL · SAVED and confirm the modifier settings and evaluated surface are restored.

### Desktop — Chrome / Edge
- Repeat levels 1–3 on a cube, a quad plane and a low-poly imported polygon mesh. Inspect shared edges, silhouette, normals, boundary handling and modifier stack order.
- Confirm level values are clamped to 1–3, and a high-face-count cage that exceeds the worker safety budget fails without corrupting the previous evaluated geometry.
- Verify modifier toggle, remove, Undo/Redo, autosave/reload and export behavior.

## v0.1.80 — Mobile-visible Catmull–Clark level controls

### Android — Chrome / Samsung Internet
- Tap **More** on the bottom actionbar, then tap **Mods**. Confirm the side panel opens on the Modifiers tab and the Subdivision add button is visible. Add Subdivision to the active cube.
- Confirm the modifier card shows a clearly labeled **SUBDIVISION LEVEL** row with three large buttons: **LEVEL 1**, **LEVEL 2**, and **LEVEL 3**. The current level must also appear as `LEVEL 1`, `LEVEL 2` or `LEVEL 3` in the same control header; exactly one button is highlighted and has `aria-pressed=true`.
- Tap each level in turn. Confirm the active highlight and header update only after evaluation succeeds, and the rendered surface becomes progressively smoother. Level 3 must remain responsive on the starter cube.
- Reload after `LOCAL · SAVED`. Reopen **More → Mods** and confirm the selected level and evaluated geometry are restored. Toggle the modifier off/on and remove it; confirm the prior base mesh appears correctly.
- Tap quickly between levels during evaluation. The control must not remain disabled or show multiple selected levels after success or a rejected update.

### Desktop — Chrome / Edge
- Repeat Levels 1–3, keyboard tab/space activation, visible focus outline, selected-state semantics, modifier toggle/remove, Undo/Redo and autosave/reload. Confirm the level selector does not overflow the modifier card at narrow desktop widths.


## v0.1.81 — Seam-welded Mirror

### Android — Chrome / Samsung Internet
- Create or keep a mesh with only one side modeled and its open border vertices positioned on the object's local X=0 plane. Do not use a complete symmetric mesh for this test; Mirror does not remove the opposite half.
- Open **More → Mods**, tap **Mirror**, and confirm the modifier card exposes an **Axis** selector and a **Merge Distance** numeric field. The default should be `0.001`.
- Keep Axis X and confirm the reflected side appears. Inspect the center seam at close zoom; it must be closed with no visible gap or doubled strip. Rotate the view around the seam and check lighting/normals on both sides.
- Change Merge Distance to `0` and confirm only exact center-plane vertices weld. Set a small positive value such as `0.01`; confirm near-plane vertices snap to X=0 in the evaluated copy and the seam remains continuous. Confirm the original editable cage positions do not move.
- Change the axis to Y and Z on simple one-sided test surfaces. Confirm reflection occurs across the selected local axis plane and the source shape is unchanged. Return to X.
- Add Subdivision after Mirror and test Level 1, then turn Subdivision off. The seam must remain connected in both cases. Also test Mirror after Subdivision and note the different stack order.
- Toggle Mirror off/on and remove it. Confirm the original source mesh returns without lost geometry. Undo/Redo, wait for `LOCAL · SAVED`, then refresh and confirm the modifier axis/merge distance and evaluated result return.
- Confirm a triangle/surface entirely on the mirror plane is not duplicated, and malformed modifier input does not replace the last valid evaluated mesh.

### Desktop — Chrome / Edge (deferred)
- Repeat Axis X/Y/Z, Merge Distance 0/small/large, seam inspection, toggle/remove, stack order and Undo/Redo with a mouse. Confirm the merge field remains readable and keyboard focus does not trigger viewport shortcuts.


## v0.1.82 — Validated Solidify shells

### Android — Chrome / Samsung Internet
- Select an open quad plane or simple open polygon surface. Open **More → Mods**, add **Solidify**, and confirm the card shows **Thickness** plus three large **INSIDE**, **CENTER** and **OUTSIDE** controls. The selected placement must be visibly highlighted and have `aria-pressed=true`.
- Keep the default Inside position. Confirm the original front surface stays in place while a back surface and rim walls give the plane thickness. Orbit around the boundary and check that the open edge is capped, without gaps or doubled rim faces.
- Tap Center. Confirm the shell moves equally to both sides of the original plane. Tap Outside. Confirm the original surface stays at the inner side and the shell expands outward. Return to Inside.
- Change Thickness to a small value and a larger safe value. Confirm the shell responds smoothly. Try an excessive thickness on a curved/closed model; if a local offset face folds or collapses, the worker must reject it and preserve the previous valid evaluated shell and setting.
- Add Solidify to a cube. Confirm the original editable cage remains unchanged, the shell is closed, the inner and outer surfaces face opposite directions, and no extra rim walls appear on the already-closed cube.
- Try a mesh with a non-manifold edge, inconsistent triangle winding, a disconnected vertex fan, a degenerate face or an unused vertex. Confirm a clear error appears and the last valid evaluated shell remains intact.
- Toggle Solidify off/on, remove it, Undo/Redo, wait for `LOCAL · SAVED`, and reload. Confirm Thickness and Inside/Center/Outside state are restored with the correct evaluated geometry. Test Solidify before and after Mirror and Subdivision.
- Confirm all three placement buttons remain comfortably tappable in the mobile drawer and the modifier card can scroll without obscuring the viewport controls.

### Desktop — Chrome / Edge (deferred)
- Repeat open-surface rim generation and closed-cube shell generation. Inspect normals, triangle winding, boundaries and local fold rejection. Verify Thickness input, Inside/Center/Outside keyboard access, focus states, stack order, Undo/Redo and save/reload.


## v0.1.83 — Modifier-aware Edit Mode selection visibility

### Android — Chrome / Samsung Internet
- Select a cube, add Solidify, and enter Edit Mode. Switch between Face, Edge and Vertex selection. Confirm the source cage selection remains visible over the inner/outer shell instead of disappearing behind it.
- Select one face. Confirm the selected region has a stronger amber translucent fill and its boundary edges remain bright when viewed from either side of the shell. Select a face on the rear/inside and verify the highlight is still visible through the evaluated shell.
- Switch to Edge Select and Vertex Select. Confirm selected edges draw in bright amber through the shell; selected vertices have a dark outline halo and larger amber center. Unselected cage edges must remain depth-tested rather than showing a full cluttered X-ray wireframe.
- Repeat with Mirror and Subdivision. Confirm the selected source cage elements remain identifiable while each evaluated modifier result is displayed. Toggle/remove all modifiers and confirm selection overlays return to ordinary depth-based occlusion.
- Confirm face/edge/vertex picking, Add to Selection, Undo/Redo, mesh operations, modifier settings and local scene recovery are unchanged. The overlay must not intercept taps or change the editable source mesh.

### Desktop — Chrome / Edge (deferred)
- Repeat face/edge/vertex X-ray visibility with Solidify, Mirror and Subdivision. Compare selection from front and rear views; ensure selected items remain visible while non-selected geometry stays normally occluded. Verify normal occlusion is restored when modifiers are disabled/removed.


## v0.1.84 — Cancellable staged modifier evaluation and mobile memory safeguards

### Android — Chrome / Samsung Internet
- Add two modifiers to a small cube (for example Mirror then Subdivision). Confirm the Modifiers panel displays a progress card with the current modifier stage, completed-stage percentage and estimated working-set size.
- Add a deliberately heavier Subdivision level or multi-modifier stack. While it evaluates, tap **Cancel**. Confirm the worker stops promptly, the last valid evaluated mesh remains visible, and the modifier's last accepted settings are restored. Confirm the Cancel control disappears and all modifier controls become tappable again.
- Start a fresh evaluation after cancelling. Confirm a fresh worker is created, evaluation completes and the progress card closes; cancellation must not leave the worker unusable.
- Try a stack predicted to exceed the device-safe working-set/vertex/triangle budget. Confirm it is rejected before worker creation with a message showing the estimated size and suggested reductions. Confirm the previous evaluated result remains intact.
- Run a supported Mirror → Subdivision → Solidify stack. Confirm stages execute in order, progress advances between stages and the final evaluated result matches the same stack order. Toggle/remove one modifier and confirm the stack reevaluates.
- While a modifier stage is running, verify its add/settings/toggle/remove controls are disabled and the Cancel button remains usable. After success, failure or cancellation, all modifier controls must re-enable.
- Confirm source cage geometry, Edit Mode selections, local scene recovery, Undo/Redo and GLB export remain unchanged. Reload after `LOCAL · SAVED` and confirm modifier settings restore normally.

### Desktop — Chrome / Edge (deferred)
- Repeat multi-stage progress, cancellation during a running stage, immediate restart, preflight rejection and stack-order checks. Verify the worker terminates rather than blocking the interface until a large geometry function returns.
- Confirm desktop receives its larger device budget while low-memory profiles receive lower vertex, triangle and estimated-memory limits. The estimate is a conservative preflight, not a guarantee of browser heap availability.


## v0.1.85 — Editable modifier order and stack diagnostics

### Android — Chrome / Samsung Internet
- Open **More → Mods** on a cube and add Mirror, Subdivision and Solidify. Confirm every card shows its stage number and enabled/bypassed state; the diagnostics card shows total/enabled/bypassed counts, top-to-bottom order and displayed vertex/triangle counts.
- Tap **↓** on the first card and confirm it moves one position later, all stage labels/order summary update, and the complete modifier stack is reevaluated in the new order. Tap **↑** on the moved card to restore the original order.
- Confirm the first card's **↑** and last card's **↓** controls are disabled. Confirm middle cards can move both directions. Disable one modifier, reorder it, and confirm it remains visible as **DISABLED · BYPASSED** while enabled stages evaluate in the displayed order.
- Cancel a reorder while its worker is active. Confirm the order rolls back to the last accepted arrangement, the previous evaluated mesh remains visible, and every stack control becomes available again. Trigger a fresh reorder and confirm it succeeds.
- Use Undo and Redo after a successful reorder; both modifier order and evaluated appearance must restore. Wait for `LOCAL · SAVED`, refresh, and confirm the order and enabled states recover from IndexedDB.
- Confirm reorder controls are disabled during evaluation, do not alter the editable source cage, and do not interfere with picking, selection overlays, modifier settings or existing progress/cancel/preflight behavior.
- Owner-confirmed Android acceptance: modifier reordering is working on the deployed build. Desktop Chrome/Edge remains deferred.

### Desktop — Chrome / Edge (deferred)
- Repeat order changes, boundary disabling, disabled-stage behavior, cancel rollback, Undo/Redo and reload recovery. Verify order changes use the same worker pipeline and no modifier evaluation is committed before the full stack succeeds.



## v0.1.87 — Mirror Bisect, readable values, help, versions and workspace reset

### Desktop — Chrome / Edge (owner-reported Mirror issue; acceptance pending)
- Add a centered Cube, add Mirror, and confirm Bisect is on by default. Check that the evaluated mesh is one complete cube rather than two overlapping halves, the center seam is closed, and the source cage remains unchanged.
- Switch Axis X/Y/Z and verify the bisect/reflection plane follows the chosen local axis. Confirm the Flip retained side control appears only while Bisect is enabled and retains the opposite half on a positive/negative one-sided fixture. Turn Bisect off and verify legacy whole-source reflection behavior. Open a scene saved by a pre-v0.1.87 release with an existing Mirror modifier that has no Bisect setting; confirm it now defaults on, while an explicit saved Bisect=false remains off.
- Adjust Location, Rotation, Scale, snapping steps and modifier numeric settings. Each numeric field must display a live CURRENT value while typing and must match its accepted value after commit/refresh.
- Open Scene and Mods panels. Confirm feature explanations are collapsed under named Help disclosures and expand/collapse without affecting editing controls or viewport input.
- Confirm the header app badge shows the running version. In System, verify Running app is the bundled release and Repository release is fetched from the latest deployed `version.json`; a deliberately older cached app should report its older running version beside the newer repository version. Offline should say unavailable rather than guessing.
- Change mode/tool/pivot, enable snapping/proportional editing and Multi-select, navigate to a non-default view and panel, then press the header **↺** button or use **System → Workspace → Reset to default workspace**. Confirm the app returns to perspective/List/Object/Select/Median and default editing preferences while keeping all scene objects, mesh edits and modifiers unchanged.

### Android — Chrome / Samsung Internet
- Confirm Mirror's Bisect and Flip controls are visible, sufficiently touchable and evaluate without overlapping geometry on a centered cube. Verify all three axes, negative-side Flip and Bisect-off behavior.
- Confirm Scene help remains collapsed by default; open each Help row and close it. Confirm modifier help also remains collapsed until requested.
- Verify CURRENT badges update while editing numeric modifier and snap fields; confirm the badge does not push inputs outside the panel.
- Verify the app badge and System version rows remain readable. Test repository marker refresh after deployment and the offline unavailable state.
- Reset from a modified workspace and verify the panel closes to the default mobile viewport, while the scene/model and modifiers remain intact.

## v0.1.86 — Per-stage modifier output inspection

### Android — Chrome / Samsung Internet
- Open **More → Mods**, run a supported multi-stage stack, and expand **Inspect last accepted stage output** on each modifier card.
- Confirm each stage reports input/output vertices and triangles, signed count changes, the settings used and stage time. The stage time label must explain that it includes the worker round-trip.
- Disable a modifier and reevaluate. Confirm its inspector reports **BYPASSED · NO GEOMETRY CHANGE** and identical input/output counts.
- Trigger a new evaluation and cancel during a later stage. Confirm the previous successful run's inspector values remain unchanged; after a successful run, confirm every stage's diagnostics update together.
- Change modifier settings, reorder stages, remove a stage, then use Undo/Redo and refresh after `LOCAL · SAVED`. Confirm the displayed diagnostics always match the last accepted stack result and the saved modifier order/settings.
- Expand/collapse each inspector on a narrow phone, scroll through parameter controls, and confirm summaries do not intercept viewport gestures or make the card wider than the panel.
- Confirm only compact counts/settings/timing are retained; Cancel, Undo/Redo, selection overlays, source topology and local scene recovery continue to work.

### Desktop — Chrome / Edge (deferred)
- Repeat per-stage inspection for enabled and bypassed modifiers, verify worker round-trip timing/count deltas, and check disclosure keyboard/focus behavior, narrow panel widths, failed/cancelled evaluation retention and Undo/Redo.


## v0.1.90 — Mirror side detection and center-cap repair

### Desktop — Chrome / Edge
- Add a cube, enter Edit Mode and remove one side so only the negative-X half remains, including the flat face on X=0. Add Mirror with Bisect on and the default Flip setting. Confirm the complete mirrored result appears rather than only a flat center cap.
- Repeat after removing the center cap so the half-mesh has an open boundary on X=0. Confirm the same full result appears.
- Repeat with the modeled half on positive X, then switch the Axis to Y and Z with a matching half mesh. Confirm the requested side is retained when it contains actual geometry.
- For a source with geometry on both sides, confirm the requested side remains preferred and the **Flip retained side** control switches to the opposite half. Turn Bisect off and confirm whole-source reflection remains available.
- Confirm the source cage remains unchanged, the mirrored seam is welded, and no internal cap face remains. Undo/Redo, disable/enable, reorder and reload the Mirror stack.

### Android — Chrome
- Repeat the negative-X half with a center cap, then with an open center boundary. Confirm Mirror displays the complete result and the source mesh is unchanged.
- Test positive-X and all three axes, then test Flip retained side and Bisect off. Confirm progress completes and the modifier card remains responsive.
- A complete centered symmetric cube may look unchanged after Mirror; use a one-sided fixture to visually confirm reflection.


## v0.1.91 — On-demand intermediate modifier output preview

1. Open **More → Mods** and create a three- or four-stage stack using a small source mesh. Run the complete stack and wait for it to finish.
2. Expand the inspector on a middle modifier and tap/click **Preview output after this stage**. Confirm the viewport now shows the geometry after that modifier, without applying any later stages.
3. Confirm the stack summary explicitly shows **PREVIEW** and the displayed vertex/triangle counts match the temporary stage output. The chosen stage button shows that it is currently previewed.
4. Tap/click **Return to final result**. Confirm the last fully evaluated stack result returns exactly and the temporary preview is no longer displayed.
5. Preview the first, middle and last stages in sequence. Each new preview must replace and dispose the previous temporary output; it must never accumulate copies of intermediate geometry.
6. Preview a disabled/bypassed stage. Confirm it shows the unchanged input passed through that position and later enabled modifiers are not run.
7. While a stage preview is visible, change a modifier setting, toggle/remove a modifier, reorder the stack, select another object, invoke Undo/Redo, or start a modeling command. Confirm the app first restores the final accepted result and then performs the requested action normally. Tap/click a viewport object/face while previewing and confirm it restores the final mesh before raycasting, so source-cage face IDs remain correct. Orbit/pan/zoom should leave the preview visible.
8. Export and import while a preview is visible. Confirm export contains the final accepted result, not the temporary stage output, and import works normally.
9. Start a preview and cancel it during worker progress, or use a stack that exceeds the device budget. Confirm the final accepted result remains visible and the stage preview banner does not appear.
10. Refresh after `LOCAL · SAVED`. Confirm stage preview was not saved, and the normal final modifier stack is restored and evaluated on reload. Verify modifier settings, order, Undo/Redo and the last accepted stage diagnostics remain unchanged throughout preview/restore.
11. Repeat on a narrow Android viewport using touch targets, then on desktop Chrome/Edge with a mouse when available. Check that the inspector, preview banner and return button fit without hiding modifier controls.


## v0.1.93 — Detailed topology diagnostics

### Desktop — Chrome / Edge

1. Enter Edit Mode on a clean cube and click **Validate Mesh**. Confirm the report opens in the Scene/Edit Mesh properties, shows no topology errors and lists boundary edges separately without treating an open boundary by itself as a failure.
2. Import or construct a test mesh with one edge shared by three faces. Validate it. Expand **Non-manifold edges** and confirm the report shows the exact edge endpoints, incident-face count, all face IDs and each face's directed edge use.
3. Validate a mesh with two adjacent faces using their shared edge in the same direction. Expand **Inconsistent edge winding** and confirm both face IDs and both identical edge directions are shown.
4. Include invalid/duplicate faces, isolated vertices, a non-planar face and a self-intersecting face where the test fixture supports them. Confirm each appears under its own category and exact face/vertex IDs are readable; long categories show a remaining-item count after the first 24 rows.
5. Click **Repair Safe Issues**. Confirm the report changes to **Safe repair results**, states how many invalid/duplicate faces were removed, how many faces were reoriented, and how many isolated vertices were compacted. Expand the policy disclosure and confirm non-manifold fans, winding-conflict components, adjacent components and geometric-invalid faces are explicitly preserved.
6. Confirm the remaining issue list still includes preserved non-manifold/winding/geometric issues. Re-run Validate Mesh after any further edits; the report labels IDs as belonging to the mesh state at its last check.
7. Confirm report expand/collapse and Close work without changing selection, source topology, modifiers, Undo/Redo or local scene recovery. Repeat at a narrow viewport width.

### Android — Chrome

1. Open **More → Scene**, enter Edit Mode, then **Validate Mesh**. Confirm the report appears below Edit Mesh controls, remains scrollable and its category headers are easy to tap.
2. Use a mesh with a non-manifold edge and expand the group. Confirm the edge endpoint pair, incident count, face IDs and directions remain legible on the phone.
3. Run Safe Repair on a fixture containing safe and unsafe issues. Confirm the report explains what was repaired and what was preserved; the app must not auto-delete non-manifold fans or contradictory components.
4. Expand/collapse issue categories and the policy details, close the report, orbit the viewport and repeat Validate Mesh. Confirm there is no stale selection overlay or accidental topology change.

## v0.1.92 — Incremental Catmull–Clark worker progress

### Desktop — Chrome / Edge

1. Create or import a medium quad grid, add Subdivision and set Level 1. Confirm the Modifiers progress card updates during the stage with a changing percentage and phase label (for example, topology construction, manifold fan checks, edge-point generation, vertex smoothing and output-face generation), rather than remaining indeterminate for the entire pass.
2. Set Level 2 and Level 3. Confirm the current `Level N/3` label advances for each Catmull–Clark pass and the overall stage progress continues forward without jumping backwards.
3. Cancel during a visible middle phase. Confirm the worker terminates, the last accepted evaluated geometry remains visible, the editable source cage remains unchanged, and the controls re-enable. Start another subdivision and confirm a fresh worker completes normally.
4. Repeat with Mirror → Subdivision and Subdivision → Solidify. Confirm progress is attributed to the active stage, non-subdivision modifiers retain their normal stage behavior, and the final stack commits only after every stage succeeds.
5. Preview a Subdivision modifier stage using the inspector. Confirm its prefix evaluation displays the inner subdivision phases too; Return to final result restores the accepted full stack.
6. Trigger a device-budget rejection. Confirm it still occurs before worker creation and does not leave the progress panel or busy state stuck.

### Android — Chrome

1. Open **More → Mods**, add Subdivision to a medium quad grid and choose Level 1. Confirm progress text reports a phase and the percentage advances while the phone remains responsive to viewport orbit/pan/zoom.
2. Repeat Level 2/3 and confirm the level label changes at each pass. Do not judge performance from the starter cube alone; its small geometry may finish before the first progress checkpoint.
3. Tap Cancel while a phase is visibly running. Confirm the previous result remains visible and the modifier controls become active again. Restart and confirm it can complete.
4. Test a multi-modifier stack and a Subdivision stage preview. Confirm both report their subdivision phases, while other modifier stages still complete in order.


## v0.1.94 — High-valence and repeated-pole Loop Cut

### Android — Chrome
1. Enter Edit Mode and Edge Select on a mesh containing a closed all-quad extraordinary pole of valence seven or eight. Select a seed edge whose two quad-opposite edges meet at that pole, then start Loop Cut.
2. Confirm the Loop Cut status line reports the number of extraordinary-pole continuations. Change the cut count to 2, slide the cuts, Apply, then Undo/Redo. Confirm the result remains manifold and consistently wound.
3. Repeat with a path crossing multiple extraordinary poles. Every pole must independently have a unique reciprocal near-antiparallel pair; the status count must equal the number crossed.
4. Try an ambiguous/tied pole, an open fan, a fan containing a triangle, and a non-manifold spoke. Loop Cut must reject the full operation without changing positions, faces or selection.
5. Confirm a normal cube/regular quad strip still works and reports no extraordinary-pole continuation. Confirm Escape restores the exact source mesh and creates no undo entry.

### Desktop — Chrome / Edge
Repeat the same valence-seven/eight, multi-pole, unsafe-fan, multi-cut, slide, Apply, Cancel and Undo/Redo checks with a mouse. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.95 — Multiple independent Loop Cut paths

### Android — Chrome
1. Create a 2×2 quad grid or an equivalent two-column quad surface. Enter Edit Mode and Edge Select.
2. Select one bottom edge in the left column. Enable touch **Add to Selection** and select the bottom edge in the right column. Confirm exactly two seed edges are selected.
3. Start Loop Cut. Confirm the preview reports **2 loops**. Increase to two cuts and slide the group; both paths must move together while remaining aligned within their own quads.
4. Apply. Confirm both paths are cut, every new cut edge is selected, the mesh remains manifold/winding-valid, and one Undo removes both paths while Redo restores both.
5. Select two seed edges on the same path. Loop Cut should deduplicate them and report one loop, not perform the same cut twice.
6. Select two edges whose paths cross in one quad. Loop Cut must reject without changing positions, faces or selection. Escape from a valid multi-loop preview must restore the exact original scene and create no undo entry.
7. Confirm one seed edge still behaves exactly as before. Desktop Chrome/Edge acceptance remains deferred.

### Desktop — Chrome / Edge
Repeat the same checks using Shift-click to add the second seed edge. Confirm one operation applies/undoes every independent loop together, and intersecting selections reject non-destructively.


## v0.1.96 — Connected-chain Bevel valence seven/eight

### Android — Chrome
1. Confirm an ordinary closed cube edge chain still Bevels with the same width, segment and profile behavior, then verify Apply, Undo/Redo and Escape.
2. On a closed, consistently wound manifold mesh with a suitable valence-seven or valence-eight vertex fan, select a three-to-eight-edge simple chain that reaches that fan. Test it once as an internal junction and once as a terminal endpoint.
3. Confirm the preview completes without exposing a hole or splitting the surrounding fan. Try 1, 2, 4 and 8 segments with concave and convex profile extremes. High-valence chains intentionally use the reduced 25% profile amplitude.
4. Apply once and verify the result remains closed and manifold; Undo/Redo must restore/reapply the whole chain. Escape must restore the exact source mesh and add no undo step.
5. A valence-nine chain fan remains unsupported and must reject without changing positions, faces or selection. Open fans, non-manifold spokes, non-planar/concave affected faces and ambiguous cap boundaries must also reject.

### Desktop — Chrome / Edge
Repeat the same supported and rejected fan cases with a mouse. Desktop acceptance remains deferred until a desktop browser is available.

## v0.1.97 — Two independent connected Edge Bevel chains

### Android — Chrome
1. Add or import two separate closed cubes. Enter Edit Mode and Edge Select.
2. On the first cube, select three consecutive edges forming one simple path. Turn on touch **Add to Selection**, then select three consecutive edges on the second cube. Confirm six selected edges total.
3. Start Bevel. Confirm its preview/status reports **2 independent chains**. Test width adjustment and segment counts 1–8; profile shaping should remain available. Both bevels must preview together.
4. Apply once. Confirm both chains are beveled and the mesh remains manifold/winding-valid. Undo once must remove both bevels; Redo must restore both. Repeat and Escape; the exact original source and selection must return with no undo entry.
5. On one cube, select two disjoint three-edge paths on opposite sides whose surrounding source faces overlap. Bevel must reject the pair without changing positions, faces or selection.
6. Confirm one connected chain, separate two-edge miter pairs and up to eight disjoint single edges still use their existing behavior. Chain-plus-miter-pair remains unsupported.

### Desktop — Chrome / Edge
Repeat with Shift-click for additive selection. Confirm the modal/completion summary reports two chains, both results commit together, one Undo/Redo owns the complete operation, and an overlapping-face pair rejects non-destructively. Desktop acceptance remains deferred until a desktop browser is available.



## v0.1.98 — Connected-chain plus disjoint single-edge Bevel

### Android — Chrome
1. Create or import two separate closed cubes. Enter Edit Mode and Edge Select.
2. Select a three-edge simple path on the first cube. Enable touch **Add to Selection** and select one closed interior edge on the second cube. Confirm four selected edges total.
3. Start Bevel. Confirm the preview reports **1 chain + 1 single edge**. Adjust width, then test 1, 2, 4 and 8 segments and concave/convex profile values.
4. Apply once. Confirm the chain and single edge both bevel, the complete mesh remains manifold and consistently wound, and the selected bevel perimeters remain available for subsequent editing. One Undo must restore both source neighborhoods; Redo must restore both results.
5. Repeat and Escape. Confirm the complete original positions, faces and selection return, with no Undo entry.
6. On one cube, select a chain and a separate edge whose bevel neighborhoods share source faces. Bevel must reject before mutation; confirm positions, faces and selection remain byte-for-byte equivalent.
7. Confirm two independent chains still work, and the single-edge / two-edge-pair templates are unchanged. Chain-plus-miter-pair selections remain guarded and should reject.

### Desktop — Chrome / Edge
Repeat the same tests using Shift-click for the additional edge. Confirm component counts, Apply/Cancel, one-step Undo/Redo and non-destructive shared-face rejection. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.99 — Connected-chain plus miter-pair mixed Bevel

### Android — Chrome
1. Create three separate closed cubes. Enter Edit Mode and Edge Select.
2. On cube 1, select three consecutive edges forming one simple connected chain. Enable touch **Add to Selection**.
3. On cube 2, select two adjacent edges sharing one closed tri-valent corner. On cube 3, select one closed interior edge. Confirm six total selected edges.
4. Start Bevel. Confirm the preview reports **1 chain + 1 miter pair + 1 single edge**. Adjust width, segments 1–8 and profile; all three components must update together.
5. Apply once. Confirm all neighborhoods are beveled, the result is manifold/winding-valid, and the selected perimeters remain selectable. One Undo restores all three components; Redo restores them.
6. Repeat and Escape. Confirm original positions, faces and selection are restored and no undo entry is recorded.
7. Repeat with one chain, two separate miter pairs and one single edge (eight selected edges total). Test 1–8 segments and verify both miter seams remain connected.
8. On one cube, select a chain and a miter pair whose affected source faces overlap. Bevel must reject before mutation; positions, faces and selection must remain unchanged. Branches, open/non-manifold pair endpoints and over-eight-edge mixed batches must also reject.
9. Confirm a pair-only batch, chain-only batch, chain-plus-single batch and single-edge bevel still retain their existing behavior.

### Desktop — Chrome / Edge
Repeat using Shift-click for additive selection. Verify component-count feedback, preview updates, Apply/Cancel, one-step Undo/Redo and non-destructive shared-face rejection. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.100 — High-valence two-edge miter bevel

### Android — Chrome
1. Create or import a closed manifold mesh with a supported two-edge corner path whose shared vertex or one/both terminal endpoints have valence four through eight. Enter Edit Mode and Edge Select, then select exactly the two consecutive edges.
2. Start Bevel. Confirm the status identifies one miter pair and the preview closes the fan without an exposed pole. Increase Segments to 2–8, try concave/rounded/convex Profile settings, and confirm the safety status indicates the 25% profile limit where applicable.
3. Apply and verify the perimeter remains selected, the mesh has no boundary/non-manifold/inconsistent-winding edges, and one Undo/Redo covers the complete miter. Cancel another preview and verify exact source restoration with no undo entry.
4. Repeat with a high-valence pair combined with a separate connected chain and single edge, then with two independent high-valence miter pairs. All component counts must appear in the preview/completion status and apply together.
5. Try valence-nine, open, non-manifold, ambiguous or shared-face cases. They must reject without changing positions, faces or selection. The original closed tri-valent two-edge miter should retain its existing direct behavior.

### Desktop — Chrome / Edge (deferred)
Repeat the same two-edge, cap, mixed-batch, segment/profile, Apply/Undo/Redo/Cancel and unsafe-topology checks with Shift-click and a mouse. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.101 — Vertex Bevel corner chamfer

### Android — Chrome / Samsung Internet (pending)
1. Enter Edit Mode and Vertex Select. On a closed cube, select one corner and press `Ctrl+B` or choose **Bevel**. Confirm the preview identifies Vertex Bevel, reports the fan valence and amount, and shows a flat triangular cap with its perimeter selected.
2. Drag horizontally, use arrow nudges and numeric-pad entry. Try amounts 0.01, 0.25 and 0.95. Confirm the displayed amount/width updates and the candidate remains closed and manifold.
3. Repeat on closed manifold corners with valence four through eight, including a rotated mesh. Confirm the higher-valence cap is center-fanned into planar triangles and the perimeter remains selected.
4. On one cube, select opposite corners using touch Add to Selection. Confirm both bevel in one preview and one Apply/Undo/Redo transaction. Repeat with two separated mesh components. Cancel another preview after changing the amount and confirm exact source geometry and selection restoration with no undo entry.
5. Select adjacent corners or corners whose affected neighborhoods share vertices, edges or faces. Vertex Bevel must reject without changing positions, faces or selection. Also test an open fan, non-manifold source, non-planar/concave incident face, and valence nine; each must reject unchanged.
6. Confirm the original one-segment flat chamfer remains unchanged and that Edge Bevel and Face Bevel behavior is unaffected.

### Desktop — Chrome / Edge (deferred)
Repeat the same single/multiple-corner, numeric amount, cap selection, Apply/Undo/Redo/Cancel and unsafe-topology checks using Shift-click for additive selection. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.102 — Segmented/profiled Vertex Bevel

### Android — Chrome / Samsung Internet (pending)
1. Enter Edit Mode and Vertex Select. On a closed cube select one corner and start Bevel. Confirm the default one-segment result remains the same flat triangular chamfer.
2. Increase Segments to 2, 4 and 8 using the mobile pad. Confirm the segment count and preview update. Try Profile 0, 0.50 and 1; confirm the corner surface changes from concave through rounded to convex.
3. Try amounts 0.01, 0.25 and 0.95. The live amount/width must update, the cap perimeter must remain selected, and the complete mesh must pass Validate Mesh.
4. Repeat on closed valence-four-through-eight fans, including a rotated high-valence mesh. For valence five through eight, confirm the safety message identifies the reduced 25% profile amplitude. Every bevel band should remain closed and triangulatable.
5. Select two opposite/disjoint cube corners with Add to Selection and Bevel them together. Confirm one preview, one Apply and one Undo/Redo transaction. Cancel another preview after changing amount, segments and profile; the original geometry and selection must return exactly.
6. Select adjacent or overlapping corners and test open, non-manifold, warped/concave and valence-nine fixtures. Every unsupported selection must reject without changing source positions, faces or selection.
7. Confirm Edge Bevel and Face Bevel retain their existing segment/profile behavior.

### Desktop — Chrome / Edge (deferred)
Repeat the same single/disjoint-corner, amount, 1–8 segment, profile 0/0.50/1, high-valence safety, Apply/Undo/Redo/Cancel and unsafe-rejection checks using Shift-click for additive selection. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.103 — Vertex and Edge Scene Explorer selection

### Android — Chrome / Samsung Internet (pending)
1. Open the **List** tab and expand the active object. Confirm its V/E/F counts and the three **Vertices**, **Edges** and **Faces** groups appear.
2. Expand **Vertices**. Confirm numbered vertex rows show XYZ coordinates. Tap a row from Object Mode; Bl3nd must activate the mesh, enter Edit Mode, switch to Vertex Select and highlight the exact vertex.
3. Expand **Edges**. Confirm numbered edge rows show the two endpoint vertex IDs. Tap a row; Bl3nd must switch to Edge Select and highlight the exact edge.
4. Expand **Faces** and confirm the existing face rows still show vertex counts and select the requested face in Face Select.
5. From each element mode, enable **Add to Selection** and tap another row. Confirm both elements remain selected; tap an already-selected row again to remove it. Switching among Vertex/Edge/Face rows must change the selection mode without stale highlights or an incorrect object target.
6. Search `Vertex 003`, `Edge 004` and `Face 006` and confirm the exact matching row is exposed, including when its group was collapsed. Search a bare number and confirm it continues to target a face. Search an object name and confirm its groups remain available.
7. On a dense mesh, expand lists with more than 250 entries. Confirm the UI caps each element type at 250 visible rows and search can narrow to a specific element without freezing or rendering the full list.

### Desktop — Chrome / Edge (deferred)
Repeat the same object, vertex, edge and face selection and typed-search checks. Use Shift-click to add/remove elements, confirm mode changes and verify the correct source mesh remains active. Desktop acceptance remains deferred until a desktop browser is available.


## Scene Explorer object visibility

1. In Object Mode, create at least two objects and open the List tab. Confirm every object row has an eye control and the visible objects show the filled eye state.
2. Tap the eye on one object. Confirm only that object disappears from the viewport, its row remains visible but dimmed, and it is no longer selectable until shown. Its vertex/edge/face groups must not be exposed while hidden.
3. Tap the hidden object's eye again or use **Show Hidden**. Confirm the object returns without changing the current visible-object selection. Hide multiple objects and confirm the button reports the hidden count and restores all of them.
4. Select multiple objects, then hide a selected non-active object. Confirm the active object and remaining selection stay unchanged. Hide the active object while in Edit Mode; confirm Bl3nd returns to Object Mode and activates another still-visible selected object, or clears the active selection if none remain.
5. Use Undo and Redo after a hide, an individual show and Show Hidden. Confirm visibility, active object and selection restore consistently. Reload the page and confirm visibility survives local scene recovery.
6. Search Command Search for **Show Hidden Objects** and confirm it restores all hidden objects. In Edit Mode, confirm the command is not offered as an Object Mode action. Repeat the touch visibility control at narrow phone width and verify the row remains easy to tap.


## Object Mode duplicate and move

1. In Object Mode, create two different meshes and select both (desktop Shift-click; on mobile use Multi). Trigger **Duplicate Selected Objects** from Command Search, or press `Shift+D` on desktop. Confirm both copies become the selected group and the Move modal starts immediately.
2. Drag the copies away from the originals. Test free movement, `X`/`Y`/`Z` constraints and numeric distance input. Confirm the existing modal readout and gizmo remain available. Press `Enter`; exactly one Undo must remove both copies and restore the original selection, while Redo restores the moved copies.
3. Repeat and press `Esc`. Confirm all duplicate objects disappear and the original scene, selection and transforms are restored with no new Undo step.
4. Duplicate one mesh that has Mirror/Subdivision/Solidify modifiers. Confirm the duplicate shows the same evaluated shape. Edit the duplicate in Edit Mode after applying the Move; verify the original mesh topology remains independent. Confirm modifier cards/settings are independently editable.
5. Duplicate an already duplicated object and confirm names remain unique and readable. Confirm hidden objects are not included, and Shift+D is not intercepted while in Edit Mode or when Ctrl/Alt/Meta browser modifiers are held.
6. Repeat the mobile route using Command Search. Confirm the Move preview controls remain reachable after the properties drawer minimizes, and Undo/Redo and local reload recovery retain the final committed scene.

### Desktop — Chrome / Edge (deferred)
Repeat the `Shift+D` path with one and multiple selected objects. Verify pointer drag, axis constraints, numeric input, Escape, one-step Undo/Redo and independent mesh/modifier data. Desktop acceptance remains deferred until a desktop browser is available.


## Object Mode rename

1. In Object Mode, select an object and press `F2` on desktop. Confirm a name prompt starts with the current name. On mobile, open Command Search and choose **Rename Active Object**.
2. Enter a new name and confirm. Verify the object row updates immediately in Scene Explorer and the active object remains selected. Refresh the page and confirm the committed name is recovered locally.
3. Rename another object to an existing name. Confirm Bl3nd assigns the next available Blender-style numeric suffix (for example, `Cube.001`) without changing the other object's name.
4. Confirm blank/whitespace-only input is rejected without changing the name, and Cancel leaves the scene and Undo history unchanged. Enter the current name and confirm it is a no-op.
5. Rename a non-active object directly from its row's pencil button. Confirm the row updates without changing the active selection. Repeat on a hidden row; it remains hidden and can still be renamed without first showing it. In Edit Mode, confirm the row pencil is not offered.
6. Undo a successful rename once and confirm the old name returns; Redo restores the new name. Confirm F2 is only handled in Object Mode and does not intercept browser-modified shortcuts.

### Desktop — Chrome / Edge
Repeat F2, the object-row pencil, renaming a non-active and hidden object, duplicate-name suffixing, cancel, blank input, Undo and Redo using a physical keyboard/mouse. Desktop acceptance remains deferred until a desktop browser is available.

## Scene Explorer object-row readability

1. Open List on a phone-sized viewport with several objects and long names. Confirm every object name appears on the first line and its `V · E · F` counts appear directly beneath the name, not on the far right of the row.
2. Confirm the object name has enough width to remain readable beside the expand, rename and visibility controls. Long names may truncate, but tapping/pressing the object row should still expose its full name to assistive technology and the desktop hover tooltip.
3. Confirm selected/active/hidden row states remain visible and the pencil, eye and expand controls remain individually tappable. Renaming from the pencil must update the first line without changing selection.
4. Confirm the same two-line hierarchy is legible in desktop Chrome/Edge and that expanded Vertex/Edge/Face rows retain their existing layout.



## v0.1.110 — Object Mode bulk selection from Scene Explorer

### Android — Chrome / Samsung Internet (pending)
1. In Object Mode, create at least three visible objects and one hidden object. Open List. Confirm compact **All / Invert / None** controls appear below search.
2. Tap **All**. Confirm every visible object becomes selected, the hidden object remains unselected, the active object remains valid, and the mobile Multi button/count update.
3. Tap **Invert**. Confirm the previously unselected visible objects become selected and the previous selection is cleared. Repeat when all visible objects are selected; the result should be an empty selection with no invalid active object.
4. Tap **None**. Confirm the selection count becomes zero and no object remains active. Select one object again and confirm G/R/S acts only on the new selection.
5. Confirm All disables when every visible object is already selected, None disables when nothing is selected, and all three controls disappear in Edit Mode. With all objects hidden, the controls remain hidden until an object is shown.
6. Use Command Search for Select All Objects, Invert Object Selection and Deselect All Objects. Confirm they are available only in Object Mode and match the List controls.
7. Refresh and confirm the final committed object selection restores consistently. Selection-only actions must not create geometry Undo steps.

### Desktop — Chrome / Edge (deferred)
Repeat visible/hidden, All/Invert/None, active-object, Multi count, G/R/S, Command Search, mode-scope and reload checks. Desktop acceptance remains deferred until a desktop browser is available.

## v0.1.112 — Scene Explorer lock icon refinement

### Android — Chrome / Samsung Internet (pending)
1. In Object Mode, open List and inspect any unlocked object: its lock control must be a hollow outline, not an emoji or filled glyph.
2. Tap the lock. Confirm the icon changes to a solid filled lock; tap again and confirm it returns to the hollow outline.
3. Confirm Rename, Lock and Visibility controls sit closer together while each retains a reliable tap target.
4. Repeat with a hidden object and confirm the icon state and rename/visibility behavior remain clear. Locking behavior, selection filtering, Undo/Redo and persistence must remain unchanged.

### Desktop — Chrome / Edge (deferred)
Repeat the outline/filled state toggle and spacing check with mouse input. Confirm lock/unlock still works with keyboard focus and accessible labels.

## v0.1.111 — Per-object selection lock

### Android — Chrome / Samsung Internet (pending)
1. In Object Mode, create three objects and select two with Multi enabled. Open List. Confirm each row has a separate lock control beside Rename/Visibility.
2. Lock the active selected object. Confirm it immediately loses its active/selected highlight and the other selected object becomes active. The locked object remains visible in the viewport and remains listed.
3. Try tapping the locked object in the viewport, its name row, or an expanded Vertex/Edge/Face row. It must not become selected or enter Edit Mode. The lock icon and accessible label should explain that selection is locked.
4. Lock a secondary selected object. Confirm only it is removed from the group. Use All and Invert; both must skip locked objects. None clears the remaining unlocked selection normally.
5. Hide a locked object, then unlock it from its row while hidden. Confirm unlocking does not reveal or automatically select it. Show it and select it normally.
6. Use Command Search → Lock Active Object Selection and Unlock All Objects. Confirm the latter unlocks every object without changing the current selection; unlocking never auto-selects an object.
7. Undo/Redo a lock and unlock operation. Refresh and confirm each object's lock state and the resulting selection are restored from local scene recovery. Confirm transforms and duplicate/delete actions affect only unlocked selected objects.
8. Enter Edit Mode on an unlocked object. Confirm row lock controls are hidden. Return to Object Mode to lock/unlock objects.

### Desktop — Chrome / Edge (deferred)
Repeat viewport and Scene Explorer selection rejection, hidden-row unlock, bulk-selection filtering, Command Search, Undo/Redo and reload persistence with mouse/keyboard. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.113 — Separate Selected Faces

### Android — Chrome / Samsung Internet (core operation confirmed by owner)
1. Open Scene → **Help & controls** → **Separate Faces** and confirm the Face Select, `P` shortcut and mobile Command Search instructions are readable. Create a cube, enter Edit Mode and confirm Face Select is active. Deselect the default full selection, then select one face. Open Command Search and choose **Separate Selected Faces**.
2. Confirm Bl3nd returns to Object Mode, creates a second object named with the next available `.001` suffix, keeps the unselected faces in the original, and selects the new object. Scene Explorer must show both objects with their own V/E/F counts.
3. Move the new object away. Confirm the original cube remains intact and the separated face moves as an independent object. Rotate and scale it too; the original must not deform. Enter Edit Mode on the separated object and confirm its face remains selected and editable.
4. Undo once. Confirm the separated object disappears and the original mesh, selection and Edit Mode state return exactly. Redo restores the two-object result. Refresh and confirm the committed separated objects recover locally.
5. Repeat with two non-adjacent selected faces. Both must transfer together into one new object and remain independently editable. Repeat with a mesh that has modifiers; the source and separated object must each retain an editable, independently evaluated modifier stack.
6. Try separation with Vertex Select and Edge Select; each must explain that Face Select is required and leave the scene unchanged. Try with no selected faces and with every face selected; each must reject safely without creating an empty mesh or changing Undo history.
7. Confirm `P` is reserved for this command only in Edit Mode and does not intercept Object Mode or browser-modified Ctrl/Meta/Alt+P shortcuts. Command Search must expose the action only in Edit Mode.

### Desktop — Chrome / Edge (deferred)
Repeat the `P` shortcut, multiple disconnected faces, independent G/R/S movement, modifier retention, Undo/Redo, reload recovery and safe-rejection cases. Desktop acceptance remains deferred until a desktop browser is available.


## v0.1.114 — Direct Separate Faces controls

### Android — Chrome / Samsung Internet (pending)
1. Enter Edit Mode and switch to Face Select. Confirm a **Separate** action appears directly in the mobile bottom actionbar without opening Command Search.
2. Select one face and tap **Separate**. Confirm the same split result as the `P` shortcut: the selected patch becomes a new object, the source retains the other faces, and the new object is selected in Object Mode.
3. Return to Edit Mode and open the Scene/Properties panel. In **EDIT MESH**, confirm **Separate Faces · P** is a visible direct button. Use it to separate another face selection.
4. Switch to Vertex Select and Edge Select. Confirm the mobile quick action hides and the panel button disables; return to Face Select and confirm the button becomes available again.
5. Confirm Command Search → Separate Selected Faces still works as an optional alternative and all three routes call the same undoable operation.

### Desktop — Chrome / Edge (deferred)
Open the Scene panel → **EDIT MESH** and use **Separate Faces · P** with a face selection. Confirm the button is disabled in Object, Vertex and Edge modes, enabled in Edit/Face Select, and matches the `P` shortcut and optional Command Search route.

## v0.1.115 — Separate Selection in Vertex and Edge Modes

### Android — Chrome / Samsung Internet
1. Create a cube, enter Edit Mode and choose Vertex Select. Confirm the Scene → EDIT MESH **Separate Selection · P** button and the mobile **Separate** action are both available without opening Command Search.
2. Select all four vertices of one face. Separate from the mobile actionbar, then undo and repeat using the Scene panel button and `P`. Every route must create one new object with the face, keep the other five faces in the source, duplicate the shared cut-boundary vertices and finish in Object Mode with the new object selected.
3. Move the new object away; the source must not deform. Undo restores the original edit state; Redo restores the two-object result; refresh restores the committed result.
4. In Vertex Select, select two adjacent complete face vertex sets and separate them together. Try a partial face and a complete face plus an unrelated selected vertex; both must reject without changing geometry or selection.
5. Switch to Edge Select. Select all four boundary edges of one face and separate. Repeat with two adjacent complete face boundaries. Try an incomplete boundary path and a complete boundary plus an unrelated extra edge; both must reject unchanged.
6. Recheck Face Select separation. Direct panel/mobile controls remain available in all three Edit selection modes and hide/disable in Object Mode. `P` and Command Search remain the same optional routes.

### Desktop — Chrome / Edge (deferred)
Repeat the Vertex/Edge complete and rejection cases with click and Shift-click. Confirm direct Scene panel, `P`, Command Search, independent objects and one-step Undo/Redo.

### Safety boundary
This release infers complete face polygons from Vertex/Edge selections. It does not detach arbitrary loose vertices or edges. Partial faces, open paths, unrelated selected elements, malformed/non-manifold topology and full-mesh selections must reject without mutating the source.



## Automatic WebGPU renderer with WebGL2 fallback — v0.1.116 (browser acceptance pending)

### Android — Chrome / Samsung Internet
1. On a device/browser that exposes WebGPU, open Bl3nd and wait for startup. The System panel's **Renderer** row and the ready status must report **WebGPU** only after renderer initialization succeeds. The loading overlay must not disappear before the renderer is initialized.
2. Add a cube and a plane. Orbit, pan and zoom with touch; switch Perspective/Orthographic; resize or rotate the device. Grid, axes, lights, shadows, object outlines, face/edge/vertex overlays and the transform guide must remain visible and correctly aligned.
3. Test Object/Edit Mode selection, Scene Explorer selection, Move/Rotate/Scale, snapping, proportional editing, Bevel, Extrude, Inset, Loop Cut, Separate Selection, modifier evaluation, stage preview, Undo/Redo and local scene recovery. No feature may assume a WebGLRenderer-only property that is absent on WebGPURenderer.
4. Import a GLB and export it again. Confirm materials, object transforms and evaluated modifiers remain visible and the exported file is non-empty.
5. Repeat in a browser/profile where WebGPU is unavailable or disabled. Startup must fall back to **WebGL2**, identify that actual backend in System, and preserve the existing modeling, import/export and touch workflows. A WebGPU initialization failure must not leave a half-created canvas, duplicate renderer, stuck loading overlay or unusable viewport.

### Desktop — Chrome / Edge (deferred)
Repeat the WebGPU path on a supported GPU and the WebGL2 fallback with WebGPU disabled/unavailable. Include multi-object selection, orthographic/perspective conversion, modifier previews, large-scene orbit/resize, import/export and renderer disposal/reload. Record actual backend labels and any console/GPU validation errors.


## v0.1.117 Sculpt brush foundation

### Android / touch acceptance
1. Start with a mesh and add Edit Mesh → Subdivide cuts so the cage has enough vertices for a visible brush footprint. Return to Object Mode and select that mesh. Disable every enabled modifier; Sculpt intentionally edits only the base cage.
2. Open the Sculpt panel, choose Draw, set a moderate radius/strength, enable Sculpt, and drag directly across the visible active mesh. The preview should follow the pointer; releasing should leave the deformed mesh and create exactly one Undo step. Turn Sculpt off and confirm one-finger orbit/two-finger pan/zoom return.
3. Undo the stroke and confirm the exact source shape returns. Redo and confirm the sculpt returns. Perform a second stroke and verify it is a separate single Undo step.
4. Choose Smooth, make a stroke over the same subdivided area, and confirm the surface relaxes without changing vertex/edge/face counts. Change radius and strength and confirm the displayed values track the controls.
5. Start a stroke then press Escape or trigger pointer cancellation; confirm the preview disappears and no undo entry is added. A stroke must not continue when another pointer is used.
6. Try sculpting with an enabled modifier and confirm Sculpt Mode is refused with a clear message. Disable it and confirm sculpting resumes on the editable base surface. Check that a nearer different object blocks painting through it.
7. Confirm the System → Renderer row still says WebGPU on the owner’s WebGPU-capable mobile browser. Separately force WebGPU unavailable where possible and verify the WebGL2 fallback. Desktop Chrome/Edge remains deferred.

### Desktop acceptance (deferred)
Repeat the same Draw/Smooth, radius/strength, Escape, Undo/Redo, active-modifier guard and occlusion checks with mouse input. Confirm right/middle/scroll camera input is blocked while Sculpt is on and restored when it is off.

### v0.1.124 — localized topology release/commit path (historical foundation)
1. In Object Mode with modifiers disabled, open List → Sculpt and enable **Live Local Detail**. Use a subdivided cube, choose Draw, and make one short stroke. In the current v0.1.127 release, confirm the private preview may refresh during movement; the final validated topology candidate must still be recomputed and committed on release.
2. Inspect the result: only oversized edges near the stroke should gain split points and new faces; distant source polygons should remain unchanged. Repeat with Smooth and Grab. With X symmetry enabled, confirm equivalent local detail appears on the mirrored side.
3. Confirm one Undo restores both the brush deformation and all added topology; Redo restores both. Refresh and confirm the committed result is recovered. Cancel while the worker is running and confirm the uncommitted stroke is discarded.
4. Repeat on an open surface; existing boundary edges should remain open, with no new non-manifold edges. Try a dense mesh/long stroke and confirm a safe-budget skip still applies the brush deformation without adding partial topology.
5. Turn Local Detail off and verify strokes preserve their original topology. Use the separate Voxel Remesh button to confirm whole-object remeshing remains available.

### Known first-pass limits
Localized detail attempts conservative short-edge collapse on eligible interior triangle edges before splitting oversized edges near the stroke path. Boundary, polygon and ambiguous/non-manifold neighborhoods are skipped. Very large mesh/stroke combinations can skip topology refinement under explicit mobile safety budgets. Manual Voxel Remesh remains a separate whole-object operation. Symmetry reflects local refinement paths but does not weld unrelated source seams. Texture/displacement brushes and multi-brush stamping remain unimplemented.


### v0.1.125 — pause-triggered in-stroke local-detail preview (superseded by v0.1.127)
1. Earlier releases showed a private topology preview after a short pointer pause. The current release replaces that pause-only behavior with bounded live refresh; use the v0.1.127 steps below for current acceptance.

### v0.1.127 — bounded continuous live local-detail preview
1. In List → Sculpt, enable **Live Local Detail**. Use a subdivided cube and a medium Draw brush. Begin a stroke and keep moving continuously; nearby oversized edges should appear in a temporary preview while the finger/mouse is still moving, without requiring a pause.
2. Keep moving through several seconds of stroke input. Confirm the preview follows the newest path, distant regions remain unchanged, and an older worker result never flashes back over a newer brush preview.
3. On a dense mesh, move faster than the preview cadence. Confirm pointer samples are coalesced, no more than one local-topology worker runs at a time, and the newest queued sample is processed when the active worker finishes. The brush itself must remain responsive.
4. Release. Confirm the final candidate is recomputed and committed once; one Undo restores the exact source and Redo restores the sculpt + local topology. Refresh and verify committed-scene recovery.
5. During a live preview, use Cancel Stroke or Escape. Confirm source geometry returns, pending worker work is cancelled, and no Undo entry is created. Repeat immediately after release while final localized-detail work is pending.
6. Turn Live Local Detail off and confirm ordinary brush preview/commit is unchanged. In a browser without module Workers, the brush must remain usable and safely skip live topology previews. Desktop Chrome/Edge remains deferred.

### Known live local-detail limits
Preview starts are bounded to one per 180 ms cadence and only one worker may run at a time. New samples invalidate the active result and coalesce into one latest pending payload; if a worker takes longer than the cadence, the newest queued candidate starts when it settles. The final stroke is still recomputed and topology-validated on release before the single Undo transaction. This increment only splits oversized edges; edge collapse/redistribution and scalable sculpt history remain planned.


### v0.1.126 — explicit Sculpt Cancel
1. Enter Sculpt Mode and start a stroke with Live Local Detail enabled. Confirm **Cancel Stroke** appears in the Sculpt panel and **Cancel** appears temporarily in the mobile bottom actionbar.
2. On a touch device, keep the drawing finger on the viewport and tap the bottom-bar **Cancel** with a second finger. Confirm the preview returns to the source and no Undo entry is created. Release the first finger and confirm it does not commit afterward.
3. Repeat with the drawer open and tap the panel's **Cancel Stroke** control. On desktop, repeat with Escape. Each route must terminate the debounce/preview worker, discard temporary geometry and preserve the original source mesh.
4. Release a Local Detail stroke and immediately tap **Cancel** while the final worker is running. Confirm the pending topology result is discarded and no partial geometry is committed. Undo must continue to restore completed strokes as one operation.
5. Confirm the Cancel controls are hidden when no stroke or localized-detail job is active, and Sculpt/List remain available in the compact actionbar. Manual Voxel Remesh retains its separate Cancel control.


### v0.1.128 — compact Sculpt help and conservative local density balancing
1. Open List → Sculpt. Confirm the panel shows a single closed-by-default **Help & sculpting** row and no long explanatory paragraphs between the controls. Open it and verify the Brushes, Mirror symmetry, Live Local Detail, Voxel Remesh and Requirements & limits topics appear; close it and confirm the panel is compact again.
2. Confirm brush buttons, mirror axes, Radius, Strength, Live Local Detail, Voxel resolution and Voxel Remesh remain directly available without opening Help. The mobile layout should not require horizontal scrolling.
3. On a closed triangulated mesh with a deliberately very short interior triangle edge near the brush path, enable Live Local Detail and make a short stroke. Confirm eligible short interior edges can be collapsed and oversized nearby edges can be split in the same private candidate; the final result must pass topology validation.
4. Repeat around an open boundary and a polygon-face region. Confirm boundary edges and edges inside non-triangle polygon faces are not collapsed. Unsafe/inverted or ambiguous candidate edges must be skipped without partial topology changes.
5. Confirm Cancel/Escape still discards the preview, release creates one Undo step, Undo restores the source exactly, Redo restores the result and refresh recovers the committed scene. The owner reports v0.1.127 live preview appears to work on Android; this local-density adjustment still needs live-device acceptance. Desktop Chrome/Edge remains deferred.


### v0.1.130 — readable Undo/Redo history timeline
1. Make at least four different edits: Add Cube, move/rotate an object, add or adjust a modifier, and complete a Sculpt stroke. Open the new **History** panel tab. Confirm the list uses readable action names rather than internal command IDs and shows a time for each newly recorded change. Move should include the object name (or selected object names), Edit Mode transforms should include the object and affected vertex count, and mesh/modifier operations should identify their target object (for example, Face Bevel · Head, Loop Cut · Body or Extrude · Head).
2. Confirm the **CURRENT** state is visibly highlighted. The **Earliest saved state** row and older applied entries should offer **UNDO TO HERE**; newer redo-branch entries should offer **REDO TO HERE**. The Undo/Redo counts and storage type should agree with the header buttons.
3. Tap an earlier action, such as Add Cube. Confirm the visible scene returns to the state immediately after that action, the current marker moves, earlier steps remain Undoable, and later steps remain Redoable. Use a later row to jump forward again.
4. Refresh while positioned between steps. Confirm the scene and the exact Current marker recover. Open History and verify both the earlier and later branches remain visible and can still be selected.
5. Jump backward, make a different edit, and confirm the old future branch disappears. Refresh and verify only the new branch remains. Ordinary Undo/Redo buttons and keyboard shortcuts must continue to move one step at a time.
6. Attempt history navigation during an active transform, Sculpt stroke, voxel remesh, mesh modal or modifier evaluation. It must be blocked until the operation is committed or cancelled. Repeat on Android and confirm all six tabs remain touchable without horizontal scrolling. Desktop Chrome/Edge remains deferred.

### v0.1.129 — persistent compressed Undo/Redo history
1. With OPFS available, create or open a scene, perform at least three edits including one Sculpt stroke (Live Local Detail may be on), and confirm each completed command remains one Undo step. The Undo/Redo button accessible labels should show the available step counts; their tooltips should report history storage and whether it is on this device or session-only.
2. Refresh the page. Confirm the same scene recovers, then Undo each of the prior commands in reverse order and Redo them. In particular, the Sculpt stroke and its local topology must restore together as one step. Refresh again after an Undo and confirm the Redo position also survives.
3. Undo one or more steps, make a different edit, and confirm the abandoned Redo branch is removed. Refresh and confirm only the new branch remains usable.
4. Create enough edits to reach the device's history limits. Confirm the oldest entries are evicted first, current Undo/Redo still works, and storage remains bounded. On a deliberately low-budget test harness, an oversized command must clear the stale chain and clearly report that its Undo step was not retained rather than allowing a misleading Undo.
5. Use System → Local Saved Work → **Clear saved work & start fresh**. Confirm both the recovered scene and persisted Undo/Redo history are removed. A fresh cube should appear and Undo should have no prior-scene entries.
6. Repeat in a browser/profile without OPFS. Confirm the bounded in-memory history works for the current session and the UI identifies it as session-only; it is not expected to survive a reload. Desktop Chrome/Edge remains deferred.

### v0.1.129 — history storage limits and recovery behavior
History uses gzip-compressed OPFS snapshots when both CompressionStream and DecompressionStream are available, otherwise OPFS stores plain JSON. Snapshot pairs are committed as one command entry; the manifest records only complete disk-backed pairs. Any invalid/missing snapshot pair invalidates the full persisted chain, preventing Undo from jumping across a missing step; unreferenced snapshot files are cleaned at startup. Mobile budgets are 12 Undo entries, 112 MiB aggregate storage, 64 MiB maximum raw snapshot and 12 MiB memory fallback; PC budgets are 40 entries, 384 MiB aggregate, 192 MiB maximum raw snapshot and 48 MiB memory fallback. SceneDocument serialization still allocates its complete JavaScript snapshot before the compression stream, so very large snapshot generation is not yet chunked.


### v0.1.131 — confirm before replacing a Redo branch
1. Make at least four edits, open History, and jump backward so at least two later actions remain in Redo. Start a visible edit such as Add Cube or Move. Confirm a native confirmation appears before scene/model state changes; it identifies the requested action and the exact number of newer Redo steps that would be removed.
2. Choose **Cancel**. Confirm the requested edit does not run, the restored scene is unchanged, the History current marker remains at the same step, and every later Redo row remains available. Refresh and verify the same branch is still present.
3. Repeat and choose **Continue**. Confirm the action commits once, the old Redo rows disappear only after the successful action, and one Undo returns to the restored point. Redo restores the new action. Refresh and verify the new branch persists.
4. Confirm camera navigation, object/element selection, opening History, moving within the History timeline, ordinary Undo and ordinary Redo do not ask to discard history. These operations must preserve the current branch.
5. Start a Move/Rotate/Scale, Bevel, Loop Cut, Extrude or Inset modal while a Redo branch exists. Change the preview, then Apply. The branch warning should appear before the commit. Choosing Cancel must leave the modal preview active so it can still be adjusted or Esc-cancelled; Esc-cancelling the modal must not prompt or discard Redo. Choosing Continue applies one action and replaces the future branch.
6. Choose a GLB/GLTF/OBJ/STL file after jumping backward. Cancel the branch warning and confirm nothing imports; then repeat and Continue. Confirm the imported mesh appears as one **Import Model · filename** history step. Undo removes the import, Redo restores it, and refresh preserves the resulting history. Repeat on Android. Desktop Chrome/Edge remains deferred.


### v0.1.134 — worker-based persistent History restore (owner-confirmed PC + mobile, 2026-11-30)
1. On Android and desktop Chrome/Edge, create a dense mesh, make several distinct edits, refresh, then Undo and Redo repeatedly. Confirm the restored scene, object names, selection sets and History CURRENT position match each saved step.
2. Open History and jump to a distant earlier entry and a later Redo entry. Confirm the OPFS File is decoded in the module Worker, the viewport stays responsive during inflation/parse, and the same stored history chain remains available after another refresh.
3. Repeat with the app offline after the release has been installed once. Confirm both worker modules are available from the versioned service-worker shell.
4. In a test browser without module Worker support, confirm the legacy main-thread fallback still restores snapshots. A corrupt/truncated saved snapshot must reject restore and invalidate the broken chain rather than display partial scene data. The owner confirmed the v0.1.134 Worker restore works on PC and mobile on 2026-11-30.

### v0.1.136 — object-level PBR material controls

1. Select the starter cube in Object Mode and open **Scene → MATERIAL**. Change **Base Color** with the color picker. Confirm the viewport updates after the picker closes. Press Undo and Redo; the previous and new colors must return exactly.
2. Move **Roughness** from near 0 to near 1, releasing the slider after each adjustment. Confirm specular highlights broaden as roughness increases. Move **Metalness** from 0 to 1 and confirm the material becomes more metallic. Each completed slider adjustment must create one readable **Adjust Material · Cube** History entry, not a stream of entries while dragging.
3. Add a second primitive, select it and change its Base Color/Roughness/Metalness. Reselect the first object and confirm its values remain independent. Undo/Redo the second object's changes and confirm the correct target is restored.
4. Refresh the page. Confirm local scene recovery preserves each object's color and PBR values. Use Undo/Redo and jump to earlier/later History rows; the exact material values for each restored step must match the row's scene state.
5. On Android Chrome, open **More → Scene** and repeat the picker and both slider controls. Confirm the Scene panel scrolls normally, the controls have usable touch targets and the actionbar does not cover them. Change a slider, release it, then immediately Undo/Redo from the header.
6. With no selected object, confirm material controls are disabled. If testing a color-only material, Base Color should remain available while Roughness and Metalness are disabled. For objects with multiple color-capable material slots, confirm one object-level edit applies the shared values to every slot.
7. Confirm the Scene help hub describes the shared-slot scope and that ordinary transforms, mesh selection, modifiers and material changes continue to have separate Undo entries. Desktop Chrome/Edge and Android browser acceptance should be recorded independently.

### v0.1.135 — cooperative atomic SceneDocument restore
1. On Android and desktop Chrome/Edge, create a multi-object scene with at least one dense mesh, edit it several times, refresh, and confirm the scene, transforms, modifiers, visibility, active object, multi-selection, Edit Mode selection sets and History CURRENT marker are restored exactly.
2. Trigger several Undo/Redo actions and direct History jumps across distant entries. During a dense restore, interact with a non-destructive panel control or scroll History; each mesh's vertex/edge/half-edge/face hydration and render-buffer generation must yield in bounded batches so the browser can process input between them.
3. While restore is running in a test harness, abort its signal or force a staged mesh preparation error. Confirm the currently visible scene and selection remain unchanged, staged geometry/material resources are disposed, and the History current index does not advance.
4. Confirm successful restore changes all scene objects, cursor/mode/pivot/name counter and selection in one synchronous scene swap; no partially restored object list is visible. Repeat with a snapshot containing no objects and with hidden/locked objects.
5. Go offline after the release is installed once and verify `CooperativeRestore.js` loads from the versioned service-worker shell. Confirm one unusually large single n-gon remains a documented synchronous triangulation hot spot rather than silently claiming fully non-blocking restore.

## v0.1.155 — editable Ground shadow receiver

1. Start with the default cube at the world origin. Open **Add → Surface → Ground**. Confirm a broad, matte square floor appears beneath the cube without reframing or zooming the viewport; the starter cube should sit just above the surface. The default footprint is 20 × 20 world units.
2. Select Ground in List. Confirm the Scene panel exposes **GROUND SETTINGS → Size** only for this object. Set values at the minimum (4), a middle value (for example 40) and maximum (200); verify the footprint grows/shrinks uniformly and the slider never leaves its bounds. Test Undo/Redo after each completed size change.
3. Select the starter cube and confirm the Ground receives ordinary material controls. Select another mesh, a camera or a light and confirm Ground Settings is hidden/disabled. Rename, hide/show and delete Ground from List; Undo each action and confirm it restores correctly. G/R/S and numeric Transform fields should move/rotate/scale it like an ordinary object.
4. Select or add a Point light. Enable **Cast Shadows** and place it above/aside from the cube so the cube blocks the light onto Ground. Confirm there is a distinct cube-shaped shadow on the floor. Turn Cast Shadows off: the projected shadow should disappear, while light-driven shading on the cube remains. Repeat with a Spot light aimed toward the cube and Ground. A darker face alone is not a successful shadow test.
5. Repeat the visual check on Android WebGPU and desktop WebGL2 where available. Check Low/Standard/High quality, Bias, Normal Bias and Radius for shadow acne, detached contact shadows, softness and frame time. Record which renderer/backend was actually used; do not infer WebGPU/WebGL2 parity from a successful startup label.
6. Reload after adding/resizing Ground and changing its material/transform/visibility. Confirm the floor is recovered with the same size and world placement. Undo/Redo after reload should preserve the normal history chain. Duplicate Ground and verify the duplicate also receives shadows and can be independently resized.
7. Enter Edit Mode on Ground. It should present one quad (4 vertices, 4 edges, 1 face) using the existing mesh tools. No terrain subdivision, collision, water, plant/structure assets or environment hierarchy is included in this increment.

Acceptance distinction: a cast shadow is confirmed only when a projected occlusion shape is visible on Ground and disappears when Cast Shadows is disabled. Surface brightness changes caused by moving a light do not count.



## v0.1.157 — editable Water environment surface
1. Open Add → Surface → Water. Confirm a separate glossy blue-green plane appears near the 3D Cursor and is selected in Object Mode. Add Ground too and verify both surfaces remain separate scene objects; there should be no accidental merge or shared transforms.
2. Select Water in List and change its Size from the Scene Water Settings control at the lower and upper bounds (4 and 200). Confirm the square footprint changes without changing its Z scale or XY aspect ratio. Also test G/R/S, material controls, hide/show, rename, duplicate and delete.
3. Confirm Water receives a Point/Spot cast shadow on the tested browser when enabled. The surface remains a simple PBR material: do not expect animated waves, refraction, environment reflections, shorelines or fluid dynamics.
4. Undo/Redo Water creation and resize; refresh with Water present and confirm its type, size, transform, material and visibility recover. Restore an older v0.1.156 scene without Water metadata and confirm Ground and regular mesh objects remain unchanged.
5. Confirm the v0.1.156 Ground presets remain Base Color/Roughness looks only. Grass/Sand/Concrete/Asphalt/Snow do not yet add image/procedural texture detail. Cross-device WebGPU/WebGL2 acceptance remains separate.


## v0.1.158 — blockout structures
1. Open Add → Surface → Structure → Wall. Confirm a selected editable box wall appears with its base aligned to the Ground plane. Repeat for Platform and Pillar; each is a separate normal mesh object, not fused to Ground or Water.
2. Select each structure in List and adjust Width (X), Depth (Y) and Height (Z) to both limits (0.25 and 50). Confirm proportions change on the matching local axis and the range remains bounded. Test G/R/S, material edits, rename, hide/show, duplicate and delete.
3. Place a Point/Spot light so the structures cast visible shadows onto Ground and/or Water when Cast Shadows is enabled. Confirm every structure both casts and receives shadows. Verify structure changes do not alter Ground/Water types or dimensions.
4. Undo/Redo creation and each dimension change; refresh with all three structure types present and confirm type, dimensions, transforms, materials and visibility recover. Duplicate each type and confirm it retains its structure kind and dimension controls.
5. Enter Edit Mode on each structure and confirm ordinary editable box topology (8 vertices, 12 edges, 6 faces). This is blockout only; wall openings, stairs, architectural profiles and decorative detail are not included.


## v0.1.158 Ground preset integration regression
1. Select Ground and confirm Scene → Ground Settings displays Surface Preset. Select each of Neutral, Grass, Sand, Concrete, Asphalt and Snow; confirm Base Color and Roughness update, while no detailed texture pattern is generated.
2. Change Base Color/Roughness manually and confirm the preset switches to Custom. Undo/Redo should restore both the material values and preset identity.
3. Duplicate Ground and reload the scene. Confirm the selected preset or Custom identity persists on both source and duplicate. Older snapshots without an explicit preset ID should infer a matching preset only when all saved PBR values exactly match; otherwise they remain Custom.


## v0.1.161 — environment surface detail and tree material separation

### Android Chrome / WebGPU
1. Add each tree form from Add → Surface → Trees. Confirm Pine, Oak and Cluster all create successfully; Cluster must no longer fail its vertex budget. Confirm each remains one editable mesh with distinct brown bark and green foliage, including a second foliage shade.
2. Select each tree and adjust Bark Color and Foliage Color independently in Scene → Tree Appearance. Confirm changing one does not recolor the other. Roughness/Metalness under Material should still affect all tree slots. Duplicate, Undo/Redo and reload; confirm the colors and material separation survive.
3. Add Ground and select Neutral, Grass, Sand, Concrete, Asphalt and Snow. Confirm each preset has visible procedural pattern/relief, not only a tint change. Resize Ground and confirm it still receives a Point/Spot cast shadow. Change Base Color manually and confirm the preset becomes Custom without removing its detail map.
4. Add Water. Confirm the glossy surface has static ripple detail and still receives shadows. It is not expected to animate or refract. Resize, transform, duplicate and reload it.
5. Add Wall, Platform and Pillar. Confirm masonry, wood-grain and weathered-stone patterns are visible under light, and all normal dimensions, transforms, shadows, materials, duplication and scene recovery remain intact.
6. Switch between Solid, Material and Rendered shading; inspect close-up and at normal viewport distance. Report any visible tiling, over-strong relief, moiré or frame-rate drop.

### Desktop Chrome / Edge
Repeat the tree form, separate material color, Ground preset, Water ripple and Structure surface checks. Verify WebGL2 fallback as well as WebGPU when available. Confirm the procedural maps do not introduce new startup errors or block Edit Mode operations.

### Scope boundary
Procedural maps are generated locally and use existing mesh UVs. The v0.1.204 scatter tool creates separate editable tree meshes; GPU instancing, foliage animation, wind and LOD are not included.


## v0.1.162 — tree crown contact and bark/foliage assignment

1. Add Pine, Oak and Cluster from Add → Surface → Trees. Confirm Cluster's three crown masses visibly overlap one another and meet the trunk instead of appearing as separate floating clumps.
2. Inspect Pine from below and from the side. The lower cone/crown layer must remain foliage green; only the narrow central trunk should be bark brown. Confirm no broad brown band appears across the base of the foliage.
3. Inspect Oak and Cluster around their lower crown edges. Bark should stay on the narrow trunk envelope only; lower crown triangles must remain foliage even when they sit below the trunk's top height. The second foliage shade may remain visible as facet variation.
4. Change Bark Color and Foliage Color independently. Confirm the trunk remains brown when foliage changes and the crown stays green when bark changes. Roughness/Metalness remain shared across the three slots.
5. Enter Edit Mode and refresh the editable geometry, then Undo/Redo, duplicate and reload. Confirm the corrected material grouping and Cluster overlap remain after each rebuild/restore path.
6. Repeat on Android Chrome/WebGPU and desktop Chrome/WebGL2 where available. Live appearance/performance acceptance must be recorded separately; automated tests verify the conservative layout geometry and material classification policy.


## v0.1.163 — connected Cluster trunk, branches and canopy

### Android Chrome / WebGPU
1. Add **Cluster** from Add → Surface → Trees. Confirm it no longer looks like three separate leaf balls sitting above a straight stick: the brown trunk should enter a tapered green central leader, and two visible brown supports should fork outward from the trunk into the two side foliage crowns.
2. Orbit around the tree at eye level and from slightly above/below. Confirm both branch connections remain visible as part of the silhouette, the side crowns visibly merge with the central leader, and no unsupported gap appears between bark and foliage.
3. Confirm the two branch supports use Bark Color while the central leader and side crowns use Foliage/Foliage Accent. Change Bark Color and Foliage Color independently and confirm neither material recolors the other.
4. Enter Edit Mode, refresh, then Undo/Redo, duplicate and reload. Confirm the forked wood structure and material assignment survive geometry rebuild and scene recovery; the tree remains one editable object within the established four-component/192-vertex/96-triangle source budget.
5. Recheck Pine and Oak to confirm their silhouettes and bark/foliage grouping are unchanged. Record actual device/backend and any frame-time issue; automated checks are not visual device acceptance.

### Desktop Chrome / Edge
Repeat the same silhouette, branch visibility, material-color, Edit Mode rebuild, Undo/Redo, duplicate and reload checks. Verify WebGL2 fallback where available. Desktop live acceptance remains deferred until tested.

### Scope boundary
Cluster now has an explicit tapered central foliage leader and Y-shaped trunk supports. It remains a low-poly editable mesh. v0.1.204 can scatter separate tree objects with deterministic placement; GPU instancing, terrain-aware placement, natural bark variation, leaf-level geometry, wind, animation and LOD remain later work.


## v0.1.164 — procedural environment texture scale and strength

### Android Chrome / WebGPU
1. Add Ground and select Grass. In Scene → Material, confirm Texture Scale (0.25–8×) and Detail Strength (0–2) are enabled. Set Texture Scale near 0.5, 1, 2 and 8; confirm the pattern becomes progressively more/less tightly repeated without changing the Ground dimensions. Set Detail Strength to 0 and then 2; confirm the fine surface relief visibly flattens and strengthens. The exact shading response depends on view/light direction.
2. Repeat on Sand, Concrete, Asphalt, Snow, Water, Wall, Platform, Pillar, Pine, Oak and Cluster. Ordinary primitive meshes without generated environment maps should have these two controls disabled. Texture Scale remains shared across the selected object's slots; Detail Strength is read/written for the selected slot in the v0.1.165 selector.
3. Change Texture Scale and Detail Strength separately. Confirm each completed release creates one readable Material History entry, Undo/Redo restores the prior values, and adjusting texture controls alone does not change a Ground preset to Custom. A manual Base Color/Roughness change should retain the generated detail map and set Ground's preset to Custom as before.
4. Duplicate a tuned surface and confirm the duplicate begins with the same scale, strength and normal relief, then can be tuned independently. On an editable textured mesh, use Separate Selection and confirm both resulting objects preserve the source UV repeat scale and material detail.
5. Refresh and confirm every generated surface restores scale, normal strength, color, roughness, type and pattern. Restore an older scene without `textureScale`/`detailStrength`; both should safely default to 1. Confirm local recovery and Undo/Redo remain usable.

### Desktop Chrome / Edge
Repeat the control, visual, Undo/Redo, duplicate, separation and reload checks. Inspect for excessive tiling/moiré at 8× and weak/over-strong relief at the range endpoints. Compare WebGPU and WebGL2 where available; the automated checks do not establish renderer parity or live performance.

### Scope boundary
These controls tune the existing locally generated 128×128 maps by rebuilding shared UV attributes and scaling normal response. They do not provide independent per-slot editing, image import, custom UV unwrap/editing, texture painting, animated water or vegetation scattering.


## v0.1.165 — independent material-slot editing

### Android Chrome / WebGPU
1. Add Cluster and open Scene → Material. Confirm the Material Slot selector is visible with **Bark**, **Foliage** and **Foliage Accent** options. Select each slot and confirm its current Base Color, Roughness, Metalness and Detail Strength values update to that material rather than staying on the first slot.
2. Change Bark Base Color and Roughness. Confirm only the wood branches/trunk change. Select Foliage and change its Base Color; confirm the bark remains unchanged. Select Foliage Accent and change its color/roughness/detail strength; confirm the accent changes independently from both Bark and Foliage. The Tree Appearance quick controls should still offer Bark Color and Foliage Color, with Foliage Color updating both foliage shades as a convenience.
3. Adjust Texture Scale from the Material panel. Confirm it changes repeat density for the full tree object (all slots share the same editable UV layer), but does not overwrite the selected slot's color/PBR values. Texture Scale should remain disabled on ordinary untextured primitives.
4. Add a Ground, Water or Structure object and confirm the single-slot material editor hides its Material Slot selector while all existing controls remain available. Ordinary objects with multiple imported material slots should show stable material names or Material 1/2 labels.
5. After changing all three Cluster slots, test Undo/Redo on each change, duplicate the tree, enter/exit Edit Mode, refresh and reload. Confirm every slot's color, roughness, metalness and normal strength survives. Change a slot on the duplicate and verify the original remains untouched.
6. Restore a v0.1.164 scene snapshot without `materialSlotSettings`. Confirm the previous shared material values remain unchanged; new snapshots should contain independent per-slot records.

### Desktop Chrome / Edge
Repeat all slot-selection, material isolation, shared Texture Scale, Undo/Redo, duplicate and reload cases. Verify WebGL2 fallback where available and inspect whether any slot switch triggers a noticeable shader compilation pause.

### Scope boundary
Texture Scale remains object-level because the generated geometry currently owns one shared UV attribute. Independent UV repeat per slot, image texture import, texture painting, node graphs and photorealistic material layers are not included. The next realism-focused increments should prioritize bounded image maps, higher-resolution layered patterns, physically coherent roughness/normal/color response and better environment lighting/reflections without exhausting phone memory.

## v0.1.166 — Material Slot startup/import hotfix

1. Load the app after the v0.1.166 Pages deployment and confirm the workspace initializes without `readMaterialSlotSettings is not defined` or a Local Save Error. Open Scene → Material on a regular mesh and on a three-slot tree.
2. Confirm the Material Slot selector can be opened and switched between Bark, Foliage and Foliage Accent. Each slot should display its own Base Color, Roughness, Metalness and Detail Strength without changing sibling slots.
3. Change a slot value, confirm the Local Save status returns to normal, then Undo/Redo. Refresh and confirm the scene and selected-slot values restore.
4. Open older v0.1.164 scene data or recover an older saved scene without `materialSlotSettings`; confirm it restores using the prior shared material defaults.



## v0.1.167 — bounded local Base Color image textures

### Android Chrome / WebGPU
1. Add Ground, Water, Wall, Platform, Pillar and a tree. Select each in List, open Scene → Material and confirm **Import Base Color Image** is enabled only where UV coordinates exist. A plain primitive without UVs should show the explanation and keep image import disabled.
2. Import one PNG, JPEG and WebP image into separate test objects. Confirm each is resized locally to at most 512 px on its longest side; the UI shows the sanitized filename and resulting dimensions. The selected material slot should show the imported image over its existing color map while keeping generated normal/roughness detail active.
3. On a tree, select Bark, Foliage and Foliage Accent in turn. Import a different image into one slot and confirm sibling slots remain unchanged. Change Texture Scale and confirm the imported map repeats with the shared object UV scale.
4. Clear the selected slot's image. Confirm it returns to its generated procedural map (for environment materials) or solid fallback without changing the slot color/PBR values.
5. Import an image, then Undo and Redo. Duplicate the object, refresh and reload. Confirm image assignment and slot independence survive all operations and local recovery. Separate a selected face region where supported and confirm the separated object retains the material image.
6. Reject SVG/GIF/animated formats, a file over 8 MB, decoded images over 16 megapixels, invalid image data and any processed result over 680 KB. Confirm rejection leaves the previous map and scene unchanged. Add images until the 4 MiB per-scene data cap is reached; further imports must reject without changing existing slots.
7. Use the app offline after one successful load. Confirm the image helper is served from the v0.1.168 shell and the saved local image remains visible after reload. No image is transmitted to a remote service.

### Desktop Chrome / Edge
Repeat image import, resize, per-slot isolation, clear, Undo/Redo and reload. Confirm malformed/unsupported inputs are rejected, browser memory remains bounded and WebGL2 fallback continues to render the texture.

### Scope boundary
This first pass imports a single local Base Color image per material slot. It does not import normal, roughness, metallic or height maps; does not expose alpha blending; does not add UV unwrap/paint tools; and does not change GLB export fidelity. Generated normal/roughness maps remain active beneath the imported color map.


## v0.1.169 — per-slot multi-channel material images

### Android Chrome / WebGPU
1. Select a UV-mapped mesh, open Scene → Material, select a Material Slot where available, then choose Base Color, Normal, Roughness or Metallic from Image Map.
2. Import different PNG/JPEG/WebP images into each channel. Confirm only the selected map changes, Base Color loads in sRGB and Normal/Roughness/Metallic load as linear data without sRGB conversion.
3. Clear each channel independently. Confirm clearing one map does not remove another channel or change the slot's Base Color, Roughness, Metalness or Detail Strength values. Generated environment maps should return where that channel has a generated fallback.
4. On a multi-slot tree, assign distinct maps to Bark, Foliage and Foliage Accent. Confirm channel/slot isolation. Undo/Redo each import and clear, then refresh/reload and confirm every map remains on the correct slot.
5. Duplicate an object and use Separate Selection where supported. Confirm image maps persist. Verify the 4 MiB scene image budget counts all channels across all slots and rejects an over-budget import without replacing existing maps.
6. Confirm the 8 MB source, 16 MP decoded, 512 px longest-edge, 680 KB stored-map and PNG/JPEG/WebP limits remain enforced. Data maps use the higher-quality local WebP encode. SVG and animated files remain rejected.
7. Load the app offline after an online load; confirm all imported maps continue to render and are not sent to a remote service.

### Desktop Chrome / Edge
Repeat channel imports, channel/slot isolation, clearing, Undo/Redo, duplication, Separate Selection and reload. Confirm WebGL2 renders all maps and the selector remains usable.

### Scope boundary
This adds local per-slot Base Color, Normal, Roughness and Metallic maps on existing UVs. Alpha blending, height/displacement maps, material nodes, seam-aware UV unwrap and GLB material-map round-trip guarantees remain outside this increment.

## v0.1.168 — UV inspection and planar mapping

### Android Chrome / WebGPU
1. Select a regular cube, open Scene → Material → UV Editor, and confirm the preview shows the active UV triangles within the 0–1 tile. Generate Planar UVs; verify the preview updates and Base Color image import becomes available for that mesh.
2. Import a checker/grid image and change U Scale, V Scale, U Offset, V Offset and Rotation one at a time. Confirm image placement/repetition follows each setting, the slider readouts update, and each completed change creates one History entry. Undo/Redo must restore the exact prior UV transform.
3. Use Reset UV Transform and confirm the image returns to identity placement while the planar projection remains. Use Reset Mapping and confirm the object returns to its generated UV mapping. Confirm the material image and per-slot PBR settings are not removed by either reset.
4. Repeat on Ground, Water, Wall/Platform/Pillar and a tree. Confirm existing generated environment UVs show in the preview and planar mapping can be explicitly applied. On a multi-slot tree, confirm Texture/UV transforms are object-wide while material image assignments remain per slot.
5. Duplicate a planar-mapped object, edit a face region and use Separate Selection where supported. Confirm the UV projection frame and transforms remain consistent on both duplicate and separated pieces. Refresh and reload; confirm mapping, offsets, image texture and History recover.
6. On a dense mesh, confirm the preview reports when it samples above 3,500 triangles and does not block the rest of the Scene panel. Check the sliders and action buttons have usable touch targets with no horizontal scrolling.

### Desktop Chrome / Edge
Repeat planar generation, all five transform controls, resets, image placement, Undo/Redo, duplicate, Separate Selection and refresh/reload. Confirm WebGL2 fallback retains the UV preview and material rendering.

### Scope boundary
Planar UV generation uses one deterministic dominant-axis projection for the whole mesh. It is useful for flat/simple surfaces and first-pass image placement, but multi-sided and curved meshes can stretch or overlap. v0.1.170 adds a separate cross-net Box projection with per-corner seams; cylinder/sphere-specific unwrap, interactive island selection, pins and packing are not included. Desktop visual acceptance remains deferred until the owner can test on PC.


## v0.1.170 — cross-net Box UV projection

### Android Chrome / WebGPU
1. Add a cube, select it, open Scene → Material → UV Editor and choose **Generate Box UVs**. Confirm the status reports Box projection and the preview shows the six square regions in a cross-shaped net inside the 0–1 tile.
2. Import a test checker image into Base Color. Confirm each cube side uses its own square, the image is not stretched from one single planar view, and edges between sides remain distinct UV seams. Adjust U/V scale, offset and rotation; Undo/Redo each step.
3. Duplicate the mapped cube and use Separate Selection on a test mesh. Confirm both resulting meshes retain box projection and image placement after edit rebuilds, Undo/Redo and refresh/local recovery. Reset Mapping should restore the mesh's generated UVs; Planar mapping should still work as before.
4. Add a flat plane and a cylinder/sphere. Confirm Box UV generation accepts a plane. The cylinder/sphere result is a basic per-triangle dominant-face projection, not an optimized unwrap; overlapping or fragmented regions are expected and should be noted, not treated as a regression.

### Desktop Chrome / Edge
Repeat the cube, checker-image, transform, duplicate, Separate Selection, Undo/Redo and refresh cases. Confirm material groups remain intact on a multi-slot tree/object and there are no console errors during generation or restore.


## v0.1.178 — UV island pins and constrained packing

### Android — Chrome / WebGPU

1. Select a UV-mapped mesh and open **Scene → Material → UV Editor**. Tap an island in the 0–1 preview, then press **Pin Selected Island**. Confirm the island gets a cyan dashed outline and a `PIN` cue, and the button changes to **Unpin Selected Island**.
2. Try dragging the pinned island. It must remain fixed. Confirm its per-island scale/rotation controls and **Apply Island Transform** are disabled while it is selected. Unpin it and confirm drag, scale and rotation become available again.
3. Pin one island and press **Pack UV Islands**. Record its corner UV coordinates before packing; confirm they remain exactly unchanged afterward and every unpinned island is arranged around the pinned island with padding. The overlap diagnostic should report the resulting layout. Undo/Redo must restore the before/after layouts and pin state as one action each.
4. Mark a mesh edge as a seam on a pinned island, then press **Cut & Pack Marked Seams**. Confirm each chart made from the pinned source triangles remains fixed while unpinned charts are repacked. Seam cuts must not change mesh vertices, edges or faces.
5. Pin an island and confirm **Smart UV Unwrap** is disabled. Use **Unpin Selected Island** until no pins remain; Smart UV Unwrap should become available again. **Reset Island Edits** must clear both custom corner edits and all pin records.
6. Duplicate a mesh with both pinned and unpinned islands. Confirm the duplicate carries valid pin state. Reload after pinning and after packing; confirm pins and UV coordinates recover locally. Then make a topology-changing mesh edit and confirm the old pin records are discarded rather than attached to new triangle IDs.
7. Move a pinned island outside the 0–1 tile or create overlapping pinned bounds, then try Pack. Confirm packing rejects without changing any UV coordinates or pin records. Also test a set of pinned islands that leaves insufficient space for the other charts; rejection must be non-destructive.

### Desktop — Chrome / Edge

Repeat selection, pin/unpin, blocked drag/scale/rotation, pin-aware Pack and Cut & Pack, Smart UV refusal, Reset Island Edits, Undo/Redo, duplicate, reload recovery and topology invalidation with a mouse. Confirm the same visible PIN cue and that all pinned coordinates remain exactly fixed during successful packing.

### Scope boundary

Pins apply to whole UV islands identified by source triangle IDs, not individual UV vertices or conformal solver constraints. Smart UV Unwrap regenerates the complete chart layout and therefore requires pins to be cleared first. Pinned island bounds must be inside the 0–1 tile, separated by the requested padding and leave enough space for movable islands; unsupported layouts reject without mutation.


## v0.1.179 — per-vertex conformal UV pins

### Android — Chrome / WebGPU

1. Select a UV-mapped cube or plane and open **Scene → Material → UV Editor**. Tap an island to select it; confirm small corner dots appear. Tap one corner dot and confirm it highlights amber and the UV vertex pin button becomes available.
2. Press **Pin Selected UV Vertex**. Confirm a cyan point marker appears at the exact UV coordinate and the island status increments the vertex-pin count. Undo and Redo; the marker and count must track the active state. Pin at least two spatially distinct vertices on the same chart and confirm both anchors remain visible.
3. Press **Smart UV Unwrap**. Confirm the pinned UV points remain at their recorded coordinates while the rest of the chart relaxes around them; unpinned charts are packed around the anchored chart. Check the UV preview and overlap diagnostics. Use a checker image to verify that the texture follows the new chart without moving pinned points.
4. Try to drag, scale or rotate the vertex-pinned chart. It must stay fixed. Remove its vertex pins and confirm normal island movement/transform controls return. Confirm the selected-point button changes to **Unpin Selected UV Vertex** when a pinned dot is selected.
5. Pin a vertex on a mesh already using Box UVs or another seam-split projection. Run Smart UV Unwrap and confirm existing UV discontinuities remain separate charts. A pin on one side of a seam must not silently weld or move the opposite side.
6. Duplicate a mesh with vertex pins, change the global U/V scale/offset/rotation, then reload. Confirm pin records follow the duplicate and global UV transform, and the cyan markers remain on the same UV points. Confirm Undo/Redo and local recovery restore pin and coordinate states.
7. Create conflicting pins on two UV sides that share one welded source vertex, try to pin a closed/multi-loop chart, and create a pinned chart that cannot fit in the 0–1 tile. Smart UV Unwrap must explain the unsupported case and leave all UV coordinates, pins and mesh topology unchanged. **Reset Island Edits** must clear both island pins and vertex pins.
8. Make a topology-changing edit after pinning. Confirm stale vertex-pin records are discarded rather than being attached to new mesh corners. Verify vertices, edges and faces remain unchanged by pin/unpin and unwrap operations.

### Desktop — Chrome / Edge

Repeat point picking, one- and multi-anchor Smart UV relaxation, existing-seam preservation, blocked island transforms, pin/unpin, Undo/Redo, duplication, UV global transform and reload recovery. Confirm precise mouse hit testing on corner markers, exact anchor coordinate retention, no console errors and equivalent WebGL2 behavior.

### Scope boundary

Vertex pins are corner-scoped hard UV constraints capped at 512 records per mesh. The first pass uses LSCM on single-boundary charts; a single user pin is paired with one temporary secondary anchor from the current UV layout. Closed/multi-loop charts, conflicting coordinates for the same welded vertex within one chart, flipped/degenerate solves and layouts that cannot fit are rejected non-destructively. This is not a global minimum-stretch solver or a full interactive pin-and-relax iteration tool. Live Android/desktop browser acceptance remains pending.


## v0.1.180 — Smart UV stretch refinement

### Android — Chrome / WebGPU

1. Use a curved mesh such as a sphere-like patch or bent surface with one continuous chart boundary. Open Scene → Material → UV Editor and run Smart UV Unwrap with a high seam angle. Confirm the success toast reports the chart count, the number of stretch-optimized charts and the measured stretch reduction.
2. Confirm no UV triangle is inverted or collapsed, the atlas remains within 0–1, and the red overlap diagnostic still reports any actual overlaps. Check the resulting checker texture on the curved surface for more even scale and less severe local stretching.
3. Repeat on a flat plane. The refinement should leave an already-optimal planar chart unchanged and report zero stretch reduction.
4. Pin one or more UV vertices on a curved chart, then run Smart UV Unwrap. Confirm the cyan anchors remain at their exact UV coordinates, the pinned chart does not receive free-chart refinement, and other eligible charts may still improve. Verify Undo/Redo, refresh recovery and Reset Island Edits.
5. Run on a dense but supported mesh. Confirm interaction remains responsive, and unsupported/closed/multi-loop/pinned charts keep their previous safe behavior.

### Desktop — Chrome / Edge

Repeat curved-chart and planar checks, including the measured reduction, texture appearance, overlap display, vertex pins, Undo/Redo and reload recovery. Confirm no new console errors.

### Scope boundary

The refinement is a bounded per-chart symmetric-Dirichlet improvement with fixed gauge anchors and a non-flipping line search. It is applied only when the measured normalized stretch score improves. It is not a global minimum-stretch or cross-chart optimization, and the existing cylindrical fallback remains for closed/multi-loop charts.


## v0.1.181 — per-chart UV quality diagnostics

### Android — Chrome / WebGPU

1. Select a UV-mapped cube, then a curved object such as a sphere or tree. Open Scene → Material → UV Editor and press **Analyze UV Quality**. Confirm the result shows chart count, Good/Moderate/High/Severe/Invalid/Not sampled counts, atlas-average stretch and the selected chart's values where applicable.
2. Press **Show Stretch Heatmap**. Confirm triangles use green for lower distortion, yellow/orange for moderate distortion and red for higher distortion. Chart boundaries, selected outline, seam dashes and cyan island/vertex pin markers remain visible above the heatmap. Hide the heatmap and confirm the normal island preview returns.
3. Confirm a flat, uniformly mapped plane reports near-optimal stretch; apply a strongly anisotropic per-island transform and reanalyze. The affected chart should rank worse and the heatmap should identify the distorted triangles. Uniformly scaling the complete atlas should not change the normalized stretch grade.
4. Select a chart and confirm the summary reports its mean stretch, relative texel density and P95 stretch. Confirm the five worst sampled charts are ranked from worst to better, with stable one-based chart labels.
5. Analyze a dense mesh above 6,000 triangles. Confirm the result explicitly says it is sampled/partial and charts not touched by the sample are labeled **Not sampled**, not Invalid. The rest of the Scene panel should remain responsive. Above 4,096 detected charts or 25,000 source triangles, the analysis action should be disabled or explain the limit.
6. Change UV mapping, apply a UV transform, drag an island and release, pack islands, or change the seam layout. Confirm old analysis/heatmap clears; analyze again to refresh. During an active drag preview, the readout must not present old metrics as current.
7. Verify analysis never changes UV coordinates, mesh vertices/edges/faces, seams, island pins, vertex pins, Undo/Redo or local recovery. Refresh/reload and confirm UVs remain as before; the read-only analysis does not need to persist.

### Desktop — Chrome / Edge

Repeat planar/curved quality analysis, heatmap toggle, chart selection, anisotropic distortion, uniform global scaling, partial sampling and analysis invalidation after UV edits. Confirm the heatmap is mouse-readable, chart ranks are stable, and there are no console errors.

### Scope boundary

The metric is a bounded read-only diagnostic, not a UV solver. It estimates normalized principal stretch and relative texel density from sampled triangles; it does not detect all texture filtering artifacts, optimize seams, resolve overlaps, or globally redistribute atlas space. Overlap diagnostics remain separate. Live device acceptance is pending.


## v0.1.182 — UV texel-density normalization

### Android — Chrome / WebGPU

1. Use a mesh with multiple UV charts that have noticeably different surface-to-texture scales. Open Scene → Material → UV Editor and press **Analyze UV Quality**. Confirm the analysis is complete (not partial) and reports each chart's relative density.
2. Press **Normalize Texel Density & Pack**. Confirm the charts are scaled toward a shared texel density and repacked into the 0–1 tile with padding. Re-run Analyze UV Quality; movable charts should now have relative density factors closer to 1. The result must be one Undo step, and Undo/Redo must restore the exact prior/normalized UV layout.
3. Pin one chart with **Pin Selected Island**, analyze again and normalize. Confirm the pinned chart's every UV corner remains exactly unchanged while the remaining charts normalize and pack around it. Repeat with one vertex-pinned chart; the complete anchored chart must remain fixed.
4. Test a chart that requires more than 4× or less than 0.25× correction, an invalid/degenerate chart, a partial analysis, and a pinned layout that leaves insufficient atlas space. Each case must reject without changing any UV coordinates or pin records.
5. Confirm the button is disabled until a complete current quality analysis exists, and becomes disabled again after any UV layout change, object switch, or modifier preview. Re-analyze after edits; the action must remain responsive and avoid horizontal panel scrolling.
6. Confirm the successful operation uses normal History/Undo/Redo and local recovery, and never changes mesh vertices, edges, faces or material assignments.

### Desktop — Chrome / Edge

Repeat density normalization on unequal charts, whole-island/vertex-pinned charts, undo/redo, refresh recovery, invalid/partial rejection and atlas-fit rejection. Verify the button's current-analysis gating and confirm no console errors.

### Scope boundary

The first pass equalizes chart-level area density using sampled triangle-area measurements, scales each movable chart about its UV-area centroid, then reuses the existing deterministic constrained packer. It is bounded to a complete analysis of at most 6,000 triangles and corrections between 0.25× and 4×. Whole-island and vertex-pinned charts remain fixed; it does not solve per-triangle local distortion or perform a globally optimal atlas-wide stretch solve. Live device acceptance remains pending.


## v0.1.183 — multi-heuristic UV atlas packing

### Android — Chrome / WebGPU
1. On a UV-mapped mesh with several charts of mixed widths, heights and aspect ratios, open Scene → Material → UV Editor and run **Pack UV Islands**. Confirm all charts remain inside the 0–1 tile with the requested padding and no positive-area overlaps are introduced.
2. Repeat Pack UV Islands after Undo. The packed layout should be deterministic and visually identical. Confirm chart shapes, relative scale and triangle winding remain intact; charts may rotate by 90 degrees but should not mirror or flip.
3. Repeat on a layout containing a pinned island and confirm the pinned corner coordinates remain exactly unchanged while the other charts pack around its reserved bounds. Also test Cut & Pack Marked Seams and Normalize Texel Density & Pack on a valid unpinned atlas.
4. Test many small charts and a few large/elongated charts. Confirm the action remains responsive and the entire set fits when a supported arrangement exists. Invalid chart bounds must reject without partially changing the scene.

### Desktop — Chrome / Edge
Repeat unpinned, mixed-size, pinned, seam-cut and texel-density packing. Confirm repeatability, no chart flips, no overlaps, Undo/Redo and local recovery.

### Scope boundary
The packer compares six deterministic shelf sort strategies and selects the best uniform-scale result. It still packs chart rectangles rather than exact chart silhouettes and does not claim a globally optimal polygon pack. Pinned charts continue to use the fixed-obstacle packer.

## v0.1.184 — bounded MaxRects UV atlas packing

### Android — Chrome / WebGPU
1. Select a mesh with 8–64 UV islands of mixed sizes/aspect ratios and open Scene → Material → UV Editor. Run **Pack UV Islands**. Confirm the arrangement stays inside the 0–1 tile, maintains the requested padding, and introduces no positive-area overlaps.
2. Repeat packing after Undo. Confirm the result is deterministic. Verify each chart keeps its shape, winding and texture orientation; 90-degree rotations are allowed, mirroring is not.
3. Repeat with whole-island and per-vertex pins. Confirm pinned charts keep every UV coordinate exactly fixed and the unpinned charts pack around the reserved rectangles. Confirm Cut & Pack Marked Seams and Normalize Texel Density & Pack still work.
4. Use an atlas with more than 64 charts. Confirm it remains responsive and uses the shelf fallback rather than the MaxRects search. Test malformed/duplicate chart IDs and invalid bounds; reject without a partial UV change.
5. Undo/Redo and refresh after packing. Confirm exact UV coordinates and History state recover.

### Desktop — Chrome / Edge
Repeat mixed-size 8–64 chart packing, deterministic repeat, bounds/padding/no-overlap checks, pin preservation, >64 chart fallback, seam cut, density normalization and Undo/Redo/reload recovery.

### Scope boundary
v0.1.184 compares the six-order shelf baseline against a deterministic MaxRects short-side-fit candidate for up to 64 unpinned charts. Larger atlases keep the shelf fallback for bounded mobile cost; pinned charts continue through the fixed-obstacle packer. Rectangles represent chart bounds, so concave polygon nesting and exact silhouette-aware packing remain future work. Live browser acceptance is pending.



## v0.1.185 — UV island edge alignment

### Android — Chrome / WebGPU
1. Select a UV-mapped mesh and open Scene → Material → UV Editor. Tap a chart to select it and press **Align Longest Edge Horizontal**. Confirm the longest true outer boundary edge becomes horizontal in the UV preview; internal triangle diagonals must not be selected as the alignment edge.
2. Compare the chart before and after. Its area, scale, shape, winding and all pairwise corner distances must remain unchanged; only its orientation changes around the same bounds center. Charts outside the 0–1 tile may remain outside until Pack UV Islands is used.
3. Confirm the button is disabled for whole-island and vertex-pinned charts, for missing/invalid selections and while a modifier preview is active. Remove pins and retry; alignment should work normally.
4. Undo and Redo the alignment. Confirm exact UV coordinates recover, the History label reads **Align UV Island**, and local recovery restores the result after refresh. Confirm no mesh vertex, edge, face, material or seam changes.
5. Test a chart made from multiple triangles and verify the shared internal triangulation edge is ignored. Test a degenerate chart and malformed partition; they must reject without changing UVs.

### Desktop — Chrome / Edge
Repeat alignment on a quad-derived chart, a curved multi-triangle chart and an irregular boundary. Confirm deterministic edge selection, no scale/shape changes, pin blocking, Undo/Redo and refresh recovery.

### Scope boundary
The first pass aligns the longest actual boundary edge to horizontal. It does not expose arbitrary edge picking, straighten curved chart boundaries, scale charts or auto-pack after alignment. Use Pack UV Islands as a separate step when a tile-bounded layout is needed.


## v0.1.186 — Single-pointer ownership across viewport and gizmo

- With Move active, begin a blank-area drag well away from the center/axis/plane handles. While that first finger is still down, place a second finger on an axis arrow, plane square or center handle. The second contact must be ignored: it must not change the transform constraint, re-anchor the movement, or alter the first finger's live preview.
- Repeat with Rotate and Scale. The original blank-area pointer must retain the free view-plane / trackball / uniform-scale behavior until it releases or is cancelled.
- Start by dragging an axis arrow, rotation ring, plane square or center handle. While that gizmo pointer is down, touch an ordinary blank viewport area with a second finger. The second contact must not start a competing free drag or change the gizmo handle's constraint.
- Repeat both directions with two simultaneous touch contacts, including pointer ID zero where the browser supplies it. Confirm a non-primary touch, right/middle mouse button or malformed pointer cannot claim either route.
- Release the owning pointer, then start a new gesture. Confirm the new gesture works normally. Test Apply, Enter, Esc, one-step Undo/Redo and immediate return to one-finger orbit / two-finger pan-and-zoom.
- Confirm a secondary contact never causes camera orbit, viewport picking, selection changes or a transform re-anchor while another pointer owns the modal operation. Repeat on a touch-capable hybrid device and a mouse-only desktop browser.
- Automated coverage exercises the shared arbitration helper and verifies that both the canvas and SVG gizmo entry points use it. Live Android and desktop Chrome/Edge acceptance remains pending.


## v0.1.187 — Choose and align a specific UV boundary edge

### Android — Chrome / Samsung Internet

1. Select an editable mesh with UVs, open Scene → Material → UV Editor and tap a UV island. Press **Select Boundary Edge**. The button should show Edge Select ON and island move/vertex-pin gestures should no longer start from preview taps.
2. Tap a visible perimeter segment. Confirm that exact segment is highlighted cyan with endpoint markers and the **Align Selected Edge Horizontal** button becomes enabled. Tap another perimeter edge and confirm the highlight moves to the new segment.
3. Tap an internal triangulation diagonal inside a multi-triangle chart. It must not be selected or highlighted. Tapping inside another chart changes the selected chart; tap one of its edges to select that edge.
4. Press **Align Selected Edge Horizontal**. Confirm the chosen segment becomes horizontal, the rest of the chart rotates rigidly around its bounds center, and chart scale/shape/area/winding remain unchanged. It must not auto-pack or change mesh topology. Undo and Redo must restore/reapply the exact UV layout in one step.
5. Turn Edge Select off. Confirm island drag, vertex selection/pinning, scale/rotation controls and **Align Longest Edge Horizontal** work as before. Toggle Edge Select back on and confirm the current chart's boundary can be chosen again.
6. Pin a whole island and test a vertex-pinned island. Edge picking may show the segment, but both alignment actions must remain disabled/reject without mutation. Return to an unpinned island and confirm normal operation. Repeat with modifier preview active; UV editing must remain unavailable.
7. Refresh/reload after selected-edge alignment and confirm the committed UV coordinates recover. Test a chart with multiple seams and check that each independent UV boundary segment is targetable.

### Desktop — Chrome / Edge

Repeat selected-island selection, Edge Select toggle, precise boundary picking, internal diagonal rejection, selected-edge alignment, longest-edge alignment, pins, modifier preview, undo/redo and reload. Confirm the edge highlight is visible at common desktop zoom levels and clicks outside the UV canvas do not activate the tool.

### Scope boundary

This selects and aligns one existing UV chart boundary edge. It does not straighten curved boundaries, weld separate islands, move/scale the chart, or pack it automatically. The selected boundary edge is an authoring aid; the source mesh topology and UV island partition remain unchanged. Live Android and desktop acceptance remains pending.


## v0.1.188 — Straighten a selected UV boundary chain

### Android — Chrome / Samsung Internet

1. Select an editable mesh with a curved UV chart, open Scene → Material → UV Editor, select the chart and enable **Select Boundary Edge**.
2. Tap at least two successive connected perimeter edges. Confirm every selected segment is highlighted cyan with endpoint markers and the selection count updates. Tap one selected segment again and confirm only that segment is removed. Internal triangulation diagonals must never be selected.
3. Build one connected open chain and press **Straighten Selected Boundary**. Confirm its endpoints remain fixed, intermediate chain vertices lie on the endpoint chord with arc-length spacing, and interior UV vertices relax smoothly. Other perimeter vertices remain fixed. No mesh vertex, edge, face, index buffer or topology count may change.
4. Confirm the UV change is one readable **Straighten UV Boundary** History entry. Undo, Redo and reload/local recovery must restore/reapply the complete chart layout in one step.
5. Try disconnected edge groups, a closed perimeter loop, a branched chain, a duplicate/missing edge, an internal diagonal, and an extreme curve that would invert or collapse a chart triangle. Each must be rejected without partial UV mutation or a History entry.
6. Confirm whole-island and per-vertex-pinned charts are protected. Modifier preview must also block UV editing. Turn Edge Select off and verify ordinary island dragging, vertex pinning and previous alignment controls still work.

### Desktop — Chrome / Edge

Repeat multi-edge selection, chain straightening, invalid-chain rejection, pin/preview guards, Undo/Redo and reload. Check that individual perimeter segments remain easy to select at common canvas zoom levels and that outside-canvas clicks do not change the selected chain.

### Scope boundary

This first pass straightens one simple open boundary chain at a time. It uses bounded inverse-edge-length weighted harmonic relaxation for interior UV vertices and strict per-triangle orientation/area validation. It is not a full conformal or globally minimum-stretch reparameterization solver; multiple chains, closed loops, polygon-aware atlas packing and curved-boundary straightening with fixed pinned vertices remain future work.

## v0.1.189 — Multiple simultaneous UV boundary chains

### Android — Chrome / Samsung Internet

1. Select an editable mesh with a UV chart that has at least two separated curved/open perimeter sections. In Scene → Material → UV Editor, select the chart and enable **Select Boundary Edge**.
2. Select two or more successive edges on the first open boundary section, then select two or more successive edges on a separate section of the same chart. Confirm both chains remain cyan-highlighted. Tap a selected segment to remove just that segment.
3. Press **Straighten Selected Boundary**. Confirm each independent chain is laid onto its own endpoint chord using its original arc-length proportions. The chart interior should relax once against both chain constraints; unselected perimeter vertices remain fixed. Confirm the operation changes UV coordinates only.
4. Select a valid open chain plus one isolated edge, two isolated edges, or a closed perimeter loop. Confirm the whole operation is rejected and no UV coordinate or History entry is changed. Also test a candidate that would flip/collapse a triangle.
5. Confirm the complete multi-chain operation creates exactly one **Straighten UV Boundary** History entry. Undo and Redo must restore/reapply all chain and interior coordinates together; refresh/local recovery must restore the committed result.
6. Repeat with whole-island pins, vertex pins and modifier preview active. Protected charts and preview output must remain unchanged. Turn Edge Select off and verify island drag, vertex pinning and alignment controls still work.

### Desktop — Chrome / Edge

Repeat two/three independent chains, uneven edge lengths, chain deselection, stray single-edge rejection, closed-loop rejection, triangle-flip rejection, pins, modifier preview, one-step Undo/Redo and reload. Confirm no console errors and no mesh topology changes.

### Scope boundary

v0.1.189 straightens multiple disjoint open chains on one chart using independent endpoint constraints and one shared weighted-harmonic interior solve. Every selected component must be an open non-branching path of at least two edges. It still does not relax around fixed UV vertex pins, straighten closed loops, or perform exact polygon-silhouette atlas packing. Live Android and desktop acceptance remains pending.



## v0.1.190 — UV boundary straightening with vertex-pin anchors

### Android — Chrome / Samsung Internet

1. Create or select a UV chart with a visibly curved open boundary and at least one interior UV corner. In the UV Editor, pin an interior UV corner using **Pin Selected UV Vertex**; confirm the cyan anchor marker is visible.
2. Turn on **Select Boundary Edge**, select an open boundary chain of at least two edges that does not pass through the pinned corner, and press **Straighten Selected Boundary**.
3. Confirm the pinned UV corner remains at its exact coordinate, the selected chain straightens, and unpinned interior vertices relax around the anchor. Mesh geometry/topology must not change.
4. Repeat with the pinned corner as a chain endpoint; the operation may proceed because the endpoint is already fixed. Then select a chain that passes through a pinned corner as an intermediate point; the entire operation must reject without a UV or History change.
5. Add a second disjoint chain and verify both chains relax together while every pin stays fixed. Test more than one pin, Undo/Redo and refresh/local recovery.
6. Pin the complete island and confirm boundary straightening remains disabled/rejected. Remove the complete island pin and confirm edge selection/straightening become available again even when vertex pins remain.

### Desktop — Chrome / Edge

Repeat interior and endpoint anchors, pinned intermediate-point rejection, multiple open chains, whole-island pin protection, Undo/Redo and reload. Confirm pinned coordinates are bit-for-bit preserved and the UV result does not invert/collapse any source triangle.

### Scope boundary

v0.1.190 treats up to 512 saved UV corner pins as exact Dirichlet anchors in the bounded interior harmonic solve. A pinned corner may be a selected chain endpoint, but a pinned intermediate chain node rejects because it cannot satisfy both the pin and straight-line constraints. Whole-island pins still protect the complete chart. Closed-boundary straightening and polygon-aware atlas packing remain future work; live Android and desktop acceptance is pending.


### UV closed-boundary circularization (v0.1.192)
- In Scene → Material → UV Editor, select a chart, enable Select Boundary Edge, then tap every segment of one or more complete true perimeter loops (at least four edges per loop).
- Run Circularize Selected Boundaries. Confirm every selected loop becomes circular while retaining its own original perimeter and winding; annular charts should retain their outer/inner nesting. Interior points relax once against all loops and unselected chart boundaries stay fixed.
- Verify incomplete/open paths, branches, internal diagonals, a complete loop mixed with an incomplete second loop, crossing/nesting-changing circular targets, a selected-loop UV vertex pin, unsafe folds and degenerate candidates reject without changing the source.
- Pin one interior UV vertex and repeat; confirm its exact UV coordinate stays fixed while the rest of the interior relaxes. Confirm whole-island pins and modifier previews still block the operation.
- Confirm mesh positions/topology/materials are unchanged and multiple loops commit as one History/Undo/Redo/local-recovery step on Android and desktop.


## v0.1.193 — bounded polygon-silhouette UV atlas packing

1. Create or unwrap a small atlas with a concave UV chart (for example, an L-shaped chart) and another chart small enough to fit in its empty concavity. Run **Pack UV Islands**. Confirm the second chart can occupy the empty region even though the chart bounds overlap, while the rendered triangle silhouettes remain separated by the requested padding.
2. Compare with the rectangle-only fallback by using a larger atlas or more than 16 charts. Confirm the app remains responsive and the result stays deterministic.
3. Repeat on an atlas with 16 or fewer charts and no more than 1,200 triangles. Confirm charts may rotate by 90 degrees but do not mirror, triangle winding is unchanged, all UV coordinates remain within 0–1 and Undo/Redo restores the previous/new layouts.
4. Pin an island and pack the remaining charts. Confirm pinned coordinates remain exactly unchanged; the fixed-obstacle rectangle path remains in use for pinned charts.

The v0.1.193 packer retains shelf and MaxRects as the fallback/baseline. For small unpinned charts with valid triangle ownership, it adds a deterministic placement candidate that allows chart bounds to overlap only where the actual UV triangle silhouettes leave enough clearance. Inter-chart distance is checked between actual triangles, not approximated from bounding boxes. The search is limited to 16 charts, 1,200 total triangles, 900 candidate placements per chart and a bounded triangle-pair budget. It is heuristic, may fall back when a layout is difficult, and is not a globally optimal polygon packer. Pinned layouts still use fixed padded bounds. Live Android/desktop acceptance remains pending.


## v0.1.194 — polygon-packing broadphase and dense-chart budget

The polygon-silhouette UV packer now sorts each placed chart's triangles by minimum U and searches only the X interval that can be within the requested padding of a candidate triangle. A conservative maximum-triangle-width bound retains triangles that start before the interval but can still reach it; a Y-axis AABB distance check then rejects non-neighbors before the exact triangle-distance test. Exact geometric distance checks remain separately capped. The polygon candidate budget increases from 1,200 to 2,400 aggregate triangles for up to 16 unpinned charts. Each packing attempt is limited to 180,000 exact pair checks and 350,000 broadphase entries; when either cap is exceeded, the polygon candidate is abandoned and the deterministic shelf/MaxRects fallback remains. Pinned charts continue through the fixed-obstacle rectangle path. This is an optimization and larger bounded budget, not a global polygon packing guarantee. Live Android/desktop acceptance remains pending.


## v0.1.199 scope notes
Studio colors are applied to the viewport's existing Hemisphere, Key and Fill lights and persist through the existing scene snapshot / Undo / Redo path. The new color pickers select Sky/Ground hemisphere tints plus separate Key and Fill colors; they do not add image-based lighting, a skybox, HDR environment maps or final render/export support. Point/Spot scene lights retain their independent per-light colors.


## v0.1.200 scope notes
The Environment Strength control uses a local 256×128 sRGB DataTexture as `Scene.environment` with `EquirectangularReflectionMapping`, so Three.js can provide its PBR environment response/reflections. The map is an LDR gradient with generated softbox panels; it does not require network assets and is synchronized with the studio color pickers. Strength 0 disables the contribution. The viewport background remains the existing dark solid color. This does not provide HDRI dynamic range, a physically based sky model, ray tracing, final render settings or export. Live Android WebGPU and desktop WebGL2 tests must confirm PMREM conversion, reflection orientation, frame/memory cost and disposal.


## v0.1.201 — local HDR environment maps

### Android — Chrome / Samsung Internet

1. Open Scene → Environment Reflections with a reflective low-roughness metallic object visible. Compare the built-in procedural environment at Strength 0, 0.35 and 1.0; the dark viewport background must remain unchanged.
2. Import a valid Radiance `.hdr` / `.rgbe` file no larger than 1 MB and 1024 × 512. Confirm the Scene panel shows its filename and dimensions and that the object reflects the image. Environment Strength 0 must disable reflections without discarding the selected map.
3. Change Strength, then Undo/Redo. Clear HDR, Undo/Redo, and Reset Studio Lighting. Confirm each operation switches between the exact previous map and the generated studio environment without a stale reflection.
4. Refresh the page and use local saved-work recovery. Confirm the selected HDR map and name/dimensions are restored without asking for the file again. Verify another device or browser does not receive the asset; the file is local to this scene/browser.
5. Try a non-HDR image, corrupted Radiance header, a file over 1 MB, and dimensions above 1024 × 512. Each must show a clear error and leave the current environment, Undo history and saved scene unchanged.
6. Orbit while watching reflection direction, look at seams/poles and the horizon, then compare a reflective sphere against a metal cube. Check orientation, exposure, PMREM conversion, frame time and memory on the target phone.

### Desktop — Chrome / Edge

Repeat valid import, Strength 0/0.35/1.0, clear/reset, Undo/Redo, reload/local recovery, invalid-file rejection and reflective-material checks on WebGL2. Check a 1024 × 512 map does not stall the UI or accumulate old texture memory when replaced repeatedly.

### Scope boundary

HDR files are parsed locally through the pinned Three.js RGBELoader and stored as bounded base64 bytes in the scene's existing snapshot/autosave data. The current cap is 1 MB and 1024 × 512; this deliberately bounds local storage, undo snapshot size and GPU working set. A selected HDR image supplies image-based reflections/environment response only: the viewport retains its dark solid background, it is not a skybox, ray-traced/global illumination system, physical light transport or final render/export pipeline. WebGPU/WebGL2 orientation, PMREM/frame-time cost, mobile memory and full renderer-restore acceptance remain manual device checks.


## v0.1.202 — Environment Rotation

1. In Scene → Scene Lighting → Environment Reflections, confirm Environment Rotation starts at 0° for older scenes and the default studio environment.
2. Import a valid local HDR file, place a low-roughness metallic sphere/cube in view, and adjust rotation through 0°, 90°, 180°, 270° and 360°. Confirm the reflection highlights move around the model while model transforms, key-light direction, scene camera and the dark viewport background do not change.
3. Compare imported HDR and the procedural studio environment at different rotations. Strength 0 must disable the environment contribution without losing the selected map or its rotation; restoring Strength must reuse the current orientation.
4. Change rotation, Undo/Redo, reload/local recovery, replace the HDR, clear it, and Reset Studio Lighting. Confirm one lighting history step per completed rotation edit and legacy snapshots default to 0°.
5. Check slider behavior and label/readout synchronization on Android touch and desktop mouse/keyboard. Verify no continuous texture rebuild or HDR re-decode is triggered by rotation-only changes.
6. Repeat on Android WebGPU and desktop WebGL2. Compare reflection direction/vertical orientation and watch PMREM cost, frame time and memory; live renderer/device acceptance remains required.


## v0.1.204 — Editable Vegetation Scatter

### Android Chrome / WebGPU

1. Open Scene → Trees & Vegetation. Confirm the Mixed / Pine / Oak / Cluster selector, Tree Count (2–24), Scatter Radius (6–48) and Scatter Trees at 3D Cursor button are directly available without first creating a tree.
2. At the 3D Cursor, scatter 12 Mixed trees with an 18-unit radius. Confirm the view frames the complete grove and every tree is a separate List row with Pine/Oak/Cluster identity and its normal Bark/Foliage controls.
3. Confirm all newly placed trees are selected together. Move or rotate the grove, then Undo once and confirm every created tree disappears; Redo restores the complete grove and its positions, rotations, scales and material slots.
4. Repeat using Pine only, Oak only and Cluster only. Confirm each run uses the requested form, produces no unsupported type, and individual trees can be selected, renamed, hidden, recolored, transformed, duplicated and deleted independently.
5. Test minimum/maximum count and radius. Count remains within 2–24, radius within 6–48, random scales stay between 0.82× and 1.18×, and all trees remain on the existing Ground contact plane at cursor Z.
6. Refresh after a successful scatter. Confirm local recovery restores every tree as a separate editable object with its transform and materials. Confirm Clear Saved Work still behaves normally.
7. While a modeling modal, modifier job or pointer transform is active, confirm Scatter Trees is blocked until that operation is finished.

### Desktop Chrome / WebGL2

Repeat the Android cases and verify that the Add → Surface → Trees → Scatter radial entry reads the current Scene panel settings. Confirm Shift-click / Multi selection, group Move/Rotate/Scale, per-object editing and normal List interactions remain unchanged.

### Safety / implementation limits

- One scatter is one CommandBus snapshot/History entry; it must not autosave one entry per tree.
- A failed mid-batch creation must remove every partially added tree and restore the original selection/mode without leaving a partial scene mutation.
- The deterministic layout helper must return the same positions, kinds, yaw and scale for the same normalized seed/options, stay within the requested circular radius and never exceed 24 trees.
- The first pass creates individually editable meshes, not `InstancedMesh` objects or a persistent collection hierarchy. Terrain-aware contact, GPU instancing, high-density forests, wind, foliage animation and LOD remain future work.


## Previous acceptance — v0.1.227 Adjustable Shoreline Foam Width

On Android Chrome/WebGPU and desktop Chrome/Edge WebGL2, test 25%, 50%, 100%, 150% and 200% width with flat and sloped Ground. Narrow widths must tighten the shallow-depth/boundary ribbon; wider widths must extend it farther into shallow water and from Ground/Water edges while leaving deep overlap, raised land and uniformly shallow interiors clear. Default 100% must preserve the previous v0.1.226 output. Confirm width is independent per Water, survives duplication, Undo/Redo and local recovery, and is unaffected by the two foam strength controls. Re-test supported XY/yaw/scaling transforms and unsupported tilted or irregular surfaces. Edit Mode and GLB export must restore exact source Z/color buffers and never serialize width-derived render samples.

### v0.1.226 — independent Shoreline Foam Strength

On Android Chrome/WebGPU and desktop Chrome/Edge WebGL2, select each of at least two Water objects and set Crest Foam Strength and Shoreline Foam Strength independently to 0%, 50% and 100%. Confirm Crest at 0% with Shoreline at 100% removes only moving peak foam, while Shoreline at 0% with Crest at 100% keeps only crest foam. Verify 50% scales only the selected layer. Check the controls update/read independently when switching active Water objects; changing one surface must not alter another. Exercise one-step Undo/Redo, duplication, local recovery/reload, wave animation/speed changes, Ground overlap, Water/Ground transforms, Edit Mode and GLB export. Legacy scenes missing the new field must default to 100% shoreline foam. The setting is transient-preview control only: material color/maps, vertex source colors, baked Z profile, Half-Edge topology and exported geometry must remain unchanged.


## v0.1.231 Wave Length

- On Android Chrome/WebGPU and desktop Chrome/Edge WebGL2, set Wave Length to 0.5×, 1× and 2×. Confirm shorter, baseline and longer swell/ripple spacing respectively; at 1× the v0.1.230 appearance is unchanged.
- Vary Wave Choppiness and Current Direction independently; confirm all wave layers remain aligned to the local pattern axes and Wave Speed still changes only temporal motion.
- Confirm all heights remain within ±0.04 units, Ground clearance remains, Edit Mode freezes the exact source pose, export restores the baked shape, and the 3-surface / 8,192-vertex / 20-Hz budget is unchanged.
- Change the setting on two Water objects; verify independent settings, History, Undo/Redo, duplicate independence, refresh/local recovery, and legacy Water defaults to 1×.

## v0.1.259 — Ground Cover Flowers and Stone Accents

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create or select a Ground and enable **Show Dense Ground Cover**. Confirm Meadow, Alpine and Dry Grass still produce their existing terrain-conforming grass layer. Confirm **Wildflower & Stone Accents** defaults on, then toggle it off and on; grass remains when accents are disabled and the flower/stone layers return when enabled.
2. At a medium/large Ground size, confirm the Meadow palette favors small warm/cream flowers with gray stones, Alpine has pale/cooler flowers and lighter stones, and Dry uses warm yellow/orange flowers with sandy stones. Placement should be deterministic for a fixed Ground seed and settings. Changing the style or seed should rebuild the accent pattern without adding editable scene objects.
3. Inspect slopes and terrain boundaries. Flowers must stay on sufficiently gentle sampled terrain; stones may remain on somewhat steeper supported samples. Neither type may float over invalid height samples or escape the Ground's local bounds. Transform Ground position, rotation and non-uniform scale; accents must follow the same world-space terrain transform as grass.
4. Set Cover Density to minimum and maximum. Confirm accent generation respects the <=64 accent cap and that grass + flowers + stones never exceed 512 total instances on a Ground. With four enabled Grounds, the global preview must stay at <=2,048 total instances. The accent reserve must shrink when the remaining shared budget is smaller; it must never allocate a separate unbounded budget.
5. With Breeze Strength enabled, confirm only grass sways; flowers and stones remain rigid. Set Breeze Strength to 0 and enter Edit Mode; confirm exact grass baseline restoration. All three preview types must be non-pickable and must not steal mesh selection, cursor snap, transform-target snap, box/circle/lasso selection or Local View gestures.
6. Hide a Ground, isolate another object, delete a Ground, edit its terrain profile/height, and change size/style/density/seed/accent toggle. Confirm stale preview meshes are removed and rebuilt within the existing bounded registry scan. No orphaned InstancedMeshes or disposed geometry should remain visible.
7. Duplicate a Ground and confirm its style, density, seed, accent toggle and breeze strength copy to the duplicate. Test each setting through one-step Undo/Redo, page reload/local recovery and legacy scenes with no `accentsEnabled` field; legacy normalization must default the accent toggle on only when Ground Cover itself is enabled.
8. Export GLB before and after enabling accents. Confirm the export contains the editable Ground mesh but no render-only grass, flower or stone instances. Scene Explorer counts, Half-Edge topology, source render geometry, material slots, UVs and per-object scene object count must remain unchanged.

### Safety / implementation limits

- Grass, flowers and stones share the same 512-instance per-Ground and 2,048-instance global caps across up to four Grounds. Up to 12.5% of the currently available Ground budget is reserved for at most 64 accents; no fifth Ground is rendered by this layer.
- Accent placements are deterministic, bounded grid samples of the existing Ground height field. Flower and stone materials/geometries are shared per style/type. Accent meshes cast/receive no shadows and use empty raycast functions.
- The preview is viewport-only and does not produce editable flower/stone objects, dense ground-cover flowers, physical ecology/biome simulation, shadowed accents or exported animation. Use the existing Add → Surface → Flowers / Rocks tools for independently editable scene objects.

## v0.1.279 — Transform animation timeline

- In Object Mode, select one mesh and insert a key at frame 1. Move/rotate/scale it, set frame 24 and insert/update a second key. Scrub between frames and confirm Location/Scale interpolate linearly while Rotation follows the shortest quaternion path; poses hold before the first and after the last key.
- Select multiple objects and insert keys together. Confirm each uses its own local transform and one Undo/Redo restores the complete selected keyframe set. Delete the current-frame key and confirm only that frame is removed; deleting on a frame without keys must not add history.
- Play at 12, 24, 30 and 60 FPS, confirm loop from End Frame to Start Frame, Pause, frame stepping, marker jumps and safe pause when the app is backgrounded or a scene command starts.
- Refresh and use local recovery; confirm timeline range/FPS and all transform keys persist. Duplicate an animated object and Separate Selection from an animated source; both resulting objects should keep the expected transform track. Check nested/parented object transforms and selected parent/child animation.
- Confirm playback is disabled in Edit Mode, no mesh vertices/topology/materials are changed by playback, current-frame transform edits require explicit Insert/Update Key, and still PNG rendering pauses playback. Camera/light/material animation and GLB animation export are not implemented in this first pass.
- With keyed objects, confirm Object Origin and Parent/Clear Parent reject affected hierarchy changes, Join Objects rejects keyed source/child tracks when it would remove or change their local coordinate space, and deleting a parent that would detach an animated descendant shows an explanatory rejection without changing the scene.
- Record device, browser/backend, selected object count, keyframe count, frame range/FPS, Undo/Redo/recovery results and any visible playback hitching.


## v0.1.280 — Camera and light transform keyframes

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Add two cameras. Select Camera A in Scene Explorer List, insert a frame-1 key, change its Scene-panel Location/Rotation, set frame 24 and insert a second key. Enter Camera View for Camera A, play and scrub intermediate frames. Confirm the viewport follows Camera A and its frustum guide tracks its evaluated transform. Switch to Camera B and confirm its pose and track are independent.
2. With Camera A active, confirm timeline status and key markers refer only to that camera even when mesh objects remain selected in the background. Insert/update/delete at the current frame; verify one Undo/Redo restores the complete camera track and scene transform. Refresh and recover the scene; confirm camera track and selected camera identity persist. Camera FOV, near/far clipping and guide visibility must not change during transform playback.
3. Repeat frame-1/frame-24 keys for Point, Spot and Area lights. Confirm each light's position/rotation follows the timeline and its own guide remains aligned. For Spot, verify target position and direction follow both translation and rotation. For Area, resize Width/Height between keyed frames and confirm those dimensions are not animated. Color, intensity, distance, angle, penumbra, decay and shadow settings must remain unchanged by transform playback.
4. Switch between mesh, camera and light selection. Confirm only the currently active scene-item type is keyed; a stale mesh multi-selection must never receive keys while a camera or light is active, and a selected light must not key an active camera. The existing multi-selected mesh keying path must still create one track per selected mesh.
5. Build a mixed scene with mesh, camera and light tracks and verify the shared cap counts all of them: at most 120 keyframes per scene item and 256 animated tracks total. Confirm insert at the cap rejects before writing any additional track. Load/restore an over-limit scene fixture and verify the complete preflight rejection happens before any staged mesh/resource allocation or scene replacement.
6. Play, pause, loop and jump to key markers at 12/24/30/60 FPS. Trigger a scene command, background the tab and capture a camera still PNG; confirm playback pauses and the camera/light pose remains stable for capture. Return to the timeline and confirm it resumes only after an explicit Play action.
7. Verify one-step Undo/Redo, refresh, IndexedDB local recovery, scene restore and older snapshots that lack camera/light `transformKeyframes`. Camera and light tracks must be independent of material settings, mesh topology and GLB geometry; export should remain the stable scene transform, not an arbitrary sampled animation frame.

### Scope boundaries

- This increment animates only scene-root camera/light Location, Rotation and Scale. PerspectiveCamera lens/clipping/guide settings and light appearance, photometry, dimensions and shadow settings are not keyed.
- Camera and light tracks share the existing 1–1000 frame range, 120-keys-per-item and 256-scene-track caps. Camera/light animation export, animation rendering, Bezier/easing, constraints, drivers and NLA are not included.
- Record device, browser/backend, number/type of animated items, keys per item, mixed track count, Undo/Redo/recovery results and any playback/helper lag.

## v0.1.281 — Material PBR Slot Keyframes

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Select an ordinary mesh in Object Mode with a supported MeshStandardMaterial slot. At frame 1 set Base Color, Roughness, Metalness and Detail Strength to one appearance and choose **Insert / Update Material Key**. Change all four values at frame 24 and insert another material key. Scrub frames 1, 6, 12, 18 and 24; confirm color channels and PBR values interpolate smoothly, with endpoint holds before/after the keyed range. Playback should apply the same material animation without changing mesh transforms or geometry.
2. On a joined multi-material mesh, select different material slots and create distinct keys for each. Confirm the timeline markers/status show the active slot's material keys and switching slots reads that slot's values. Key one slot without affecting adjacent slots or meshes.
3. Update an existing frame key and verify it replaces rather than duplicates the key. Delete a key and confirm only that frame is removed; delete on a frame with no key and confirm no state/history change. Verify 120 keys per material slot and the shared 256-track cap across mesh/camera/light transform tracks plus material-slot tracks; rejection must leave the scene and track set unchanged.
4. Duplicate an animated mesh and Separate Selection from an animated mesh. Confirm the material tracks are copied to each expected object and each material is independent after duplication. Undo/Redo each operation; refresh and recover from IndexedDB; confirm all slot tracks and values remain. Confirm old scenes without `materialAnimationTracks` still restore.
5. While any material keys exist on a mesh, attempt Duplicate/Add, Remove and Reorder Material Slot; each must reject with no material list, face assignment or track mutation. Attempt Join with animated material sources; it must reject before geometry/material mutation. Remove all material keys and confirm slot management/Join return to their previous supported behavior.
6. Confirm changing image maps, UV mapping/transforms, Texture Scale, material image channels, visibility, object transforms, modifier stack, mesh topology and face-material assignments do not get implicitly keyed. Scrubbing must not rebuild geometry, UVs or image textures. Edit Mode and active modifier/modal/render operations block timeline editing/playback as expected.
7. Export GLB at frame 12 and verify the exported materials contain the evaluated Base Color/Roughness/Metalness/normal detail appearance for that frame, while exported geometry, material images, UVs and hierarchy remain valid. Animation tracks are intentionally not exported; the GLB material must be static.
8. Record device, browser/backend, mesh type, slot count, animated slot count, keys per slot, combined transform/material track count, frame range/FPS, playback hitching, Undo/Redo, duplicate/separate behavior, local recovery and GLB material result.

### Scope boundaries

- Material keyframes support Base Color (RGB channels), Roughness, Metalness and Normal Detail Strength per existing material slot. They are explicit keys with linear interpolation and endpoint holding; there is no auto-key, Bezier/easing, node graph, opacity, emission, texture-image, UV, texture-scale or animated shader support.
- Material slots with tracks cannot be added, duplicated, removed or reordered; Join refuses animated material-slot sources. This avoids remapping animation tracks to a different slot without explicit user intent.
- Material tracks share the 256 scene animation-track cap with mesh/camera/light transform tracks and have at most 120 keys per slot. GLB/GLTF export retains only the material state sampled at the current frame, not the animation tracks.


## v0.1.282 — Per-key Animation Interpolation

1. In Object Mode, key a mesh at frames 1 and 24 with clearly different Location, Rotation and Scale. Select the frame-1 key and set **Transform Key Outgoing Interpolation** to Linear; scrub frame 12 and record the halfway pose. Change frame-1 to Constant / Step and verify the frame-1 pose holds through frame 23, then changes on frame 24. Change it to Bezier · Auto and verify the movement eases at both ends while still reaching the frame-24 pose exactly.
2. Repeat the three modes on a camera in Camera View and on a Point/Spot/Area light. Confirm camera guides and Spot targets continue to follow the evaluated transform and exact keyframe endpoints remain unchanged.
3. On a keyed material slot, use **Material Key Outgoing Interpolation** with different Base Color, Roughness, Metalness and Normal Detail Strength values at frames 1 and 24. Verify Constant holds all four values until the next key, Linear reproduces midpoint values, and Bezier Auto eases all channels together. Switch material slots and confirm their interpolation modes remain independent.
4. Test a multi-object transform selection where keys at the same frame use different modes. The transform selector should show Mixed selection; applying a mode should update every selected object's key at that frame. A material interpolation change must affect only the active mesh's active material slot.
5. Verify same-frame Insert / Update preserves the existing outgoing interpolation mode. Undo/Redo the interpolation change, scrub while playing, pause, refresh, and recover locally. Confirm older v0.1.281 keyframes still evaluate linearly and that playback, camera still capture, material texture maps, UVs, geometry, topology, modifiers and saved GLB remain unaffected.
6. Confirm interpolation controls disable when no key exists at the current frame, during playback, in Edit Mode, during camera render, while modifiers are busy and during modal operations. Confirm choosing a mode never creates a key and the outgoing mode stored on a key only affects the segment up to the next key. Record device, browser/backend, target type, key frames, mode, midpoint values and Undo/recovery result.


## v0.1.284 — Animation Graph Editor and Editable Bezier Handles

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create two transform keys on a mesh and two keys on a scene camera or light. Create two material keys on one supported material slot. Select a key in the Dope Sheet and confirm the Graph Editor opens on the correct target/key. Verify the channel selector offers Location X/Y/Z and Scale X/Y/Z for transform tracks, plus Base Color R/G/B, Roughness, Metalness and Normal Detail Strength for material tracks. Rotation is intentionally not a scalar graph channel.
2. For Location X, Location Y, Scale X and Roughness, drag the outgoing handle of the earlier key and incoming handle of the later key independently. Confirm the handle stays within the adjacent segment, its time fraction cannot cross the midpoint, and material value handles remain inside their property's legal range. Verify only the chosen channel changes and the viewport updates during scrubbing/playback.
3. Confirm the edited outgoing segment switches to Bezier. Set the segment to Linear and Constant/Step; verify both bypass the custom handles without deleting them. Switch back to Bezier and verify the edited shape returns. Use **Reset Selected Channel Handles** and confirm the selected channel returns to automatic handles without changing the key's other channels or values.
4. Focus each handle and use arrow keys to nudge it. Confirm keyboard nudging obeys the same time/value limits as pointer dragging. Test touch pointer capture and drag cancellation/lost pointer capture; cancel must not commit a partial edit, and ordinary viewport gestures must work immediately afterward.
5. Verify custom incoming/outgoing handles remain attached to their key when inserting/updating values at the same frame, retiming a key to a free frame, duplicating and separating meshes, and restoring the scene. Undo/Redo the handle drag and reset; refresh and recover from IndexedDB. Confirm interpolation modes, handle coordinates and evaluated channel values return together.
6. Test endpoint holds and a segment with more than two keys. The earlier key owns the outgoing segment, while the later key's incoming handle controls that segment's end. Confirm exact key values remain exact, a later segment is unaffected, and constant/linear segments ignore but retain any custom controls for future Bezier use.
7. For a camera/light transform track, verify Location/Scale handles update the animated pose and camera frustum or light guide. For material tracks, verify color/PBR channels update independently and no image texture, UV, topology, modifier, unrelated material slot or light photometry is changed. Rotation must continue to use shortest-path quaternion SLERP.
8. Record device, browser/backend, target type, channel, key frames, incoming/outgoing handle values, evaluated midpoint, pointer/keyboard method, Undo/Redo and recovery result.

### Scope boundaries

- This first graph view displays and edits one scalar channel at a time. It supports mesh/camera/light Location and Scale components and material Base Color RGB, Roughness, Metalness and Normal Detail Strength.
- Quaternion Rotation remains shortest-path SLERP; no Euler/quaternion component curves are exposed. There are no weighted tangent modes, graph overlays, time/value grid editing, drivers, constraints, rigging, bones, shape keys, NLA, motion paths, audio sync or animation export.
- Bezier handles are stored on existing keyframe records as optional bounded per-channel `curveHandles`; old keys and scenes without those fields remain compatible. Linear and Constant/Step segments bypass authored handles without deleting them. GLB/GLTF export remains static.

## v0.1.283 — Animation Dope Sheet and Key Retiming

On Android Chrome/WebGPU and desktop Chrome/Edge WebGL2, create transform tracks on two meshes, one camera and one light, plus a material-slot track. Expand Scene → Animation Timeline → Animation Dope Sheet. Verify each object/slot appears as a separate row, labels/counts are correct, the active row is highlighted, and search finds a track by object name, kind or slot label. Confirm the row list remains bounded to 64 visible rows and search can reach additional tracks.

Select each row and verify the correct mesh/camera/light becomes active without creating an Undo entry. Select each diamond and verify the correct frame is loaded and the item/slot is activated. Scrub to a destination frame and use Move Selected Key. Verify the marker moves, its transform/material values and outgoing interpolation remain unchanged, the evaluated scene updates at the destination, and one Undo/Redo restores/reapplies the retiming. Repeat for material keys and verify the active slot stays correct. Attempt to move onto an occupied frame, move to the same frame, retime a missing/stale target, and move outside frame 1–1000 through a direct test call; every rejection must leave all source keys untouched.

Search while the list is expanded, clear the search, refresh the scene, switch targets, and background/foreground the tab. Confirm selected-key state does not cause a stale object mutation, search focus remains usable, playhead indicators update without rerendering the entire Dope Sheet each animation frame, and the editor remains responsive with 256 tracks × 120 keys. Confirm no track data is serialized outside the existing scene keyframe records and offline app-shell caching includes `AnimationDopeSheet.js`.


## v0.1.285 — Graph Editor Handle Types

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. On a mesh transform track, select an interior key with both a previous and next key. Choose **Free**, drag incoming and outgoing handles independently, then choose **Aligned**. Drag each side in turn and confirm the opposite handle moves to preserve the same tangent slope even when neighboring frame spans differ, while its handle length stays independent. Switch back to Free and verify each authored handle coordinate remains editable.
2. Choose **Vector** and verify incoming/outgoing handles sit one-third toward their neighboring key values; with Vector on both ends, each segment should be straight. Choose **Auto** and verify an interior key derives a time-aware centered tangent. Choose **Auto Clamped** at a local maximum/minimum and verify its tangent becomes horizontal and the animated channel does not overshoot the adjacent key range. Check monotone unevenly spaced keys as well as equal frame spacing.
3. Drag one side while it is Auto, Auto Clamped or Vector. Confirm only that side changes to Free, the opposite side retains its selected type, and the authored coordinate remains stored while another automatic type is selected. Re-select Free and confirm the stored manual coordinate returns. Reset Selected Channel Handles should clear the selected channel's custom coordinates and handle modes, returning to automatic Bezier handles.
4. Repeat on a material slot using Roughness, Metalness and Base Color R/G/B. Confirm color values stay within 0–255, Roughness/Metalness stay within 0–1 and Detail Strength stays within 0–2. Repeat transform handles on a scene camera and each light type. Rotation must continue to use shortest-path quaternion SLERP and must not display scalar handles.
5. Verify the Handle Type selector reflects the selected key/channel, updates both available incoming/outgoing sides, and disables with no selected key, during playback, in Edit Mode, while modifiers/rendering are busy and during modal operations. At the first/last keys, only the existing side changes. An isolated one-key track rejects handle mode changes without a history entry.
6. Update a keyed transform/material value at the same frame, retime a keyed key, duplicate and separate an animated mesh, then refresh/recover. Confirm handleModes and curveHandles remain attached to the same key/channel. Undo/Redo handle-mode changes and aligned handle dragging; confirm values, tangent slopes, mode and viewport playback all return together.
7. Confirm handle-mode data remains bounded in stored scenes. Invalid mode strings and non-finite/out-of-range handle coordinates are rejected or normalized safely. Verify no mesh topology, UVs, source texture images, modifiers, material slots, camera lens/light photometry or GLB animation payload changes. Record device, browser/backend, target type, channel, previous/current/next frames, mode, incoming/outgoing slopes, midpoint/extreme values, Undo/Redo and local-recovery outcome.

### Scope boundaries

- Handle modes are per key and channel: Free, Aligned, Vector, Auto and Auto Clamped. The current selector applies the selected type to both available sides. Aligned has one common tangent direction at an interior key with independently retained handle lengths. Auto Clamped is a monotone local tangent limiter, not a full global Bezier shape-preserving solver.
- There is still one displayed scalar channel at a time, no multi-curve graph overlay, range-select/copy/paste key editor, animation actions/NLA, drivers, constraints, rotation component curves, bones, shape keys, motion paths, audio sync or animation export.


## v0.1.286 — Multi-channel Graph Overlays

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least two transform keys on a mesh or scene camera/light. Open the Graph Editor from the selected Dope Sheet key. Choose Location X and verify Location X/Y/Z overlay toggles appear; choose Scale X and verify the three Scale axes appear instead. The selected channel is always visible and marked active.
2. Turn Y and Z overlays on/off while X remains active. Confirm the matching colored curves and key markers appear/disappear, the active X curve remains emphasized, handle controls remain only on X, and the common value range fits all visible channel values and custom handle values. Change the active channel to Y and confirm handle editing switches to Y without changing the other curves.
3. Verify channel families do not mix: Location and Scale are separate; Base Color R/G/B are one overlay family; Roughness/Metalness/Normal Detail Strength are one PBR family. Base Color uses its 0–255 range; PBR uses a shared 0–2 range; transform families fit their visible data/handles with padding. The graph status and accessible label identify the active channel and visible overlay count.
4. Repeat with material tracks. Toggle RGB curves and PBR curves, change the active channel, drag incoming/outgoing handles and scrub/play. Confirm only the active channel's stored handles/curve change, the other visible curves remain identical, and material channel bounds remain valid.
5. Switch a track/slot and return; confirm channel visibility resets to its compatible family default when the group changes and remains stable while switching channels within one group. Verify overlay choices are transient UI state and do not create scene Undo entries or modify keyframe records.
6. Test with 120 keys and at least three visible curves. Confirm the graph stays responsive, curves use the same evaluator as playback, selected-key markers align at the exact frame, and overlay toggles work on touch targets. Record device, browser/backend, channel family, visible channels, value range and playback result.

### Scope boundaries

- Multi-channel overlays are limited to compatible families (Location XYZ, Scale XYZ, Base Color RGB, and the three PBR scalar channels). They share one value axis per family; the active channel alone exposes editable handles.
- Overlay visibility is a transient Graph Editor preference. It is not serialized into the scene and does not affect playback, keyframe data, animation tracks or GLB export.
- This increment does not add pan/zoom, multiple graph panes, channel grouping beyond these families, scalar rotation curves, graph range navigation, or animation export.


## v0.1.287 — Graph Navigation

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least two transform keys on a mesh, camera or light, then open the selected track in the Graph Editor. Tap/click **Fit Curves**. Confirm the visible keyframes and authored incoming/outgoing Bezier handles are framed with padding, and the time axis remains inside the project's start/end frame range. Change visible overlay channels and verify Fit Curves includes every visible curve without mixing Location, Scale, Base Color or PBR units.
2. Use **Time + / Time −** and **Value + / Value −** independently. Confirm each axis zooms around its center and the other axis range remains unchanged. Use **Reset View** and confirm the full animation frame range and default compatible value range return. Verify the status line and axis labels show the updated ranges.
3. On desktop, place the pointer over a non-central curve point and scroll the mouse wheel. Confirm time zoom is anchored under the pointer. Hold Shift while scrolling to zoom values around the pointer; hold Ctrl to zoom both axes. Confirm the pointer anchor remains stationary until a frame-range boundary is reached.
4. Drag an empty part of the graph with mouse, pen and touch. Confirm curves/keys move with the pan gesture and time panning clamps at the configured project start/end frames. Drag a Bezier handle instead and verify the original handle-edit path still works. Cancel/lost capture during graph pan and confirm it restores the pre-drag view without changing keyframes or scene Undo history.
5. Switch active channels within a family and verify the current navigation range is retained. Switch track or channel family and confirm the view initializes safely for that context. Toggle additional sibling curves and verify the value window expands when needed to keep newly visible data in view. Re-open the Graph Editor and confirm view state is transient (no scene serialization or undo entry).
6. Repeat on a material slot with Base Color RGB and PBR overlays. Verify Fit Curves includes custom handle values, wheel/drag navigation does not edit material keys, handles remain clamped to their legal value domain, and playback uses the unchanged shared evaluator. Test with up to 120 keys and three visible channels; record device, browser/backend, fit range, pan/zoom gestures, pointer capture and performance.

### Scope boundaries

- Graph navigation is editor-only state: it is not saved in the scene, does not create Undo entries and does not change animation keyframe records, playback evaluation or GLB export.
- Time panning/zooming is clamped to the configured animation frame range. Value panning/zooming is bounded to finite graph coordinates. Fit Curves includes the visible channel keys and tangent-handle positions; Reset View returns the full project frame range and the default unit-family value range.
- Navigation does not add multiple graph panes, rotation component curves, direct key range selection/copy/paste, animation actions/NLA, drivers, constraints, rigging, motion paths, audio sync or animation export.


## v0.1.290 — Multi-key Graph Delete

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create at least three transform keys on a mesh and a scene camera/light; create at least three material keys on one material slot and a separate material slot. Open the Graph Editor for each track, select one marker, then Shift-select multiple markers or use Box Select Keys across visible compatible channels. Press **Delete Keys** and confirm only those selected complete key records disappear from the active track. Other transform targets, material slots and unselected keys must remain unchanged.
2. Delete only the first key, only the last key, and a non-contiguous middle group. Confirm surviving keys retain exact frame numbers, values, quaternion/scale/location data, interpolation, incoming/outgoing Bezier coordinates and handle modes. Verify the current active key moves to the nearest surviving key and the Dope Sheet/Graph Editor do not retain stale frame IDs.
3. Select every key in a transform track and delete them. Confirm the now-empty transform track disappears from the Dope Sheet, the graph clears its active selection, other targets/slots remain, and the scene stays usable. Repeat by deleting all keys from one material slot while a different material slot remains animated; only the emptied slot track should be removed.
4. Test one-key tracks, 120-key tracks and selection sizes from 1 through 120. Confirm one Undo restores the entire deleted group and exact key/handle metadata; Redo removes it again. Verify local recovery after reload, and test deletion after Undo when Redo history exists: declining the branch confirmation must leave the keys and selection untouched.
5. Confirm the control is disabled with no selected keys and during Edit Mode, playback, render capture, modifier evaluation, modal transforms and other modal operations. Verify hidden/selection-locked mesh targets reject safely. Test touch/pen/mouse use, accessible button labels and the nested Animation Help instructions.

### Scope boundaries

- Delete removes complete selected key records from exactly one existing transform or material-slot track. It does not delete an entire object, material slot, animation target or unrelated track. Removing every record safely removes only that keyframe track.
- A successful batch is one branch-sensitive CommandBus Undo/autosave transaction. Keyframe values, interpolation, Bezier handles and handle modes on survivors remain unchanged; graph/Dope Sheet selection is transient and re-anchors to the nearest surviving key or clears when the track disappears.
- Cross-track/group deletion, key copy/paste between targets and vertical multi-key value transforms are now covered by prior animation increments. Scalar rotation curves, drivers, constraints, bones, shape keys, motion paths, audio sync, animation rendering and animation export remain future work; reusable Actions/per-target playback and first-stage NLA strips are covered in v0.1.297–v0.1.298.

## v0.1.298 — Non-destructive NLA Tracks and Strips

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Build a Transform Action and add it as an NLA strip to one mesh, then to multiple selected compatible meshes. Repeat with a scene camera and Point/Spot/Area light Transform Action. Confirm strips refer to the same reusable Action ID while each target retains an independent lane; adding NLA never copies, overwrites or edits ordinary Dope Sheet keys.
2. Create a Material Action and add it to the same valid PBR-capable material slot across multiple selected meshes. Confirm wrong target types, hidden/locked meshes, invalid/missing slots and unsupported material capabilities reject the entire target group before any strip is added.
3. Test start frames, scale (0.1×/0.5×/1×/2×/10×), repeat count, reverse, influence 0/0.5/1 and Replace/Add blending. Scrub the shared playhead through strip start, middle, repeat boundaries, final end and outside the strip range. Overlap two strips on one lane and confirm they blend in insertion order. Verify the shared master transport remains the only clock.
4. Mute and unmute an individual strip, then the complete lane. Confirm other targets and other lanes continue evaluating. Update strip timing/blend settings and verify only the selected strip changes. Remove one of several strips; then remove the final strip and confirm the captured base Transform/Material pose is restored when no ordinary live keyframe track is present.
5. Rename an Action while strips reference it and confirm the strip continues working. Attempt to delete a referenced Action and confirm it is refused with no scene mutation. Remove all strips that reference an Action, then confirm deletion succeeds while already-assigned target keyframe copies remain independent.
6. Save, Undo/Redo, reload/restore and use local recovery with mesh/camera/light Transform strips and mesh Material strips. Confirm NLA data and Action IDs remain valid, failed restore rolls back the previous scene, and old snapshots without NLA data restore unchanged. Duplicate an NLA-enabled mesh and Separate Selection; verify both outputs receive independent NLA metadata and correct Action references.
7. Verify limits: 16 NLA lanes and 64 strips per target, 512 strips per scene, 256 combined animation tracks, Action assets <=64, Action/keyframe <=120 and stored frames 1–1000. Confirm strip end labels stay clamped to the 1000-frame timeline bound, phone controls remain usable and all help stays inside the existing Animation Help disclosure.
8. Record device, browser/backend, Action type/name, target family/count, strip timing/repeat/reverse/influence/blend, overlapping order, mute, final-strip base restoration, referenced-Action deletion guard, limits, Undo/Redo and local recovery results. Automated source tests do not substitute for live browser acceptance.

### Scope boundaries

- NLA lanes and strips are a separate target-owned composition model. They reference reusable one-track Actions by stable ID and never rewrite ordinary Dope Sheet keyframe records.
- Transform strips layer on mesh/camera/light targets; Material strips layer on a validated mesh material slot. The first lane captures its target base once; removing its final strip restores that base if no ordinary live keyframe track supplies the result. Rename is safe while referenced; deleting a referenced Action is blocked.
- The shared scene timeline is the only clock. This first pass does not add independent NLA transport, multi-track Action clips, transitions, meta-strips, animated strip influence, track solo, drivers, constraints, bones, shape keys, motion paths, audio sync, animation rendering or GLB/GLTF animation export.

---

## v0.1.297 — Multi-target Action assignment and per-target playback

- Create a Transform Action from one animated mesh, select two or more compatible empty mesh Transform tracks, and assign it once. Confirm every target receives the same independent keyframe values and starts at the correct pose without changing the source track or reusable Action asset.
- Repeat with a Material Action and multiple PBR-capable meshes using the same valid material slot. Confirm invalid slot/material targets reject the whole group and no target receives a partial track.
- Include one already-animated target in a multi-selection and confirm the complete assignment is rejected; verify existing keys, other targets and Undo history remain unchanged. Repeat with a hidden/locked mesh, wrong target type, empty selection and near-256-track scene.
- Select each assigned track in the Dope Sheet/Graph Editor. Disable one track while the others keep animating; restore it, compare 0.5×/2× speed, use positive/negative frame offsets, and enable local looping. Confirm each target/slot uses its own settings while the shared master playhead remains synchronized and unassigned tracks retain prior behavior.
- Edit one assigned target’s key values and verify another target plus the reusable Action asset are unchanged. Delete the source library Action and verify assigned target tracks continue playing.
- Save, Undo/Redo, reload/restore and clear/recover a scene containing mesh, camera, light and material-slot assignments. Confirm settings persist, restore rollback retains the previous scene and no assignment is left pointing to missing target data. Duplicate an assigned mesh and Separate Selection from one; confirm independent track/playback copies and correct Action timing.
- Verify the 64-Action, 120-key-per-track and 256-track limits, phone tap target sizes, playback control focus/keyboard use, and no Help content outside the existing Animation Help disclosure.


## v0.1.299 — Animation Motion Paths

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create Transform keys on one mesh across several frames, then calculate Motion Paths with every-frame, 2-frame, 4-frame and 8-frame sampling. Confirm the world-space trajectory follows playback through each keyed position, exact endpoints and authored keyframe ticks. Scrub the timeline; the live object moves while the path guide remains fixed in world space.
2. Repeat with a scene camera and a Point/Spot/Area light. Parent one animated mesh beneath a static transformed parent and then beneath an animated parent. Confirm the path includes complete parent-space motion without changing live transforms. Include a target with no local keys that inherits an animated parent's path.
3. Create a reusable Transform Action, assign it with per-target speed/offset/loop settings, then add one or more NLA strips with scale, repeat and reverse. Calculate paths and compare their sampled trajectory to playback across strip boundaries, repeated segments and inactive ranges. Confirm Material-only animation does not create a Transform Motion Path.
4. Select up to eight animated targets and calculate paths. Verify the 2,048-point scene cap, 256-point per-target cap, adaptive downsampling, finite-coordinate rejection and readable skipped-target status. Test empty selection, unkeyed targets, hidden/locked meshes, collapsed frame range and maximum 1–1000 timeline bounds.
5. Change a key, Action assignment/playback setting, NLA strip or track setting, parent transform, object transform, and scene content. Confirm cached paths are cleared and status asks for recalculation. Clear Paths manually, reload/restore the scene and verify paths are not serialized or recreated automatically. Camera still PNG output must omit viewport-only path guides; path geometry must not appear in Scene Explorer, picking, GLB export or saved scene geometry.
6. Test mouse, touch and pen use of the sampling selector and both buttons. Confirm controls remain inside the Animation Timeline, help stays nested in the existing Animation Help topic, and calculating/clearing guides creates no Undo entry or autosave mutation. Record target family/count, range, sample step/count, parent nesting, Action/NLA configuration, renderer/backend, path readability, frame rate and still-render exclusion.

### Scope boundaries

- Motion Paths are transient world-space viewport guides sampled from the same Transform, assigned Action and Transform-NLA evaluators used by playback. They do not modify object transforms, geometry, keyframes, selection or scene serialization.
- Maximum eight targets, 256 samples per target and 2,048 samples total. Sampling is bounded and deterministic, retaining frame endpoints and a representative subset of authored keyframe/strip boundary ticks. Recalculate after changing keys, Actions, NLA, transforms or parenting; successful scene commands clear the cached path preview.
- This first pass has no editable path handles, frame labels, path baking, pose markers, auto-key, scalar rotation channels, drivers, constraints, rigging, bones, shape keys, audio sync or animation export. Live browser/device acceptance remains required.


---

## v0.1.300 — Auto-Key Recording

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Confirm Auto Key is **off by default** in a fresh scene and for a legacy scene without an `autoKey` setting. With it off, commit Move/Rotate/Scale and change supported PBR values; verify no keys are added. Toggle it on and reload to confirm the scene setting persists.
2. With Auto Key enabled, move, rotate and scale one mesh using viewport G/R/S, then confirm. Verify one complete local Transform key is inserted at the current scene frame. Repeat for multiple selected meshes, an active scene camera and each supported Point/Spot/Area light transform.
3. Repeat with typed Scene Properties position/rotation/scale fields for meshes, cameras and lights. Confirm numeric edits create keys only for transform properties; camera lens, light color/intensity/shadow properties and other non-transform fields do not create Transform keys.
4. Change Base Color, Roughness, Metalness and Normal Detail Strength in a supported PBR Material slot. Confirm a Material key is inserted or updated for only that slot. Texture-map import, Texture Scale, material-slot reorder/rename and unsupported material changes must not create misleading PBR keys.
5. Drag a modal transform and press Escape; no key should be recorded. Confirm Enter creates the transform and key in one Undo step; Undo removes both, and Redo restores both. Repeat for typed property edits and material changes. Updating an existing frame must preserve outgoing interpolation and Bezier handle metadata.
6. Apply an assigned Action with playback speed/offset and verify Auto Key stores at the Action-local frame corresponding to the current scene playhead. When an unmuted, nonzero-influence Transform or Material NLA strip actively controls the same target/property/frame, Auto Key must skip that key rather than insert a base key hidden beneath the strip. Muted, zero-influence and out-of-range strips must not block insertion. For a multi-object transform where any selected target is NLA-controlled, confirm the key insertion is atomic and does not partially key the other targets.
7. Confirm Auto Key is disabled while playback or a blocking modal/editor operation is active. Edit Mode topology operations, object visibility/selection, camera projection settings, light appearance settings, material texture images, scene lighting and unrelated settings must not create automatic keys. Explicit Insert Keyframe continues working when Auto Key is off.
8. Verify keys, the Auto Key setting, Undo/Redo, local recovery, object duplication and Separate Selection preserve the expected state. Record device, browser/backend, target kind, operation, scene/local frame, NLA guard behavior, same-frame metadata, Undo/Redo and persistence results. Automated source tests do not substitute for live browser acceptance.

### Scope boundaries

- Auto Key is scene-persisted and off by default. The first pass records committed Object Mode mesh/camera/light Transform edits and supported PBR Material slot changes. Modal G/R/S records only on confirm; cancellation creates no key.
- Auto Key shares the edit's existing CommandBus/Undo transaction. Existing keys retain interpolation and Bezier handle metadata. Assigned Action playback maps the scene frame to its local frame. Active NLA strips protect the keyed base from hidden/overridden key insertion.
- Scalar rotation curves, delta-only channel selection, keying sets, drivers, constraints, bones, shape keys and NLA strip editing/transition behavior remain future stages.

## Animation baking (v0.1.301)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a Transform track with several keys and assign it as a reusable Action. Enable Action playback with a non-default speed, offset and/or loop. Add at least one Transform NLA strip with a different start frame, time scale, repeat count, reverse direction, influence and blend mode. Record the visible target pose at multiple scene frames.
2. Select the animated target, choose **Every frame** sampling and run **Bake Selected Transform Animation to Keys**. Confirm new Dope Sheet keys use scene-frame positions and the target matches its pre-bake evaluated pose at every sampled frame. Confirm the target's assigned Transform Action playback and Transform NLA lanes are removed, but the reusable Action asset remains in the library.
3. Repeat using every 2/4/8/12/24 frame sampling. Confirm exact endpoints and authored key/strip event frames are retained; intermediate motion is approximated by Linear interpolation between generated samples. Confirm a schedule containing more than 120 mandatory source frames is rejected without changing any target.
4. Give a target ordinary direct Transform keys outside the selected bake range plus an active NLA strip. Bake a narrower range; confirm keys outside the range remain unchanged. Repeat with an assigned Action playback track and confirm the old Action-local key array is converted into scene-frame keys rather than misinterpreted as scene time.
5. Select multiple animated targets and bake together. Confirm the operation is atomic: a locked/hidden mesh, invalid target or over-budget target rejects the whole batch before mutation. More than eight selected targets must be blocked. Non-animated selected targets may be skipped with a status explanation while eligible targets are baked.
6. Confirm Material NLA lanes and material Action playback are untouched. Confirm the original reusable Action assets can still be renamed, duplicated, assigned to another target or deleted once no remaining strip references them.
7. Undo once. Confirm the original Transform key arrays, Action playback settings and every Transform NLA strip/lane are restored. Redo once and confirm baked keys return. Reload and verify the baked track persists through local recovery.
8. Run Motion Paths before baking, then bake. Confirm the old transient path guide is cleared and can be recalculated from the baked keys. Confirm camera still capture and GLB mesh export are unaffected by the editor-only bake operation.
9. Test a scene with 120 existing keys and a partial bake range that would exceed the 120-key per-target limit when outside-range keys are preserved. Confirm the bake rejects before changing keys, Action playback or NLA data.

### Safety / implementation limits

- The first bake pass converts only selected targets' Transform Action playback and active Transform NLA composition into ordinary Transform keys. Material Action/NLA baking is not included; Material lanes and their playback settings remain intact.
- The scene frame range and sample interval determine regular keys. Every in-range authored source key and active NLA strip/action-key boundary plus both endpoints are mandatory. If mandatory frames exceed 120, the bake is rejected. Regular samples are deterministically thinned when needed to stay within 120 Transform keys per target.
- New baked samples use Linear interpolation. With a range of 120 frames or fewer, Every frame captures each integer scene frame. Longer ranges keep all mandatory source events/endpoints but deterministically thin regular samples to the 120-key limit; larger intervals reduce keys and approximate the in-between path. Direct Transform keys outside the bake range are preserved unless the target used an assigned Action-local playback map, in which case its copied Action key array is replaced by scene-time baked keys.
- One CommandBus snapshot covers all selected targets. Reusable Action library assets are never modified or removed. No geometry, mesh topology, materials, parent links, cameras, lights, render settings or GLB source data are changed.


## Material Animation baking (v0.1.303)

### Android Chrome / WebGPU and desktop Chrome / Edge WebGL2

1. Create a supported PBR material-slot animation with Base Color, Roughness, Metalness and Normal Detail Strength keys. Create a reusable Material Action from the track, assign it to the same or another mesh slot, and configure non-default speed, offset and/or loop playback.
2. Add one or more Material NLA strips for that slot with different scene start, time scale, repeats, reverse, influence and Replace/Add blend settings. Record the visible material result at strip boundaries, Action key events and several intermediate scene frames.
3. Select the mesh and the intended material slot. Choose **Bake Selected Material Animation to Keys** using Every frame. Confirm scene-frame material keys are created and the displayed Base Color/PBR appearance matches the pre-bake evaluated result at every sampled frame. Confirm only the selected slot's Material Action playback and Material NLA lane are removed; Transform playback, other material slots, other NLA lanes and reusable Action assets remain.
4. Repeat for 2/4/8/12/24 frame intervals. Confirm range endpoints and every in-range authored source-key / active-strip event frame remain. Confirm a target with more than 120 mandatory frames is rejected before any selected mesh changes. Long ranges may thin optional regular samples but never mandatory source events.
5. Select several meshes that all support the same material-slot index and have independently assigned Material Action/NLA playback. Bake them together and confirm independent results are captured atomically. A hidden/locked target or incompatible material slot must reject the complete batch; more than eight targets must be blocked. Unanimated selected targets may be skipped with a status explanation.
6. Give the selected slot direct Material keys outside the bake range and combine them with an active NLA strip. Bake a narrower range; verify outside-range keys remain. Repeat with an assigned Action-local playback map and confirm the copied Action key array is converted into scene-frame keys, not misinterpreted as scene time.
7. Confirm a disabled assigned Action track with an active Material NLA lane uses that lane's captured base pose, matching live playback. Muted lanes, muted strips and zero-influence strips do not contribute to the bake. If there is no enabled playback or active intersecting strip, the command reports that no Material animation needs baking.
8. Undo once. Confirm the original selected-slot Material key array, Action playback metadata and Material NLA strips/lane return. Confirm Transform animation and other material slots were untouched. Redo, reload and verify local recovery. Recalculate Motion Paths only if the scene animation changed; Material bake should not clear Transform trajectory guides.
9. Verify the baked Material track remains editable in the Dope Sheet / Graph Editor, is included in scene save/recovery and duplication, and does not alter GLB source materials beyond the currently evaluated visual state.

### Safety / implementation limits

- Material bake is scoped to one selected material-slot index across up to eight selected mesh targets. Each slot receives at most 120 ordinary keyframes. Every target is capability-checked before mutation; incompatible slot selection rejects the batch atomically.
- The bake samples the existing Material Action-local playback mapping and layered Material NLA evaluator, including strip timing/repeat/reverse/influence/blend/mute. It removes only the selected slot's Material playback metadata and Material NLA lanes. Transform keyframes/playback, other Material slot tracks/playback/NLA lanes and reusable Action assets remain.
- New baked keys use Linear interpolation. Outside-range direct keys are retained unless the assigned Action-local track is being converted into scene time. No material maps, material slot ordering, face assignments, geometry, topology, transforms, render settings or GLB export structures are changed by the bake command.
- One CommandBus snapshot covers all selected meshes. Undo restores the original keys and playback/strip composition; Redo restores the baked slot tracks.


## Material Bake UI initialization hotfix (v0.1.303)

- Open the Animation workspace with no material selected, then select a mesh with a supported material slot. Confirm the timeline refreshes without a `materialKeyEnabled` ReferenceError, Material Key controls reflect slot eligibility, and the Material Bake button enables only for a valid selected mesh target set.
- Switch between mesh, camera and light selection, change material slots, and refresh the Animation workspace repeatedly. Confirm no `Command failed` message appears and the Material Bake button never enables for unsupported targets.
- Confirm explicit Material keys and Material Bake still execute through their existing CommandBus paths; this hotfix only changes local UI-state initialization order.

## Armature Rigs & Viewport Bone Selection (v0.1.317)

Run on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 after v0.1.317 is deployed. Confirm the Scene → Armature & Bones section remains in the existing workspace and APP/repository markers both report 0.1.317.

1. Add two armatures and create multiple root/child bones. Tap/click/pen-select each visible bone in the viewport. Confirm Active Bone follows the selected bone and the active guide highlights gold; choosing a different bone in the Active Bone selector must produce the same highlight. Switching armatures must highlight only the active armature's selected bone.
2. Select thin, short and long bones on a phone/tablet. Confirm the invisible, touch-friendly pick volume makes selection practical without visibly changing the guide silhouette or adding one draw call per bone. Try parent/child overlap and crossing branches; the nearest hit target should be selected deterministically.
3. Place a bone behind a visible mesh. The mesh must occlude the bone, including when the mesh is selection-locked. Expose the bone and tap again; it should become selectable. Confirm a nearer Light guide wins only when it is closer than the bone, and a nearer bone wins over a farther Light guide. Empty space must continue to clear ordinary mesh selection without selecting a hidden bone.
4. Confirm bone picking is available only in Object Mode. Edit Mode, render capture, playback and active modal operations must not change the active rig/bone through viewport picking. Selecting a bone must not change mesh/object selection, mesh topology, transforms, modifiers, collections or object visibility.
5. Add a root branch and a connected child. Change the parent Tail and confirm the connected child Head follows while its own length/direction remain intact. Add an unconnected child and verify its rest endpoints are retained when reparented. Edit Head/Tail/Roll, toggle Connected, reparent/unparent and check rest and pose remain separate.
6. Edit Pose Location, Rotation and Scale. Rotate/translate/scale a parent and confirm descendants inherit the pose while independent root branches remain fixed. The active-bone highlight must survive pose guide rebuilds, switching active armatures and switching the selected bone from the panel.
7. Undo/Redo bone creation, update, reparent and removal. Bone selection alone must not create an Undo entry. Refresh and verify rig data and active selection restore coherently. Test local recovery and scene replacement rollback; removing an armature must dispose its guides and hit targets.
8. Test the 16-armature, 64-bone and 32-level caps, duplicate names, invalid/zero-length bones, cycles, missing parents and parent-with-children deletion guard. Render a camera PNG and export GLB/glTF/OBJ/STL; guides and invisible pick targets must remain excluded. Existing mesh/light picking and camera/render output must remain unchanged.

Scope check: v0.1.316 introduced saved rig records, a bounded bone hierarchy, rest/pose transforms and viewport guides. v0.1.317 adds viewport bone selection and active-bone highlighting only. Mesh binding, vertex groups/weights, skin deformation, IK, bone constraints, pose keyframes, motion paths and glTF skin/skeleton export remain unimplemented. Do not treat this as a skinning or animation milestone.


## Vertex Groups & Bone Weight Authoring (v0.1.318)

Run on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 after v0.1.318 is deployed. Confirm the APP meta tag, visible badge, inline marker, service-worker cache and `version.json` all report 0.1.318.

1. On a simple editable cube, add two groups, rename one, remove one and verify case-insensitive unique names, stable selection and the 64-group bound. Add two armatures with multiple root/child bones; bind a group to an existing bone, switch its bone and armature, and verify the binding follows the selected pair. Remove a bound bone/armature and confirm the group's weights and name remain but the binding is cleared.
2. Enter Edit Mode. Assign the active group from Vertex Select, then Edge Select and Face Select; confirm the chosen component selection resolves to unique underlying vertex IDs only. Test weights 0, 0.25, 1, below 0 and above 1. Confirm values clamp, reassignment replaces the old value, Remove Weight removes membership, empty selection makes no mutation, and the selected count/status remains correct.
3. Assign one vertex to four groups, then attempt a fifth positive influence. The complete assignment must reject without changing any of the groups. Reassigning an already-used group must remain allowed. Select Weighted Vertices at several thresholds and verify the operation switches to Vertex Select and selects only matching group members. Group selection itself must not create an Undo entry.
4. Duplicate a weighted mesh and verify every group ID/name/binding/weight is copied into independent arrays. Assign to the duplicate and confirm the source does not change. Exercise Undo/Redo, save/export, refresh and local recovery; the same groups and weights must return on both meshes.
5. Use Separate Selection on one complete face island with group weights on vertices on both sides and across the split boundary. Verify both source and new mesh receive the correct compacted vertex indices; boundary vertices duplicated into both meshes keep the corresponding weights. Undo/Redo and repeat for multi-object Edit Mode separation.
6. Move vertices without changing topology and verify weights survive. Change vertex count or face connectivity, run topology-changing tools and Voxel Remesh; stale weights must clear rather than drift to new vertex IDs, while group names and still-valid bone links remain. Reassign after the topology change and verify the new signature is accepted.
7. Attempt Join Objects with one or more weighted participants. It must reject before scene mutation; object transforms, group weights, topology, selection, hierarchy and materials remain unchanged. Remove all groups and confirm the existing Join path works as before.
8. Capture a still PNG and export GLB/glTF/OBJ/STL. Confirm this stage does not deform the rendered/exported mesh, add unexpected geometry or claim a glTF skin. Armature guides and invisible pick targets remain excluded.

Scope check: v0.1.318 adds weight authoring records and selection/binding tools only. CPU/GPU skin deformation, inverse-bind matrices, bone animation, IK, B-Bones, bone constraints and glTF skin/skeleton export remain future work.


## CPU Bone Skinning Foundation (v0.1.319)

Run on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 after v0.1.319 is deployed. Confirm the APP meta tag, visible badge, inline marker, service-worker cache and `version.json` all report 0.1.319.

1. Create a simple editable mesh and an armature with at least two bones. Add one vertex group per bone, bind each group to its matching armature/bone, assign weights to different vertex regions, and confirm the first Object Mode evaluation captures a stable inverse-bind matrix for each group.
2. In Object Mode, rotate and translate a bone's Pose transform. Confirm fully weighted vertices follow that bone, partially weighted vertices blend smoothly between the pose and their rest position, and unweighted vertices remain fixed. Add a second group on selected shared vertices and confirm the two bone matrices blend deterministically; influence totals above one normalize and no vertex receives more than four influences.
3. Switch to Edit Mode. Confirm the mesh returns to its undeformed rest topology before selection/editing; assign or remove weights, then return to Object Mode and confirm deformation is recomputed from the immutable Half-Edge rest positions rather than compounded from the previous rendered pose.
4. Move/rotate/scale the mesh and armature together and confirm the bind relationship stays stable. Move only one and verify the expected relative rig-to-mesh relationship. Test parented bones, independent root branches and armature object transforms.
5. Rename a bound group and confirm its inverse-bind matrix is retained. Rebind it to another bone and confirm the matrix is recaptured; unbind or delete the referenced bone/armature and confirm the mesh safely returns to rest. Undo/Redo each bind, weight and pose change; refresh and verify matrices and group memberships persist.
6. Test UV-mapped meshes with Box/Cylinder/Sphere corner splits and edited UV-corner overrides. Confirm the per-render-vertex source map keeps split render vertices attached to the correct Half-Edge vertex, deformation has no index drift, and no internal `bl3ndSkinVertexId` attribute appears in GLB output.
7. Confirm active/evaluated modifier meshes are intentionally skipped (and remain unmodified by this skinning pass); Edit Mode, local recovery, duplicate and Separate Selection must not accumulate deformation. Test the 250,000-vertex and four-influence caps, singular transforms and malformed/missing bind matrices.
8. Capture a still PNG and export GLB/glTF/OBJ/STL. The current posed mesh may export as static geometry, but no glTF skin/skeleton, inverse-bind accessor, bone animation or IK is exported. Bone guides and invisible pick targets remain excluded.

Scope check: v0.1.319 adds deterministic CPU linear-blend position deformation for bound vertex groups on eligible Object Mode base meshes. It does not add GPU skinning, modifier-stack integration, animated bones, IK, bone constraints, B-Bones or glTF skin/skeleton export. Modifier/evaluated meshes are deliberately skipped. Android/desktop browser acceptance remains pending owner testing.


## Bone Pose Animation & Timeline Keying (v0.1.320)

Run on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 after v0.1.320 is deployed. Confirm the APP meta tag, visible badge, inline marker, service-worker cache and `version.json` all report 0.1.320.

1. Create an armature with a root bone and a connected child. Select the root in the Scene → Armature & Bones panel, set frame 1 and insert a Bone Key. Move to frame 24, change Pose Location/Rotation/Scale and use **Apply Bone & Pose Changes** with Auto Key off; because this bone already has a track, the current-frame pose must be keyed. Confirm markers appear at frames 1 and 24.
2. Scrub between keys and confirm all three local pose channels interpolate, descendants inherit the evaluated parent pose, and weighted meshes deform through the existing CPU skinning path. Scrub backward and forward repeatedly; geometry must be rebuilt from rest data rather than accumulating previous-frame offsets. Test a separate root branch and a second armature to ensure tracks do not cross-contaminate.
3. Remove the current key with **Remove Bone Key** and confirm the evaluated pose falls back to the remaining key or the static rest pose. Reinsert the key, then test Undo/Redo. Change a bone's Head/Tail/Roll and verify rest-space editing remains distinct from its keyed pose.
4. Enable the existing Animation Timeline Auto Key option, select a bone with no track and apply a pose at a non-start frame. Confirm the first key is created at the current frame. With an existing track, apply a second pose at another frame. Disable Auto Key and verify a bone without any track remains a static pose edit; selecting/scrubbing must not create keys.
5. Play a scene containing only bone pose keys (no object or material animation). Confirm the Play button enables, the current-frame marker advances, bone pose guides update and every eligible bound mesh deforms in sync. Pause, scrub and resume. Ensure Insert/Remove Bone Key controls disable during playback and render capture.
6. Verify bone key data survives scene save/export-recovery, refresh, local recovery, Undo/Redo and armature guide rebuilds. Remove a bone or armature and confirm existing bone-key data is removed with that rig and any corresponding vertex groups safely unbind. Rebind weighted groups and confirm the keyed pose drives the newly bound target only after a valid bind is captured.
7. Exercise frame bounds 1–1000, 120 keys per bone, 256 shared animation tracks and the Auto Key cap path. Rejected insertions must not partially change rest coordinates, pose keys, guide hierarchy, mesh deformation or Undo history. Verify existing Transform/Material keys and Actions/NLA playback continue to behave as before.
8. Export still PNG and animated GLB/glTF. Bone guides remain excluded. The current GLB/glTF animation exporter does **not** emit glTF SKIN/joints/inverse-bind data or bone animation channels; do not interpret the live CPU-skinned preview as skeletal export support.

Scope check: v0.1.320 adds local per-bone pose keyframes and live shared-timeline evaluation only. It does not add reusable Bone Actions, bone NLA, IK, bone constraints, B-Bones, GPU skinning, modifier-stack integration or sampled/glTF skeletal export. Animated bones and deformed weighted meshes require owner acceptance on real Android/desktop browsers; automated source/model tests do not substitute for that validation.


## Two-Bone IK Constraints (v0.1.321)

1. In Scene → Armature & Bones, create an armature with a connected parent/child bone pair. Select the child/end bone and add a Two-Bone IK constraint. Confirm the constraint selector shows the parent → child chain and Target/Pole fields load armature-local coordinates.
2. Move Target within the reachable annulus and apply. Confirm the parent bends toward the Pole side and the child reaches the target without either bone segment changing length. Move Target beyond maximum reach and inside minimum reach; confirm the chain clamps to the nearest reachable point rather than stretching or producing invalid values.
3. Move Pole to the opposite side and apply. Confirm the bend flips. Set Pole collinear with the root-target axis; confirm the solver uses a stable fallback and never produces NaN/Infinity. Set Influence to 0, 0.5 and 1; confirm 0 restores the authored/keyed pose, 0.5 blends partially, and 1 solves the full chain. Toggle Enabled off/on and remove/re-add the constraint.
4. Insert per-bone pose keys at several timeline frames, change IK target settings, and play. Confirm each frame starts from authored bone keys, evaluates IK, then updates CPU-skinned meshes from rest positions without accumulated deformation. Move/rotate/scale the armature and confirm the static armature-local Target and Pole move with it.
5. Add a second non-overlapping pair and confirm multiple chains solve. Attempt to reuse either bone in another chain and confirm rejection without modifying the existing constraint. Reparent or remove a referenced bone and verify the invalid chain is safely removed. Test Undo/Redo, refresh, local recovery and constraint selection.
6. Confirm no bone is stretched, authored pose keys remain unchanged by IK evaluation, weighted mesh deformation follows the solved pose, and model export still does not claim to include a native skeletal rig. Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 acceptance must be recorded separately from automated tests.


## Animated IK Object Controllers (v0.1.322)

1. In Scene → Armature & Bones, create a connected parent/child bone pair and add a Two-Bone IK constraint. Confirm both controller selectors default to **Fixed armature-local point** and the numeric Target/Pole values still solve as before.
2. Add a scene mesh to act as a target controller. Choose it in **Target Controller**, leave Pole Controller fixed, and Apply IK Settings. Move the controller and confirm the chain end follows its world-space origin without editing the saved fixed Target vector. Repeat with an independently animated Pole Controller and confirm the bend plane follows its origin.
3. Animate controller Location/Rotation/Scale using the existing timeline and Auto Key. Scrub and play; object animation and object constraints must evaluate before IK so the bone chain follows each sampled controller pose. Parent a controller under another animated mesh and verify world-space tracking remains correct.
4. Use a controller that is hidden in the scene hierarchy; it must continue to drive IK. Move the controller beyond the chain reach and near the root; the solver must retain its no-stretch reach clamping. Influence and Enabled must continue to blend/mute the result.
5. Set a selector back to **Fixed armature-local point** and confirm the saved vector becomes active again. Delete a referenced controller and confirm the controller link is cleared and its static-point fallback is used. Save/restore and local recovery must clear the missing object reference without dropping the rest of the IK constraint.
6. Undo/Redo controller assignment, rename controllers, duplicate scene snapshots and refresh. Stable object IDs must keep valid references; deleting or restoring an object with a missing/duplicate ID must never bind the constraint to an unrelated scene mesh.

## Bone Actions & Non-Destructive NLA (v0.1.323)

Run on Android Chrome/WebGPU and desktop Chrome/Edge WebGL2 after v0.1.323 is deployed. Confirm the app meta tag, visible badge, inline `APP_RELEASE`, service-worker fallback/cache and `version.json` agree on 0.1.323.

1. Create a two-bone armature and key both bones at multiple frames. In Scene → Armature & Bones, enter a unique name and choose **Create from Keys**. Confirm the Action stores both keyed bone tracks. Change the original bone keys at a later frame and confirm the Action remains unchanged; create a second Action and confirm duplicate names receive a deterministic suffix. Rename each Action and verify names remain unique.
2. Select an Action and create an NLA strip at a later timeline frame. Scrub before, inside and after the strip; confirm the keyed base pose remains visible outside the strip and the Action composes only inside it. Repeat with two overlapping strips and verify stack order is stable. Confirm no original Dope Sheet key or stored Action key is rewritten during evaluation.
3. Test Scale values 0.1, 0.5, 1 and 10; Repeat 1 and 16; Reverse on/off; Influence 0, 0.5 and 1; Replace and Add blend modes; and non-zero Blend In/Blend Out. Add mode must apply Location/Rotation offsets relative to the Action source-start pose and multiplicative scale ratios. Mute must bypass the strip without deleting it. Test repeat boundaries, reverse endpoints and strips that end at frame 1000.
4. Select a strip and change Start Frame, Time Scale, Repeats, Influence, Blend In/Out, Blend Mode, Reverse and Mute, then **Update Strip**. Remove a strip and confirm the direct keyed pose resumes. A Bone Action referenced by any strip cannot be deleted; remove its strips first, then delete the Action. Action rename is allowed while referenced and strip data must still resolve to the renamed Action.
5. Confirm current bone keys and Actions/NLA evaluate before Two-Bone IK and CPU skinning. Animate an IK target object, play the timeline and verify NLA pose layers are applied before the IK solver; weighted meshes deform from immutable rest positions with no cumulative drift. Test armature object transforms and multiple rigs so Actions never cross between armatures.
6. Remove a bone referenced by an Action and confirm the invalid Action track is pruned; Actions with remaining valid bone tracks remain usable. When the last track disappears, dependent strips are removed by normalization. Reparent bones and verify references remain tied to stable bone IDs. Undo/Redo Action and strip CRUD; refresh, save/restore and local recovery must retain clips and strip settings.
7. Exercise the 32 Action, 64 strip per armature, 512 strip per scene, 64 tracks per Action, shared 256 animation-track, frame 1–1000, scale 0.1–10, repeat 1–16 and 240-frame blend limits. Invalid or over-budget operations must leave the rig and Undo history unchanged.
8. Confirm scene animation playback starts when only NLA bone strips exist, pauses and scrubs correctly, and the NLA controls remain discoverable and touch-usable. Graph Editor overlays, Motion Path bake scheduling, animated GLB bone sampling and native glTF SKIN/joint/inverse-bind output are not yet part of this first stage; do not infer export support from the viewport preview.

Scope check: v0.1.323 adds reusable per-armature Bone Actions and a bounded non-destructive NLA strip stack. It does not yet add Bone Actions in the global Action library, multiple named NLA lanes, Graph Editor/Dope Sheet strip visualization, NLA-aware Motion Path/bake/export sampling, native glTF skeletal export, multi-bone IK, GPU skinning or modifier-stack integration. Live Android/desktop acceptance remains pending owner testing.


## Bone NLA Per-Channel Blend Envelopes (v0.1.324)

Run on Android Chrome/WebGPU and desktop Chrome/Edge after v0.1.324 deploys. Confirm the app meta tag, visible version badge, inline release marker, service-worker cache and `version.json` all report `0.1.324`.

1. Create a two-bone rig, key Location/Rotation/Scale on both bones, capture a Bone Action and add an NLA strip. Select the strip, then in **Channel Blend Envelopes** choose one Action bone and a channel such as Location X. Set two scene-frame keys with influences 0 and 1 and scrub between them. Confirm only that selected bone/channel fades; sibling bones and the other eight channels retain full influence.
2. Repeat for Rotation Y and Scale Z, including keys with Constant, Linear and Bezier outgoing interpolation. Confirm Constant holds until the next key, Linear changes evenly, and Bezier uses the shared smooth curve. A channel with no envelope keys must continue using full strip influence.
3. Combine per-channel keys with strip Influence below 1 and non-zero Blend In/Blend Out. Confirm all three influence layers multiply, never exceed 1, and do not affect the Action's stored pose keys. Test Replace and Add modes, repeat boundaries and reverse playback.
4. Set/update an envelope key at the same frame; confirm it replaces rather than duplicates. Remove the key and confirm the channel returns to full influence when no keys remain. Try an out-of-strip frame, invalid channel, missing Action bone, values outside 0–1, and the 64-key/curve storage caps; rejected edits must not modify the strip or Undo history.
5. Undo/Redo envelope edits, update strip timing and influence, rename the Action, save/refresh and use local recovery. Confirm curves remain attached to stable bone IDs and scene-frame positions. Delete/reparent referenced bones and verify normalization prunes stale envelope curves with stale Action tracks/strips.

Scope check: v0.1.324 adds bounded per-bone/per-channel scene-frame influence envelopes (Location/Rotation/Scale XYZ) with Constant, Linear and Bezier interpolation. Curves are edited in Scene → Armature & Bones; they are not yet displayed or manipulated in the global Graph Editor, baked to Motion Paths or sampled by animated skeletal GLB export. Live Android/desktop acceptance remains pending owner testing.

## Bone NLA Graph Editor (v0.1.325)

Run on Android Chrome/WebGPU and desktop Chrome/Edge after v0.1.325 is deployed. In Scene → Armature & Bones, select an armature with a Bone Action and NLA strip. Choose one Action bone and add at least two keys to one channel envelope (for example Location X) at distinct scene frames. Open Graph Editor → Curve Set → Bone NLA Envelopes.

Confirm the graph context follows the selected armature, strip, Action bone and channel; the strip range is shaded; the playhead is visible; the graph uses scene-frame coordinates; and keys appear at the correct scene frames. Switch between Location, Rotation and Scale channel groups, toggle sibling overlays, and verify the active channel remains editable. Unkeyed channels should show full influence (1.0).

Tap/click a key marker and verify the Armature panel loads the same frame, influence and interpolation. Drag horizontally to a free frame and verify the move commits as one Undo step; drag vertically and verify the 0–1 value changes. Attempt to drag onto an occupied key or outside the strip and confirm it is rejected without mutation. Escape/pointer cancel should preserve the source key. Delete from the graph keyboard when focused or use Remove Current Key in the Armature panel. Undo/Redo, refresh and local recovery must preserve the curve.

Retest the existing Dope Sheet Keys and Object / Material NLA Curves source modes, Bezier handle editing, pan/zoom/Fit, overlay toggles, normal object/material key selection and playback. Bone NLA graph mode currently edits key position/value and uses the authored Linear/Smooth/Bezier interpolation; custom Bezier handle editing and a dedicated Bone NLA strip row in the Dope Sheet remain future work.


## Bone NLA Graph Editor keyboard overlay targeting (v0.1.325)

1. In Graph Editor → Curve Set → Bone NLA Envelopes, choose an Action bone and create keys on Location X and Location Y at different scene frames. Enable both channel overlays.
2. Use Tab to focus a Location Y envelope diamond without first clicking it. Press Enter or Space and confirm the Armature panel channel selector, Graph Editor channel selector, scene playhead, frame/value controls and active marker all switch to that exact key.
3. With the Location Y diamond still focused, press Delete/Backspace. Confirm only that key is removed; the Location X key at the same or a nearby frame remains. Undo/Redo must restore/remove only the targeted channel key.
4. Repeat with Rotation and Scale overlays. Verify keyboard deletion never uses the previously active channel when a different overlay marker has focus. Click/tap selection and pointer drag behavior remain unchanged.
