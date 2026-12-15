import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { assets, getMainScriptEntry, workerAssets } from '../assets.ts'
import { sceneKeys } from '../engine/public/afterglow/library.js'
import { examples } from '../engine/public/lab/examples.js'
import { routes } from '../routes.ts'
import { CinemaPage } from './cinema/page.tsx'
import { GalleryPage } from './gallery/page.tsx'
import { LabPage } from './lab/page.tsx'

export default createController(routes, {
  actions: {
    async assets(context) {
      return (await assets.fetch(context.request)) ?? new Response('Not Found', { status: 404 })
    },

    async workers(context) {
      return (
        (await workerAssets.fetch(context.request)) ?? new Response('Not Found', { status: 404 })
      )
    },

    async home(context) {
      let requested = context.url.searchParams.get('scene') ?? 'nightbloom'
      let initialScene = sceneKeys.includes(requested) ? requested : 'nightbloom'
      let original = context.url.searchParams.get('original') === '1'
      let [scriptEntry, stylesheetHref] = await Promise.all([
        getMainScriptEntry(),
        assets.getHref('app/actions/gallery/public/gallery.css'),
      ])

      return context.render(
        <GalleryPage
          initialScene={initialScene}
          original={original}
          scriptEntry={scriptEntry}
          stylesheetHref={stylesheetHref}
        />,
      )
    },

    async lab(context) {
      let requested = context.url.searchParams.get('model') ?? 'lion'
      let initialModel = Object.hasOwn(examples, requested) ? requested : 'lion'
      let [scriptEntry, stylesheetHref] = await Promise.all([
        getMainScriptEntry(),
        assets.getHref('app/actions/lab/public/lab.css'),
      ])

      return context.render(
        <LabPage
          initialModel={initialModel}
          scriptEntry={scriptEntry}
          stylesheetHref={stylesheetHref}
        />,
      )
    },

    async cinema(context) {
      let train = context.url.searchParams.get('scene') === 'train'
      let [scriptEntry, stylesheetHref] = await Promise.all([
        getMainScriptEntry(),
        assets.getHref('app/actions/cinema/public/cinema.css'),
      ])

      return context.render(
        <CinemaPage train={train} scriptEntry={scriptEntry} stylesheetHref={stylesheetHref} />,
      )
    },

    legacyLab(context) {
      return redirect(`${routes.lab.href()}${context.url.search}`, 301)
    },

    legacyCinema(context) {
      return redirect(`${routes.cinema.href()}${context.url.search}`, 301)
    },
  },
})
