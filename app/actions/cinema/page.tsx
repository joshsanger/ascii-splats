import type { ScriptEntry } from 'remix/assets'
import type { Handle } from 'remix/component'

import { Document } from '../document.tsx'
import { CinemaApp } from './public/cinema-app.tsx'

export interface CinemaPageProps {
  scriptEntry: ScriptEntry
  stylesheetHref: string
  train: boolean
}

export function CinemaPage(handle: Handle<CinemaPageProps>) {
  return () => {
    let { scriptEntry, stylesheetHref, train } = handle.props

    return (
      <Document
        title={`${train ? 'Night Express' : 'Slow Burn'} · ASCII Splats`}
        iconHref="/ascii-splats.svg"
        scriptEntry={scriptEntry}
        stylesheetHref={stylesheetHref}
        head={<meta name="theme-color" content="#07080e" />}
      >
        <CinemaApp train={train} />
      </Document>
    )
  }
}
