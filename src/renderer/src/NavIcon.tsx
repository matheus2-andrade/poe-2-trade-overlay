import type { TabId } from '../../shared/types'

const PATHS: Record<TabId, React.JSX.Element> = {
  prices: (
    <>
      <path d="M3 10.2V3h7.2l6.8 6.8-7.2 7.2z" />
      <circle cx="6.7" cy="6.7" r="1.1" />
    </>
  ),
  character: (
    <>
      <circle cx="10" cy="6.5" r="3.3" />
      <path d="M3.500 17c.6-3.500 3.200-5.200 6.500-5.200s5.900 1.700 6.500 5.200" />
    </>
  ),
  commands: (
    <>
      <rect x="2" y="5" width="16" height="10" rx="1.5" />
      <path d="M5 8.2h.01M8.3 8.2h.01M11.7 8.2h.01M15 8.2h.01M6.5 12h7" />
    </>
  ),
  quick: <path d="M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z" />,
  ring: (
    <>
      <ellipse cx="10" cy="11.5" rx="7.5" ry="4.5" />
      <circle cx="10" cy="5.5" r="1.6" />
      <path d="M10 7.5v4" />
    </>
  ),
  maps: <path d="M3 16.5h14M3.5 12.5l4-4 3 2.5 5.5-6.5M12.5 4.5H16V8" />,
  settings: (
    <>
      <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="8" cy="14" r="2" />
    </>
  )
}

export function NavIcon({ tab }: { tab: TabId }): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[tab]}
    </svg>
  )
}
