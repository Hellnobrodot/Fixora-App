import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {randomBytes} from "node:crypto";
import ts from "typescript";

const require=createRequire(import.meta.url);
const src=fs.readFileSync(new URL("../data/device.ts",import.meta.url),"utf8");
const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const vault=new Map();
function launch(document){
 class Directory{
  constructor(base,name){this.uri=path.join(base.uri||base,name)}
  get exists(){return fs.existsSync(this.uri)}
  create(){fs.mkdirSync(this.uri,{recursive:true})}
  delete(){fs.rmSync(this.uri,{recursive:true})}
 }
 class File extends Directory{
  write(bytes){fs.writeFileSync(this.uri,bytes)}
  bytesSync(){return new Uint8Array(fs.readFileSync(this.uri))}
  move(target){fs.renameSync(this.uri,target.uri);this.uri=target.uri}
 }
 const device={};
 const mocks={"react-native":{Platform:{OS:"android"}},"./sessionStorage":{protectedKey(name,legacy){if(!vault.has(name))vault.set(name,legacy??randomBytes(32));return vault.get(name)}},"expo-file-system":{Directory,File,Paths:{document}},"expo-crypto":{getRandomBytes:n=>new Uint8Array(randomBytes(n))}};
 new Function("exports","require",js)(device,id=>mocks[id]??require(id));
 return device;
}
test("Cold restart restores account history and media, switching accounts removes it",t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"fixora-"));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const first=launch(root);
 first.activate("alice");
 const thread=new first.StoredMap("thread:");
 thread.set("alice-1",[{body:"old"}]);
 thread.set("alice-1",[{body:"edited"}]);
 first.writeBytes("voice",new Uint8Array([4,7,8]));
 const next=launch(root);
 next.activate("alice");
 const restored=new next.StoredMap("thread:");
 assert.deepEqual(restored.get("alice-1"),[{body:"edited"}]);
 assert.deepEqual([...next.readBytes("voice")],[4,7,8]);
 next.activate("bob");
 assert.equal(restored.get("alice-1"),undefined);
 assert.equal(next.readBytes("voice"),undefined);
 next.activate("alice");
 assert.equal(next.readBytes("voice"),undefined);
});
