import '@fontsource-variable/pixelify-sans'
import { COLOR_NAME } from '../../shared/games/ultima/cards'
import type { UltimaView } from '../../shared/games/ultima/types'
import { formatClock } from '../game/helpers'
import { useServerNow } from '../game/useServerNow'
import { Icon } from './icons'
import { VolumeSlider } from './media'

interface Props {
  view: UltimaView
  canManage: boolean
  onPlayAgain: () => void
  onClose: () => void
  onBackToScreens: () => void
  musicOn: boolean
  musicVolume: number
  onMusicOn: (on: boolean) => void
  onMusicVolume: (v: number) => void
}

/** Barra de baixo da Última Carta: de quem é a vez, o que fazer, o prazo e o fim da rodada. Os botões da vez ficam na mesa. */
export function UltimaHud(p: Props) {
  const { view } = p
  const now = useServerNow(view.serverNow, 500)
  const me = view.you?.index ?? null
  const name = (i: number) => (i === me ? 'Você' : (view.players[i]?.name ?? 'Alguém'))
  const myTurn = me !== null && view.turn === me
  const left = view.until !== null ? view.until - now : null
  const over = view.phase === 'fim' && view.winner !== null
  const color = COLOR_NAME[view.color]

  let title: string
  let help: string
  if (over) {
    title = 'Fim da rodada'
    help = `${name(view.winner!)} ficou sem cartas primeiro. As mãos de todo mundo estão na mesa.`
  } else if (myTurn && view.phase === 'comprou') {
    title = 'Sua vez'
    help = view.canPass ? 'A carta que veio serve: jogue ela ou passe (P).' : 'Você achou uma carta que serve: jogue ela.'
  } else if (myTurn) {
    title = 'Sua vez'
    help = view.playable.length ? `Toque numa carta acesa: ${color}, a mesma figura ou coringa.` : `Nada serve no ${color}: compre do monte (B).`
  } else {
    title = view.turn !== null ? `Vez de ${name(view.turn)}` : ''
    help = me === null ? 'Você está assistindo.' : `Vale ${color}. Ficou com uma carta? Aperte Última! (U).`
  }
  if (!over && view.canSay) help = 'Aperte Última! (U) antes que alguém denuncie.'
  else if (!over && me !== null && view.exposed !== null && view.exposed !== me) help = `${name(view.exposed)} ficou com uma carta e não avisou: denuncie (D)!`

  return (
    <div className={`poker-hud ul-hud ${myTurn ? 'my-turn' : ''}`}>
      <div className="hud-row">
        <div className="hud-help">
          <strong className="pixel-font">{title}</strong>
          <small className="detail">{help}</small>
        </div>
        {over && p.canManage && (
          <div className="hud-actions">
            <button className="act primary" onClick={p.onPlayAgain}>
              Jogar de novo
            </button>
            <button className="act danger" onClick={p.onClose}>
              Encerrar
            </button>
          </div>
        )}
        <div className="hud-tools">
          {left !== null && !over && <span className={`hud-clock ${left < 8000 ? 'golf-hurry' : ''}`}>{formatClock(left)}</span>}
          <button
            className={`icon-btn ${p.musicOn ? 'on' : ''}`}
            onClick={() => p.onMusicOn(!p.musicOn)}
            data-tip={p.musicOn ? 'Desligar a música' : 'Ligar a música'}
            aria-label="Música"
            aria-pressed={p.musicOn}
          >
            <Icon name="music" size={20} />
          </button>
          {p.musicOn && <VolumeSlider value={p.musicVolume} onChange={p.onMusicVolume} label="Volume da música" />}
          <button className="icon-btn" onClick={p.onBackToScreens} data-tip="Voltar às telas" aria-label="Voltar às telas">
            <Icon name="grid" size={20} />
          </button>
        </div>
      </div>
    </div>
  )
}
