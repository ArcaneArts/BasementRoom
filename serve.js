import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

export function serve(port=4173) {
  return createServer(async(request,response)=>{
    const file=new URL(request.url,'http://localhost').pathname.split('/').at(-1)||'index.html'
    const types={'.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
    try {
      const bytes=await readFile(`dist/${file}`)
      response.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-cache'}).end(bytes)
    }catch{response.writeHead(404).end()}
  }).listen(port,'127.0.0.1',function(){console.log(`http://127.0.0.1:${this.address().port}/`)})
}
if(process.argv[1]?.endsWith('/serve.js'))serve()
