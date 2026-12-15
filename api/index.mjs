import 'remix/node-tsx'
import 'remix/assets'
import 'remix/component'
import 'remix/component/server'
import 'remix/middleware/render'
import 'remix/middleware/static'
import 'remix/response/redirect'
import 'remix/router'
import 'remix/routes'

const routerModule = '../app/router.ts'
const { router } = await import(routerModule)

export default {
  fetch(request) {
    return router.fetch(request)
  },
}
