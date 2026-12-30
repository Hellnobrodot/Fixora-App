import {test} from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {createRequire} from "node:module"
import {randomBytes} from "node:crypto"
import ts from "typescript"

const require=createRequire(import.meta.url)
const secret=randomBytes(32).toString("base64")
const mocks={
 "./device":{StoredMap:class extends Map{constructor(){super()}}},
 "../supabase":{supabase:{
  auth:{onAuthStateChange(cb){cb("SIGNED_IN",{user:{id:"tester"}})}},
  rpc:async()=>({data:secret})
 }},
 "expo-crypto":{getRandomBytesAsync:async n=>new Uint8Array(randomBytes(n))},
 "expo-file-system":{}
}
const chat={}
const src=readFileSync(new URL("../data/chat.ts",import.meta.url),"utf8")
const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
new Function("exports","require",js)(chat,id=>mocks[id]??require(id))

test("Encrypted chat round trip, distinct nonces and legacy history",async()=>{
 const body="Brelap 👋🏿 🧰"
 const encode=()=>chat.encodeBody("thread","alice",body)
 const sealed=await encode()
 assert.notEqual(sealed,await encode())
 assert.equal(sealed.includes(body),false)
 assert.equal(await chat.decodeBody("thread",{body:sealed,sender_id:"alice"}),body)
 assert.equal(await chat.decodeBody("thread",{body}),body)
})
test("Reject modified ciphertext and mismatched sender or thread",async()=>{
 const body=await chat.encodeBody("one","alice","Hello")
 const decode=(thread,sender_id,raw)=>chat.decodeBody(thread,{body:raw,sender_id})
 const invalid="🔒 Unable to open message"
 assert.equal(await decode("two","alice",body),invalid)
 assert.equal(await decode("one","bob",body),invalid)
 assert.equal(await decode("one","alice",body.slice(0,44)+(body[44]==="a"?"b":"a")+body.slice(45)),invalid)
})
test("queued group text retains existing room, sender and body format", async()=>{
 const bytes=Buffer.from(await chat.encodeGroupBody("room",3,"alice","Hello"),"base64")
 const plain=require("tweetnacl").secretbox.open(bytes.subarray(24),bytes.subarray(0,24),Buffer.from(secret,"base64"))
 assert.deepEqual(JSON.parse(Buffer.from(plain).toString()),["room","alice","Hello"])
})
