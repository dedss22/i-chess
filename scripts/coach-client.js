/**
 * I.Amigo Chess Coach client for i.chess.
 * Integrates with POST /chess on the Cloudflare Worker, with transparent
 * fallback to POST /chat (on 404) and deterministic local chess.js analysis
 * (on 429 rate-limit / offline / error).
 */

import { Chess } from '../vendor/chess/chess.js';

export const DEFAULT_WORKER_CHESS_URL = 'https://i-amigo.andrebalbino2.workers.dev/chess';

const PIECE_NAMES = {
  pt: {
    p: 'peão',
    n: 'cavalo',
    b: 'bispo',
    r: 'torre',
    q: 'dama',
    k: 'rei',
  },
  en: {
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king',
  },
};

const CENTER_SQUARES = new Set(['e4', 'd4', 'e5', 'd5', 'c4', 'c5', 'f4', 'f5']);
const CORE_CENTER = new Set(['e4', 'd4', 'e5', 'd5']);

function isLocalhostHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function resolveCoachEndpoint(searchString = '') {
  try {
    if (typeof window !== 'undefined' && isLocalhostHost(window.location.hostname)) {
      const params = new URLSearchParams(searchString || window.location.search || '');
      const custom = params.get('worker');
      if (custom) {
        const parsed = new URL(custom, window.location.origin);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.toString();
        }
      }
    }
  } catch {
    // ignore malformed URL override
  }
  return DEFAULT_WORKER_CHESS_URL;
}

function toChatFallbackUrl(chessUrl) {
  try {
    const u = new URL(chessUrl);
    u.pathname = u.pathname.replace(/\/chess\/?$/, '/chat');
    if (u.pathname === '/' || !u.pathname.endsWith('/chat')) {
      u.pathname = '/chat';
    }
    return u.toString();
  } catch {
    return 'https://i-amigo.andrebalbino2.workers.dev/chat';
  }
}

export function uciToMoveObj(uci) {
  if (!uci || typeof uci !== 'string' || uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length >= 5 ? uci[4].toLowerCase() : undefined;
  return promotion ? { from, to, promotion } : { from, to };
}

export function uciLineToSan(fen, uciList = [], maxMoves = 5) {
  const result = [];
  if (!fen || !Array.isArray(uciList) || uciList.length === 0) return result;
  try {
    const sim = new Chess(fen);
    for (const uci of uciList.slice(0, maxMoves)) {
      const moveObj = uciToMoveObj(uci);
      if (!moveObj) break;
      const moved = sim.move(moveObj);
      if (!moved) break;
      result.push(moved.san);
    }
  } catch {
    // ignore invalid fen/line
  }
  return result;
}

function describeScoreText(scoreType, scoreValue, lang) {
  if (scoreType === 'mate' && Number.isFinite(scoreValue)) {
    const n = Math.abs(scoreValue);
    if (lang === 'en') {
      return scoreValue > 0 ? `mate in ${n}` : `avoiding mate in ${n}`;
    }
    return scoreValue > 0 ? `mate em ${n}` : `defesa contra mate em ${n}`;
  }
  if (!Number.isFinite(scoreValue)) return '';
  const pawns = (scoreValue / 100).toFixed(1);
  if (Math.abs(scoreValue) < 35) {
    return lang === 'en' ? 'balanced position' : 'posição equilibrada';
  }
  if (lang === 'en') {
    return scoreValue > 0 ? `advantage of +${pawns}` : `score ${pawns}`;
  }
  return scoreValue > 0 ? `vantagem de +${pawns}` : `avaliação ${pawns}`;
}

function inspectMoveTactics(fen, moveUci, moveSan) {
  if (!fen) return null;
  try {
    const before = new Chess(fen);
    const moverColor = before.turn();
    const oppColor = moverColor === 'w' ? 'b' : 'w';

    let move = null;
    if (moveUci) {
      const parsed = uciToMoveObj(moveUci);
      if (parsed) move = before.move(parsed);
    }
    if (!move && moveSan) {
      move = before.move(moveSan);
    }
    if (!move) return null;

    const after = before; // before was mutated by .move()
    const isCheckmate = after.isCheckmate();
    const isCheck = after.isCheck();
    const isCastle = move.flags.includes('k') || move.flags.includes('q');
    const isPromotion = Boolean(move.promotion);
    const isCapture = Boolean(move.captured);
    const destDefenders = after.attackers(move.to, moverColor).length;
    const destAttackers = after.attackers(move.to, oppColor).length;

    // Check if the moved piece now threatens a valuable enemy piece on the board
    const threatenedTargets = [];
    const board = after.board();
    const pieceValues = { q: 9, r: 5, b: 3, n: 3, p: 1 };
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const cell = board[r][c];
        if (!cell || cell.color !== oppColor || cell.type === 'k') continue;
        const sq = `${'abcdefgh'[c]}${8 - r}`;
        const atkByMover = after.attackers(sq, moverColor);
        if (atkByMover.includes(move.to)) {
          const defended = after.isAttacked(sq, oppColor);
          threatenedTargets.push({
            type: cell.type,
            square: sq,
            value: pieceValues[cell.type] || 1,
            undefended: !defended,
          });
        }
      }
    }
    threatenedTargets.sort((a, b) => (b.undefended ? 1 : 0) - (a.undefended ? 1 : 0) || b.value - a.value);

    const isDevelopment =
      (move.piece === 'n' || move.piece === 'b') &&
      ((moverColor === 'w' && move.from[1] === '1') || (moverColor === 'b' && move.from[1] === '8'));

    return {
      san: move.san,
      piece: move.piece,
      from: move.from,
      to: move.to,
      captured: move.captured || null,
      promotion: move.promotion || null,
      isCheckmate,
      isCheck,
      isCastle,
      isPromotion,
      isCapture,
      isProtected: destDefenders > 0,
      isAttacked: destAttackers > 0,
      isCoreCenter: CORE_CENTER.has(move.to),
      isCenterArea: CENTER_SQUARES.has(move.to),
      isDevelopment,
      topThreat: threatenedTargets[0] || null,
    };
  } catch {
    return null;
  }
}

export function buildLocalExplanation(payload) {
  const lang = payload?.lang === 'en' ? 'en' : 'pt';
  const names = PIECE_NAMES[lang];
  const event = payload?.event || 'hint';
  const engine = payload?.engine || {};
  const bestSan = engine.bestMoveSan || '';
  const ponderSan = engine.ponderSan || '';
  const pvSan = Array.isArray(engine.pvSan) ? engine.pvSan : [];
  const deltaCp = typeof engine.deltaCp === 'number' ? engine.deltaCp : null;
  const userMoveSan = payload?.userMoveSan || '';

  if (event === 'game_over') {
    const result = payload?.gameResult || {};
    if (result.reason === 'checkmate') {
      const playerWon = result.winner === payload?.playerColor;
      if (lang === 'en') {
        return playerWon
          ? 'Checkmate! Clean finish — you coordinated your pieces and closed every escape square for the king.'
          : 'Checkmate! Great effort — review the key moments with the move arrows to spot where the defense slipped.';
      }
      return playerWon
        ? 'Xeque-mate! Excelente finalização — você coordenou bem as peças e tirou todas as casas de fuga do rei.'
        : 'Xeque-mate! Boa partida — use a navegação de lances para revisar os momentos críticos e treinar a defesa.';
    }
    if (lang === 'en') {
      return 'Game drawn! Both sides held the balance through the endgame — want to play another round or review a move?';
    }
    return 'Empate! A partida terminou equilibrada — que tal jogar outra ou revisar um lance específico no histórico?';
  }

  const tactics = inspectMoveTactics(payload?.fen, engine.bestMoveUci, bestSan);

  if (event === 'move_review' && userMoveSan) {
    if (deltaCp !== null && deltaCp <= -180 && bestSan) {
      const hintDetail = buildTacticalReason(tactics, names, lang);
      if (lang === 'en') {
        return `Watch out on ${userMoveSan}: that slipped a significant advantage. ${bestSan} was stronger because ${hintDetail}.`;
      }
      return `Atenção em ${userMoveSan}: esse lance cedeu vantagem importante. ${bestSan} era mais forte porque ${hintDetail}.`;
    }
    if (deltaCp !== null && deltaCp >= -25) {
      if (lang === 'en') {
        return `Nice choice with ${userMoveSan}! You kept solid piece activity and avoided tactical traps.`;
      }
      return `Ótimo lance com ${userMoveSan}! Você manteve boa atividade das peças e evitou armadilhas táticas.`;
    }
    if (bestSan) {
      const hintDetail = buildTacticalReason(tactics, names, lang);
      if (lang === 'en') {
        return `${userMoveSan} is playable, though ${bestSan} kept more pressure because ${hintDetail}.`;
      }
      return `${userMoveSan} funciona, mas ${bestSan} pressionava mais porque ${hintDetail}.`;
    }
  }

  if (event === 'chat' && payload?.question) {
    const reason = buildTacticalReason(tactics, names, lang);
    const pvText = pvSan.length > 1 ? pvSan.slice(0, 3).join(' → ') : bestSan;
    if (lang === 'en') {
      return bestSan
        ? `Right now I recommend ${bestSan}: ${reason}. Main continuation: ${pvText}.`
        : 'Focus on king safety, central control, and keeping your pieces defended on active squares.';
    }
    return bestSan
      ? `Nesta posição, o lance mais forte é ${bestSan}: ${reason}. Sequência principal: ${pvText}.`
      : 'Priorize a segurança do rei, controle do centro e peças bem protegidas em casas ativas.';
  }

  // Default: 'hint'
  if (!bestSan) {
    return lang === 'en'
      ? 'Keep your pieces coordinated, watch undefended targets, and fight for the center.'
      : 'Mantenha suas peças coordenadas, observe peças sem defesa e dispute o centro do tabuleiro.';
  }

  const reason = buildTacticalReason(tactics, names, lang);
  const evalText = describeScoreText(engine.scoreType, engine.scoreValue, lang);
  const replyNote = ponderSan
    ? lang === 'en'
      ? ` Expect ${ponderSan} in reply.`
      : ` Espere ${ponderSan} como resposta provável.`
    : '';

  if (lang === 'en') {
    const prefix = evalText ? ` (${evalText})` : '';
    return `Best move: ${bestSan}${prefix} — ${reason}.${replyNote}`;
  }
  const prefix = evalText ? ` (${evalText})` : '';
  return `Melhor lance: ${bestSan}${prefix} — ${reason}.${replyNote}`;
}

function buildTacticalReason(tactics, names, lang) {
  if (!tactics) {
    return lang === 'en'
      ? 'it improves piece activity and keeps tactical control'
      : 'melhora a atividade das peças e mantém o controle tático';
  }

  const reasons = [];

  if (tactics.isCheckmate) {
    return lang === 'en'
      ? 'it delivers immediate checkmate'
      : 'aplica xeque-mate imediato';
  }
  if (tactics.isPromotion) {
    const promoPiece = names[tactics.promotion] || names.q;
    reasons.push(
      lang === 'en'
        ? `it promotes your pawn to a ${promoPiece}`
        : `promove o peão para ${promoPiece}`
    );
  }
  if (tactics.isCheck) {
    reasons.push(
      lang === 'en'
        ? `it gives check on ${tactics.to} and seizes the initiative`
        : `dá xeque em ${tactics.to} e ganha a iniciativa`
    );
  }
  if (tactics.isCastle) {
    reasons.push(
      lang === 'en'
        ? 'it castles the king to safety and connects the rook'
        : 'coloca o rei em segurança com o roque e ativa a torre'
    );
  }
  if (tactics.isCapture && tactics.captured) {
    const capName = names[tactics.captured] || (lang === 'en' ? 'material' : 'material');
    reasons.push(
      lang === 'en'
        ? `it captures a ${capName} on ${tactics.to}`
        : `captura um ${capName} em ${tactics.to}`
    );
  }
  if (tactics.topThreat) {
    const targetName = names[tactics.topThreat.type] || '';
    if (tactics.topThreat.undefended) {
      reasons.push(
        lang === 'en'
          ? `it attacks the undefended ${targetName} on ${tactics.topThreat.square}`
          : `ataca a peça sem defesa (${targetName}) em ${tactics.topThreat.square}`
      );
    } else {
      reasons.push(
        lang === 'en'
          ? `it pressures the ${targetName} on ${tactics.topThreat.square}`
          : `pressiona o ${targetName} em ${tactics.topThreat.square}`
      );
    }
  }
  if (tactics.isCoreCenter && !tactics.isCapture) {
    reasons.push(
      lang === 'en'
        ? `it fights directly for the central square ${tactics.to}`
        : `domina a casa central ${tactics.to}`
    );
  } else if (tactics.isDevelopment) {
    const pieceName = names[tactics.piece] || '';
    reasons.push(
      lang === 'en'
        ? `it develops your ${pieceName} to an active square (${tactics.to})`
        : `desenvolve o ${pieceName} para uma casa ativa (${tactics.to})`
    );
  }
  if (tactics.isProtected && tactics.isAttacked) {
    reasons.push(
      lang === 'en'
        ? `your piece on ${tactics.to} remains well defended`
        : `a peça em ${tactics.to} fica bem defendida`
    );
  }

  if (reasons.length === 0) {
    const pieceName = names[tactics.piece] || '';
    return lang === 'en'
      ? `it repositions the ${pieceName} to ${tactics.to} to improve coordination`
      : `reposiciona o ${pieceName} em ${tactics.to} melhorando a coordenação`;
  }

  const connector = lang === 'en' ? ' and ' : ' e ';
  return reasons.slice(0, 2).join(connector);
}

function buildLegacyChatPrompt(payload) {
  const lang = payload?.lang === 'en' ? 'en' : 'pt';
  const engine = payload?.engine || {};
  const facts = [
    `event=${payload?.event || 'hint'}`,
    `playerColor=${payload?.playerColor || 'white'}`,
    `botLevel=${payload?.botLevel || 'beginner'}`,
    `phase=${payload?.phase || 'middlegame'}`,
    engine.bestMoveSan ? `bestMoveSan=${engine.bestMoveSan}` : null,
    engine.ponderSan ? `ponderSan=${engine.ponderSan}` : null,
    Array.isArray(engine.pvSan) && engine.pvSan.length ? `pvSan=${engine.pvSan.join(' ')}` : null,
    payload?.userMoveSan ? `userMoveSan=${payload.userMoveSan}` : null,
    typeof engine.deltaCp === 'number' ? `deltaCp=${engine.deltaCp}` : null,
    engine.scoreType ? `eval=${engine.scoreType}:${engine.scoreValue}` : null,
    payload?.question ? `question="${payload.question}"` : null,
  ]
    .filter(Boolean)
    .join(', ');

  if (lang === 'en') {
    return `[i.chess Coach] Reply in 2 short, friendly sentences explaining ONLY the chess facts below (do not invent any other moves or mention services/prices): ${facts}`;
  }
  return `[Coach i.chess] Responda em 2 frases curtas e amigáveis explicando APENAS os fatos de xadrez abaixo (não invente outros lances nem mencione serviços/preços): ${facts}`;
}

async function fetchJsonWithTimeout(url, body, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestCoachExplanation(payload, options = {}) {
  const endpoint = options.endpoint || resolveCoachEndpoint();
  const localReply = buildLocalExplanation(payload);

  try {
    let res = await fetchJsonWithTimeout(endpoint, payload, options.timeoutMs || 15000);

    // Smart backwards compatibility if Worker /chess isn't deployed yet
    if (res.status === 404) {
      const chatUrl = toChatFallbackUrl(endpoint);
      res = await fetchJsonWithTimeout(
        chatUrl,
        {
          lang: payload?.lang === 'en' ? 'en' : 'pt',
          mode: 'chess-coach',
          messages: [{ role: 'user', content: buildLegacyChatPrompt(payload) }],
        },
        options.timeoutMs || 15000
      );
    }

    if (res.status === 429 || res.data?.rateLimited) {
      return {
        source: 'local',
        badgeState: 'rest',
        rateLimited: true,
        reply: localReply,
      };
    }

    if (!res.ok || !res.data || typeof res.data.reply !== 'string' || !res.data.reply.trim()) {
      return {
        source: 'local',
        badgeState: 'local',
        rateLimited: false,
        reply: localReply,
      };
    }

    return {
      source: 'ai',
      badgeState: 'ai',
      rateLimited: false,
      reply: res.data.reply.trim(),
      model: res.data.model || null,
    };
  } catch {
    return {
      source: 'local',
      badgeState: 'local',
      rateLimited: false,
      reply: localReply,
    };
  }
}
