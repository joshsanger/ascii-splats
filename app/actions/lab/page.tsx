import type { ScriptEntry } from 'remix/assets'
import type { Handle } from 'remix/component'

import { Document } from '../document.tsx'
import { LabApp } from './public/lab-app.tsx'

export interface LabPageProps {
  initialModel: string
  scriptEntry: ScriptEntry
  stylesheetHref: string
}

export function LabPage(handle: Handle<LabPageProps>) {
  return () => {
    let { initialModel, scriptEntry, stylesheetHref } = handle.props

    return (
      <Document
        title="Model Lab · ASCII Splats"
        scriptEntry={scriptEntry}
        stylesheetHref={stylesheetHref}
        head={
          <>
            <meta name="theme-color" content="#090b14" />
            <meta
              name="description"
              content="Convert 3D models (GLB, OBJ, STL, or .asplat) into interactive 3D ASCII Gaussian splats in your browser."
            />
            <meta property="og:type" content="website" />
            <meta property="og:url" content="https://ascii-splats.vercel.app/lab" />
            <meta property="og:title" content="Model Lab · ASCII Splats" />
            <meta
              property="og:description"
              content="Convert 3D models (GLB, OBJ, STL, or .asplat) into interactive 3D ASCII Gaussian splats in your browser."
            />
            <meta property="og:image" content="https://ascii-splats.vercel.app/og.png" />
          </>
        }
      >
        <LabApp initialModel={initialModel} />
      </Document>
    )
  }
}
