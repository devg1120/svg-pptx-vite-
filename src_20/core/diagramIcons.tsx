export type DiagramIconKind =
  | 'server'
  | 'cloud'
  | 'load-balancer'
  | 'firewall'
  | 'api-gateway'
  | 'network'
  | 'database'
  | 'storage'
  | 'cache'
  | 'queue'
  | 'user'
  | 'browser'
  | 'mobile'
  | 'microservice'
  | 'container'
  | 'ai-llm'

export interface DiagramIconSpec {
  kind: DiagramIconKind
  label: string
  category: string
  accent: string
  bg: string
  border: string
  // 24x24 座標系でのアイコンSVG要素（stroke / fill は単色ベクター）
  renderPreviewSvg: () => any
  buildIconPaths: (params: {
    groupPrefix: string
    ix: number
    iy: number
    accent: string
  }) => { svg: string; ids: string[] }
}

export const DIAGRAM_ICONS: DiagramIconSpec[] = [
  {
    kind: 'server',
    label: 'Server',
    category: 'インフラ',
    accent: '#2563EB',
    bg: '#EFF6FF',
    border: '#93C5FD',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <rect x="4" y="4" width="16" height="6.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8" />
        <rect x="4" y="13.5" width="16" height="6.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="7.5" cy="7.25" r="1" fill="currentColor" />
        <circle cx="7.5" cy="16.75" r="1" fill="currentColor" />
        <line x1="11" y1="7.25" x2="16.5" y2="7.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <line x1="11" y1="16.75" x2="16.5" y2="16.75" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const s = 1.5
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const id3 = `${groupPrefix}icon3`
      const svg = [
        `<rect id="${id1}" x="${ix + 4 * s}" y="${iy + 4 * s}" width="${16 * s}" height="${6.5 * s}" rx="2.5" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<rect id="${id2}" x="${ix + 4 * s}" y="${iy + 13.5 * s}" width="${16 * s}" height="${6.5 * s}" rx="2.5" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<path id="${id3}" d="M ${ix + 11 * s} ${iy + 7.25 * s} H ${ix + 16.5 * s} M ${ix + 11 * s} ${iy + 16.75 * s} H ${ix + 16.5 * s}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linecap="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2, id3] }
    },
  },
  {
    kind: 'cloud',
    label: 'Cloud',
    category: 'インフラ',
    accent: '#0284C7',
    bg: '#F0F9FF',
    border: '#7DD3FC',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path
          d="M6.5 18.5h11a4 4 0 0 0 .4-7.98A5.5 5.5 0 0 0 7.2 9.1 4.2 4.2 0 0 0 6.5 18.5Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const svg = `<path id="${id1}" d="M ${ix + 9} ${iy + 28} H ${ix + 27} C ${ix + 31} ${iy + 28} ${ix + 34} ${iy + 25} ${ix + 34} ${iy + 21.5} C ${ix + 34} ${iy + 18.3} ${ix + 31.6} ${iy + 15.8} ${ix + 28.5} ${iy + 15.3} C ${ix + 27.6} ${iy + 10.6} ${ix + 23.5} ${iy + 7} ${ix + 18.5} ${iy + 7} C ${ix + 13.7} ${iy + 7} ${ix + 9.7} ${iy + 10.3} ${ix + 8.7} ${iy + 14.8} C ${ix + 5.2} ${iy + 15.3} ${ix + 2.5} ${iy + 18.2} ${ix + 2.5} ${iy + 21.8} C ${ix + 2.5} ${iy + 25.3} ${ix + 5.4} ${iy + 28} ${ix + 9} ${iy + 28} Z" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`
      return { svg, ids: [id1] }
    },
  },
  {
    kind: 'load-balancer',
    label: 'Load Balancer',
    category: 'インフラ',
    accent: '#0D9488',
    bg: '#F0FDFA',
    border: '#5EEAD4',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <circle cx="5.5" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="18.5" cy="6" r="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="18.5" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="18.5" cy="18" r="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M8 12h8.5M8 11l8.5-4.5M8 13l8.5 4.5" stroke="currentColor" stroke-width="1.6" fill="none" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const id3 = `${groupPrefix}icon3`
      const id4 = `${groupPrefix}icon4`
      const id5 = `${groupPrefix}icon5`
      const svg = [
        `<path id="${id1}" d="M ${ix + 11} ${iy + 18} H ${ix + 26} M ${ix + 11} ${iy + 17} L ${ix + 26} ${iy + 8} M ${ix + 11} ${iy + 19} L ${ix + 26} ${iy + 28}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linecap="round"/>`,
        `<circle id="${id2}" cx="${ix + 8}" cy="${iy + 18}" r="4.2" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<circle id="${id3}" cx="${ix + 28}" cy="${iy + 8}" r="3.2" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<circle id="${id4}" cx="${ix + 28}" cy="${iy + 18}" r="3.2" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<circle id="${id5}" cx="${ix + 28}" cy="${iy + 28}" r="3.2" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2, id3, id4, id5] }
    },
  },
  {
    kind: 'firewall',
    label: 'Security / WAF',
    category: 'インフラ',
    accent: '#DC2626',
    bg: '#FEF2F2',
    border: '#FCA5A5',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path
          d="M12 3L4.5 6.2v5.6c0 4.8 3.2 8.8 7.5 10.2 4.3-1.4 7.5-5.4 7.5-10.2V6.2L12 3Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<path id="${id1}" d="M ${ix + 18} ${iy + 4} L ${ix + 6} ${iy + 9} V ${iy + 17.5} C ${ix + 6} ${iy + 24.8} ${ix + 11} ${iy + 30.8} ${ix + 18} ${iy + 33} C ${ix + 25} ${iy + 30.8} ${ix + 30} ${iy + 24.8} ${ix + 30} ${iy + 17.5} V ${iy + 9} Z" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        `<path id="${id2}" d="M ${ix + 13} ${iy + 18} L ${ix + 16.5} ${iy + 21.5} L ${ix + 23.5} ${iy + 14.5}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'api-gateway',
    label: 'API Gateway',
    category: 'インフラ',
    accent: '#7C3AED',
    bg: '#F5F3FF',
    border: '#C4B5FD',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M9 10l-2 2 2 2M15 10l2 2-2 2M13 9l-2 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<polygon id="${id1}" points="${ix + 18},${iy + 4} ${ix + 30},${iy + 11} ${ix + 30},${iy + 25} ${ix + 18},${iy + 32} ${ix + 6},${iy + 25} ${ix + 6},${iy + 11}" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        `<path id="${id2}" d="M ${ix + 13.5} ${iy + 15} L ${ix + 10.5} ${iy + 18} L ${ix + 13.5} ${iy + 21} M ${ix + 22.5} ${iy + 15} L ${ix + 25.5} ${iy + 18} L ${ix + 22.5} ${iy + 21} M ${ix + 19.5} ${iy + 13.5} L ${ix + 16.5} ${iy + 22.5}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'network',
    label: 'Network / VPC',
    category: 'インフラ',
    accent: '#4F46E5',
    bg: '#EEF2FF',
    border: '#A5B4FC',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8" />
        <ellipse cx="12" cy="12" rx="3.8" ry="8" fill="none" stroke="currentColor" stroke-width="1.5" />
        <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="1.5" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const id3 = `${groupPrefix}icon3`
      const svg = [
        `<circle id="${id1}" cx="${ix + 18}" cy="${iy + 18}" r="12.5" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<ellipse id="${id2}" cx="${ix + 18}" cy="${iy + 18}" rx="5.8" ry="12.5" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="1.8"/>`,
        `<line id="${id3}" x1="${ix + 5.5}" y1="${iy + 18}" x2="${ix + 30.5}" y2="${iy + 18}" stroke="${accent}" stroke-opacity="1" stroke-width="1.8"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2, id3] }
    },
  },
  {
    kind: 'database',
    label: 'Database',
    category: 'データ',
    accent: '#0891B2',
    bg: '#ECFEFF',
    border: '#67E8F9',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <ellipse cx="12" cy="6" rx="7" ry="2.8" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" fill="none" stroke="currentColor" stroke-width="1.5" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<path id="${id1}" d="M ${ix + 7} ${iy + 9} A 11 4.2 0 0 1 ${ix + 29} ${iy + 9} V ${iy + 27} A 11 4.2 0 0 1 ${ix + 7} ${iy + 27} Z" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        `<path id="${id2}" d="M ${ix + 7} ${iy + 9} A 11 4.2 0 0 0 ${ix + 29} ${iy + 9} M ${ix + 7} ${iy + 18} A 11 4.2 0 0 0 ${ix + 29} ${iy + 18}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="1.8"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'storage',
    label: 'Object Storage',
    category: 'データ',
    accent: '#16A34A',
    bg: '#F0FDF4',
    border: '#86EFAC',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path d="M5 7h14l-1.5 13h-11L5 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M8.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="1.8" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<polygon id="${id1}" points="${ix + 7},${iy + 11} ${ix + 29},${iy + 11} ${ix + 26.5},${iy + 30} ${ix + 9.5},${iy + 30}" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        `<path id="${id2}" d="M ${ix + 13} ${iy + 11} V ${iy + 8.5} C ${ix + 13} ${iy + 5.5} ${ix + 23} ${iy + 5.5} ${ix + 23} ${iy + 8.5} V ${iy + 11}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linecap="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'cache',
    label: 'Cache / Redis',
    category: 'データ',
    accent: '#EA580C',
    bg: '#FFF7ED',
    border: '#FDBA74',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <polygon points="13,3 5,14 11.5,14 10.5,21 19,10 12.5,10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const svg = `<polygon id="${id1}" points="${ix + 20},${iy + 4} ${ix + 8},${iy + 20} ${ix + 17},${iy + 20} ${ix + 15.5},${iy + 32} ${ix + 28},${iy + 15} ${ix + 19},${iy + 15}" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`
      return { svg, ids: [id1] }
    },
  },
  {
    kind: 'queue',
    label: 'Message Queue',
    category: 'データ',
    accent: '#DB2777',
    bg: '#FDF2F8',
    border: '#F9A8D4',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <line x1="8" y1="6" x2="8" y2="18" stroke="currentColor" stroke-width="1.6" />
        <line x1="12.5" y1="6" x2="12.5" y2="18" stroke="currentColor" stroke-width="1.6" />
        <path d="M15.5 10l2.5 2-2.5 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<rect id="${id1}" x="${ix + 4}" y="${iy + 9}" width="28" height="18" rx="3" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<path id="${id2}" d="M ${ix + 11.5} ${iy + 9} V ${iy + 27} M ${ix + 18.5} ${iy + 9} V ${iy + 27} M ${ix + 23} ${iy + 15} L ${ix + 26.5} ${iy + 18} L ${ix + 23} ${iy + 21}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'user',
    label: 'User / Client',
    category: 'クライアント',
    accent: '#334155',
    bg: '#F8FAFC',
    border: '#CBD5E1',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <circle cx="12" cy="8" r="3.8" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M5 19.5c0-3.6 3.1-6 7-6s7 2.4 7 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<circle id="${id1}" cx="${ix + 18}" cy="${iy + 11.5}" r="5.5" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<path id="${id2}" d="M ${ix + 7} ${iy + 30} C ${ix + 7} ${iy + 24} ${ix + 11.8} ${iy + 20.5} ${ix + 18} ${iy + 20.5} C ${ix + 24.2} ${iy + 20.5} ${ix + 29} ${iy + 24} ${ix + 29} ${iy + 30} Z" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'browser',
    label: 'Web Browser',
    category: 'クライアント',
    accent: '#2563EB',
    bg: '#EFF6FF',
    border: '#93C5FD',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <rect x="3" y="4.5" width="18" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" stroke-width="1.6" />
        <circle cx="6" cy="6.8" r="0.8" fill="currentColor" />
        <circle cx="8.5" cy="6.8" r="0.8" fill="currentColor" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<rect id="${id1}" x="${ix + 4}" y="${iy + 6.5}" width="28" height="23" rx="3" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<line id="${id2}" x1="${ix + 4}" y1="${iy + 13}" x2="${ix + 32}" y2="${iy + 13}" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'mobile',
    label: 'Mobile App',
    category: 'クライアント',
    accent: '#0D9488',
    bg: '#F0FDFA',
    border: '#5EEAD4',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <rect x="7" y="3" width="10" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="12" cy="18" r="0.9" fill="currentColor" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<rect id="${id1}" x="${ix + 10}" y="${iy + 4}" width="16" height="28" rx="3" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
        `<circle id="${id2}" cx="${ix + 18}" cy="${iy + 27.5}" r="1.4" fill="${accent}" fill-opacity="1"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'microservice',
    label: 'Service / Worker',
    category: 'アプリ',
    accent: '#CA8A04',
    bg: '#FEFCE8',
    border: '#FDE047',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path
          d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<path id="${id1}" d="M ${ix + 18} ${iy + 5} V ${iy + 8.5} M ${ix + 18} ${iy + 27.5} V ${iy + 31} M ${ix + 5} ${iy + 18} H ${ix + 8.5} M ${ix + 27.5} ${iy + 18} H ${ix + 31} M ${ix + 8.8} ${iy + 8.8} L ${ix + 11.3} ${iy + 11.3} M ${ix + 24.7} ${iy + 24.7} L ${ix + 27.2} ${iy + 27.2} M ${ix + 27.2} ${iy + 8.8} L ${ix + 24.7} ${iy + 11.3} M ${ix + 11.3} ${iy + 24.7} L ${ix + 8.8} ${iy + 27.2}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="2.2" stroke-linecap="round"/>`,
        `<circle id="${id2}" cx="${ix + 18}" cy="${iy + 18}" r="5.5" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'container',
    label: 'Container / Pod',
    category: 'アプリ',
    accent: '#0284C7',
    bg: '#F0F9FF',
    border: '#7DD3FC',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M4 7.5L12 12l8-4.5M12 12v9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const id2 = `${groupPrefix}icon2`
      const svg = [
        `<polygon id="${id1}" points="${ix + 18},${iy + 4.5} ${ix + 30},${iy + 11} ${ix + 30},${iy + 25} ${ix + 18},${iy + 31.5} ${ix + 6},${iy + 25} ${ix + 6},${iy + 11}" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        `<path id="${id2}" d="M ${ix + 6} ${iy + 11} L ${ix + 18} ${iy + 18} L ${ix + 30} ${iy + 11} M ${ix + 18} ${iy + 18} V ${iy + 31.5}" fill="none" stroke="${accent}" stroke-opacity="1" stroke-width="1.8" stroke-linejoin="round"/>`,
      ].join('\n')
      return { svg, ids: [id1, id2] }
    },
  },
  {
    kind: 'ai-llm',
    label: 'AI / LLM',
    category: 'アプリ',
    accent: '#9333EA',
    bg: '#FAF5FF',
    border: '#D8B4FE',
    renderPreviewSvg: () => (
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path
          d="M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1L12 3Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </svg>
    ),
    buildIconPaths: ({ groupPrefix, ix, iy, accent }) => {
      const id1 = `${groupPrefix}icon1`
      const svg = `<polygon id="${id1}" points="${ix + 18},${iy + 4} ${ix + 21.2},${iy + 14.8} ${ix + 32},${iy + 18} ${ix + 21.2},${iy + 21.2} ${ix + 18},${iy + 32} ${ix + 14.8},${iy + 21.2} ${ix + 4},${iy + 18} ${ix + 14.8},${iy + 14.8}" fill="#FFFFFF" fill-opacity="1" stroke="${accent}" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`
      return { svg, ids: [id1] }
    },
  },
]

// 選択された構成図アイコンを「角丸カード背景 + ベクターアイコン + ラベル」のグループとして生成
export function buildDiagramIconNodeSvg(params: {
  spec: DiagramIconSpec
  groupPrefix: string
  cx: number
  cy: number
  pickFont: (text: string, family: string, weight: 400 | 700) => string
}): { svg: string; ids: string[] } {
  const { spec, groupPrefix, cx, cy, pickFont } = params
  const w = 128
  const h = 84
  const x = cx - w / 2
  const y = cy - h / 2

  const cardId = `${groupPrefix}card`
  const labelId = `${groupPrefix}label`
  const font = pickFont(spec.label, 'Noto Sans JP', 700)

  // カード上部中央に 36x36 のアイコン領域を配置
  const ix = cx - 18
  const iy = y + 10
  const iconBuilt = spec.buildIconPaths({
    groupPrefix,
    ix,
    iy,
    accent: spec.accent,
  })

  const svg = [
    `<rect id="${cardId}" x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${spec.bg}" fill-opacity="1" stroke="${spec.border}" stroke-opacity="1" stroke-width="1.8"/>`,
    iconBuilt.svg,
    `<text id="${labelId}" x="${cx}" y="${y + h - 13}" font-family="${font}" font-size="12" font-weight="700" font-style="normal" text-anchor="middle" fill="#1E293B" fill-opacity="1">${spec.label}</text>`,
  ].join('\n')

  return {
    svg,
    ids: [cardId, ...iconBuilt.ids, labelId],
  }
}
