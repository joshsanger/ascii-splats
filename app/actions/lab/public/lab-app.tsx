import { clientEntry, type Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import { examples } from '../../../engine/public/lab/examples.js'
import { MAX_SPLATS, shareLimit } from '../../../engine/public/lab/share.js'
import { createViewer } from '../../../engine/public/lab/viewer.js'

export interface LabAppProps {
  initialModel: string
}

const exampleEntries = Object.entries(examples) as Array<
  [string, { name: string; file?: string; credit?: string; yaw?: number; wide?: boolean }]
>

export const LabApp = clientEntry(
  import.meta.url,
  function LabApp(handle: Handle<LabAppProps>) {
    handle.queueTask((signal) => {
      const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!
      const canvas = $<HTMLCanvasElement>('canvas')
      const status = $<HTMLElement>('#status')
      const split = $<HTMLInputElement>('#split')
      const source = $<HTMLSelectElement>('#source')
      const target = $<HTMLSelectElement>('#target')
      const clip = $<HTMLSelectElement>('#clip')
      const reduced = matchMedia('(prefers-reduced-motion: reduce)')
      const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

      let viewer: ReturnType<typeof createViewer>
      try {
        viewer = createViewer(canvas)
      } catch (e) {
        status.textContent = e instanceof Error ? e.message : String(e)
        throw e
      }

      const otherFile = document.createElement('input')
      otherFile.type = 'file'
      otherFile.accept = '.glb,.obj,.stl'

      if (Object.hasOwn(examples, handle.props.initialModel)) {
        source.value = handle.props.initialModel
      }

      let worker: Worker | null = null
      let targetWorker: Worker | null = null
      let saveWorker: Worker | null = null
      let localFile: File | undefined
      let activeItem: string | File | undefined
      let asset: any
      let settings: { base: number; progressive: boolean; ink: string; clipIndex: number }
      let targetCredit = ''
      let pending = false
      let saving = false
      let yaw = 0
      let pitch = -0.16
      let zoom = 1
      let seconds = 0
      let phase = 0
      let spinning = false
      let playing = false
      let cycling = false
      const pulse = [0, 0, 3]
      let pulseStart = -Infinity
      let requested = false
      let rafId = 0
      let last = 0
      let lastCount = 0
      let lastSplit = 45

      function invalidate() {
        if (requested || !asset || signal.aborted) return
        requested = true
        rafId = requestAnimationFrame(frame)
      }

      function draw() {
        const aspect = canvas.clientWidth / canvas.clientHeight
        const mix = $<HTMLInputElement>('#morph').valueAsNumber / 100
        const framing = (id: unknown) =>
          typeof id === 'string' && (examples as Record<string, any>)[id]?.wide
            ? Math.min(1.55, 1.16 * Math.max(1, aspect))
            : 1.05
        // Interpolate home cameras, preserving the user's orbit offset and zoom.
        const ease = mix * mix * (3 - 2 * mix)
        const fit = framing(activeItem) * (1 - ease) + framing(target.value) * ease
        const turn =
          ((examples as Record<string, any>)[target.value]?.yaw ?? 0) -
          (typeof activeItem === 'string' ? ((examples as Record<string, any>)[activeItem]?.yaw ?? 0) : 0)
        const count = viewer.draw({
          yaw: yaw + turn * ease,
          pitch,
          zoom,
          fit,
          seconds,
          base: settings.base,
          split: split.valueAsNumber / 100,
          radius: $<HTMLInputElement>('#size').valueAsNumber / 100,
          typeMix: $<HTMLInputElement>('#mix').valueAsNumber / 100,
          pulse,
          mix,
        })
        if (count !== lastCount && !pending) {
          lastCount = count
          const formatSelect = $<HTMLSelectElement>('#format')
          formatSelect.options[0].textContent = `Share <1 MB · ${Math.min(count, shareLimit(asset.recipe)).toLocaleString()}`
          formatSelect.options[1].textContent = `Lossless · ${count.toLocaleString()}`
          const faces = asset.positions?.length / 9
          const prefix = faces
            ? `${faces.toLocaleString()} ${faces === 1 ? 'triangle' : 'triangles'} → `
            : 'Snapshot · '
          status.textContent = prefix + `${count.toLocaleString()} ASCII splats ${asset.warning || ''}`
        }
      }

      function frame(now: number) {
        requested = false
        if (signal.aborted) return
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        if (spinning) yaw += dt * 0.34
        if (playing) seconds += dt
        if (cycling) {
          phase += dt * 1.05
          $<HTMLInputElement>('#morph').value = String(50 - 50 * Math.cos(phase))
        }
        pulse[2] = clamp((now - pulseStart) / 1000, 0, 2.4)
        draw()
        if (playing || spinning || cycling || pulse[2] < 2.4) invalidate()
      }

      function spin(on: boolean) {
        spinning = on
        $('#spin').setAttribute('aria-pressed', String(on))
        invalidate()
      }

      function play(on: boolean) {
        playing = on
        $('#animate').textContent = on ? 'Pause' : 'Play'
        invalidate()
      }

      function cycle(on: boolean) {
        cycling = on
        if (on) phase = Math.acos(1 - $<HTMLInputElement>('#morph').valueAsNumber / 50)
        $('#cycle').textContent = on ? 'Pause' : 'Loop'
        invalidate()
      }

      function reset() {
        yaw =
          typeof activeItem === 'string'
            ? ((examples as Record<string, any>)[activeItem]?.yaw ?? 0)
            : 0
        pitch = -0.16
        zoom = 1
        spin(false)
      }

      function view(value: number) {
        split.value = String(value)
        const divider = $('#divider')
        divider.style.setProperty('--split', `${value}%`)
        const mode = value === 0 || value === 100 ? value : 50
        divider.hidden = mode !== 50
        for (const b of document.querySelectorAll<HTMLButtonElement>('[data-split]'))
          b.setAttribute('aria-pressed', String(Number(b.dataset.split) === mode))
        invalidate()
      }

      function lockReference(lock: boolean) {
        for (const b of document.querySelectorAll<HTMLButtonElement>('[data-split]'))
          b.disabled = lock && b.dataset.split !== '0'
        view(lock ? 0 : lastSplit)
      }

      function credit() {
        return [...new Set([asset.credit, targetCredit].filter(Boolean))].join(' · ')
      }

      function clearTarget() {
        targetWorker?.terminate()
        targetWorker = null
        cycle(false)
        target.value = ''
        $<HTMLInputElement>('#morph').value = '0'
        $('#transition').hidden = true
        targetCredit = ''
        if (asset) {
          viewer.setTarget(null)
          $('#credit').textContent = credit()
          lockReference(!asset.positions)
        }
      }

      function task() {
        return new Worker('/workers/app/engine/public/lab/convert.worker.js', { type: 'module' })
      }

      function convert(item: string | File | undefined, clipIndex = 0) {
        if (!item) return
        worker?.terminate()
        clearTarget()
        pending = true
        $<HTMLButtonElement>('#save').disabled = target.disabled = true
        status.textContent = 'Sampling surface…'
        const base = Number($<HTMLSelectElement>('#count').value)
        const progressive = $<HTMLInputElement>('#detail').checked
        const ink = $<HTMLSelectElement>('#ink').value
        // Only allocate the million-record pool for an explicit high-density preset.
        const count = progressive ? Math.min(base >= 250000 ? MAX_SPLATS : 240000, base * 4) : base
        const job = (worker = task())
        function finish() {
          job.terminate()
          pending = false
          $<HTMLButtonElement>('#save').disabled = saving || !asset
          target.disabled = !asset
        }
        function fail(message: string) {
          if (worker !== job) return
          finish()
          status.textContent = message
          if (!asset) return
          source.value = activeItem instanceof File ? 'local' : String(activeItem)
          $<HTMLSelectElement>('#count').value = String(settings.base)
          $<HTMLInputElement>('#detail').checked = settings.progressive
          $<HTMLSelectElement>('#ink').value = settings.ink
          clip.value = String(settings.clipIndex)
        }
        job.onerror = (e) => fail(e.message || 'Cannot read model.')
        job.onmessage = ({ data }) => {
          if (worker !== job || signal.aborted) return
          if (data.error) return fail(data.error)
          const changed = activeItem !== item
          activeItem = item
          asset = data
          const keepPose = !changed && settings.clipIndex === clipIndex
          settings = { base, progressive, ink, clipIndex }
          finish()
          if (item instanceof File) {
            localFile = item
            $('#source option[value="local"]')?.remove()
            source.add(new Option(item.name, 'local'))
            source.value = 'local'
          }
          if (changed) {
            reset()
            const sizeSlider = $<HTMLInputElement>('#size')
            sizeSlider.value = '100'
            sizeSlider.dispatchEvent(new Event('input'))
          }
          viewer.set(asset)
          if (!keepPose) seconds = 0
          pulseStart = -Infinity
          lastCount = 0
          $<HTMLSelectElement>('#count').disabled = $<HTMLInputElement>('#detail').disabled =
            !data.positions
          $<HTMLSelectElement>('#ink').disabled = !data.positions
          clip.replaceChildren(
            ...(data.clips || []).map((name: string, i: number) => new Option(name, String(i))),
          )
          clip.value = String(clipIndex)
          $('#motion').hidden = !data.animation
          play(!!data.animation && (keepPose ? playing : !reduced.matches))
          for (const opt of target.options) opt.disabled = opt.value === item
          $('#credit').textContent = credit()
          lockReference(!data.positions)
          invalidate()
        }
        job.postMessage({ item, options: { count, clip: clipIndex, progressive, ink } })
      }

      function selected() {
        return source.value === 'local' ? localFile : source.value
      }

      source.addEventListener('change', () => convert(selected()), { signal })
      for (const el of [
        $<HTMLSelectElement>('#count'),
        $<HTMLInputElement>('#detail'),
        $<HTMLSelectElement>('#ink'),
        clip,
      ]) {
        el.addEventListener('change', () => convert(selected(), Number(clip.value)), { signal })
      }

      target.addEventListener(
        'change',
        () => {
          if (target.value === 'choose') {
            clearTarget()
            otherFile.click()
          } else matchTarget(target.value)
        },
        { signal },
      )

      otherFile.addEventListener(
        'change',
        () => {
          const file = otherFile.files?.[0]
          if (!file || pending) return
          otherFile.value = ''
          $('#target option[value="custom"]')?.remove()
          target.add(new Option(file.name, 'custom'))
          matchTarget('custom', file)
        },
        { signal },
      )

      let otherModel: File | undefined
      function matchTarget(id: string, file?: File) {
        if (file) otherModel = file
        clearTarget()
        if (!id) {
          lastCount = 0
          invalidate()
          return
        }
        target.value = id
        status.textContent = 'Matching glyphs…'
        const job = (targetWorker = task())
        function fail(message: string) {
          if (targetWorker !== job) return
          clearTarget()
          status.textContent = message
        }
        job.onerror = (e) => fail(e.message || 'Cannot read target.')
        job.onmessage = ({ data }) => {
          if (targetWorker !== job || signal.aborted) return
          if (data.error) return fail(data.error)
          job.terminate()
          viewer.setTarget(data, { paired: true })
          targetCredit = data.credit || ''
          $('#credit').textContent = credit()
          $('#transition').hidden = false
          lockReference(true)
          play(false)
          lastCount = 0
          if (reduced.matches) $<HTMLInputElement>('#morph').value = '50'
          else cycle(true)
          invalidate()
        }
        // Pair the two Morton orders off the UI thread. Send a copy, not the live buffer.
        const from = asset.field.slice()
        job.postMessage(
          {
            item: id === 'custom' ? otherModel : id,
            target: from,
            options: { count: asset.field.length / 16, ink: settings.ink, motion: false },
          },
          [from.buffer],
        )
      }

      $('#animate').addEventListener(
        'click',
        () => {
          if (!playing) clearTarget()
          play(!playing)
        },
        { signal },
      )
      $('#cycle').addEventListener('click', () => cycle(!cycling), { signal })
      $('#morph').addEventListener('input', () => cycle(false), { signal })

      $('#save').addEventListener(
        'click',
        () => {
          draw()
          const name =
            activeItem instanceof File
              ? activeItem.name.replace(/\.[^.]*$/, '')
              : String(activeItem)
          const compact = $<HTMLSelectElement>('#format').value === 'share'
          const options = { compact, recipe: asset.recipe }
          const sourceAsset = asset
          const exported = compact ? Math.min(lastCount, shareLimit(asset.recipe)) : lastCount
          const field = viewer.snapshot({ progressiveLimit: exported })
          const job = (saveWorker = new Worker('/workers/app/engine/public/lab/save.worker.js', {
            type: 'module',
          }))
          const saveBtn = $<HTMLButtonElement>('#save')
          saving = saveBtn.disabled = true
          saveBtn.textContent = 'Packing…'
          const finish = (message: string) => {
            job.terminate()
            if (saveWorker === job) saveWorker = null
            saving = false
            saveBtn.disabled = pending || !asset
            saveBtn.textContent = 'Save .asplat'
            if (!pending && sourceAsset === asset) status.textContent = message
          }
          job.onerror = (e) => finish(e.message || 'Could not save snapshot.')
          job.onmessage = ({ data: { error, blob } }) => {
            if (error) return finish(error)
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = `${name}.asplat`
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 10000)
            finish(
              `${a.download} · ${exported.toLocaleString()} splats · ${(blob.size / 1000).toFixed(1)} kB`,
            )
          }
          job.postMessage({ field, credit: credit(), options }, [field.buffer])
        },
        { signal },
      )

      $('#open').addEventListener('click', () => $<HTMLInputElement>('#file').click(), { signal })
      $<HTMLInputElement>('#file').addEventListener(
        'change',
        (e) => {
          const input = e.target as HTMLInputElement
          if (input.files?.length) convert(input.files[0])
          input.value = ''
        },
        { signal },
      )
      window.addEventListener(
        'dragover',
        (e) => {
          e.preventDefault()
          document.body.classList.add('drag')
        },
        { signal },
      )
      window.addEventListener(
        'dragleave',
        (e) => {
          if (!e.relatedTarget) document.body.classList.remove('drag')
        },
        { signal },
      )
      window.addEventListener(
        'drop',
        (e) => {
          e.preventDefault()
          document.body.classList.remove('drag')
          if (e.dataTransfer?.files.length) convert(e.dataTransfer.files[0])
        },
        { signal },
      )

      $('#spin').addEventListener('click', () => spin(!spinning), { signal })
      $('#home').addEventListener('click', reset, { signal })
      split.addEventListener('input', () => view((lastSplit = split.valueAsNumber)), { signal })
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-split]')) {
        b.addEventListener('click', () => view((lastSplit = Number(b.dataset.split))), { signal })
      }
      for (const slider of [$<HTMLInputElement>('#size'), $<HTMLInputElement>('#mix')]) {
        slider.addEventListener(
          'input',
          () => {
            $<HTMLOutputElement>(`output[for="${slider.id}"]`).value = `${slider.value}%`
            invalidate()
          },
          { signal },
        )
      }

      function move(dx: number, dy: number, scale = 1) {
        yaw -= dx
        pitch = clamp(pitch + dy, -1.55, 1.55)
        zoom = clamp(zoom * scale, 0.5, 7)
        invalidate()
      }

      const pointers = new Map<number, PointerEvent>()
      let tap: PointerEvent | null = null
      function ripple(x: number, y: number) {
        const visible = split.valueAsNumber / 100
        if (!asset || visible === 1 || x < visible || x > 1 || y < 0 || y > 1) return
        // The shared shader measures both axes in viewport-height units.
        pulse[0] = ((x - 0.5) * canvas.clientWidth) / canvas.clientHeight
        pulse[1] = 0.5 - y
        pulseStart = performance.now()
        invalidate()
      }
      function nearTap(e: PointerEvent) {
        return (
          tap?.pointerId === e.pointerId &&
          Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6
        )
      }
      function distance() {
        const [a, b] = pointers.values()
        return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
      }

      canvas.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button || pointers.size >= 2) return
          spin(false)
          tap = pointers.size ? null : e
          canvas.setPointerCapture(e.pointerId)
          pointers.set(e.pointerId, e)
        },
        { signal },
      )
      canvas.addEventListener(
        'pointermove',
        (e) => {
          const old = pointers.get(e.pointerId)
          if (!old || nearTap(e)) return
          tap = null
          const before = pointers.size === 2 ? distance() : 0
          pointers.set(e.pointerId, e)
          if (before) move(0, 0, distance() / before)
          else move((e.clientX - old.clientX) * 0.008, (e.clientY - old.clientY) * 0.008)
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
          if (nearTap(e)) {
            const rect = canvas.getBoundingClientRect()
            ripple((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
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
          tap = null
          e.preventDefault()
          move(0, 0, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)))
        },
        { passive: false, signal },
      )
      canvas.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Enter') ripple(Math.max(0.5, split.valueAsNumber / 100), 0.5)
          const delta: [number, number, number?] | undefined = (
            {
              ArrowLeft: [-0.1, 0],
              ArrowRight: [0.1, 0],
              ArrowUp: [0, -0.1],
              ArrowDown: [0, 0.1],
              '+': [0, 0, 1.2],
              '=': [0, 0, 1.2],
              '-': [0, 0, 1 / 1.2],
            } as Record<string, [number, number, number?]>
          )[e.key]
          if (delta) {
            e.preventDefault()
            move(delta[0], delta[1], delta[2])
          }
        },
        { signal },
      )

      const ro = new ResizeObserver(() => {
        viewer.resize()
        invalidate()
      })
      ro.observe(canvas)
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal })
      canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal })

      convert(source.value)

      signal.addEventListener('abort', () => {
        cancelAnimationFrame(rafId)
        ro.disconnect()
        worker?.terminate()
        targetWorker?.terminate()
        saveWorker?.terminate()
      })
    })

    return () => {
      let initialModel = Object.hasOwn(examples, handle.props.initialModel)
        ? handle.props.initialModel
        : 'lion'

      return (
        <>
          <header>
            <a id="gallery" href={routes.home.href()} aria-label="Back to the ASCII Splats gallery">
              <span aria-hidden="true">←</span>
              <img src="/ascii-splats.svg" alt="" width={30} height={30} />
              ASCII Splats
            </a>
            <h1>Demos</h1>
            <a id="cinema" href={routes.cinema.href()} title="Slow Burn and Night Express">
              Motion studies ↗
            </a>
            <select id="format" aria-label="Snapshot format and exported splat count">
              <option value="share">Share &lt;1 MB</option>
              <option value="lossless">Lossless</option>
            </select>
            <button id="save" type="button" disabled>
              Save .asplat
            </button>
            <button id="open" type="button">
              ＋ Open model
            </button>
            <input hidden id="file" type="file" accept=".glb,.obj,.stl,.asplat" />
          </header>
          <main>
            <canvas
              tabIndex={0}
              aria-label="Model comparison. Drag or use arrows to orbit. Scroll or use plus and minus to zoom. Click the splats or press Enter to ripple."
            ></canvas>
            <div id="divider">
              <input
                id="split"
                type="range"
                min="0"
                max="100"
                defaultValue="45"
                aria-label="Percentage showing the original mesh"
              />
            </div>
            <div id="views" role="group" aria-label="View">
              <button type="button" data-split="100">
                Mesh
              </button>
              <button type="button" data-split="50" aria-pressed="true">
                Compare
              </button>
              <button type="button" data-split="0">
                Splats
              </button>
            </div>
            <div id="controls">
              <button id="spin" type="button" aria-pressed="false">
                Spin
              </button>
              <button id="home" type="button">
                Reset view
              </button>
            </div>
            <div id="drop">Drop a GLB, OBJ, STL or .asplat</div>
          </main>
          <footer>
            <section>
              <label>
                Source
                <select id="source" defaultValue={initialModel}>
                  {exampleEntries.map(([id, { name }]) => (
                    <option key={id} value={id} selected={id === initialModel}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Splats
                <select id="count" defaultValue="72000">
                  <option value="12000">12,000</option>
                  <option value="36000">36,000</option>
                  <option value="72000" selected>
                    72,000
                  </option>
                  <option value="144000">144,000</option>
                  <option value="250000">250,000</option>
                  <option value="1000000">1M · Stress test</option>
                </select>
              </label>
              <label>
                ASCII mix <output htmlFor="mix">100%</output>
                <input type="range" id="mix" min="0" max="100" defaultValue="100" />
              </label>
              <label>
                Splat size <output htmlFor="size">100%</output>
                <input type="range" id="size" min="30" max="180" defaultValue="100" />
              </label>
            </section>
            <div id="tools">
              <label>
                <input type="checkbox" id="detail" defaultChecked /> Adaptive detail
              </label>
              <label>
                Ink
                <select id="ink" defaultValue="prism">
                  <option value="prism">Prism</option>
                  <option value="uv">UV spectrum</option>
                  <option value="model">Model color</option>
                  <option value="copper">Copper &amp; blue</option>
                </select>
              </label>
              <div id="motion" hidden>
                <select id="clip" aria-label="Animation clip"></select>
                <button id="animate" type="button">
                  Play
                </button>
              </div>
              <label>
                Morph to{' '}
                <select id="target">
                  <option value="">Off</option>
                  {exampleEntries.map(([id, { name }]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                  <option value="choose">Choose a model…</option>
                </select>
              </label>
              <div id="transition" hidden>
                <input
                  id="morph"
                  type="range"
                  defaultValue="0"
                  min="0"
                  max="100"
                  step="0.1"
                  aria-label="Morph amount"
                />
                <button id="cycle" type="button">
                  Loop
                </button>
              </div>
            </div>
            <div id="meta">
              <span id="status" role="status">
                Preparing model…
              </span>
              <span>Drag to orbit · Scroll to zoom · Click to ripple · Files stay local</span>
            </div>
            <small id="credit"></small>
          </footer>
        </>
      )
    }
  },
)
