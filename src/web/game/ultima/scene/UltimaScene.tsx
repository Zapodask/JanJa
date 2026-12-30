import '@fontsource-variable/pixelify-sans'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { cardName, COLOR_NAME, COLORS, faceOf, isWild, sortCards, type Card, type Color } from '../../../../shared/games/ultima/cards'
import { rulesText, type UltimaEvent } from '../../../../shared/games/ultima/types'
import type { UltimaSceneProps } from '../../contract'
import { COLOR_HEX } from './art'
import { backUrl, cardUrl } from './images'
import { handRows, plateSpot, sides } from './layout'

const BUBBLE_MS = 2400

function CardImg({ card, w, asked, className, label }: { card: Card | null; w: number; asked?: Color | null; className?: string; label?: string }) {
  return (
    <img
      className={`pf-card ${className ?? ''}`}
      src={card ? cardUrl(card, asked) : backUrl()}
      width={w}
      height={Math.round(w * 1.5)}
      alt={label ?? (card ? cardName(card) : 'Carta virada')}
      draggable={false}
    />
  )
}

/** Balões com o que aconteceu com cada um no último lote de eventos. `names` já vem com "você". */
function useBubbles(lastEvents: UltimaSceneProps['lastEvents'], names: readonly string[]): Record<number, string> {
  const [bubbles, setBubbles] = useState<Record<number, { text: string; at: number }>>({})
  const seen = useRef(lastEvents?.seq ?? -1)
  useEffect(() => {
    if (!lastEvents || lastEvents.seq === seen.current) return
    seen.current = lastEvents.seq
    const add: Record<number, string> = {}
    for (const ev of lastEvents.events as UltimaEvent[]) {
      if (ev.type === 'draw' && ev.why !== 'esqueceu' && ev.count) add[ev.p] = `Comprou ${ev.count}`
      else if (ev.type === 'pass') add[ev.p] = 'Passou'
      else if (ev.type === 'skip') add[ev.p] = add[ev.p] ? `${add[ev.p]} e perdeu a vez` : 'Perdeu a vez'
      else if (ev.type === 'swap') add[ev.p] = `Trocou com ${names[ev.target] ?? 'alguém'}`
      else if (ev.type === 'ultima') add[ev.p] = 'Última!'
      else if (ev.type === 'caught') add[ev.p] = 'Esqueceu de avisar!'
      else if (ev.type === 'end') add[ev.winner] = 'Ganhei!'
    }
    const at = Date.now()
    if (Object.keys(add).length) setBubbles((b) => ({ ...b, ...Object.fromEntries(Object.entries(add).map(([k, text]) => [k, { text, at }])) }))
  }, [lastEvents, names])
  useEffect(() => {
    if (!Object.keys(bubbles).length) return
    const t = window.setTimeout(() => {
      const now = Date.now()
      setBubbles((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => now - v.at < BUBBLE_MS)))
    }, 400)
    return () => window.clearTimeout(t)
  }, [bubbles])
  return Object.fromEntries(Object.entries(bubbles).map(([k, v]) => [k, v.text]))
}

/** Duas setas em volta das pilhas: o sentido do jogo, na cor que vale. */
function DirRing({ dir, color }: { dir: 1 | -1; color: Color }) {
  return (
    <svg className="ul-ring" viewBox="0 0 200 120" style={{ color: COLOR_HEX[color], transform: dir === 1 ? undefined : 'scaleX(-1)' }} aria-hidden="true">
      <path d="M14 78 V22 Q14 8 28 8 H168" />
      <path d="M186 42 V98 Q186 112 172 112 H32" />
      <path className="tip" d="M166 0 L182 8 L166 16 Z" />
      <path className="tip" d="M34 104 L18 112 L34 120 Z" />
    </svg>
  )
}

/** Mesa da Última Carta: placas em volta, monte e descarte no meio, a sua mão embaixo. Tocar numa carta joga. */
export function UltimaScene({ view, lastEvents, reducedMotion, onAct }: UltimaSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 800, h: 600 })
  /** coringa ou 7 esperando a escolha (cor ou com quem trocar) */
  const [pick, setPick] = useState<{ card: Card; need: 'cor' | 'troca' } | null>(null)

  useLayoutEffect(() => {
    const el = hostRef.current
    if (!el) return
    const fit = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [])
  // a mesa andou: a escolha pela metade não vale mais
  useEffect(() => setPick(null), [view.ref])

  const n = view.players.length
  const me = view.you?.index ?? null
  const myTurn = me !== null && view.turn === me
  const over = view.phase === 'fim'
  const names = useMemo(() => view.players.map((p) => (p.index === me ? 'você' : p.name)), [view.players.map((p) => p.name).join(), me])
  const bubbles = useBubbles(lastEvents, names)
  const others = Array.from({ length: me === null ? n : n - 1 }, (_, k) => view.players[me === null ? k : (me + 1 + k) % n])
  const hand = useMemo(() => sortCards(view.hand), [view.hand.join()])
  const playable = new Set(view.playable)
  const canDraw = myTurn && view.phase === 'jogar'
  const canCatch = me !== null && view.exposed !== null && view.exposed !== me

  const { side, top } = sides(others.length)
  const compact = box.w * 0.8 < (top + 1) * 118 || (side === 2 && box.h < 460)
  const cw = Math.round(Math.max(42, Math.min(84, Math.min(box.w / 10, box.h * 0.13))))
  const rows = handRows(hand, box.w - 32, cw, cw * 0.42)
  const longest = rows[0]?.length ?? 0
  const overlap = Math.min(cw * 0.08, (box.w - 32 - longest * cw) / Math.max(1, longest - 1))

  const play = (card: Card) => {
    if (!playable.has(card)) return
    if (isWild(card)) return setPick({ card, need: 'cor' })
    if (faceOf(card) === '7' && view.options.sevenSwap && view.hand.length > 1 && n > 2) return setPick({ card, need: 'troca' })
    onAct({ type: 'play', card })
  }

  // teclado: B compra, P passa, U avisa, D denuncia, Esc desiste da escolha (M, C e F são da sala)
  const keys = useRef<Record<string, (() => void) | false>>({})
  keys.current = {
    b: canDraw && (() => onAct({ type: 'draw' })),
    p: view.canPass && (() => onAct({ type: 'pass' })),
    u: view.canSay && (() => onAct({ type: 'ultima' })),
    d: canCatch && (() => onAct({ type: 'denunciar' })),
    escape: !!pick && (() => setPick(null))
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const run = keys.current[e.key.toLowerCase()]
      if (!run) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const asked = isWild(view.top) ? view.color : null
  const lastLog = view.log[view.log.length - 1]

  return (
    <div className="pf-scene ul-scene" ref={hostRef} style={{ '--cw': `${cw}px` } as CSSProperties}>
      <div className="tr-felt pf-felt" aria-hidden="true" />

      {others.map((pl, k) => {
        const at = plateSpot(k, others.length)
        const end = view.hands?.[pl.index]
        const exposed = view.exposed === pl.index
        return (
          <div
            key={pl.playerId}
            className={`tr-plate ul-plate ${compact ? 'compact' : ''} ${view.turn === pl.index ? 'acting' : ''} ${view.winner === pl.index ? 'won' : ''} ${pl.away ? 'away' : ''}`}
            style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
          >
            <span className="tr-name">{pl.name}</span>
            <span className="tr-tags">
              <i className={pl.cards === 1 ? 'tr-flor' : ''}>{pl.cards === 1 ? '1 carta' : `${pl.cards} cartas`}</i>
              {pl.said && <i className="tr-flor">avisou</i>}
              {pl.away && <i>fora</i>}
            </span>
            {!compact &&
              (end ? (
                <span className="pf-mini-hand" aria-label={end.length ? `Mão de ${pl.name}: ${end.map(cardName).join(', ')}` : undefined}>
                  {sortCards(end).slice(0, 12).map((c) => (
                    <CardImg key={c} card={c} w={18} label="" />
                  ))}
                  {end.length > 12 && <small>+{end.length - 12}</small>}
                </span>
              ) : (
                <span className="ul-backs" aria-hidden="true">
                  {Array.from({ length: Math.min(pl.cards, 10) }, (_, j) => (
                    <CardImg key={j} card={null} w={18} />
                  ))}
                </span>
              ))}
            {exposed && me !== null && (
              <button className="act ul-catch" onClick={() => onAct({ type: 'denunciar' })} data-tip="Ficou com uma carta e não avisou (D)">
                Denunciar
              </button>
            )}
            {bubbles[pl.index] && (
              <span className={`tr-bubble ul-bubble pixel-font ${at.y < 0.2 ? 'below' : ''} ${at.x < 0.2 ? 'left' : at.x > 0.8 ? 'right' : ''}`} role="status">
                {bubbles[pl.index]}
              </span>
            )}
          </div>
        )
      })}

      <div className="pf-center ul-center">
        <div className="ul-table">
          <DirRing dir={view.dir} color={view.color} />
          <div className="pf-piles">
            <button
              className={`pf-pile ${canDraw ? 'can' : ''}`}
              disabled={!canDraw}
              onClick={() => onAct({ type: 'draw' })}
              aria-label={`Monte, ${view.stock} cartas${canDraw ? '. Comprar (B)' : ''}`}
              data-tip={canDraw ? (view.options.drawMode === 'uma' ? 'Comprar uma carta (B)' : 'Comprar até achar (B)') : undefined}
            >
              <CardImg card={null} w={cw} />
              <small>{view.stock}</small>
            </button>
            <div className="pf-pile ul-top" role="img" aria-label={`Na mesa: ${cardName(view.top)}. Vale ${COLOR_NAME[view.color]}`}>
              <CardImg key={`${view.top}-${view.discards}`} card={view.top} asked={asked} w={cw} className={reducedMotion ? '' : 'pf-in'} label="" />
              <small className="ul-color">
                <i style={{ background: COLOR_HEX[view.color] }} />
                {COLOR_NAME[view.color]}
              </small>
            </div>
          </div>
        </div>
        {over && view.winner !== null && (
          <strong className="ul-win pixel-font">{view.winner === me ? 'Você ganhou!' : `${view.players[view.winner].name} ganhou!`}</strong>
        )}
        {!over && lastLog && box.h > 430 && <small className="pf-log">{lastLog}</small>}
        {!compact && <small className="pf-log ul-rules">{rulesText(view.options)}</small>}
      </div>

      {pick && (
        <div className="ul-pick" role="dialog" aria-label={pick.need === 'cor' ? 'Escolha a cor' : 'Escolha com quem trocar de mão'}>
          <strong className="pixel-font">{pick.need === 'cor' ? 'Qual cor?' : 'Trocar de mão com quem?'}</strong>
          <div className={pick.need === 'cor' ? 'ul-colors' : 'ul-targets'}>
            {pick.need === 'cor'
              ? COLORS.map((c, i) => (
                  <button key={c} autoFocus={i === 0} style={{ '--bg': COLOR_HEX[c], '--bg-h': COLOR_HEX[c] } as CSSProperties} onClick={() => onAct({ type: 'play', card: pick.card, color: c })}>
                    {COLOR_NAME[c]}
                  </button>
                ))
              : others.map((pl, i) => (
                  <button key={pl.playerId} className="act" autoFocus={i === 0} onClick={() => onAct({ type: 'play', card: pick.card, target: pl.index })}>
                    {pl.name} <small>{pl.cards === 1 ? '1 carta' : `${pl.cards} cartas`}</small>
                  </button>
                ))}
          </div>
          <button className="act" onClick={() => setPick(null)}>
            Voltar
          </button>
        </div>
      )}

      {me !== null && (
        <div className="pf-bottom ul-bottom">
          {bubbles[me] && (
            <span className="ul-mine pixel-font" role="status">
              {bubbles[me]}
            </span>
          )}
          {!over && (
            <div className="pf-actions">
              {canDraw && (
                <button className={`act ${view.playable.length ? '' : 'primary'}`} onClick={() => onAct({ type: 'draw' })}>
                  {view.options.drawMode === 'uma' ? 'Comprar uma' : 'Comprar até achar'}
                </button>
              )}
              {view.drawn && (
                <button className="act primary" onClick={() => play(view.drawn as Card)}>
                  Jogar {cardName(view.drawn)}
                </button>
              )}
              {view.canPass && (
                <button className="act" onClick={() => onAct({ type: 'pass' })}>
                  Guardar e passar
                </button>
              )}
              {view.canSay && (
                <button className="act ul-say" onClick={() => onAct({ type: 'ultima' })} data-tip="Avise que ficou com uma carta (U)">
                  Última!
                </button>
              )}
            </div>
          )}
          <div className={`ul-hand ${myTurn ? 'my-turn' : ''}`} aria-label="Suas cartas" style={{ '--ov': `${overlap}px` } as CSSProperties}>
            {rows.map((row, r) => (
              <div key={r} className="pf-hand">
                {row.map((c) => {
                  const can = playable.has(c)
                  return (
                    <button
                      key={c}
                      className={`pf-hand-card ul-card ${can ? 'can' : ''} ${pick?.card === c ? 'sel' : ''} ${view.drawn === c ? 'new' : ''}`}
                      aria-disabled={!can}
                      onClick={() => play(c)}
                      aria-label={`${cardName(c)}${can ? ', dá para jogar' : ''}`}
                    >
                      <CardImg card={c} w={cw} label="" />
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
