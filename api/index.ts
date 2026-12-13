// Fonction Vercel unique : vercel.json y redirige /api/* et /auth/*.
import { handle } from '../server/app.js'

export default {
  fetch(request: Request) {
    return handle(request)
  },
}
