# Preset Builder footswitch labels

Work based on main `802435f`, on branch `feat/footswitch-labels`.

## Behaviour

- Select FS1–FS6 in a block's existing On/off by row; FS Label appears directly below it.
- A nonempty edited name applies to every block/knob assignment on that switch. It is independent of Real names.
- Signal-chain blocks, their tooltips and the block editor heading display the FS label while one is set,
  updating together as it is typed; otherwise they show their model names. With a label set, the editor does not
  repeat the original model name or model ID in its subtitle. Model IDs and parameters remain unchanged internally.
- Clearing the field explicitly restores automatic model/knob names. Real names continues to choose the model's
  automatic name. NUL and other ASCII control characters are removed; leading/trailing whitespace is trimmed.
- An imported switch may contain different assignment labels. Those are retained separately until the user edits
  the switch name. The field shows the first nonautomatic imported name, preferring its saved outer text when
  present. Editing the field makes all assignments use the edited name.
- A label equal to a known stock/real default, with no saved outer text, is treated as automatic on import. The
  stored data cannot distinguish a user deliberately typing exactly that default from the default itself.
- Labels stay with FS numbers. A block reassigned to another FS adopts that switch's label. When its final block,
  controller or command assignment disappears, its edited label is removed. Moving a block keeps its assignment;
  resetting knobs keeps the block's FS and imported label. Paste omits the source block's FS and imported FS text;
  existing knob-controller assignments follow the builder's existing copy behaviour, using target-preset FS labels.
- Save/Open JSON and local browser storage preserve edited labels and imported entry text/options. Older JSON
  without label fields remains valid. Clear resets labels. Clear all blocks retains a label only if a remaining
  Command Center command still uses that switch.
- Live Edit treats renaming as a structural change: Apply to unit is required. It does not send guessed USB ops.
- `.hlx` export has its existing limited scope and does not include the new FS labels; use the builder JSON or
  direct preset send/read for this feature.

## Data path

`state.fsLabels` contains switch-wide edits, keyed 1..6. A present empty string explicitly requests automatic names.
Imported blocks, knob controllers and commands may have `fsEntry`: the inner label, outer text, fields 12/13/15/16,
and an `auto` marker for recognised defaults. No byte arrays are stored in these JSON fields.

`buildSpec()` passes these as `footswitch_labels` and `fs_entry` to `preset-core.js`. These are browser extensions
to the existing JS/Python common spec; the Python CLI is unchanged. Without the extensions the existing encoding
is unchanged. `restoreFsEntry()` preserves saved text/options, then applies any explicit FS override. The existing
model IDs, routing, parameter values, snapshots, assignment ordering and LED-colour logic are retained.

The label field in an entry is `11 → 5`; the existing constructors also have outer raw text at `14` and options
at `12/13/15/16`. Outer fields are preserved rather than interpreting undocumented flags. When editing an entry
that already contains outer text, that text is replaced too; clearing removes it. The exact role of these fields
in the unit's Customize operation still requires an actual before/after preset capture.

## Offline verification

Run from the repository root:

```bash
node tools/preset-builder/test_labels.js
```

The checks use synthetic preset containers, the committed model catalogue and the actual editor functions in a
Node VM. They exercise actual `PRESET.build()`/`parse()` encoding for default/custom names, shared block/knob FS,
JSON/legacy JSON, import/rebuild, saved outer text/options, reset-to-automatic, reassignment/removal, movement/paste,
Unicode/control characters, clear, commands, unchanged non-FS data and Live Edit's change detection. They do not
prove the device accepts all strings or interprets metadata as assumed.

Local browser check: Chrome at `http://127.0.0.1:8768/tools/preset-builder/`. Verified the new field appears only
with an assigned FS, shared editing between Scream 808 and NAM, custom text unchanged by Real names, clearing to
the automatic placeholder, Reset retaining the name, browser reload retaining the name, and no console errors.
The Save action displayed its success message. The extension's download event did not provide a path; automated
file selection for Open was blocked by the extension's file-URL permission. The actual `importFile()` handler and
JSON round-trip are covered by Node tests, but the native browser file-picker round-trip is not verified.

## Hardware verification still needed

Back up first; use a designated test slot. No firmware rebuild is needed for these editor changes.

1. Read a preset saved with a known Customize name and compare its raw FS entries before and after an unchanged
   editor round-trip; confirm all fields that affect the actual displayed name.
2. Send a short ASCII label on one FS, check the strip, save/reboot and read it again.
3. Test two blocks and a knob controller sharing a switch; check the displayed name while selecting/toggling them.
4. Clear the custom name and verify automatic names with Real names both on and off.
5. Measure accepted byte/character lengths and supported glyphs. The editor deliberately imposes no unverified
   9- or 16-character custom-label limit. Unicode encoding is tested offline; device glyph support is unverified.
6. Verify Live Edit Apply and Command Center label preservation using the device.

No USB/device writes, firmware flashing, upstream push, Issue or PR submission are part of the offline work.
