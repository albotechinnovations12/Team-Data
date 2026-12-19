import assert from 'node:assert/strict'
import {MongoClient,ObjectId} from './server/node_modules/mongodb/lib/index.js'

const base=process.env.TEST_BASE||'http://127.0.0.1:5173'
const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const name='Connectivity test '+Date.now()
const status=await (await fetch(base+'/api/status')).json()
assert.deepEqual(status,{demo:false,available:true})
const mongo=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:8000})
let id
try{
 const response=await fetch(base+'/api/profiles',{method:'POST',headers:{'Content-Type':'image/png','X-Profile':encodeURIComponent(JSON.stringify({name,designation:'Integration test',linkedin:'https://example.com/profile'}))},body:photo})
 assert.equal(response.status,201)
 const row=await mongo.db().collection('teamProfiles').findOne({name})
 assert.ok(row)
 id=row._id
 assert.deepEqual(Buffer.from(row.photo.value()),photo)
 const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:process.env.ADMIN_USER_ID,password:process.env.ADMIN_PASSWORD})})
 assert.equal(login.status,200)
 const headers={Authorization:'Bearer '+(await login.json()).token}
 const profiles=await (await fetch(base+'/api/admin/profiles',{headers})).json()
 assert.ok(profiles.some(profile=>profile._id===String(id)))
 const image=await fetch(base+'/api/admin/photo/'+id,{headers})
 assert.equal(image.status,200)
 assert.deepEqual(Buffer.from(await image.arrayBuffer()),photo)
 await fetch(base+'/api/admin/session',{method:'DELETE',headers})
 console.log('Live proxy, API, MongoDB write/read, admin, and photo checks passed.')
}finally{
 if(id)await mongo.db().collection('teamProfiles').deleteOne({_id:new ObjectId(id)})
 await mongo.close()
}
