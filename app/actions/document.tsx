import type { ScriptEntry } from 'remix/assets'
import type { Handle, RemixNode } from 'remix/component'
import { ImportMap } from 'remix/component/server'

export interface DocumentProps {
  bodyClass?: string
  children?: RemixNode
  dataEntry?: string
  head?: RemixNode
  iconHref?: string
  iconType?: string
  scriptEntry: ScriptEntry
  stylesheetHref?: string
  title: string
  viewport?: string
}

export function Document(handle: Handle<DocumentProps>) {
  return () => {
    let {
      bodyClass,
      children,
      dataEntry,
      head,
      iconHref = '/favicon.svg',
      iconType = 'image/svg+xml',
      scriptEntry,
      stylesheetHref,
      title,
      viewport = 'width=device-width,initial-scale=1',
    } = handle.props
    let { href, importMap, preloads } = scriptEntry

    return (
      <html lang="en" data-entry={dataEntry}>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content={viewport} />
          <title>{title}</title>
          <link rel="icon" href={iconHref} type={iconType} />
          {head}
          {stylesheetHref ? <link rel="stylesheet" href={stylesheetHref} /> : null}
          <ImportMap value={importMap} />
          {preloads.map((preloadHref) => (
            <link key={preloadHref} rel="modulepreload" href={preloadHref} />
          ))}
          <script type="module" src={href}></script>
        </head>
        <body class={bodyClass}>{children}</body>
      </html>
    )
  }
}
