// Offline FS label/colour regression checks: node tools/preset-builder/test_labels.js
// Synthetic preset data only; no firmware, hardware, npm packages or USB writes.
"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const P = require("./preset-core.js");
const text = x => new TextDecoder().decode(x).replace(/\0[\s\S]*$/, "");
const raw = s => new P.Raw(new TextEncoder().encode(s + "\0"));
function basePreset() {
  const block = () => P.M([19, 8], [20, null]);
  const blocks = Array.from({ length: 23 }, block);
  blocks[11] = P.M([19, 0], [20, P.M([18, false], [15, P.M([13, 1], [7, P.M([4, [P.F(.5), P.F(.5), false]])])])]);
  blocks[21] = P.M([19, 0], [20, P.M([18, false], [17, P.M([13, 10], [7, P.M([4, [P.F(0), P.F(.5), P.F(0), P.F(.5), false, P.F(0)]])])])]);
  const snaps = Array.from({ length: 4 }, (_, k) => P.M([0, true],
    [1, Array.from({ length: 12 }, () => [14, false, Array(7).fill(0)])],
    [2, Array.from({ length: 64 }, () => [false, 64, null])],
    [3, Array.from({ length: 23 }, () => [null, true])], [4, raw("SNAPSHOT " + (k + 1))]));
  const body = P.M([0, P.M([21, 0], [22, blocks])],
    [2, P.M([0, Array(14).fill(0)], [1, Array.from({ length: 14 }, () => Array(7).fill(0))])],
    [3, P.M([8, Array(6).fill(null)])], [4, Array(11).fill(null)],
    [10, P.M([6, 0], [8, 0], [10, snaps], [13, Array(23).fill(true)])]);
  return Uint8Array.from([...P.encode(raw("l6-helix")), ...P.encode(new Uint8Array(48)), ...P.encode(body)]);
}
function editor() {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  let code = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.includes("function buildSpec()"));
  // Do not start DOM rendering or load external scripts in this unit test.
  code = code.slice(0, code.lastIndexOf("(async () => {"));
  const context = { console, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Map, Set, URL, URLSearchParams,
    location: { pathname: "/tools/preset-builder/" },
    document: { getElementById: () => ({}), addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} }, setTimeout: () => 0, clearTimeout() {},
    confirm: () => true, PRESET: P, assert, basePreset, text };
  context.window = context; vm.createContext(context);
  for (const name of ["fw-catalog.js", "real-names.js", "fair-costs.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname, name), "utf8"), context);
  vm.runInContext(code, context);
  vm.runInContext(`setCatalog(expandCatalog(window.FW_CATALOG)); setModels(state.build); render = () => save(); toast = () => {};`, context);
  return context;
}
const ctx = editor();
let count = 0;
function check(name, code) { vm.runInContext("{\n" + code + "\n}", ctx); count++; console.log("ok  " + name); }
check("automatic names follow Real names; explicit labels survive both settings", `
  const drive = byFw.HD2_DistScream808Mono;
  state.rows[0][0] = newBlock(drive); assignFs(state.rows[0][0], 1);
  assert.equal(buildSpec().spec.blocks[0].label, 'Ibanez TS808');
  setFsLabel(1, 'Main Drive');
  ui.realNames = false; setModels(state.build);
  let spec = buildSpec().spec, blob = PRESET.build(basePreset(), spec, fwTable());
  assert.equal(text(PRESET.parse(blob).body[3][8][0][0][14]), 'Main Drive');
  setFsLabel(1, ''); spec = buildSpec().spec;
  blob = PRESET.build(basePreset(), spec, fwTable());
  assert.equal(text(PRESET.parse(blob).body[3][8][0][0][11][5]), 'Scream 808');
  ui.realNames = true; setModels(state.build);
`);
check("shared FS applies one label to blocks and knob controllers", `
  state.rows[0][1] = newBlock(byFw.HD2_DistRegalBassDIMono); assignFs(state.rows[0][1], 1);
  const b = state.rows[0][0], sid = byId[b.model].params[0].symbolicID;
  b.ctl = { [sid]: {src: 'fs1', min: 0, max: 1} };
  setFsLabel(1, 'Twin + Drive');
  const out = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body;
  assert.equal(out[3][8][0].length, 3);
  assert.ok(out[3][8][0].every(e => e[13] && text(e[14]) === 'Twin + Drive'));
  assert.equal(fsLabelValue(1), 'Twin + Drive');
`);
check("JSON round-trip and legacy JSON preserve custom/automatic modes", `
  const saved = JSON.parse(JSON.stringify(state));
  assert.ok(adoptState(saved)); assert.equal(fsLabelValue(1), 'Twin + Drive');
  setFsLabel(1, ''); assert.ok(adoptState(JSON.parse(JSON.stringify(state))));
  assert.equal(fsLabelValue(1), ''); assert.ok(Object.hasOwn(state.fsLabels, 1));
  delete saved.fsLabels; assert.ok(adoptState(saved)); assert.equal(fsLabelValue(1), '');
`);
check("read/build preserves different imported assignment names and Customize metadata", `
  state.rows[0][0].fsEntry = {native:true, label:'Drive original', custom:'Custom strip', 12:true, 13:true, 15:false, 16:2};
  state.rows[0][1].fsEntry = {native:true, label:'NAM A2 Lite', custom:'', 12:false, 13:false, 15:true, 16:0};
  state.rows[0][0].ctl[Object.keys(state.rows[0][0].ctl)[0]].fsEntry = {native:true, label:byId[state.rows[0][0].model].params[0].name.slice(0,16), custom:'', 13:false};
  const first = PRESET.build(basePreset(), buildSpec().spec, fwTable());
  const before = PRESET.parse(first).body[3][8];
  loadFromBlob(first);
  const second = PRESET.build(basePreset(), buildSpec().spec, fwTable());
  assert.deepEqual(PRESET.parse(second).body[3][8], before);
  assert.equal(fsLabelValue(1), 'Custom strip');
`);
check("explicit edit replaces all imported names; clearing restores automatic names", `
  setFsLabel(1, 'Shared name');
  let out = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body[3][8][0];
  assert.ok(out.every(e => e[13] && text(e[14]) === 'Shared name'));
  assert.equal(text(out.find(e => e[16] === 2)[14]), 'Shared name');
  setFsLabel(1, '');
  out = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body[3][8][0];
  assert.ok(out.every(e => !e[13] && text(e[14]) === ''));
  assert.ok(out.some(e => text(e[11][5]) === 'Drive original'));
  assert.ok(out.some(e => text(e[11][5]) === 'NAM A2 Lite'));
`);
check("FS reassignment adopts target; last unassignment removes orphan label", `
  setFsLabel(1, 'Old group'); setFsLabel(2, 'Target');
  // A switch without assignments must not retain a latent name.
  assert.equal(state.fsLabels[2], undefined);
  const b = state.rows[0][1]; assignFs(b, 2); setFsLabel(2, 'Target');
  assignFs(state.rows[0][0], 2);
  assert.equal(state.rows[0][0].fsEntry, undefined);
  assert.equal(fsLabelValue(2), 'Target');
  // Knob controller keeps FS1 alive until it too is removed.
  assert.equal(fsLabelValue(1), 'Old group');
  state.rows[0][0].ctl = {}; pruneFsLabels();
  assert.equal(state.fsLabels[1], undefined);
`);
check("move retains FS name; paste omits source switch name", `
  state.sel = {row:0,slot:0}; moveBlock(0,0,1,2);
  assert.equal(fsLabelValue(2), 'Target');
  state.sel = {row:1,slot:2}; copySelected();
  state.sel = {row:0,slot:3}; pasteHere();
  assert.equal(state.rows[0][3].fs, undefined);
  assert.equal(state.rows[0][3].fsEntry, undefined);
  removeSelected();
  state.sel = {row:1,slot:2}; removeSelected();
  assert.equal(fsLabelValue(2), 'Target'); // Other block still uses FS2.
  state.sel = {row:0,slot:1}; removeSelected();
  assert.equal(state.fsLabels[2], undefined);
`);
check("control characters stripped; Unicode and JSON survive encoding without truncation", `
  const b = newBlock(byFw.HD2_DistRegalBassDIMono); state.rows[0][0] = b; assignFs(b, 1);
  setFsLabel(1, '  Twin\\0\\n 클린 🎸  ');
  assert.equal(fsLabelValue(1), 'Twin 클린 🎸');
  const blob = PRESET.build(basePreset(), buildSpec().spec, fwTable());
  assert.equal(text(PRESET.parse(blob).body[3][8][0][0][14]), 'Twin 클린 🎸');
  loadFromBlob(blob); assert.equal(fsLabelValue(1), 'Twin 클린 🎸');
`);
check("Clear blocks and Clear preset remove names", `
  clearBlocks(); assert.equal(Object.keys(state.fsLabels).length, 0);
  emptyEditor(); assert.equal(Object.keys(state.fsLabels).length, 0);
`);
check("native base labels stay intact while editor automatic names follow Real names", `
  ui.realNames = true; setModels(state.build);
  state.rows[0][0] = newBlock(byFw.HD2_DistScream808Mono); assignFs(state.rows[0][0], 1);
  loadFromBlob(PRESET.build(basePreset(), buildSpec().spec, fwTable()));
  assert.equal(fsLabelValue(1), ''); assert.ok(state.rows[0][0].fsEntry.auto);
  ui.realNames = false; setModels(state.build);
  const out = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body;
  assert.equal(text(out[3][8][0][0][11][5]), 'Ibanez TS808');
  assert.equal(blockDisplayName(state.rows[0][0]), 'Scream 808');
`);
check("Command Center labels survive read/build and are reset with the preset", `
  emptyEditor();
  state.cmds = [{src:6, type:15, vals:Array.from({length:4},()=>[0,0,3,3,0,0,0]),
    fsEntry:{native:true, label:'My snapshot', custom:'Clean scene', 12:true, 13:true, 15:false, 16:0}}];
  const first = PRESET.build(basePreset(), buildSpec().spec, fwTable()); loadFromBlob(first);
  const rebuilt = PRESET.build(basePreset(), buildSpec().spec, fwTable());
  assert.deepEqual(PRESET.parse(rebuilt).body[3][8], PRESET.parse(first).body[3][8]);
  emptyEditor();
`);
check("renaming changes only the footswitch section, not models, routing, knobs or snapshots", `
  state.rows[0][0] = newBlock(byFw.HD2_DistRegalBassDIMono); assignFs(state.rows[0][0],1);
  const before = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body;
  setFsLabel(1, 'Twin Clean');
  const after = PRESET.parse(PRESET.build(basePreset(), buildSpec().spec, fwTable())).body;
  delete before[3][8]; delete after[3][8]; assert.deepEqual(after,before);
  emptyEditor();
`);
check("native Customize keeps the base label and uses the separate text and enable fields", `
  const b = newBlock(byFw.HD2_FXLoopMono2); state.rows[0][0] = b; assignFs(b,1);
  b.fsEntry = {native:true, label:'FX Loop 2', custom:'Tonex', auto:false,
    12:false, 13:true, 15:true, 16:1, led:65408, enabled:true};
  let blob = PRESET.build(basePreset(), buildSpec().spec, fwTable());
  let entry = PRESET.parse(blob).body[3][8][0][0];
  assert.equal(text(entry[11][5]), 'FX Loop 2'); assert.equal(text(entry[14]), 'Tonex');
  assert.equal(entry[13], true); assert.equal(entry[15], true); assert.equal(entry[16],1);
  assert.equal(entry[11][6],65408);
  loadFromBlob(blob); assert.equal(fsLabelValue(1),'Tonex');
  setFsLabel(1,'New Tonex');
  entry = PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body[3][8][0][0];
  assert.equal(text(entry[11][5]),'FX Loop 2'); assert.equal(text(entry[14]),'New Tonex');
  setFsLabel(1,'');
  entry = PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body[3][8][0][0];
  assert.equal(text(entry[11][5]),'FX Loop 2'); assert.equal(entry[13],false);
  assert.equal(text(entry[14]),''); assert.equal(entry[16],1);
  emptyEditor();
`);
check("HX Edit format imports and exports independent base/custom labels and colour metadata", `
  const nativeFs = {'@fs_index':1,'@fs_label':'FX Loop 2','@fs_customlabel':'Tonex',
    '@fs_customcolor':1,'@fs_ledcolor':65408,'@fs_enabled':true,'@fs_momentary':false,'@fs_primary':true};
  const native = {data:{device:HLX_DEVICE,meta:{name:'Native label fixture'},tone:{
    dsp0:{block0:{'@model':'HD2_FXLoopMono2','@position':0,'@path':0,'@enabled':true}},
    footswitch:{dsp0:{block0:nativeFs}}}}};
  importHlx(native,'native.hlx');
  assert.equal(blockDisplayName(state.rows[0][0]),'Tonex');
  assert.deepEqual(buildHlx().data.tone.footswitch.dsp0.block0,nativeFs);
  const blob = PRESET.build(basePreset(),buildSpec().spec,fwTable());
  loadFromBlob(blob);
  assert.deepEqual(buildHlx().data.tone.footswitch.dsp0.block0,nativeFs);
  setFsLabel(1,'Renamed');
  const out = buildHlx().data.tone;
  assert.equal(out.footswitch.dsp0.block0['@fs_label'],'FX Loop 2');
  assert.equal(out.footswitch.dsp0.block0['@fs_customlabel'],'Renamed');
  assert.equal(out.dsp0.block0['@model'],'HD2_FXLoopMono2');
  setFsLabel(1,''); assert.equal(buildHlx().data.tone.footswitch.dsp0.block0['@fs_customlabel'],undefined);
  emptyEditor();
`);
check("legacy builder JSON aliases migrate to native custom text", `
  const b = newBlock(byFw.HD2_FXLoopMono2); state.rows[0][0] = b; assignFs(b,1);
  b.fsEntry = {label:'Tonex',custom:'',auto:false,12:false,13:false,15:false,16:0};
  const entry = PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body[3][8][0][0];
  assert.equal(text(entry[11][5]),buildSpec().spec.blocks[0].label);
  assert.equal(text(entry[14]),'Tonex'); assert.equal(entry[13],true);
  emptyEditor();
`);
check("all native palette choices update shared assignments without replacing base LEDs or labels", `
  const b = newBlock(byFw.HD2_FXLoopMono2); state.rows[0][0] = b; assignFs(b,1);
  const other = newBlock(byFw.HD2_DistScream808Mono); state.rows[0][1] = other; assignFs(other,1);
  const sid = byId[b.model].params[0].symbolicID;
  b.ctl = {[sid]:{src:'fs1',min:0,max:1}};
  setFsLabel(1,'Shared');
  const before=PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body;
  const baseline=PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body;
  for (const e of baseline[3][8][0]) {delete e[15];delete e[16];}
  assert.equal(FS_COLOURS.length,12);
  for (let colour=0; colour<12; colour++) {
    setFsColor(1,colour);
    assert.equal(fsColorValue(1),colour);
    const after=PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body;
    assert.equal(after[3][8][0].length,3);
    for (let i=0;i<3;i++) {
      const e=after[3][8][0][i];
      assert.equal(e[15],colour!==0); assert.equal(e[16],colour);
      assert.equal(e[11][6],before[3][8][0][i][11][6]);
      delete e[15];delete e[16];
    }
    assert.deepEqual(after,baseline);
  }
  setFsColor(1,12); assert.equal(fsColorValue(1),11);
  emptyEditor();
`);
check("colour survives JSON, native read, and HX Edit export; explicit Auto clears imported custom colour", `
  const b=newBlock(byFw.HD2_FXLoopMono2);state.rows[0][0]=b;assignFs(b,1);
  setFsLabel(1,'Tonex');setFsColor(1,7);
  assert.ok(adoptState(JSON.parse(JSON.stringify(state))));assert.equal(fsColorValue(1),7);
  const blob=PRESET.build(basePreset(),buildSpec().spec,fwTable());loadFromBlob(blob);
  assert.equal(fsColorValue(1),7);assert.deepEqual(Object.keys(state.fsColors),[]);
  assert.equal(buildHlx().data.tone.footswitch.dsp0.block0['@fs_customcolor'],7);
  const hlx=buildHlx();importHlx(hlx,'colour.hlx');assert.equal(fsColorValue(1),7);
  setFsColor(1,0);
  assert.equal(buildHlx().data.tone.footswitch.dsp0.block0['@fs_customcolor'],undefined);
  const e=PRESET.parse(PRESET.build(basePreset(),buildSpec().spec,fwTable())).body[3][8][0][0];
  assert.equal(e[15],false);assert.equal(e[16],0);assert.equal(e[13],true);assert.equal(text(e[14]),'Tonex');
  emptyEditor();assert.equal(Object.keys(state.fsColors).length,0);
`);
check("colours follow FS ownership on reassignment, pruning, movement and paste; legacy JSON stays valid", `
  state.rows[0][0]=newBlock(byFw.HD2_FXLoopMono2);assignFs(state.rows[0][0],1);setFsColor(1,8);
  state.rows[0][1]=newBlock(byFw.HD2_FXLoopMono1);assignFs(state.rows[0][1],2);setFsColor(2,2);
  moveBlock(0,0,1,2);assert.equal(fsColorValue(1),8);
  state.sel={row:1,slot:2};copySelected();state.sel={row:0,slot:3};pasteHere();
  assert.equal(state.rows[0][3].fs,undefined);
  assignFs(state.rows[1][2],2);assert.equal(state.fsColors[1],undefined);assert.equal(fsColorValue(2),2);
  const old=JSON.parse(JSON.stringify(state));delete old.fsColors;assert.ok(adoptState(old));
  assert.equal(fsColorValue(2),0);
  state.fsColors={1:7,2:99,3:'4',7:1};assert.ok(adoptState(JSON.parse(JSON.stringify(state))));
  assert.equal(state.fsColors[2],undefined);assert.equal(state.fsColors[3],undefined);assert.equal(state.fsColors[7],undefined);
  emptyEditor();
`);
check("Command Center colour encodes native Customize fields", `
  state.cmds=[{src:6,type:15,vals:Array.from({length:4},()=>[0,0,3,3,0,0,0])}];
  setFsColor(1,11);
  const blob=PRESET.build(basePreset(),buildSpec().spec,fwTable());
  const e=PRESET.parse(blob).body[3][8][0][0];assert.equal(e[15],true);assert.equal(e[16],11);
  loadFromBlob(blob);assert.equal(fsColorValue(1),11);emptyEditor();
`);
// Exercise the exact Live Edit signature/model used in production, without opening USB.
const live = fs.readFileSync(path.join(__dirname, "live.js"), "utf8");
vm.runInContext(live.slice(live.indexOf("  function model() {"), live.indexOf("  // the model of a preset blob")), ctx);
check("Live Edit signature detects label changes and Real names automatic changes", `
  ui.realNames = true; setModels(state.build);
  state.rows[0][0] = newBlock(byFw.HD2_DistScream808Mono); assignFs(state.rows[0][0], 1);
  const before = model(); setFsLabel(1, 'Solo');
  assert.notEqual(model().sigs['footswitch labels'], before.sigs['footswitch labels']);
  setFsLabel(1, ''); const auto = model(); ui.realNames = false; setModels(state.build);
  assert.notEqual(model().sigs['footswitch labels'], auto.sigs['footswitch labels']);
`);
vm.runInContext(`var L = {on:true,ready:true,applying:false,following:false,editSeq:0,pending:new Map(),base:model()};
  var log = () => {}, bar = () => {};`, ctx);
vm.runInContext(live.slice(live.indexOf("  function onEdit() {"), live.indexOf("  async function flush(")), ctx);
check("Live Edit marks a label edit as structural and queues no live knob writes", `
  setFsLabel(1,'New live label'); onEdit();
  assert.equal(L.structural,true); assert.equal(L.why,'footswitch labels changed');
  assert.equal(L.pending.size,0);
`);
check("Live Edit marks a colour edit as structural and queues no live knob writes", `
  L.base=model();L.structural=false;setFsColor(1,5);onEdit();
  assert.equal(L.structural,true);assert.equal(L.why,'footswitch colours changed');assert.equal(L.pending.size,0);
`);
vm.runInContext(`(async () => {
  const json = JSON.stringify({format:FILE_FORMAT,version:1,state});
  emptyEditor();
  await importFile({name:'labels.json',text:async()=>json});
  assert.equal(fsLabelValue(1),'New live label');
  assert.equal(state.rows[0][0].fs,1);assert.equal(fsColorValue(1),5);
})()`, ctx).then(() => {
  count++; console.log('ok  actual Open-file handler restores labels from JSON text');
  console.log('ALL OK: ' + count + ' FS label/colour regression checks');
}).catch(e => { console.error(e); process.exitCode = 1; });
