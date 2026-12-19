import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('.',import.meta.url))
const vite=await createServer({root,configFile:fileURLToPath(new URL('./vite.config.mjs',import.meta.url))})
await vite.listen()
vite.printUrls()
