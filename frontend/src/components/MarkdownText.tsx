import type { ReactNode } from 'react'

function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index))
    }
    const segment = match[0]
    if (segment.startsWith('**') && segment.endsWith('**')) {
      tokens.push(
        <strong key={match.index} className="font-semibold text-[#111111]">
          {segment.slice(2, -2)}
        </strong>,
      )
    } else if (segment.startsWith('`') && segment.endsWith('`')) {
      tokens.push(
        <code
          key={match.index}
          className="rounded bg-[#F4F3EF] px-1.5 py-0.5 font-mono text-[0.85em] text-[#2F3437]"
        >
          {segment.slice(1, -1)}
        </code>,
      )
    }
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex))
  }
  return tokens
}

function collectListItems(
  lines: string[],
  startIndex: number,
  itemRegex: RegExp,
): { items: string[]; nextIndex: number } {
  const items: string[] = []
  let idx = startIndex
  while (idx < lines.length) {
    const line = lines[idx].trim()
    if (itemRegex.test(line)) {
      items.push(line.replace(itemRegex, ''))
      idx += 1
      continue
    }
    if (line === '') {
      let peek = idx + 1
      while (peek < lines.length && lines[peek].trim() === '') {
        peek += 1
      }
      if (peek < lines.length && itemRegex.test(lines[peek].trim())) {
        idx = peek
        continue
      }
    }
    break
  }
  return { items, nextIndex: idx }
}

export function MarkdownText({
  content,
  compact = false,
}: {
  content: string
  compact?: boolean
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trimEnd()
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Headings (# / ## / ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const headingText = headingMatch[2]
      blocks.push(
        <p
          key={`h-${i}`}
          className={
            level === 1
              ? 'pt-1 text-base font-semibold tracking-tight text-[#111111]'
              : 'pt-1 text-sm font-semibold text-[#111111]'
          }
        >
          {renderInline(headingText)}
        </p>,
      )
      i += 1
      continue
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const { items, nextIndex } = collectListItems(lines, i, /^[-*]\s+/)
      i = nextIndex
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="list-disc space-y-2 pl-5 text-[#2F3437] marker:text-[#787774]"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Ordered list (1. 2. ...)
    const orderedStart = trimmed.match(/^(\d+)\.\s+/)
    if (orderedStart) {
      const startNumber = Number(orderedStart[1])
      const { items, nextIndex } = collectListItems(lines, i, /^\d+\.\s+/)
      i = nextIndex
      blocks.push(
        <ol
          key={`ol-${i}`}
          start={startNumber}
          className="list-decimal space-y-2.5 pl-5 text-[#2F3437] marker:font-medium marker:text-[#787774]"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      )
      continue
    }

    // Paragraph (collect consecutive non-empty non-list/heading lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }
    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed text-[#2F3437]">
        {renderInline(paraLines.join(' '))}
      </p>,
    )
  }

  return <div className={compact ? 'space-y-2 text-xs' : 'space-y-3 text-sm'}>{blocks}</div>
}
