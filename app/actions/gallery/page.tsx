import type { ScriptEntry } from 'remix/assets'
import type { Handle } from 'remix/component'

import { Document } from '../document.tsx'
import { GalleryApp } from './public/gallery-app.tsx'

export interface GalleryPageProps {
  initialScene: string
  original: boolean
  scriptEntry: ScriptEntry
  stylesheetHref: string
}

export function GalleryPage(handle: Handle<GalleryPageProps>) {
  return () => {
    let { initialScene, original, scriptEntry, stylesheetHref } = handle.props

    return (
      <Document
        title="ASCII Splats — Interactive 3D ASCII Gaussian Splats"
        viewport="width=device-width,initial-scale=1,viewport-fit=cover"
        dataEntry={initialScene}
        bodyClass="booting"
        scriptEntry={scriptEntry}
        stylesheetHref={stylesheetHref}
        head={
          <>
            <meta name="theme-color" content="#070817" />
            <meta
              name="description"
              content="Seven interactive 3D Gaussian splat scenes rendered in living ASCII characters, with generative ambient sound."
            />
            <meta property="og:type" content="website" />
            <meta property="og:url" content="https://ascii-splats.vercel.app/" />
            <meta property="og:title" content="ASCII Splats — Interactive 3D ASCII Gaussian Splats" />
            <meta
              property="og:description"
              content="Seven interactive 3D Gaussian splat scenes rendered in living ASCII characters, with generative ambient sound."
            />
            <meta property="og:image" content="https://ascii-splats.vercel.app/og.png" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta name="twitter:card" content="summary_large_image" />
            <meta
              name="twitter:title"
              content="ASCII Splats — Interactive 3D ASCII Gaussian Splats"
            />
            <meta
              name="twitter:description"
              content="Seven interactive 3D Gaussian splat scenes rendered in living ASCII characters, with generative ambient sound."
            />
            <meta name="twitter:image" content="https://ascii-splats.vercel.app/og.png" />
          </>
        }
      >
        <GalleryApp initialScene={initialScene} original={original} />
      </Document>
    )
  }
}
