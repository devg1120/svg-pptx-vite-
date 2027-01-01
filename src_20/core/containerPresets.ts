export type ContainerPresetKind = 'header-box' | 'dashed-zone' | 'badge-box' | 'sql-table'

export interface ContainerPresetSpec {
  kind: ContainerPresetKind
  label: string
  description: string
  placeAtBack: boolean
  buildSvg: (params: {
    groupPrefix: string
    cx: number
    cy: number
    pickFont: (text: string, family: string, weight: 400 | 700) => string
  }) => { svg: string; ids: string[] }
}

// コンテナグループの枠だけをリサイズし、ヘッダ高さ・バッジ寸法・テキスト文字サイズを維持するオペレーションを生成
export function buildContainerResizeOps(params: {
  groupNodes: any[]
  boxes: Map<string, { x: number; y: number; width: number; height: number }>
  originX: number
  originY: number
  scaleX: number
  scaleY: number
}): any[] | null {
  const { groupNodes, boxes, originX, originY, scaleX, scaleY } = params
  if (groupNodes.length < 2) return null

  const suffixes = groupNodes.map(n =>
    String(n.id).replace(/^(grp-[a-z0-9-]+--)+/, ''),
  )
  const isContainer =
    suffixes.includes('body') ||
    suffixes.includes('zone') ||
    suffixes.includes('box') ||
    suffixes.includes('bg')
  if (!isContainer) return null

  // 外枠ノード（body / zone / box / bg）を特定
  const frameNode = groupNodes.find(n =>
    ['body', 'zone', 'box', 'bg'].includes(
      String(n.id).replace(/^(grp-[a-z0-9-]+--)+/, ''),
    ),
  )
  if (!frameNode) return null
  const frameBox = boxes.get(frameNode.id)
  if (!frameBox || frameBox.width <= 0 || frameBox.height <= 0) return null

  const newX = originX + (frameBox.x - originX) * scaleX
  const newY = originY + (frameBox.y - originY) * scaleY
  const newW = Math.max(40, frameBox.width * scaleX)
  const newH = Math.max(36, frameBox.height * scaleY)

  const dx = newX - frameBox.x
  const dy = newY - frameBox.y
  const ops: any[] = []

  for (const node of groupNodes) {
    const suffix = String(node.id).replace(/^(grp-[a-z0-9-]+--)+/, '')

    // 1. 外枠：全体比率で伸縮
    if (['body', 'zone', 'box', 'bg'].includes(suffix)) {
      ops.push({
        type: 'scaleXY',
        ids: [node.id],
        originX,
        originY,
        scaleX: newW / frameBox.width,
        scaleY: newH / frameBox.height,
      })
      continue
    }

    // 2. ヘッダ帯（header）：横幅だけ外枠に合わせ、高さ（34px）と上部位置は固定維持
    if (suffix === 'header') {
      const hBox = boxes.get(node.id)
      const headerH = hBox && hBox.height > 0 ? hBox.height : 34
      const r = suffixes.includes('bg') ? 8 : 10
      const rx = Math.min(r, newW / 2)
      const commands = [
        ['M', Number((newX + rx).toFixed(2)), Number(newY.toFixed(2))],
        ['L', Number((newX + newW - rx).toFixed(2)), Number(newY.toFixed(2))],
        [
          'C',
          Number((newX + newW - rx * 0.45).toFixed(2)),
          Number(newY.toFixed(2)),
          Number((newX + newW).toFixed(2)),
          Number((newY + rx * 0.45).toFixed(2)),
          Number((newX + newW).toFixed(2)),
          Number((newY + rx).toFixed(2)),
        ],
        [
          'L',
          Number((newX + newW).toFixed(2)),
          Number((newY + headerH).toFixed(2)),
        ],
        ['L', Number(newX.toFixed(2)), Number((newY + headerH).toFixed(2))],
        ['L', Number(newX.toFixed(2)), Number((newY + rx).toFixed(2))],
        [
          'C',
          Number(newX.toFixed(2)),
          Number((newY + rx * 0.45).toFixed(2)),
          Number((newX + rx * 0.45).toFixed(2)),
          Number(newY.toFixed(2)),
          Number((newX + rx).toFixed(2)),
          Number(newY.toFixed(2)),
        ],
        ['Z'],
      ]
      ops.push({
        type: 'setCommands',
        id: node.id,
        commands,
      })
      continue
    }

    // 3. SQLテーブルの区切り線（line1 / line2）：横幅だけ外枠に追従
    if (suffix.startsWith('line') && node.kind === 'path') {
      const lineY = Number((node.commands[0][2] + dy).toFixed(2))
      ops.push({
        type: 'setCommands',
        id: node.id,
        commands: [
          ['M', Number(newX.toFixed(2)), lineY],
          ['L', Number((newX + newW).toFixed(2)), lineY],
        ],
      })
      continue
    }

    // 4. バッジ（badge）：サイズを変えず、外枠の左上に合わせて平行移動のみ
    if (suffix === 'badge') {
      ops.push({
        type: 'translate',
        ids: [node.id],
        dx,
        dy,
      })
      continue
    }

    // 5. テキスト要素（title / row1...）：フォントサイズを維持し、位置だけ追従
    if (node.kind === 'text') {
      const textDx =
        node.anchor === 'middle' ? newX + newW / 2 - node.x : dx
      ops.push({
        type: 'translate',
        ids: [node.id],
        dx: textDx,
        dy,
      })
      continue
    }

    ops.push({
      type: 'translate',
      ids: [node.id],
      dx,
      dy,
    })
  }

  return ops
}

export const CONTAINER_PRESETS: ContainerPresetSpec[] = [
  {
    kind: 'header-box',
    label: 'ヘッダ帯付きコンテナ',
    description: 'VPCやシステム境界など、タイトルバー付きの親枠グループ',
    placeAtBack: true,
    buildSvg: ({ groupPrefix, cx, cy, pickFont }) => {
      const w = 360
      const h = 230
      const x = cx - w / 2
      const y = cy - h / 2
      const headerH = 34
      const title = 'System Boundary / VPC'
      const font = pickFont(title, 'Noto Sans JP', 700)

      const idBody = `${groupPrefix}body`
      const idHeader = `${groupPrefix}header`
      const idTitle = `${groupPrefix}title`

      const svg = [
        `<rect id="${idBody}" x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#F8FAFC" fill-opacity="1" stroke="#3B82F6" stroke-opacity="1" stroke-width="1.8"/>`,
        `<path id="${idHeader}" d="M ${x + 10} ${y} H ${x + w - 10} A 10 10 0 0 1 ${x + w} ${y + 10} V ${y + headerH} H ${x} V ${y + 10} A 10 10 0 0 1 ${x + 10} ${y} Z" fill="#DBEAFE" fill-opacity="1" stroke="#3B82F6" stroke-opacity="1" stroke-width="1.8"/>`,
        `<text id="${idTitle}" x="${x + 14}" y="${y + 22}" font-family="${font}" font-size="13" font-weight="700" font-style="normal" text-anchor="start" fill="#1E3A8A" fill-opacity="1">${title}</text>`,
      ].join('\n')

      return { svg, ids: [idBody, idHeader, idTitle] }
    },
  },
  {
    kind: 'dashed-zone',
    label: '破線ゾーンコンテナ',
    description: 'サブネットやネットワーク領域を表す破線グループ枠',
    placeAtBack: true,
    buildSvg: ({ groupPrefix, cx, cy, pickFont }) => {
      const w = 340
      const h = 210
      const x = cx - w / 2
      const y = cy - h / 2
      const title = 'Subnet / Zone'
      const font = pickFont(title, 'Noto Sans JP', 700)

      const idBox = `${groupPrefix}zone`
      const idTitle = `${groupPrefix}title`

      const svg = [
        `<rect id="${idBox}" x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#F1F5F9" fill-opacity="0.65" stroke="#64748B" stroke-opacity="1" stroke-width="1.8" stroke-dasharray="6 4"/>`,
        `<text id="${idTitle}" x="${x + 16}" y="${y + 26}" font-family="${font}" font-size="13" font-weight="700" font-style="normal" text-anchor="start" fill="#334155" fill-opacity="1">${title}</text>`,
      ].join('\n')

      return { svg, ids: [idBox, idTitle] }
    },
  },
  {
    kind: 'badge-box',
    label: 'バッジ付きコンテナ',
    description: '左上にタイトルバッジを配置したD2風グループ枠',
    placeAtBack: true,
    buildSvg: ({ groupPrefix, cx, cy, pickFont }) => {
      const w = 350
      const h = 220
      const x = cx - w / 2
      const y = cy - h / 2
      const title = 'Service Cluster'
      const font = pickFont(title, 'Noto Sans JP', 700)

      const idBox = `${groupPrefix}box`
      const idBadge = `${groupPrefix}badge`
      const idTitle = `${groupPrefix}title`

      const svg = [
        `<rect id="${idBox}" x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#F0FDFA" fill-opacity="0.7" stroke="#0D9488" stroke-opacity="1" stroke-width="1.8"/>`,
        `<rect id="${idBadge}" x="${x + 14}" y="${y - 12}" width="132" height="24" rx="12" fill="#0D9488" fill-opacity="1"/>`,
        `<text id="${idTitle}" x="${x + 80}" y="${y + 4}" font-family="${font}" font-size="11" font-weight="700" font-style="normal" text-anchor="middle" fill="#FFFFFF" fill-opacity="1">${title}</text>`,
      ].join('\n')

      return { svg, ids: [idBox, idBadge, idTitle] }
    },
  },
  {
    kind: 'sql-table',
    label: 'テーブル / クラスカード',
    description: 'ER図やクラス図に使えるヘッダ・区切り線付きカード',
    placeAtBack: false,
    buildSvg: ({ groupPrefix, cx, cy, pickFont }) => {
      const w = 220
      const rowH = 28
      const headerH = 34
      const h = headerH + rowH * 3
      const x = cx - w / 2
      const y = cy - h / 2

      const title = 'users_table'
      const row1 = 'id : uuid (PK)'
      const row2 = 'email : varchar'
      const row3 = 'created_at : timestamp'

      const fontBold = pickFont(title, 'Noto Sans JP', 700)
      const fontReg = pickFont(row1 + row2 + row3, 'Noto Sans JP', 400)

      const idBg = `${groupPrefix}bg`
      const idHeader = `${groupPrefix}header`
      const idTitle = `${groupPrefix}title`
      const idLine1 = `${groupPrefix}line1`
      const idLine2 = `${groupPrefix}line2`
      const idText1 = `${groupPrefix}row1`
      const idText2 = `${groupPrefix}row2`
      const idText3 = `${groupPrefix}row3`

      const y1 = y + headerH
      const y2 = y1 + rowH
      const y3 = y2 + rowH

      const svg = [
        `<rect id="${idBg}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#FFFFFF" fill-opacity="1" stroke="#4F46E5" stroke-opacity="1" stroke-width="1.8"/>`,
        `<path id="${idHeader}" d="M ${x + 8} ${y} H ${x + w - 8} A 8 8 0 0 1 ${x + w} ${y + 8} V ${y1} H ${x} V ${y + 8} A 8 8 0 0 1 ${x + 8} ${y} Z" fill="#4F46E5" fill-opacity="1"/>`,
        `<text id="${idTitle}" x="${x + w / 2}" y="${y + 22}" font-family="${fontBold}" font-size="13" font-weight="700" font-style="normal" text-anchor="middle" fill="#FFFFFF" fill-opacity="1">${title}</text>`,
        `<line id="${idLine1}" x1="${x}" y1="${y2}" x2="${x + w}" y2="${y2}" stroke="#E2E8F0" stroke-opacity="1" stroke-width="1.2"/>`,
        `<line id="${idLine2}" x1="${x}" y1="${y3}" x2="${x + w}" y2="${y3}" stroke="#E2E8F0" stroke-opacity="1" stroke-width="1.2"/>`,
        `<text id="${idText1}" x="${x + 12}" y="${y1 + 19}" font-family="${fontReg}" font-size="12" font-weight="400" font-style="normal" text-anchor="start" fill="#1E293B" fill-opacity="1">${row1}</text>`,
        `<text id="${idText2}" x="${x + 12}" y="${y2 + 19}" font-family="${fontReg}" font-size="12" font-weight="400" font-style="normal" text-anchor="start" fill="#334155" fill-opacity="1">${row2}</text>`,
        `<text id="${idText3}" x="${x + 12}" y="${y3 + 19}" font-family="${fontReg}" font-size="12" font-weight="400" font-style="normal" text-anchor="start" fill="#334155" fill-opacity="1">${row3}</text>`,
      ].join('\n')

      return {
        svg,
        ids: [idBg, idHeader, idTitle, idLine1, idLine2, idText1, idText2, idText3],
      }
    },
  },
]
