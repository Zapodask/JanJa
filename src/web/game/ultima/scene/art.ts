/**
 * Cartas da Última Carta em pixel art (32x48, a mesma casca das cartas do poker). Desenho nosso: a carta
 * inteira na cor, uma telinha de TV de papel no meio com o número e a forma da cor nos cantos (losango,
 * triângulo, bola e quadrado), para quem não distingue as cores.
 * Sem DOM: o teste importa daqui. Quem vira imagem é `images.ts`.
 */
import { COLORS, colorOf, faceOf, type Color, type Face } from '../../../../shared/games/ultima/cards'
import { CARD_H, CARD_W, cardShell } from '../../art/cards'
import { DIGIT_1, RANK_GLYPHS } from '../../art/glyphs'
import type { Grid } from '../../art/grid'
import type { Sprite } from '../../art/palette'

export { CARD_H, CARD_W }

/** cor cheia da carta (tecla da paleta) */
const FILL: Record<Color, string> = { r: 'O', y: 'y', g: 'G', b: 'C' }
/** as mesmas cores para o CSS e o SVG da mesa */
export const COLOR_HEX: Record<Color, string> = { r: '#D9594B', y: '#FFC94A', g: '#3FA070', b: '#4A86BE' }

/** forma de cada cor, 5x5 */
const MARK: Record<Color, Sprite> = {
  r: ['..#..', '.###.', '#####', '.###.', '..#..'],
  y: ['..#..', '..#..', '.###.', '.###.', '#####'],
  g: ['.###.', '#####', '#####', '#####', '.###.'],
  b: ['#####', '#####', '#####', '#####', '#####']
}

const ZERO: Sprite = ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']
/** "+" 5x14, da altura do número grande */
const PLUS: Sprite = [...Array<string>(5).fill('.....'), '..#..', '..#..', '#####', '..#..', '..#..', ...Array<string>(4).fill('.....')]

/** pula: o "avançar" do controle remoto (um círculo cortado parecia um zero) */
const PULA: Sprite = ['#.....#.....##', '##....##....##', '###...###...##', '####..####..##', '#####.#####.##', '##############', '##############', '##############', '#####.#####.##', '####..####..##', '###...###...##', '##....##....##', '#.....#.....##']
/** inverte: duas setas em volta */
const INVERTE: Sprite = ['...#.........', '..##.........', '.##########..', '###########..', '.##########..', '..##.....##..', '...#.....##..', '..##.....#...', '..##.....##..', '..##########.', '..###########', '..##########.', '.........##..']

const join = (a: Sprite, b: Sprite): Sprite => a.map((l, i) => `${l}.${b[i]}`)
const digit = (f: string): Sprite => (f === '0' ? ZERO : f === '1' ? DIGIT_1 : RANK_GLYPHS[f])
const scale2 = (s: Sprite): Sprite =>
  s.flatMap((l) => {
    const w = [...l].map((c) => c + c).join('')
    return [w, w]
  })

/** o miolo da carta: número grande ou desenho */
function symbol(f: Face): Sprite {
  if (f === 'pula') return PULA
  if (f === 'inverte') return INVERTE
  if (f === 'mais2') return join(PLUS, scale2(digit('2')))
  if (f === 'mais4') return join(PLUS, scale2(digit('4')))
  if (f === 'coringa') return []
  return scale2(digit(f))
}

/** telinha de papel no meio, com cantos arredondados e contorno */
function screen(g: Grid, x: number, y: number, w: number, h: number): void {
  g.rect(x + 1, y, w - 2, h, 'k').rect(x, y + 1, w, h - 2, 'k')
  g.rect(x + 1, y + 1, w - 2, h - 2, 'p')
  g.rect(x + 1, y + h - 2, w - 2, 1, 'P')
}

/** quatro quadradinhos, um de cada cor */
function quad(g: Grid, x: number, y: number, w: number, h: number): void {
  const [hw, hh] = [w >> 1, h >> 1]
  g.rect(x, y, hw, hh, FILL.r).rect(x + hw, y, w - hw, hh, FILL.y)
  g.rect(x, y + hh, hw, h - hh, FILL.g).rect(x + hw, y + hh, w - hw, h - hh, FILL.b)
}

/** a carta; `asked` pinta o fundo do coringa com a cor pedida */
export function cardSprite(card: string, asked: Color | null = null): Sprite {
  const f = faceOf(card)
  const color = colorOf(card)
  const g = cardShell()
  const bg = color ? FILL[color] : asked ? FILL[asked] : 'r'
  // campo da cor dentro da borda de papel
  g.rect(3, 3, CARD_W - 6, CARD_H - 6, bg)
  for (const [x, y] of [[3, 3], [CARD_W - 4, 3], [3, CARD_H - 4], [CARD_W - 4, CARD_H - 4]]) g.set(x, y, 'p')

  // cantos: a forma da cor, em papel; no coringa, as quatro cores
  const [mx, my] = [CARD_W - 5 - 5, CARD_H - 5 - 5]
  if (color) {
    const ink = color === 'y' ? 'n' : 'p'
    g.stamp(5, 5, MARK[color], ink)
    g.stamp(mx, my, MARK[color], ink)
  } else {
    quad(g, 5, 5, 6, 6)
    quad(g, mx - 1, my - 1, 6, 6)
  }

  const [sx, sy, sw, sh] = [6, 13, CARD_W - 12, 22]
  screen(g, sx, sy, sw, sh)
  if (f === 'coringa') {
    quad(g, sx + 2, sy + 2, sw - 4, sh - 5)
    return g.toSprite()
  }
  const s = symbol(f)
  const w = s[0].length
  const x = sx + Math.floor((sw - w) / 2)
  const y = sy + Math.floor((sh - s.length) / 2)
  // +4: as quatro cores numa faixa em cima e outra embaixo do número
  if (f === 'mais4')
    COLORS.forEach((c, i) => {
      const cx = sx + 1 + Math.round((i * (sw - 2)) / 4)
      const cw = sx + 1 + Math.round(((i + 1) * (sw - 2)) / 4) - cx
      g.rect(cx, sy + 1, cw, 2, FILL[c]).rect(cx, sy + sh - 3, cw, 2, FILL[c])
    })
  g.stamp(x, y, s, 'k')
  return g.toSprite()
}

/** Verso nosso: madeira escura com a telinha virada e o "1" da última carta. */
export function backSprite(): Sprite {
  const g = cardShell()
  g.rect(3, 3, CARD_W - 6, CARD_H - 6, 'r')
  for (let y = 4; y < CARD_H - 4; y++) for (let x = 4; x < CARD_W - 4; x++) if ((x + y) % 4 === 0) g.set(x, y, 'W')
  screen(g, 8, 14, CARD_W - 16, 20)
  g.rect(9, 15, CARD_W - 18, 17, 'y')
  const one = scale2(DIGIT_1)
  g.stamp(11, 17, one, 'n')
  quad(g, 5, 5, 6, 6)
  quad(g, CARD_W - 11, CARD_H - 11, 6, 6)
  return g.toSprite()
}

/** chave do desenho: as cópias da mesma carta usam a mesma imagem */
export const artKey = (card: string, asked: Color | null = null): string => `${card.slice(0, card.indexOf('.'))}${asked ?? ''}`
