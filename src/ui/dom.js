/** tiny element helper; children are appended as text or nodes, never as HTML */
export function el(tag, attrs = {}, ...kids) { const n = document.createElement(tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n }

const FULL = { ',': '\uff0c', ':': '\uff1a', ';': '\uff1b', '?': '\uff1f', '!': '\uff01' }
/** half-width punctuation after a Han character becomes full-width */
export const zh = s => s.replace(/([\u3000-\u9fff])([,:;?!])/g, (_, a, b) => a + FULL[b])

export function creditList(credits) {
  const dl = el('dl', { class: 'credits' })
  for (const [role, who] of credits) { const dd = el('dd'); who.split('\n').forEach((w, i) => { if (i) dd.append(el('br')); dd.append(zh(w)) }); dl.append(el('div', {}, el('dt', {}, role), dd)) }
  return dl
}

/** ?from=X -> 「X 敬上」, or null */
export function signature() { const x = (new URLSearchParams(location.search).get('from') || '').replace(/\s+/g, ' ').trim(); return x ? [...x].slice(0, 24).join('') + ' 敬上' : null }
