import test from "node:test"
import assert from "node:assert/strict"
import {generatedMetadata} from "../data/provenance.ts"
test("Only explicit AI metadata triggers automatic disclosure",()=>{
 assert.equal(generatedMetadata({Software:"Photoshop"}),false)
 assert.equal(generatedMetadata(null),false)
 assert.equal(generatedMetadata({Software:"Midjourney"}),true)
 assert.equal(generatedMetadata(null,"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"),true)
})
