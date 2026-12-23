// Run from the repository root with node --experimental-strip-types distribution/game-preferences.test.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const core = require("../companion/src/components/gameCatalog.ts");
const title = {
  id: 8, name: "R.E.P.O.", genre: "Horreur", aliases: ["mon équipe"],
  platform_ids: ["1", "2", "3"], crossplay_ids: [2,3], modes:["Coop"],
  roles:["Soutien"], ranks:[]
};
test("Independent app packages ship the same picker rules", () => {
  const read = p => fs.readFileSync(path.resolve(root,p),"utf8").replace(/\r\n/g,"\n");
  for (const file of ["gameCatalog.ts","GamePicker.tsx","GamePicker.css"]) {
    assert.equal(read("src/app/member/"+file),read("companion/src/components/"+file));
  }
  assert.equal(read("mobile/src/lib/gameCatalog.ts"),read("src/app/member/gameCatalog.ts"));
});
test("Search normalizes punctuation, accents and platform identifiers", () => {
  assert.deepEqual(core.findTitles([title],"repo",1,"Horreur"),[title]);
  assert.deepEqual(core.findTitles([title],"MON equipe",0,""),[title]);
  assert.equal(core.findTitles([title],"repo",4,"").length,0);
  assert.equal(core.findTitles([title],"repo",2,"Tir").length,0);
  assert.equal(core.crossplay(title,1),false);
  assert.equal(core.crossplay(title,2),true);
  assert.equal(core.crossplay(title,null),false);
  assert.equal(core.fields(title)[2].label,"Niveau");
});
test("A game can have distinct profiles by platform and one primary", () => {
  const one=core.newChoice(8,1,true),two=core.newChoice(8,2,false);
  assert.equal(one.mic_enabled,false);
  assert.equal(one.crossplay_enabled,false);
  assert.equal(core.taken([one],8,1),true);
  assert.equal(core.taken([one],8,2),false);
  assert.equal(core.taken([one],8,1,0),false);
  const updated=core.updateChoice([one,two],1,{role_text:"Soutien",is_primary:true});
  assert.equal(one.is_primary,true);
  assert.equal(updated[0].is_primary,false);
  assert.equal(updated[1].role_text,"Soutien");
  assert.equal(core.updateChoice(updated,1,null)[0].is_primary,true);
  assert.equal(core.updateChoice([one],0,null).length,0);
});
