import { clientEntry, type Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import { library, sceneKeys, sceneOrder, scenes } from '../../../engine/public/afterglow/library.js'
import { paintPrelude } from '../../../engine/public/afterglow/prelude.js'
import { renderer } from '../../../engine/public/afterglow/renderer.js'
import { software } from '../../../engine/public/afterglow/software.js'
import { soundscape } from '../../../engine/public/afterglow/sound.js'
import { studyView } from '../../../engine/public/cinema/view.js'
import { worldView } from '../../../engine/public/cinema/world.js'

export interface GalleryAppProps {
  initialScene: string
  original: boolean
}

export const GalleryApp = clientEntry(
  import.meta.url,
  function GalleryApp(handle: Handle<GalleryAppProps>) {
    handle.queueTask((signal) => {
      const { initialScene, original } = handle.props
      const $ = <T extends Element = HTMLElement>(selector: string) =>
        document.querySelector<T>(selector)!
      const canvas = $<HTMLCanvasElement>('#world')
      const dialog = $<HTMLDialogElement>('dialog')
      const panel = $<HTMLElement>('#panel')
      const picker = $<HTMLElement>('#picker')
      const track = $<HTMLButtonElement>('.track')
      const preludeEl = $<HTMLElement>('.prelude')

      const reduced = matchMedia('(prefers-reduced-motion: reduce)')
      const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))
      const camera = { yaw: 0, pitch: 0, dolly: 0 }
      const openingSeconds = 1.3
      let selection = sceneOrder.find((id) => sceneKeys[id] === initialScene) ?? sceneOrder[0]
      const state: Record<string, any> = {
        ...camera,
        scene: selection,
        original,
        opening: reduced.matches ? 1 : 0,
        // End Luna's first wing stroke on its fully spread pose.
        time: initialScene === 'luna' && !reduced.matches ? -openingSeconds : 0,
        radius: 1,
        typeMix: 1,
        speed: 1,
        palette: 0,
        pulse: [0, 0, 3],
      }
      let paused = reduced.matches
      let firstFrame = true
      let dirty = true
      let last = 0
      let audio: ReturnType<typeof soundscape> | undefined
      let soundOn = false
      let scene: any
      let sampleTime = 0
      let sampleFrames = 0
      let timer: ReturnType<typeof setTimeout> | undefined
      let resizeTimer: ReturnType<typeof setTimeout> | undefined
      let rafId = 0
      let requested = false

      function invalidate() {
        dirty = true
        if (!requested && !signal.aborted) {
          requested = true
          rafId = requestAnimationFrame(frame)
        }
      }

      function surround(id = state.scene) {
        if (scenes[id][2] === 'train') return 'train'
        if (id === 4 && !original) return 'alpine'
        return null
      }

      const load = library(
        (id: number, data: Float32Array) => {
          if (signal.aborted || id !== selection) return
          const changing = id !== state.scene
          if (changing) {
            Object.assign(camera, { yaw: 0, pitch: 0, dolly: 0 })
            Object.assign(state, camera, { scene: id, opening: 1, time: 0, pulse: [0, 0, 3] })
            if (soundOn) audio?.change(id)
          }
          scene.upload(data, surround(id))
          $('#count').textContent = scene.count.toLocaleString('en-US')
          $('#description').textContent = scenes[id][1]
          canvas.setAttribute(
            'aria-label',
            `${scenes[id][1]}. Arrow keys to orbit, plus and minus to zoom, Enter to pulse.`,
          )
          invalidate()
          canvas.classList.remove('changing')
        },
        { original },
      )

      const dotsContainer = $('#dots')
      dotsContainer.replaceChildren()
      const dots = sceneOrder.map(() => dotsContainer.appendChild(document.createElement('i')))

      picker.replaceChildren()
      const choices = sceneOrder.map((id) => {
        const button = document.createElement('button')
        button.type = 'button'
        const image = new Image()
        image.alt = ''
        image.loading = 'lazy'
        image.src = `/scenes/${sceneKeys[id]}.webp`
        button.append(image, scenes[id][0])
        button.addEventListener(
          'click',
          () => {
            choose(false)
            track.focus({ preventScroll: true })
            if (selection !== id) selectScene(id)
          },
          { signal },
        )
        picker.append(button)
        return button
      })

      function choose(on: boolean) {
        picker.hidden = !on
        track.setAttribute('aria-expanded', String(on))
        if (on) {
          settings(false)
          choices[sceneOrder.indexOf(selection)].focus({ preventScroll: true })
        }
      }

      track.addEventListener('click', () => choose(Boolean(picker.hidden)), { signal })

      function showSelection() {
        track.setAttribute('aria-label', `Choose a scene: ${scenes[selection][0]}`)
        choices.forEach((button, i) =>
          button.setAttribute('aria-current', String(sceneOrder[i] === selection)),
        )
        $('#scene-name').textContent = scenes[selection][0]
        dots.forEach((dot, i) => dot.classList.toggle('active', sceneOrder[i] === selection))
      }
      showSelection()

      function switchScene(step: number) {
        const position = sceneOrder.indexOf(selection)
        selectScene(sceneOrder[(position + step + sceneOrder.length) % sceneOrder.length])
      }

      function selectScene(id: number) {
        choose(false)
        selection = id
        showSelection()
        const url = new URL(location.href)
        if (selection !== sceneOrder[0]) url.searchParams.set('scene', sceneKeys[selection])
        else url.searchParams.delete('scene')
        history.replaceState(history.state, '', url)
        clearTimeout(timer)
        canvas.classList.add('changing')
        timer = setTimeout(
          () => load(selection, canvas.clientWidth / canvas.clientHeight),
          reduced.matches ? 0 : 180,
        )
      }

      $('#previous').addEventListener('click', () => switchScene(-1), { signal })
      $('#next').addEventListener('click', () => switchScene(1), { signal })

      function resize() {
        scene.resize()
        load(selection, canvas.clientWidth / canvas.clientHeight)
        invalidate()
      }

      function move(dx: number, dy: number, zoom: number) {
        const study = scenes[state.scene][2]
        const reach = study
          ? study === 'train'
            ? 0.245
            : 0.48
          : Math.min(0.29, (canvas.clientWidth / canvas.clientHeight) * 0.32)
        if (surround()) {
          camera.yaw += dx * 4.2
          camera.pitch = clamp(camera.pitch + dy * 2.85, -1.31, study ? 0.32 : 0.12)
        } else {
          camera.yaw = clamp(camera.yaw + dx, -reach, reach)
          camera.pitch = clamp(camera.pitch + dy, study ? -reach : -0.108, study ? 0.315 : 0.085)
        }
        camera.dolly = clamp(camera.dolly + zoom, -1.5, 10.8)
        invalidate()
      }

      function pulse(x: number, y: number) {
        const w = canvas.clientWidth
        const h = canvas.clientHeight
        state.pulse = [(x - w / 2) / h, 0.5 - y / h, 0]
        if (soundOn) audio?.ring(clamp(x / w, 0, 1), clamp(y / h, 0, 1))
        invalidate()
      }

      function icon(selector: string, on: boolean, label: string, key: string) {
        const button = $<HTMLButtonElement>(selector)
        button.title = `${label} (${key})`
        button.setAttribute('aria-label', label)
        button
          .querySelectorAll('path')
          .forEach((item, i) => item.toggleAttribute('hidden', i !== Number(on)))
      }

      function pause(value: boolean) {
        paused = value
        invalidate()
        icon('#motion', paused, paused ? 'Play' : 'Pause', 'Space')
      }

      function focusMode(on: boolean) {
        document.body.classList.toggle('focus', on)
        settings(false)
        choose(false)
        icon('#full', on, on ? 'Exit fullscreen' : 'Fullscreen', 'F')
      }

      async function fullscreen() {
        const enter = !document.body.classList.contains('focus')
        focusMode(enter)
        if (enter && document.fullscreenEnabled)
          await document.documentElement.requestFullscreen().catch(() => {})
        else if (document.fullscreenElement) await document.exitFullscreen()
      }

      function settings(on: boolean) {
        if (on) choose(false)
        panel.hidden = !on
        $('#tune').setAttribute('aria-expanded', String(on))
      }

      function setPalette(index: number) {
        state.palette = index
        invalidate()
        document
          .querySelectorAll('.colors button')
          .forEach((el, i) => el.setAttribute('aria-pressed', String(index === i)))
      }

      function adjust(slider: HTMLInputElement) {
        state[slider.id] = slider.valueAsNumber / 100
        $<HTMLOutputElement>(`output[for="${slider.id}"]`).value = `${slider.value}%`
        invalidate()
      }

      $('#motion').addEventListener('click', () => pause(!paused), { signal })
      $('#home').addEventListener(
        'click',
        () => {
          Object.assign(camera, { yaw: 0, pitch: 0, dolly: 0 })
          invalidate()
        },
        { signal },
      )
      $('#full').addEventListener('click', fullscreen, { signal })
      document.addEventListener(
        'fullscreenchange',
        () => focusMode(!!document.fullscreenElement),
        { signal },
      )
      $('#audio').addEventListener(
        'click',
        () => {
          audio ??= soundscape()
          soundOn = !soundOn
          audio.set(soundOn, state.scene)
          $('#sound-text').textContent = soundOn ? 'Sound on' : 'Sound off'
          $('#audio').setAttribute('aria-pressed', String(soundOn))
        },
        { signal },
      )
      $('#about').addEventListener('click', () => dialog.showModal(), { signal })
      $('#dismiss').addEventListener('click', () => dialog.close(), { signal })
      dialog.addEventListener('close', invalidate, { signal })
      dialog.addEventListener(
        'click',
        (e) => {
          const r = dialog.getBoundingClientRect()
          if (
            e.target === dialog &&
            (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          ) {
            dialog.close()
          }
        },
        { signal },
      )
      $('#tune').addEventListener('click', () => settings(Boolean(panel.hidden)), { signal })
      document.addEventListener(
        'pointerdown',
        (e) => {
          const target = e.target as Node
          if (!picker.hidden && !picker.contains(target) && !track.contains(target)) choose(false)
          if (!panel.hidden && !panel.contains(target) && !$('#tune').contains(target))
            settings(false)
        },
        { signal },
      )
      document.querySelectorAll('.colors button').forEach((b, i) => {
        b.addEventListener('click', () => setPalette(i), { signal })
      })
      panel.querySelectorAll<HTMLInputElement>('input').forEach((el) => {
        adjust(el)
        el.addEventListener('input', () => adjust(el), { signal })
      })
      $('#reset').addEventListener(
        'click',
        () => {
          panel.querySelectorAll<HTMLInputElement>('input').forEach((el) => {
            el.value = el.defaultValue
            adjust(el)
          })
          setPalette(0)
        },
        { signal },
      )

      const pointers = new Map<number, PointerEvent>()
      let travel = 0
      function pinchDistance() {
        const [a, b] = pointers.values()
        return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      }
      canvas.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button !== 0 || pointers.size >= 2) return
          canvas.setPointerCapture(e.pointerId)
          pointers.set(e.pointerId, e)
          travel = pointers.size > 1 ? Infinity : 0
        },
        { signal },
      )
      canvas.addEventListener(
        'pointermove',
        (e) => {
          const from = pointers.get(e.pointerId)
          if (!from) return
          const before = pointers.size === 2 ? pinchDistance() : 0
          pointers.set(e.pointerId, e)
          if (before) {
            move(0, 0, 8 * Math.log(Math.max(1, pinchDistance()) / before))
            return
          }
          const dx = e.clientX - from.clientX
          const dy = e.clientY - from.clientY
          travel += Math.hypot(dx, dy)
          move((-dx * 0.86) / canvas.clientWidth, (dy * 0.48) / canvas.clientHeight, 0)
        },
        { signal },
      )
      canvas.addEventListener(
        'pointerup',
        (e) => {
          if (pointers.has(e.pointerId) && travel < 6) pulse(e.clientX, e.clientY)
          pointers.delete(e.pointerId)
        },
        { signal },
      )
      canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), {
        signal,
      })
      canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault()
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1
          move(0, 0, -e.deltaY * unit * (e.ctrlKey ? 0.043 : 0.009))
        },
        { passive: false, signal },
      )
      if (matchMedia('(pointer:coarse)').matches) {
        $('#zoom-hint').textContent = 'Pinch to zoom'
        $('#pulse-hint').textContent = 'Tap to pulse'
      }

      window.addEventListener(
        'keydown',
        (e) => {
          if (dialog.open || e.ctrlKey || e.altKey || e.metaKey) return
          if (e.key === 'Escape') {
            if (!picker.hidden) {
              choose(false)
              track.focus()
            } else if (!panel.hidden) {
              settings(false)
              $('#tune').focus()
            } else if (document.body.classList.contains('focus')) {
              void fullscreen()
            }
            return
          }
          if (!picker.hidden && e.key.startsWith('Arrow')) {
            e.preventDefault()
            const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
            const idx = choices.indexOf(document.activeElement as HTMLButtonElement)
            choices[(idx + step + choices.length) % choices.length].focus()
            return
          }
          const target = e.target as Element | null
          if (target?.matches('input')) return
          switch (e.key.toLowerCase()) {
            case '[':
            case 'pageup':
              switchScene(-1)
              break
            case ']':
            case 'pagedown':
              switchScene(1)
              break
            case 'r':
              $<HTMLButtonElement>('#home').click()
              break
            case 'f':
              void fullscreen()
              break
            case ' ':
              if (!target?.closest('button,a')) {
                e.preventDefault()
                pause(!paused)
              }
              break
            case 'arrowleft':
              move(-0.04, 0, 0)
              break
            case 'arrowright':
              move(0.04, 0, 0)
              break
            case 'arrowup':
              move(0, -0.026, 0)
              break
            case 'arrowdown':
              move(0, 0.026, 0)
              break
            case '+':
            case '=':
              move(0, 0, 1)
              break
            case '-':
              move(0, 0, -1)
              break
            case 'enter':
              if (!target?.closest('button,a'))
                pulse(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5)
              break
          }
        },
        { signal },
      )

      function draw() {
        const study = scenes[state.scene][2]
        const zoom = clamp(Math.exp(state.dolly * 0.15), 0.89, 5)
        if (surround() === 'alpine') {
          return scene.draw({
            ...state,
            ...worldView(false, canvas.clientWidth / canvas.clientHeight, state.yaw, state.pitch, zoom),
          })
        }
        if (!study) return scene.draw(state)
        const view = studyView(
          study === 'train',
          canvas.clientWidth / canvas.clientHeight,
          state.yaw,
          state.pitch,
          zoom,
        )
        scene.draw({ ...state, ...view })
      }

      function frame(now: number) {
        requested = false
        if (signal.aborted || !scene?.count) return
        const dt = Math.min((now - last) * 0.001, 0.075)
        last = now
        if (dialog.open) {
          if (dirty) draw()
          dirty = false
          return
        }
        if (reduced.matches || (firstFrame && paused)) state.opening = 1
        if (!paused) {
          if (!firstFrame && state.opening < 1)
            state.opening = Math.min(1, state.opening + dt / openingSeconds)
          state.time += dt * state.speed
          dirty = true
          sampleTime += dt
          sampleFrames++
          if (sampleTime > 1.6) {
            if (sampleTime / sampleFrames > 0.04) scene.easeLoad?.()
            sampleTime = 0
            sampleFrames = 0
          }
        }
        if (state.pulse[2] < 2.4) {
          state.pulse[2] += dt
          dirty = true
        }
        const inertia = reduced.matches ? 1 : 1 - Math.exp(-dt * 12)
        for (const key of ['yaw', 'pitch', 'dolly'] as const) {
          const diff = camera[key] - state[key]
          if (!diff) continue
          state[key] = Math.abs(diff) < 0.00005 ? camera[key] : state[key] + diff * inertia
          dirty = true
        }
        if (dirty) {
          draw()
          // Reveal only after a real frame, never on a timer or worker completion.
          if (firstFrame) {
            firstFrame = false
            document.body.classList.remove('booting')
            const prelude = document.querySelector('.prelude')
            if (prelude) {
              Promise.allSettled(prelude.getAnimations().map((animation) => animation.finished)).then(
                () => prelude.remove(),
              )
            }
          }
          dirty = false
        }
        if (
          !paused ||
          state.pulse[2] < 2.4 ||
          state.yaw !== camera.yaw ||
          state.pitch !== camera.pitch ||
          state.dolly !== camera.dolly
        ) {
          requested = true
          rafId = requestAnimationFrame(frame)
        }
      }

      // Generate geometry concurrently with context creation and shader linking.
      load(selection, canvas.clientWidth / canvas.clientHeight)
      if (preludeEl) paintPrelude(preludeEl, initialScene)
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: 'high-performance',
      })
      scene = gl ? renderer(gl) : software(canvas)
      scene.resize()
      pause(paused)

      window.addEventListener(
        'resize',
        () => {
          clearTimeout(resizeTimer)
          resizeTimer = setTimeout(resize, 95)
        },
        { signal },
      )
      canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal })
      reduced.addEventListener('change', (e) => pause(e.matches), { signal })

      signal.addEventListener('abort', () => {
        cancelAnimationFrame(rafId)
        clearTimeout(timer)
        clearTimeout(resizeTimer)
        if (soundOn) audio?.set(false, state.scene)
      })
    })

    return () => {
      let initialId =
        sceneOrder.find((id) => sceneKeys[id] === handle.props.initialScene) ?? sceneOrder[0]
      let initialName = scenes[initialId][0]
      let initialDesc = scenes[initialId][1]

      return (
        <>
          <div class="prelude" aria-hidden="true"></div>
          <main>
            <canvas
              id="world"
              tabIndex={-1}
              aria-label={`${initialDesc}. Use arrow keys to orbit, plus and minus to zoom, and Enter to pulse.`}
            ></canvas>
          </main>
          <header>
            <h1>
              <button id="about" type="button" aria-label="About ASCII Splats" aria-haspopup="dialog">
                <img src="/ascii-splats.svg" alt="" width={34} height={34} />
                ASCII Splats
              </button>
            </h1>
            <div class="buttons">
              <a id="demos" href={routes.lab.href()}>
                Demos
              </a>
              <button id="audio" type="button" aria-pressed="false" aria-label="Ambient sound">
                <span class="wave" aria-hidden="true">
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
                <span id="sound-text">Sound off</span>
              </button>
              <button id="full" type="button" title="Fullscreen (F)" aria-label="Fullscreen">
                <svg viewBox="0 0 24 24">
                  <path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5" />
                  <path hidden d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5" />
                </svg>
              </button>
            </div>
          </header>
          <footer>
            <div class="gestures">
              <span>
                <svg viewBox="0 0 24 24">
                  <path d="m8 6 4-4 4 4m-8 12 4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4M2 12h20M12 2v20" />
                </svg>
                Drag to orbit
              </span>
              <span>
                <svg viewBox="0 0 24 24">
                  <rect x="5" y="2" width="14" height="20" rx="7" />
                  <path d="M12 6v4" />
                </svg>
                <span id="zoom-hint">Scroll to zoom</span>
              </span>
              <span>
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="2" fill="currentColor" />
                  <path d="M8 5a8 8 0 0 0 0 14m8-14a8 8 0 0 1 0 14M5 2a12 12 0 0 0 0 20M19 2a12 12 0 0 1 0 20" />
                </svg>
                <span id="pulse-hint">Click to pulse</span>
              </span>
            </div>
            <div id="switcher" role="group" aria-label="Scenes">
              <button id="previous" type="button" aria-label="Previous scene" title="Previous scene ([)">
                <svg viewBox="0 0 24 24">
                  <path d="m15 5-7 7 7 7" />
                </svg>
              </button>
              <button
                class="track"
                type="button"
                aria-expanded="false"
                aria-controls="picker"
                title="Choose a scene"
              >
                <span aria-live="polite" id="scene-name">
                  {initialName}
                </span>
                <span id="dots" aria-hidden="true"></span>
              </button>
              <button id="next" type="button" aria-label="Next scene" title="Next scene (])">
                <svg viewBox="0 0 24 24">
                  <path d="m9 5 7 7-7 7" />
                </svg>
              </button>
            </div>
            <div class="buttons">
              <button id="home" type="button" title="Reset view (R)" aria-label="Reset view">
                <svg viewBox="0 0 24 24">
                  <path d="M3 4v6h6M3 10a9 9 0 1 1 1.8 7" />
                </svg>
              </button>
              <button id="motion" type="button" title="Pause (Space)" aria-label="Pause">
                <svg viewBox="0 0 24 24" class="solid">
                  <path d="M6.5 4h3.7v16H6.5zm7.3 0h3.7v16h-3.7z" />
                  <path hidden d="M6 3.5v17L20 12z" />
                </svg>
              </button>
              <button
                id="tune"
                type="button"
                title="Scene settings"
                aria-label="Scene settings"
                aria-expanded="false"
                aria-controls="panel"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
                  <circle cx="8.5" cy="7" r="2.5" />
                  <circle cx="15.5" cy="17" r="2.5" />
                </svg>
              </button>
            </div>
            <nav id="picker" hidden aria-label="Choose a scene"></nav>
            <section id="panel" hidden aria-label="Scene settings">
              <div>
                <h2>Scene settings</h2>
                <button id="reset" type="button">
                  Reset
                </button>
              </div>
              <label>
                ASCII mix <output htmlFor="typeMix">100%</output>
                <input type="range" id="typeMix" min="0" max="100" defaultValue="100" />
              </label>
              <label>
                Splat size <output htmlFor="radius">100%</output>
                <input type="range" id="radius" min="45" max="155" defaultValue="100" />
              </label>
              <label>
                Flow speed <output htmlFor="speed">100%</output>
                <input type="range" id="speed" min="10" max="250" defaultValue="100" />
              </label>
              <div class="colors" aria-label="Palette" role="group">
                Palette{' '}
                <button type="button" aria-label="Sunset" title="Sunset" aria-pressed="true"></button>
                <button type="button" aria-label="Glacial" title="Glacial" aria-pressed="false"></button>
                <button type="button" aria-label="Rose" title="Rose" aria-pressed="false"></button>
              </div>
            </section>
          </footer>
          <dialog aria-labelledby="title">
            <button id="dismiss" type="button" aria-label="Close">
              <svg viewBox="0 0 24 24">
                <path d="m5 5 14 14M19 5 5 19" />
              </svg>
            </button>
            <img src="/ascii-splats.svg" alt="" width={34} height={34} />
            <h2 id="title">ASCII Splats</h2>
            <p>
              <span id="description">{initialDesc}</span>, built from <span id="count"></span>{' '}
              Gaussian splats. Each splat carries a tiny character that moves with it in 3D.
            </p>
            <p>
              Zoom in to see the lettering, or turn down ASCII mix to reveal the soft shapes
              underneath. Turn on sound to hear each scene’s score, then tap anywhere to play a
              note.
            </p>
            <p>
              <a href={routes.lab.href()}>Try your own 3D model in Demos ↗</a>
            </p>
            <small>
              Arrow keys to orbit · + / − to zoom · Enter to pulse
              <br />
              Space to pause · R to recenter · F for fullscreen
              <br />[ and ] to change scenes
            </small>
          </dialog>
        </>
      )
    }
  },
)
