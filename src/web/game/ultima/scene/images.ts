/** Imagens das cartas da Última Carta: cada desenho vira um PNG (data: URL, a CSP aceita) uma vez só. */
import type { Color } from '../../../../shared/games/ultima/cards'
import { toUrl } from '../../pife/scene/images'
import { artKey, backSprite, cardSprite } from './art'

const cache = new Map<string, string>()
const once = (key: string, make: () => string): string => {
  let u = cache.get(key)
  if (!u) {
    u = make()
    cache.set(key, u)
  }
  return u
}

export const cardUrl = (card: string, asked: Color | null = null): string => once(artKey(card, asked), () => toUrl(cardSprite(card, asked)))
export const backUrl = (): string => once('back', () => toUrl(backSprite()))
