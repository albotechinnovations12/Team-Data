import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('.',import.meta.url))
const children=[
 spawn(process.execPath,['server/index.mjs'],{cwd:root,stdio:'inherit',env:process.env}),
 spawn(process.execPath,['client/dev.mjs'],{cwd:root,stdio:'inherit',env:process.env})
]
function stop(){for(const child of children)if(child.exitCode===null)child.kill()}
for(const child of children)child.on('exit',code=>{if(code)process.exitCode=code;stop()})
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
