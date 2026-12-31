import test from 'node:test'
import assert from 'node:assert/strict'
import {matching,category,kinds,openGoal} from '../data/promotion.ts'
const rows=['Post','Post','Product','Service','Class','Tutorial','Announcement','Live'].map((kind,i)=>({kind,id:String(i),title:i===3?'Repair in Tema':'Camera',cover:i===1?'clip.MP4?x=2':'still.webp'}))
test('each type has a separate picker tab including video posts',()=>{
 assert.deepEqual(rows.map(category),kinds.slice(1))
 for(const kind of kinds.slice(1))assert.equal(matching(rows,kind,'').length,1)
 assert.equal(matching(rows,'All','').length,8)
 assert.equal(matching(rows,'Services',' tema ')[0].id,'3')
 assert.equal(matching(rows,'Products','Tema').length,0)
 assert.equal(openGoal(rows[3]),'More service visits')
})
