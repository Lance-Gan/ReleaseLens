// Domain contracts checked against the shared JavaScript implementation.
// Inputs arriving from JSON and GitHub still go through runtime validation.
export type Query = { repo: string; from: string; to: string } & (
  | { mode: 'release' }
  | { mode: 'asset'; file: string }
)

export interface Release {
  tag: string
  files: string[]
  publishedAt?: string | null
  prerelease?: boolean
  info?: Record<string, { size: number | null; digest: string | null }>
}

export type ReleaseInfo = Omit<Release, 'files'> & { count: number; url: string }
export type Projection = { name: string; expected: string; present: boolean }

export interface Comparison {
  repo: string
  before: ReleaseInfo
  after: ReleaseInfo
  rows: Projection[]
  added: string[]
  counts: { missing: number; matched: number; added: number }
  matchedTargets: number
}

export type Result = Comparison & {
  mode: 'release' | 'asset'
  status: 'changed' | 'missing' | 'review' | 'match'
  selection: Projection | null
  candidates: string[]
}

export type NamePart = {
  text: string
  type: 'stem' | 'separator' | 'version' | 'arch' | 'os' | 'extension'
  changed?: boolean
}

export type AssetRow = Projection & { id: number } & (
  | { status: 'unmatched'; present: false }
  | { status: 'matched'; present: true }
  | { status: 'added'; present: true; name: '' }
)

// Only exact name projections can occupy both ends of a path.
export type Trace = { rows: AssetRow[] } & (
  | { status: 'unmatched'; start: number; end: null }
  | { status: 'matched'; start: number; end: number }
  | { status: 'added'; start: null; end: number }
)

declare global {
  var ReleaseLens: typeof import('../docs/js/engine')
  var LensEvidence: typeof import('../docs/js/evidence')
  interface Window {
    LensUI: {
      $(id: 'map'): HTMLButtonElement
      $(id: 'traces'): SVGSVGElement
      $(id: string): HTMLElement
      t(key: string, ...args: (string | number)[]): string
    }
    LensMap: typeof ReleaseMap
  }
}
