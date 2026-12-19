import http from 'node:http'
import {Duplex} from 'node:stream'
import assert from 'node:assert/strict'
let app
http.Server.prototype.listen=function(){app=this.listeners('request')[0]}
process.env.ADMIN_PASSWORD='temporary-test-only'
process.env.ADMIN_USER_ID='test-admin'
process.env.JWT_SECRET='test-secret-with-at-least-thirty-two-bytes'
delete process.env.MONGODB_URI
await import('./server/index.mjs')
function call(url,body,headers={},method=body?'POST':'GET'){
 return new Promise(resolve=>{
 const socket=new Duplex({read(){},write(c,e,cb){cb()}})
 socket.remoteAddress='127.0.0.1'
 const req=new http.IncomingMessage(socket)
 Object.assign(req,{url,method,headers:{...headers,'content-length':String(body?.length||0)}})
 const res=new http.ServerResponse(req)
 res.end=function(data){console.log(url,this.statusCode);resolve({code:this.statusCode,data})}
 if(body)req.push(Buffer.from(body))
 req.push(null)
 app(req,res)
 })
}
const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
assert.equal((await call('/api/profiles',photo,{'content-type':'image/png','x-profile':encodeURIComponent(JSON.stringify({name:'Example',designation:'Test'}))})).code,201)
assert.equal((await call('/api/login',JSON.stringify({userId:'wrong',password:process.env.ADMIN_PASSWORD}),{'content-type':'application/json'})).code,401)
assert.equal((await call('/api/login',JSON.stringify({userId:process.env.ADMIN_USER_ID,password:'wrong'}),{'content-type':'application/json'})).code,401)
const {token}=JSON.parse((await call('/api/login',JSON.stringify({userId:process.env.ADMIN_USER_ID,password:process.env.ADMIN_PASSWORD}),{'content-type':'application/json'})).data)
assert.equal(token.split('.').length,3)
const headers={authorization:'Bearer '+token}
const path='/api/admin/profiles'
assert.equal((await call(path,null,{authorization:'Bearer '+token.slice(0,-1)+'x'})).code,401)
const [row]=JSON.parse((await call(path,null,headers)).data)
const image='/api/admin/photo/'+row._id
assert.equal((await call(image)).code,401)
assert.deepEqual((await call(image,null,headers)).data,photo)
await call('/api/admin/session',null,headers,'DELETE')
assert.equal((await call(path,null,headers)).code,401)
console.log('passed')
