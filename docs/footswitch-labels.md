# Preset Builder footswitch labels and LED colours

Work based on main `802435f`, on branch `feat/footswitch-labels`.

## Behaviour

- Select FS1–FS6 in a block's existing On/off by row; FS Label appears directly below it.
- FS LED Color sits beside FS Label and selects the stock palette: Auto, White, Red, Dark Orange, Light Orange,
  Yellow, Green, Turquoise, Blue, Violet, Pink and Off. The small swatch previews the selected colour; the signal
  chain retains its model-category colours. This controls the hardware footswitch LED, not the strip backlight.
- Colours belong to FS numbers and share the label's reassignment/pruning rules. Save/Open JSON, browser storage,
  native preset read/build and block `.hlx` import/export retain them. Explicit Auto clears the custom-colour flag;
  Off is an active palette choice. Live Edit requires Apply to unit for colour changes.
- A nonempty edited name applies to every block/knob assignment on that switch. It is independent of Real names.
- Signal-chain blocks, their tooltips and the block editor heading display the FS label while one is set,
  updating together as it is typed; otherwise they show their model names. With a label set, the editor does not
  repeat the original model name or model ID in its subtitle. Model IDs and parameters remain unchanged internally.
- Clearing the field explicitly restores automatic model/knob names. Real names continues to choose the model's
  automatic name. NUL and other ASCII control characters are removed; leading/trailing whitespace is trimmed.
- An imported switch may contain different assignment labels. Those are retained separately until the user edits
  the switch name. The field shows the first nonautomatic imported name, preferring its saved outer text when
  present. Editing the field makes all assignments use the edited name.
- Native custom text is active only when its enable flag is set, including text equal to a model default.
  The assignment base label is preserved independently of the editor's Real names display setting.
- Labels stay with FS numbers. A block reassigned to another FS adopts that switch's label. When its final block,
  controller or command assignment disappears, its edited label is removed. Moving a block keeps its assignment;
  resetting knobs keeps the block's FS and imported label. Paste omits the source block's FS and imported FS text;
  existing knob-controller assignments follow the builder's existing copy behaviour, using target-preset FS labels.
- Save/Open JSON and local browser storage preserve edited labels and imported entry text/options. Older JSON
  without label fields remains valid. Clear resets labels. Clear all blocks retains a label only if a remaining
  Command Center command still uses that switch.
- Live Edit treats renaming as a structural change: Apply to unit is required. It does not send guessed USB ops.
- `.hlx` import/export includes block footswitch assignments, base labels, custom labels, momentary/primary
  settings and saved colour metadata. Its other existing limits (snapshot states and controllers) remain.

## Data path

`state.fsLabels` contains switch-wide edits, keyed 1..6. A present empty string explicitly requests automatic names.
`state.fsColors` contains switch-wide palette edits, keyed 1..6: 0 requests Auto, 1..10 select colours, and 11 is Off.
An absent key retains imported metadata. `buildSpec()` passes the map as `footswitch_colors`; the native builder
writes only outer `15` (enabled) and `16` (index), preserving base LED colour, label, model and all other data.
Imported blocks, knob controllers and commands may have `fsEntry`: the inner label, outer text, fields 12/13/15/16,
an `auto` marker, and `native` to distinguish native entries from earlier builder JSON. Native entries also
retain the saved LED colour and enabled state; `.hlx` entries retain their primary setting. No byte arrays are stored in these JSON fields.

`buildSpec()` passes these as `footswitch_labels` and `fs_entry` to `preset-core.js`. These are browser extensions
to the existing JS/Python common spec; the Python CLI is unchanged. Without the extensions the existing encoding
is unchanged. `restoreFsEntry()` preserves saved text/options, then applies any explicit FS override. The existing
model IDs, routing, parameter values, snapshots, assignment ordering and LED-colour logic are retained.

The native Customize format keeps the assignment label at `11 → 5`, enables custom text with outer `13`,
and stores that text at outer `14`. Clearing sets `13=false` and empties `14`, without replacing the base label.
Outer `12` is the momentary option; `15` enables custom colour and `16` stores its palette index. Saved LED output
at `11 → 6` is retained while the assignment's enabled state matches the saved state.
The stock 3.80 palette names are the 16-byte entries at `0x280b6a94` (indices 0..11). Name lookup is at
`0x280b4838`; colour lookup at `0x280b4844` handles 1..10 and returns black for Off. The original `.hlx` stores
`@fs_customcolor` separately from `@fs_ledcolor`; selecting a custom colour therefore does not overwrite the base LED.

These fields were checked against an original HX Edit 3.82 `.hlx` (`The Flaws`) and the stock HX Effects 3.80
serializer: function `0x280b626c` writes `14` from FS-head offset `+0x0a`, `13` from `+0x09`, `12` from `+0x08`,
`16` from `+0x1c`, and `15` from `+0x1b`. The original file independently stores `@fs_label="FX Loop 2"` and
`@fs_customlabel="Tonex"`, and likewise `FX Loop 1` / `Spring King`. All six original FS entries were checked
through `.hlx` import/export and native binary encoding. This is an offline format check; device rendering is
still controlled by the device.

Earlier builder JSON without `native` migrates nonautomatic aliases from its base-label field into native custom
text on build. Old binary presets with no custom text/enable flag and an unrecognised base label use the same
compatibility path. Model IDs and processing parameters are unchanged.

## Offline verification

Run from the repository root:

```bash
node tools/preset-builder/test_labels.js
```

The checks use synthetic preset containers, the committed model catalogue and the actual editor functions in a
Node VM. They exercise actual `PRESET.build()`/`parse()` encoding for default/custom names, shared block/knob FS,
JSON/legacy JSON, import/rebuild, saved outer text/options, reset-to-automatic, reassignment/removal, movement/paste,
Unicode/control characters, clear, commands, unchanged non-FS data, native Customize flags, `.hlx` label/colour
round-trips, legacy migration and Live Edit's change detection. They do not
prove the device accepts all strings or verify its selected-block screen rendering.

The 23 checks include all twelve palette choices, shared block/knob assignments, Command Center encoding,
colour JSON/native/HLX round-trips, explicit Auto, reassignment/pruning, and Live Edit structural change detection.
Chrome UI was checked on a separate origin (port 8769): all choices visible, Blue and its swatch selected,
label and colour retained on reload, Auto restored, and no console errors. No device writes were made.

Local browser check: Chrome at `http://127.0.0.1:8768/tools/preset-builder/`. Verified the new field appears only
with an assigned FS, shared editing between Scream 808 and NAM, custom text unchanged by Real names, clearing to
the automatic placeholder, Reset retaining the name, browser reload retaining the name, and no console errors.
The Save action displayed its success message. The extension's download event did not provide a path; automated
file selection for Open was blocked by the extension's file-URL permission. The actual `importFile()` handler and
JSON round-trip are covered by Node tests, but the native browser file-picker round-trip is not verified.

## Hardware verification

The tester confirmed that both custom labels and selected LED colours were applied on the physical HX Effects.
The offline and browser checks above cover the data path and UI; this hardware report confirms visible application.
It does not claim that every palette choice or the additional cases below were individually tested on hardware.

Additional hardware coverage can use a designated test slot with a backup. No firmware rebuild is needed for
these editor changes.

1. Read a preset saved with a known Customize name and compare its raw FS entries before and after an unchanged
   editor round-trip; confirm all fields that affect the actual displayed name.
2. Send a short ASCII label on one FS, check the strip, save/reboot and read it again.
3. Test two blocks and a knob controller sharing a switch; check the displayed name while selecting/toggling them.
4. Clear the custom name and verify automatic names with Real names both on and off.
5. Measure accepted byte/character lengths and supported glyphs. The editor deliberately imposes no unverified
   9- or 16-character custom-label limit. Unicode encoding is tested offline; device glyph support is unverified.
6. Verify Live Edit Apply and Command Center label preservation using the device.

No USB/device writes, firmware flashing, upstream push, Issue or PR submission are part of the offline work.
