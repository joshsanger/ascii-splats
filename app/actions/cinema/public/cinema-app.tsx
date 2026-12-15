import { clientEntry, type Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import { renderer } from '../../../engine/public/afterglow/renderer.js'
import { studyView } from '../../../engine/public/cinema/view.js'

export interface CinemaAppProps {
  train: boolean
}

export const CinemaApp = clientEntry(
  import.meta.url,
  function CinemaApp(handle: Handle<CinemaAppProps>) {
    handle.queueTask((signal) => {
      const { train } = handle.props
      const $ = <T extends Element = HTMLElement>(selector: string) =>
        document.querySelector<T>(selector)!
      const canvas = $<HTMLCanvasElement>('canvas')
      const status = $<HTMLElement>('#status')

      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: 'high-performance',
      })
      let engine: any
      try {
        if (!gl) throw Error('This study needs WebGL 2.')
        engine = renderer(gl)
      } catch (e) {
        status.textContent = e instanceof Error ? e.message : String(e)
        throw e
      }

      const reduced = matchMedia('(prefers-reduced-motion: reduce)')
      const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
      let running = !reduced.matches
      let time = 0
      let last = 0
      let raf = 0
      let yaw = 0
      let pitch = 0
      let zoom = 1
      let burst = -Infinity
      const pulse = [0, 0, 3]
      let timeout: ReturnType<typeof setTimeout> | undefined

      function request() {
        if (!raf && engine.count && !document.hidden && !signal.aborted) {
          raf = requestAnimationFrame(draw)
        }
      }

      function draw(now: number) {
        raf = 0
        if (signal.aborted) return
        if (running && last) time += Math.min(0.06, (now - last) / 1000)
        last = now
        pulse[2] = (now - burst) / 1000
        if (pulse[2] > 2.4) pulse[2] = 3
        const aspect = canvas.clientWidth / canvas.clientHeight
        engine.draw({
          ...studyView(train, aspect, yaw, pitch, zoom),
          time,
          radius: 1,
          palette: 0,
          pulse,
          typeMix: 1,
        })
        if (running || pulse[2] < 2.4) request()
      }

      function wake() {
        document.body.classList.remove('quiet')
        clearTimeout(timeout)
        if (running && engine.count)
          timeout = setTimeout(() => document.body.classList.add('quiet'), 4200)
      }

      function play(on: boolean) {
        running = on
        last = 0
        const btn = $<HTMLButtonElement>('#play')
        btn.setAttribute('aria-label', on ? 'Pause' : 'Play')
        btn.title = (on ? 'Pause' : 'Play') + ' (Space)'
        wake()
        request()
      }

      const worker = new Worker('/workers/app/engine/public/cinema/fields.worker.js', {
        type: 'module',
      })
      worker.onerror = (e) => {
        status.textContent = e.message
      }
      worker.onmessage = ({ data }) => {
        worker.terminate()
        if (signal.aborted) return
        engine.upload(data, train ? 'train' : null)
        engine.resize()
        status.hidden = true
        $('#count').textContent = engine.count.toLocaleString() + ' glyphs'
        play(running)
      }
      worker.postMessage(train ? 'train' : 'ember')

      function reset() {
        yaw = pitch = 0
        zoom = 1
        burst = -Infinity
        request()
      }

      function move(x: number, y: number, z: number) {
        yaw = train ? yaw - x : clamp(yaw - x, -0.48, 0.48)
        pitch = clamp(pitch + y, train ? -1.31 : -0.48, 0.315)
        zoom = clamp(zoom * z, 0.89, 5)
        request()
      }

      function fullscreen() {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen?.()
      }

      $('#expand').hidden = !document.fullscreenEnabled
      $('#reset').addEventListener('click', reset, { signal })
      $('#expand').addEventListener('click', fullscreen, { signal })
      $('#play').addEventListener('click', () => play(!running), { signal })

      window.addEventListener(
        'keydown',
        (e) => {
          wake()
          if (e.altKey || e.metaKey || e.ctrlKey) return
          const target = e.target as HTMLElement | null
          if (e.code === 'Space' && target?.tagName !== 'BUTTON') {
            play(!running)
            e.preventDefault()
          }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
            $<HTMLAnchorElement>(train ? '#ember' : '#train').click()
          if (e.key === 'r') reset()
          if (e.key === 'f') fullscreen()
          if (e.key === '+' || e.key === '=') move(0, 0, 1.2)
          if (e.key === '-') move(0, 0, 1 / 1.2)
        },
        { signal },
      )
      window.addEventListener('pointermove', wake, { signal })
      window.addEventListener('pointerdown', wake, { signal })
      window.addEventListener('focusin', wake, { signal })

      const pointers = new Map<number, PointerEvent>()
      let tap: PointerEvent | null = null
      const distance = () => {
        const [a, b] = pointers.values()
        return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
      }
      const near = (e: PointerEvent) =>
        tap?.pointerId === e.pointerId &&
        Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6

      canvas.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button || pointers.size >= 2) return
          tap = pointers.size ? null : e
          pointers.set(e.pointerId, e)
          canvas.setPointerCapture(e.pointerId)
        },
        { signal },
      )
      canvas.addEventListener(
        'pointermove',
        (e) => {
          const old = pointers.get(e.pointerId)
          if (!old || near(e)) return
          tap = null
          const before = pointers.size === 2 ? distance() : 0
          pointers.set(e.pointerId, e)
          if (before) move(0, 0, distance() / before)
          else move((e.clientX - old.clientX) * 0.003, (e.clientY - old.clientY) * 0.003, 1)
        },
        { signal },
      )
      function release(e: PointerEvent) {
        pointers.delete(e.pointerId)
        if (tap?.pointerId === e.pointerId) tap = null
      }
      canvas.addEventListener(
        'pointerup',
        (e) => {
          if (near(e)) {
            pulse[0] = (e.clientX - canvas.clientWidth / 2) / canvas.clientHeight
            pulse[1] = 0.5 - e.clientY / canvas.clientHeight
            burst = performance.now()
            request()
          }
          release(e)
        },
        { signal },
      )
      canvas.addEventListener('pointercancel', release, { signal })
      canvas.addEventListener('lostpointercapture', release, { signal })
      canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault()
          tap = null
          move(0, 0, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)))
        },
        { passive: false, signal },
      )

      const ro = new ResizeObserver(() => {
        engine.resize()
        request()
      })
      ro.observe(canvas)
      document.addEventListener(
        'visibilitychange',
        () => {
          last = 0
          request()
        },
        { signal },
      )
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal })
      canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal })

      signal.addEventListener('abort', () => {
        cancelAnimationFrame(raf)
        clearTimeout(timeout)
        ro.disconnect()
        worker.terminate()
      })
    })

    return () => {
      let { train } = handle.props
      let cinemaHref = routes.cinema.href()

      return (
        <>
          <canvas
            tabIndex={0}
            aria-label="3D study. Drag to orbit, pinch or scroll to zoom, tap for a ripple. Space pauses. Left and right switch studies."
          ></canvas>
          <header>
            <a href={routes.lab.href()}>
              <img src="/ascii-splats.svg" alt="" width={30} height={30} />
              ASCII Splats
            </a>
            <span id="count"></span>
          </header>
          <div id="status" role="status">
            Composing glyphs…
          </div>
          <footer>
            <nav aria-label="Motion studies">
              <a
                href={`${cinemaHref}?scene=ember`}
                id="ember"
                aria-current={!train ? 'page' : undefined}
              >
                <small>01</small> Slow Burn
              </a>
              <a
                href={`${cinemaHref}?scene=train`}
                id="train"
                aria-current={train ? 'page' : undefined}
              >
                <small>02</small> Night Express
              </a>
            </nav>
            <span id="hint">Drag to orbit · Scroll to zoom · Tap to ripple</span>
            <div id="buttons">
              <button id="play" type="button" aria-label="Pause" title="Pause (Space)">
                <svg viewBox="0 0 24 24">
                  <path d="M8 5v14M16 5v14" />
                  <path d="m7 5 11 7-11 7Z" />
                </svg>
              </button>
              <button id="reset" type="button" aria-label="Reset view" title="Reset view (R)">
                <svg viewBox="0 0 24 24">
                  <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />
                </svg>
              </button>
              <button id="expand" type="button" aria-label="Fullscreen" title="Fullscreen (F)">
                <svg viewBox="0 0 24 24">
                  <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" />
                </svg>
              </button>
            </div>
          </footer>
        </>
      )
    }
  },
)
