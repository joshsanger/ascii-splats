import { get, route } from 'remix/routes'

export const routes = route({
  assets: get('/assets/*path'),
  workers: get('/workers/*path'),
  home: '/',
  lab: '/lab',
  cinema: '/cinema',
  legacyLab: get('/lab.html'),
  legacyCinema: get('/cinema.html'),
})
