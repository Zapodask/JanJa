/**
 * Última Carta: baralho e o que combina com o quê (puro).
 *
 * 108 cartas em quatro cores. De cada cor: um 0, dois de cada 1 a 9, dois "pula", dois "inverte" e dois
 * "+2" (25 cartas). Mais 4 coringas e 4 coringas "+4", que não têm cor.
 *
 * Carta = cor + "-" + face + "." + cópia: "r-7.1" (7 vermelho), "g-pula.2", "b-mais2.1". Coringas:
 * "x-coringa.1" a ".4" e "x-mais4.1" a ".4".
 */
export type Card = string
export type Color = 'r' | 'y' | 'g' | 'b'

export const COLORS: readonly Color[] = ['r', 'y', 'g', 'b']
export const NUMBERS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
export const ACTIONS = ['pula', 'inverte', 'mais2'] as const
export const WILDS = ['coringa', 'mais4'] as const
export type Face = (typeof NUMBERS)[number] | (typeof ACTIONS)[number] | (typeof WILDS)[number]

/** cartas que cada um recebe no começo */
export const HAND = 7

/** o baralho inteiro, em ordem */
export function fullDeck(): Card[] {
  const out: Card[] = []
  for (const c of COLORS) {
    for (const f of [...NUMBERS, ...ACTIONS]) {
      out.push(`${c}-${f}.1`)
      if (f !== '0') out.push(`${c}-${f}.2`)
    }
  }
  for (const f of WILDS) for (let k = 1; k <= 4; k++) out.push(`x-${f}.${k}`)
  return out
}

const DECK_SET = new Set(fullDeck())
export const isCard = (x: unknown): x is Card => typeof x === 'string' && DECK_SET.has(x)
export const isColor = (x: unknown): x is Color => typeof x === 'string' && (COLORS as readonly string[]).includes(x)

export const faceOf = (c: Card): Face => c.slice(2, c.indexOf('.')) as Face
/** cor da carta (coringa: null) */
export const colorOf = (c: Card): Color | null => (c[0] === 'x' ? null : (c[0] as Color))
export const isWild = (c: Card): boolean => c[0] === 'x'
export const isNumber = (c: Card): boolean => (NUMBERS as readonly string[]).includes(faceOf(c))

/**
 * A carta entra na mesa? Mesma cor, mesma face, ou coringa. O +4 só vale para quem não tem nenhuma
 * carta da cor da mesa (a própria mão é que decide).
 */
export function canPlay(card: Card, top: Card, color: Color, hand: readonly Card[]): boolean {
  const f = faceOf(card)
  if (f === 'coringa') return true
  if (f === 'mais4') return !hand.some((c) => colorOf(c) === color)
  return colorOf(card) === color || f === faceOf(top)
}

export const playableCards = (hand: readonly Card[], top: Card, color: Color): Card[] => hand.filter((c) => canPlay(c, top, color, hand))

export const COLOR_NAME: Record<Color, string> = { r: 'vermelho', y: 'amarelo', g: 'verde', b: 'azul' }
const ACTION_NAME: Partial<Record<Face, string>> = { pula: 'Pula', inverte: 'Inverte', mais2: '+2', coringa: 'Coringa', mais4: 'Coringa +4' }

/** "7 azul", "Pula vermelho", "Coringa +4" */
export function cardName(c: Card): string {
  const f = faceOf(c)
  const name = ACTION_NAME[f] ?? f
  const color = colorOf(c)
  return color ? `${name} ${COLOR_NAME[color]}` : name
}

const FACE_ORDER: readonly string[] = [...NUMBERS, ...ACTIONS, ...WILDS]
/** ordem da mão: por cor, depois por número; coringas no fim */
export function sortCards(cards: readonly Card[]): Card[] {
  const key = (c: Card) => (isWild(c) ? 4 : COLORS.indexOf(c[0] as Color)) * 100 + FACE_ORDER.indexOf(faceOf(c))
  return [...cards].sort((a, b) => key(a) - key(b) || (a < b ? -1 : 1))
}

/** a cor que mais aparece na mão (empate: a primeira de COLORS) */
export function bestColor(hand: readonly Card[]): Color {
  let best: Color = COLORS[0]
  let n = -1
  for (const c of COLORS) {
    const k = hand.filter((x) => colorOf(x) === c).length
    if (k > n) {
      n = k
      best = c
    }
  }
  return best
}
