// Minimal standalone adapter. The hosted project also serves a landing page.
import {handle} from '../src/service.ts'
export default {
  fetch(request:Request,env:unknown) {
    if (new URL(request.url).pathname==='/api/queue') return handle(request,env)
    return new Response('CareQueue SRP demo', {status:404})
  }
}
