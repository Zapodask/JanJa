/**
 * Rotas de desenvolvimento do jogo (só valem com `import.meta.env.DEV`; nunca entram no build de produção
 * se o chamador as proteger com essa condição, como no exemplo).
 *
 *   if (import.meta.env.DEV) {
 *     const route = DEV_ROUTES.find((r) => r.path === location.pathname)
 *     if (route) { const Page = lazy(route.load); ... }
 *   }
 *
 * Laboratórios: /dev/audio, /dev/poker (SceneLab), /dev/golf (GolfLab, o motor do golfe rodando local)
 * /dev/chess (ChessLab) e /dev/checkers (CheckersLab): xadrez e damas locais, com um bot de lances aleatórios;
 * /dev/bruxo: o ChessLab com a cena do Xadrez de bruxo (`?bot=0&fen=...`, `window.__bruxo`);
 * /dev/shooter (ShooterLab): o Tiro na Sala com robôs, sem rede (`?map=quintal&bots=3`, `window.__tiro`).
 * /dev/briga (BrawlLab): a Briga na Sala com robôs, sem rede (`?arena=telhado&bots=3&char=janja&nivel=dificil&modo=tempo`, `window.__briga`, tecla ` liga as caixas de golpe e o fps);
 * /dev/tycoon (TycoonLab): o Magnata com até 5 bots; /dev/truco (TrucoLab): truco com bots (?n=2, 4 ou 6);
 * /dev/naval (NavalLab): batalha naval contra um bot; /dev/mystery (MysteryLab): Mistério com bots;
 * /dev/pool (PoolLab): sinuca contra um bot; /dev/stop (StopLab): Stop com bots;
 * /dev/pife (PifeLab): pife com bots (`?n=4`, `window.__pife`);
 * /dev/ultima (UltimaLab): Última Carta com bots (`?n=10&sete=1&zero=1&compra=ate-achar`, `window.__ultima`);
 * /dev/corrida (RaceLab): a Corrida na Sala com robôs, sem rede (`?pista=quintal&bots=3&voltas=3&nivel=dificil&ver=1`, `window.__corrida`);
 * /dev/velha (VelhaLab): Velha ao quadrado contra um bot de lances aleatórios (`?bot=0&min=5`, `window.__velha`).
 */
import { createElement, type ComponentType } from 'react'

export interface DevRoute {
  path: string
  load: () => Promise<{ default: ComponentType }>
}

export const DEV_ROUTES: DevRoute[] = [
  { path: '/dev/audio', load: () => import('./AudioLab') },
  { path: '/dev/poker', load: () => import('./SceneLab').then((m) => ({ default: m.SceneLab })) },
  { path: '/dev/golf', load: () => import('./GolfLab').then((m) => ({ default: m.GolfLab })) },
  { path: '/dev/chess', load: () => import('./ChessLab').then((m) => ({ default: m.ChessLab })) },
  { path: '/dev/bruxo', load: () => import('./ChessLab').then((m) => ({ default: () => createElement(m.ChessLab, { bruxo: true }) })) },
  { path: '/dev/checkers', load: () => import('./CheckersLab').then((m) => ({ default: m.CheckersLab })) },
  { path: '/dev/tycoon', load: () => import('./TycoonLab').then((m) => ({ default: m.TycoonLab })) },
  { path: '/dev/shooter', load: () => import('./ShooterLab').then((m) => ({ default: m.ShooterLab })) },
  { path: '/dev/briga', load: () => import('./BrawlLab').then((m) => ({ default: m.BrawlLab })) },
  { path: '/dev/truco', load: () => import('./TrucoLab').then((m) => ({ default: m.TrucoLab })) },
  { path: '/dev/naval', load: () => import('./NavalLab').then((m) => ({ default: m.NavalLab })) },
  { path: '/dev/mystery', load: () => import('./MysteryLab').then((m) => ({ default: m.MysteryLab })) },
  { path: '/dev/pool', load: () => import('./PoolLab').then((m) => ({ default: m.PoolLab })) },
  { path: '/dev/stop', load: () => import('./StopLab').then((m) => ({ default: m.StopLab })) },
  { path: '/dev/velha', load: () => import('./VelhaLab').then((m) => ({ default: m.VelhaLab })) },
  { path: '/dev/pife', load: () => import('./PifeLab').then((m) => ({ default: m.PifeLab })) },
  { path: '/dev/ultima', load: () => import('./UltimaLab').then((m) => ({ default: m.UltimaLab })) },
  { path: '/dev/corrida', load: () => import('./RaceLab').then((m) => ({ default: m.RaceLab })) }
]
