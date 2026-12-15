import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { router } from '../router.ts'
import { routes } from '../routes.ts'

describe('root controller', () => {
  it('GET / renders the ASCII Splats gallery', async () => {
    let response = await router.fetch(new URL(routes.home.href(), 'http://localhost'))

    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Type') ?? '', /text\/html/)
    let html = await response.text()
    assert.match(html, /data-entry="nightbloom"/)
    assert.match(html, /ASCII Splats/)
    assert.match(html, /<a id="demos" href="\/lab">\s*Demos\s*<\/a>/)
  })

  it('GET /?scene=borealis selects Borealis during SSR', async () => {
    let response = await router.fetch(new URL('/?scene=borealis', 'http://localhost'))

    assert.equal(response.status, 200)
    let html = await response.text()
    assert.match(html, /data-entry="borealis"/)
    assert.match(html, /Borealis/)
  })

  it('GET /lab renders Demos and links back to the gallery', async () => {
    let response = await router.fetch(new URL(routes.lab.href(), 'http://localhost'))

    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Type') ?? '', /text\/html/)
    let html = await response.text()
    assert.match(html, /Demos · ASCII Splats/)
    assert.match(html, /<h1>Demos<\/h1>/)
    assert.match(html, /<a id="gallery" href="\/" aria-label="Back to the ASCII Splats gallery">/)
    assert.match(html, /Lion head/)
    assert.match(html, /Save \.asplat/)
  })

  it('GET /cinema renders Motion Studies', async () => {
    let response = await router.fetch(new URL('/cinema?scene=train', 'http://localhost'))

    assert.equal(response.status, 200)
    let html = await response.text()
    assert.match(html, /Night Express · ASCII Splats/)
  })

  it('redirects /lab.html and /cinema.html to clean routes preserving search params', async () => {
    let labRes = await router.fetch(new URL('/lab.html?model=fox', 'http://localhost'))
    assert.equal(labRes.status, 301)
    assert.equal(labRes.headers.get('Location'), '/lab?model=fox')

    let cinemaRes = await router.fetch(new URL('/cinema.html?scene=train', 'http://localhost'))
    assert.equal(cinemaRes.status, 301)
    assert.equal(cinemaRes.headers.get('Location'), '/cinema?scene=train')
  })

  it('serves compiled worker scripts with rewritten Three.js URLs', async () => {
    let response = await router.fetch(
      new URL('/workers/app/engine/public/lab/sources.js', 'http://localhost'),
    )
    assert.equal(response.status, 200)
    let js = await response.text()
    assert.match(js, /\/workers\/npm\/three\/build\/three\.module\.js/)
    assert.match(js, /\/workers\/npm\/three\/examples\/jsm\/loaders\/GLTFLoader\.js/)

    let threeRes = await router.fetch(
      new URL('/workers/npm/three/build/three.module.js', 'http://localhost'),
    )
    assert.equal(threeRes.status, 200)
  })

  it('serves static GLB models and Geist font from public/', async () => {
    let modelRes = await router.fetch(new URL('/models/lion_head.glb', 'http://localhost'))
    assert.equal(modelRes.status, 200)

    let fontRes = await router.fetch(
      new URL('/fonts/geist-latin-wght-normal.woff2', 'http://localhost'),
    )
    assert.equal(fontRes.status, 200)
  })
})
