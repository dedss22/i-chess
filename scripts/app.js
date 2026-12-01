import { Chess } from '../vendor/chess/chess.js';
import { Chessground } from '../vendor/chessground/chessground.min.js';
import { ChessEngine, ENGINE_PRESETS } from './chess-engine.js';
import {
  buildLocalExplanation,
  requestCoachExplanation,
  uciLineToSan,
  uciToMoveObj,
} from './coach-client.js';

const I18N = {
  pt: {
    pageTitle: 'i.chess — Xadrez gratuito com a I.Amigo',
    brandSub: 'Xadrez gratuito com a I.Amigo',
    playAsLabel: 'Jogar de',
    colorWhite: 'Brancas',
    colorBlack: 'Pretas',
    colorRandom: 'Aleatório',
    levelLabel: 'Nível',
    lvlBeginner: 'Iniciante ~600',
    lvlIntermediate: 'Interm. ~1200',
    lvlAdvanced: 'Avançado ~1800+',
    lvlBeginnerFull: 'Iniciante ~600',
    lvlIntermediateFull: 'Intermediário ~1200',
    lvlAdvancedFull: 'Avançado ~1800+',
    coachModeLabel: 'Modo Dicas / Coach',
    coachModeHint: 'Avalia seus lances e avisa erros',
    coachShort: 'Coach',
    evalBarLabel: 'Eval',
    bestMoveBtn: 'Qual o melhor lance?',
    analyzingBtn: 'Analisando…',
    undo: 'Desfazer',
    flip: 'Girar',
    newGame: 'Nova partida',
    newShort: 'Nova',
    movesBtn: 'Lances',
    movesHistory: 'Histórico de lances',
    movesAndAnalysis: 'Lances & Análise',
    reviewMode: 'Revisão',
    youLabel: 'Você',
    yourTurn: 'Sua vez',
    thinking: 'pensando…',
    promoTitle: 'Escolha a promoção',
    pieceQ: 'Dama',
    pieceR: 'Torre',
    pieceB: 'Bispo',
    pieceN: 'Cavalo',
    cancel: 'Cancelar',
    playAgain: 'Jogar outra',
    askLabel: 'Perguntar ao Coach',
    askPlaceholder: 'Pergunte sobre a posição atual…',
    askSend: 'Perguntar',
    engineLoading: 'Iniciando Stockfish…',
    engineReadyWasm: 'Stockfish WASM pronto (100% local)',
    engineReadyAsm: 'Stockfish JS pronto (fallback compatível)',
    engineError: 'Falha ao iniciar o motor Stockfish.',
    badgeAi: 'Coach IA',
    badgeLocal: 'Coach Local',
    badgeRest: 'Soninho • Local',
    welcome:
      'Pronta para jogar! Escolha seu nível e faça seu lance — ou clique em "Qual o melhor lance?" a qualquer hora.',
    welcomeBlack:
      'Você escolheu Pretas! Vou abrir a partida com Brancas.',
    coachEnabledMsg:
      'Modo Dicas ligado! Vou acompanhar seus lances e avisar se surgir algum deslize tático.',
    coachDisabledMsg:
      'Modo Dicas desligado. O botão "Qual o melhor lance?" continua livre quando você quiser.',
    noMovesYet: 'Nenhum lance ainda.',
    gameOverHint: 'A partida já terminou. Use < e > para revisar ou comece uma nova partida!',
    winCheckmate: 'Xeque-mate! Você venceu!',
    loseCheckmate: 'Xeque-mate! I.Amigo venceu.',
    drawStalemate: 'Empate por afogamento.',
    drawRepetition: 'Empate por repetição tripla.',
    drawMaterial: 'Empate por material insuficiente.',
    drawGeneric: 'Empate!',
  },
  en: {
    pageTitle: 'i.chess — Free Chess with I.Amigo',
    brandSub: 'Free Chess with I.Amigo',
    playAsLabel: 'Play as',
    colorWhite: 'White',
    colorBlack: 'Black',
    colorRandom: 'Random',
    levelLabel: 'Level',
    lvlBeginner: 'Beginner ~600',
    lvlIntermediate: 'Interm. ~1200',
    lvlAdvanced: 'Advanced ~1800+',
    lvlBeginnerFull: 'Beginner ~600',
    lvlIntermediateFull: 'Intermediate ~1200',
    lvlAdvancedFull: 'Advanced ~1800+',
    coachModeLabel: 'Coach / Hints Mode',
    coachModeHint: 'Reviews your moves & spots blunders',
    coachShort: 'Coach',
    evalBarLabel: 'Eval',
    bestMoveBtn: 'What is the best move?',
    analyzingBtn: 'Analyzing…',
    undo: 'Undo',
    flip: 'Flip',
    newGame: 'New game',
    newShort: 'New',
    movesBtn: 'Moves',
    movesHistory: 'Move history',
    movesAndAnalysis: 'Moves & Analysis',
    reviewMode: 'Review',
    youLabel: 'You',
    yourTurn: 'Your turn',
    thinking: 'thinking…',
    promoTitle: 'Choose promotion',
    pieceQ: 'Queen',
    pieceR: 'Rook',
    pieceB: 'Bishop',
    pieceN: 'Knight',
    cancel: 'Cancel',
    playAgain: 'Play again',
    askLabel: 'Ask Coach',
    askPlaceholder: 'Ask about the current position…',
    askSend: 'Ask',
    engineLoading: 'Starting Stockfish…',
    engineReadyWasm: 'Stockfish WASM ready (100% local)',
    engineReadyAsm: 'Stockfish JS ready (compatibility mode)',
    engineError: 'Failed to start Stockfish engine.',
    badgeAi: 'AI Coach',
    badgeLocal: 'Local Coach',
    badgeRest: 'Resting • Local',
    welcome:
      'Ready to play! Pick your level and make a move — or click "What is the best move?" anytime.',
    welcomeBlack:
      'You picked Black! I will open the game with White.',
    coachEnabledMsg:
      'Coach Mode ON! I will monitor your moves and warn you about tactical slips.',
    coachDisabledMsg:
      'Coach Mode OFF. "What is the best move?" is still free to use anytime.',
    noMovesYet: 'No moves yet.',
    gameOverHint: 'The game is over. Use < and > to review moves or start a new game!',
    winCheckmate: 'Checkmate! You won!',
    loseCheckmate: 'Checkmate! I.Amigo won.',
    drawStalemate: 'Draw by stalemate.',
    drawRepetition: 'Draw by threefold repetition.',
    drawMaterial: 'Draw by insufficient material.',
    drawGeneric: 'Draw!',
  },
};

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const STARTING_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const CAPTURE_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

class SoundFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration = 0.08, type = 'triangle', gainPeak = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // ignore audio context errors
    }
  }

  playMove(move, inCheck, gameOver) {
    if (!this.enabled) return;
    if (gameOver) {
      this._tone(523.25, 0.14, 'sine', 0.09, 0);
      this._tone(659.25, 0.2, 'sine', 0.09, 0.11);
      return;
    }
    if (inCheck) {
      this._tone(587.33, 0.09, 'triangle', 0.09, 0);
      this._tone(440, 0.11, 'triangle', 0.08, 0.07);
      return;
    }
    if (move?.captured) {
      this._tone(260, 0.07, 'square', 0.05, 0);
      this._tone(180, 0.08, 'triangle', 0.07, 0.02);
      return;
    }
    if (move?.flags?.includes('k') || move?.flags?.includes('q')) {
      this._tone(330, 0.07, 'triangle', 0.06, 0);
      this._tone(392, 0.08, 'triangle', 0.06, 0.06);
      return;
    }
    this._tone(310, 0.065, 'sine', 0.065, 0);
  }
}

function detectInitialLang() {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('lang');
  if (q === 'en' || q === 'pt') return q;
  const nav = (navigator.language || 'pt').toLowerCase();
  return nav.startsWith('en') ? 'en' : 'pt';
}

function getGamePhase(chess) {
  const ply = chess.history().length;
  if (ply < 14) return 'opening';
  let nonKingMaterial = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k' || cell.type === 'p') continue;
      nonKingMaterial += PIECE_VALUES[cell.type] || 0;
    }
  }
  return nonKingMaterial <= 24 ? 'endgame' : 'middlegame';
}

function computeCaptures(chess) {
  const present = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  let whiteMat = 0;
  let blackMat = 0;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      present[cell.color][cell.type] = (present[cell.color][cell.type] || 0) + 1;
      const val = PIECE_VALUES[cell.type] || 0;
      if (cell.color === 'w') whiteMat += val;
      else blackMat += val;
    }
  }

  const capturedWhitePieces = [];
  const capturedBlackPieces = [];
  for (const type of ['q', 'r', 'b', 'n', 'p']) {
    const missingW = Math.max(0, STARTING_COUNTS[type] - present.w[type]);
    for (let i = 0; i < missingW; i += 1) capturedWhitePieces.push(CAPTURE_GLYPHS.w[type]);
    const missingB = Math.max(0, STARTING_COUNTS[type] - present.b[type]);
    for (let i = 0; i < missingB; i += 1) capturedBlackPieces.push(CAPTURE_GLYPHS.b[type]);
  }

  return {
    capturedByWhite: capturedBlackPieces.join(''),
    capturedByBlack: capturedWhitePieces.join(''),
    whiteAdvantage: whiteMat - blackMat,
  };
}

function computeLegalDests(chess) {
  const dests = new Map();
  if (chess.isGameOver()) return dests;
  for (const move of chess.moves({ verbose: true })) {
    let arr = dests.get(move.from);
    if (!arr) {
      arr = [];
      dests.set(move.from, arr);
    }
    if (!arr.includes(move.to)) {
      arr.push(move.to);
    }
  }
  return dests;
}

function formatEvalLabel(whiteCp, whiteMate) {
  if (Number.isFinite(whiteMate) && whiteMate !== 0) {
    return `${whiteMate > 0 ? '+' : '-'}M${Math.abs(whiteMate)}`;
  }
  const pawns = (whiteCp || 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function evalToWhitePercent(whiteCp, whiteMate) {
  if (Number.isFinite(whiteMate) && whiteMate !== 0) {
    return whiteMate > 0 ? 98 : 2;
  }
  // Smooth sigmoid mapping from centipawns to [4%, 96%]
  const clamped = Math.max(-1200, Math.min(1200, whiteCp || 0));
  const ratio = 1 / (1 + Math.exp(-clamped / 260));
  return Math.round((0.04 + ratio * 0.92) * 1000) / 10;
}

const el = {
  boardHost: document.getElementById('chessboard'),
  evalBarWrap: document.getElementById('eval-bar-wrap'),
  evalFill: document.getElementById('eval-fill'),
  evalLabel: document.getElementById('eval-label'),
  evalToggleDesktop: document.getElementById('eval-toggle-desktop'),
  evalToggleMobile: document.getElementById('eval-toggle-mobile'),

  orbDesktop: document.getElementById('orb-desktop'),
  orbMobile: document.getElementById('orb-mobile'),
  coachBadgeDesktop: document.getElementById('coach-badge-desktop'),
  coachBadgeMobile: document.getElementById('coach-badge-mobile'),
  coachTextDesktop: document.getElementById('coach-text-desktop'),
  coachTextMobile: document.getElementById('coach-text-mobile'),
  mobileCoachBanner: document.getElementById('mobile-coach-banner'),
  engineStatusLine: document.getElementById('engine-status-line'),

  coachToggleDesktop: document.getElementById('coach-toggle-desktop'),
  coachToggleMobile: document.getElementById('coach-toggle-mobile'),
  btnBestMove: document.getElementById('btn-best-move'),
  btnBestMoveMobile: document.getElementById('btn-best-move-mobile'),

  coachQuestionForm: document.getElementById('coach-question-form'),
  coachQuestionInput: document.getElementById('coach-question-input'),
  btnAskCoach: document.getElementById('btn-ask-coach'),
  coachQuestionFormMobile: document.getElementById('coach-question-form-mobile'),
  coachQuestionInputMobile: document.getElementById('coach-question-input-mobile'),

  colorSelector: document.getElementById('color-selector'),
  colorSelectorMobile: document.getElementById('color-selector-mobile'),
  levelSelector: document.getElementById('level-selector'),
  mobileLevelSelect: document.getElementById('mobile-level-select'),

  pipTop: document.getElementById('pip-top'),
  nameTop: document.getElementById('name-top'),
  ratingTop: document.getElementById('rating-top'),
  capturedTop: document.getElementById('captured-top'),
  materialTop: document.getElementById('material-top'),
  botThinkingPill: document.getElementById('bot-thinking-pill'),

  pipBottom: document.getElementById('pip-bottom'),
  nameBottom: document.getElementById('name-bottom'),
  turnPill: document.getElementById('turn-pill'),
  capturedBottom: document.getElementById('captured-bottom'),
  materialBottom: document.getElementById('material-bottom'),

  btnUndo: document.getElementById('btn-undo'),
  btnFlip: document.getElementById('btn-flip'),
  btnNew: document.getElementById('btn-new'),
  btnUndoMobile: document.getElementById('btn-undo-mobile'),
  btnFlipMobile: document.getElementById('btn-flip-mobile'),
  btnNewMobile: document.getElementById('btn-new-mobile'),
  btnMovesMobile: document.getElementById('btn-moves-mobile'),
  movesCountBadge: document.getElementById('moves-count-badge'),

  btnNavFirst: document.getElementById('btn-nav-first'),
  btnNavPrev: document.getElementById('btn-nav-prev'),
  btnNavNext: document.getElementById('btn-nav-next'),
  btnNavLast: document.getElementById('btn-nav-last'),
  btnNavFirstMobile: document.getElementById('btn-nav-first-mobile'),
  btnNavPrevMobile: document.getElementById('btn-nav-prev-mobile'),
  btnNavNextMobile: document.getElementById('btn-nav-next-mobile'),
  btnNavLastMobile: document.getElementById('btn-nav-last-mobile'),

  movesListDesktop: document.getElementById('moves-list-desktop'),
  movesListMobile: document.getElementById('moves-list-mobile'),
  liveIndicator: document.getElementById('live-indicator'),

  promoModal: document.getElementById('promo-modal'),
  promoCancel: document.getElementById('promo-cancel'),
  boardStatusBanner: document.getElementById('board-status-banner'),
  boardStatusText: document.getElementById('board-status-text'),
  btnStatusNew: document.getElementById('btn-status-new'),

  btnSound: document.getElementById('btn-sound'),
  langButtons: document.querySelectorAll('.lang-btn'),

  mobileDrawer: document.getElementById('mobile-drawer'),
  mobileDrawerBackdrop: document.getElementById('mobile-drawer-backdrop'),
  btnCloseDrawer: document.getElementById('btn-close-drawer'),
};

const chess = new Chess();
const engine = new ChessEngine();
const sfx = new SoundFX();

const state = {
  lang: detectInitialLang(),
  colorPref: 'white', // 'white' | 'black' | 'random'
  playerColor: 'white', // 'white' | 'black'
  orientation: 'white',
  level: 'beginner',
  coachMode: false, // OFF by default
  showEval: true,
  botThinking: false,
  analyzingHint: false,
  gameId: 1,
  snapshots: [],
  viewPly: 0,
  autoShapes: [],
  pendingPromo: null,
  turnBaselineEval: null,
  lastBadgeState: 'ai',
  lastCoachText: '',
  engineBackend: null,
};

const ground = Chessground(el.boardHost, {
  fen: chess.fen(),
  orientation: state.orientation,
  turnColor: 'white',
  coordinates: true,
  highlight: { lastMove: true, check: true },
  animation: { enabled: true, duration: 180 },
  draggable: { enabled: true, showGhost: true },
  selectable: { enabled: true },
  premovable: { enabled: false },
  drawable: {
    enabled: true,
    visible: true,
    eraseOnMovablePieceClick: false,
    brushes: {
      best: { key: 'best', color: '#38BDF8', opacity: 0.94, lineWidth: 11 },
      ponder: { key: 'ponder', color: '#A78BFA', opacity: 0.56, lineWidth: 7 },
    },
  },
  movable: {
    free: false,
    color: 'white',
    dests: computeLegalDests(chess),
    showDests: true,
    events: {
      after: onBoardMove,
    },
  },
  events: {
    select: () => {
      // keep existing hint arrows until user actually commits a move
    },
  },
});

function t(key) {
  return I18N[state.lang]?.[key] ?? I18N.pt[key] ?? key;
}

function setOrbState(orbState) {
  el.orbDesktop.setAttribute('data-state', orbState);
  el.orbMobile.setAttribute('data-state', orbState);
}

function renderFormattedSpeech(targetEl, text) {
  if (!targetEl) return;
  const source = String(text || '');
  targetEl.textContent = '';

  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(source)) !== null) {
    if (match.index > lastIndex) {
      targetEl.appendChild(document.createTextNode(source.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      targetEl.appendChild(strong);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(1, -1);
      targetEl.appendChild(strong);
    } else {
      targetEl.appendChild(document.createTextNode(token));
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < source.length) {
    targetEl.appendChild(document.createTextNode(source.slice(lastIndex)));
  }
}

function setCoachSpeech(text, badgeState = state.lastBadgeState) {
  state.lastCoachText = text;
  state.lastBadgeState = badgeState;
  renderFormattedSpeech(el.coachTextDesktop, text);
  renderFormattedSpeech(el.coachTextMobile, text);

  const badgeLabel =
    badgeState === 'rest' ? t('badgeRest') : badgeState === 'local' ? t('badgeLocal') : t('badgeAi');
  for (const badgeEl of [el.coachBadgeDesktop, el.coachBadgeMobile]) {
    badgeEl.setAttribute('data-badge', badgeState);
    badgeEl.textContent = badgeLabel;
  }
}

function updateEvalUI(whiteCp = 0, whiteMate = null) {
  const pct = evalToWhitePercent(whiteCp, whiteMate);
  const displayPct = state.orientation === 'white' ? pct : 100 - pct;
  el.evalFill.style.height = `${displayPct}%`;
  el.evalFill.style.background =
    state.orientation === 'white'
      ? 'linear-gradient(180deg, #f8fafc 0%, #cbd5e1 100%)'
      : 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)';
  el.evalLabel.textContent = formatEvalLabel(whiteCp, whiteMate);
}

function updateEvalVisibility() {
  el.evalBarWrap.classList.toggle('is-hidden', !state.showEval);
  el.evalToggleDesktop.checked = state.showEval;
  el.evalToggleMobile.checked = state.showEval;
}

function updatePlayerBars() {
  const topColor = state.orientation === 'white' ? 'black' : 'white';
  const bottomColor = state.orientation === 'white' ? 'white' : 'black';
  const botColor = state.playerColor === 'white' ? 'black' : 'white';

  const topIsBot = topColor === botColor;
  const rating = ENGINE_PRESETS[state.level]?.elo || '~600';

  el.pipTop.setAttribute('data-color', topColor);
  el.pipBottom.setAttribute('data-color', bottomColor);

  el.nameTop.textContent = topIsBot ? 'I.Amigo' : t('youLabel');
  el.nameBottom.textContent = topIsBot ? t('youLabel') : 'I.Amigo';
  el.ratingTop.textContent = topIsBot ? rating : '';
  el.ratingTop.classList.toggle('hidden', !topIsBot);

  const liveSnap = state.snapshots[state.viewPly];
  const simChess = new Chess(liveSnap ? liveSnap.fen : chess.fen());
  const cap = computeCaptures(simChess);

  const topCaptures = topColor === 'white' ? cap.capturedByWhite : cap.capturedByBlack;
  const bottomCaptures = bottomColor === 'white' ? cap.capturedByWhite : cap.capturedByBlack;
  el.capturedTop.textContent = topCaptures;
  el.capturedBottom.textContent = bottomCaptures;

  const topAdv = topColor === 'white' ? cap.whiteAdvantage : -cap.whiteAdvantage;
  const botAdv = -topAdv;
  el.materialTop.textContent = topAdv > 0 ? `+${topAdv}` : '';
  el.materialBottom.textContent = botAdv > 0 ? `+${botAdv}` : '';

  const isLive = state.viewPly === state.snapshots.length - 1;
  const turnFull = chess.turn() === 'w' ? 'white' : 'black';
  const showYourTurn = isLive && !chess.isGameOver() && turnFull === state.playerColor && !state.botThinking;
  el.turnPill.classList.toggle('hidden', !showYourTurn);
  el.botThinkingPill.classList.toggle('hidden', !state.botThinking);
}

function renderMoveLists() {
  const totalPlies = state.snapshots.length - 1;
  el.movesCountBadge.textContent = String(totalPlies);
  const isReview = state.viewPly < totalPlies;
  el.liveIndicator.classList.toggle('hidden', !isReview);

  for (const container of [el.movesListDesktop, el.movesListMobile]) {
    container.innerHTML = '';
    if (totalPlies === 0) {
      const empty = document.createElement('div');
      empty.className = 'moves-empty';
      empty.textContent = t('noMovesYet');
      container.appendChild(empty);
      continue;
    }

    for (let ply = 1; ply <= totalPlies; ply += 2) {
      const moveNum = Math.ceil(ply / 2);
      const numEl = document.createElement('span');
      numEl.className = 'move-num';
      numEl.textContent = `${moveNum}.`;
      container.appendChild(numEl);

      const whiteSnap = state.snapshots[ply];
      container.appendChild(createPlyButton(whiteSnap.san, ply));

      const blackSnap = state.snapshots[ply + 1];
      if (blackSnap) {
        container.appendChild(createPlyButton(blackSnap.san, ply + 1));
      } else {
        const spacer = document.createElement('span');
        container.appendChild(spacer);
      }
    }

    const activeBtn = container.querySelector('.move-ply-btn.is-active');
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: 'nearest' });
    }
  }

  const atStart = state.viewPly <= 0;
  const atEnd = state.viewPly >= totalPlies;
  for (const btn of [el.btnNavFirst, el.btnNavPrev, el.btnNavFirstMobile, el.btnNavPrevMobile]) {
    btn.disabled = atStart;
  }
  for (const btn of [el.btnNavNext, el.btnNavLast, el.btnNavNextMobile, el.btnNavLastMobile]) {
    btn.disabled = atEnd;
  }
}

function createPlyButton(san, ply) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `move-ply-btn${state.viewPly === ply ? ' is-active' : ''}`;
  btn.textContent = san;
  btn.dataset.ply = String(ply);
  btn.addEventListener('click', () => goToPly(ply));
  return btn;
}

function syncBoardDisplay() {
  const snap = state.snapshots[state.viewPly] || { fen: chess.fen(), from: null, to: null };
  const isLive = state.viewPly === state.snapshots.length - 1;
  const viewChess = new Chess(snap.fen);
  const turnColor = viewChess.turn() === 'w' ? 'white' : 'black';
  const playerTurn = isLive && !chess.isGameOver() && !state.botThinking && turnColor === state.playerColor;

  ground.set({
    fen: snap.fen,
    orientation: state.orientation,
    turnColor,
    lastMove: snap.from && snap.to ? [snap.from, snap.to] : undefined,
    check: viewChess.inCheck() ? turnColor : false,
    movable: {
      free: false,
      color: playerTurn ? state.playerColor : undefined,
      dests: playerTurn ? computeLegalDests(chess) : new Map(),
      showDests: true,
    },
  });

  ground.setAutoShapes(state.autoShapes);

  const evalWhiteCp = snap.evalWhiteCp ?? 0;
  const evalWhiteMate = snap.evalWhiteMate ?? null;
  updateEvalUI(evalWhiteCp, evalWhiteMate);
  updatePlayerBars();
  renderMoveLists();
}

function goToPly(ply) {
  const maxPly = state.snapshots.length - 1;
  const nextPly = Math.max(0, Math.min(maxPly, ply));
  if (nextPly === state.viewPly) return;
  state.viewPly = nextPly;
  state.autoShapes = [];
  syncBoardDisplay();
}

function pushSnapshot(move, whiteCp = null, whiteMate = null) {
  const prev = state.snapshots[state.snapshots.length - 1];
  state.snapshots.push({
    fen: chess.fen(),
    san: move.san,
    from: move.from,
    to: move.to,
    color: move.color,
    evalWhiteCp: whiteCp ?? prev?.evalWhiteCp ?? 0,
    evalWhiteMate: whiteMate ?? null,
  });
  state.viewPly = state.snapshots.length - 1;
}

function checkGameOverBanner() {
  if (!chess.isGameOver()) {
    el.boardStatusBanner.classList.add('hidden');
    return null;
  }

  let message = t('drawGeneric');
  let reason = 'draw';
  let winner = null;

  if (chess.isCheckmate()) {
    reason = 'checkmate';
    const loserColor = chess.turn() === 'w' ? 'white' : 'black';
    winner = loserColor === 'white' ? 'black' : 'white';
    message = winner === state.playerColor ? t('winCheckmate') : t('loseCheckmate');
    setOrbState('mate');
  } else if (chess.isStalemate()) {
    reason = 'stalemate';
    message = t('drawStalemate');
    setOrbState('neutral');
  } else if (chess.isThreefoldRepetition()) {
    reason = 'repetition';
    message = t('drawRepetition');
    setOrbState('neutral');
  } else if (chess.isInsufficientMaterial()) {
    reason = 'insufficient';
    message = t('drawMaterial');
    setOrbState('neutral');
  } else {
    setOrbState('neutral');
  }

  el.boardStatusText.textContent = message;
  el.boardStatusBanner.classList.remove('hidden');
  return { reason, winner };
}

function buildRecentMovesList(maxCount = 10) {
  const hist = chess.history();
  return hist.slice(Math.max(0, hist.length - maxCount));
}

function openPromotionModal(orig, dest) {
  state.pendingPromo = { orig, dest };
  const isWhite = state.playerColor === 'white';
  const glyphs = isWhite
    ? { q: '♕', r: '♖', b: '♗', n: '♘' }
    : { q: '♛', r: '♜', b: '♝', n: '♞' };
  for (const glyphEl of el.promoModal.querySelectorAll('.promo-glyph')) {
    const role = glyphEl.dataset.role;
    glyphEl.textContent = glyphs[role] || '♛';
  }
  el.promoModal.classList.remove('hidden');
}

function closePromotionModal(commitPiece = null) {
  const pending = state.pendingPromo;
  state.pendingPromo = null;
  el.promoModal.classList.add('hidden');
  if (!pending) return;

  if (commitPiece) {
    commitUserMove(pending.orig, pending.dest, commitPiece);
  } else {
    // Snap pawn back to its original square
    syncBoardDisplay();
  }
}

async function onBoardMove(orig, dest) {
  if (state.viewPly !== state.snapshots.length - 1 || state.botThinking || chess.isGameOver()) {
    syncBoardDisplay();
    return;
  }

  const piece = chess.get(orig);
  const needsPromotion =
    piece?.type === 'p' &&
    ((piece.color === 'w' && dest[1] === '8') || (piece.color === 'b' && dest[1] === '1')) &&
    chess.moves({ square: orig, verbose: true }).some((m) => m.to === dest && m.promotion);

  if (needsPromotion) {
    openPromotionModal(orig, dest);
    return;
  }

  await commitUserMove(orig, dest);
}

async function commitUserMove(orig, dest, promotion = undefined) {
  const preFen = chess.fen();
  const gameIdAtMove = state.gameId;
  const baseline = state.turnBaselineEval;

  const move = chess.move(promotion ? { from: orig, to: dest, promotion } : { from: orig, to: dest });
  if (!move) {
    syncBoardDisplay();
    return;
  }

  state.autoShapes = [];
  state.turnBaselineEval = null;
  pushSnapshot(move);
  sfx.playMove(move, chess.inCheck(), chess.isGameOver());

  if (chess.inCheck() && !chess.isCheckmate()) {
    setOrbState('check');
  }

  const gameOverInfo = checkGameOverBanner();
  syncBoardDisplay();

  // Optional Coach review when Coach Mode is ON
  if (state.coachMode && !gameOverInfo) {
    void reviewUserMoveInBackground(preFen, move, baseline, gameIdAtMove);
  }

  if (gameOverInfo) {
    void handleGameOverCoach(gameOverInfo, gameIdAtMove);
    return;
  }

  await triggerBotReply(gameIdAtMove);
}

async function reviewUserMoveInBackground(preFen, userMove, baselineEval, gameIdAtMove) {
  try {
    const postEval = await engine.evaluatePosition(chess.fen(), { depth: 9, movetime: 210 });
    if (state.gameId !== gameIdAtMove) return;

    const latestSnap = state.snapshots[state.snapshots.length - 1];
    if (latestSnap) {
      latestSnap.evalWhiteCp = postEval.whiteCp;
      latestSnap.evalWhiteMate = postEval.whiteMate;
      if (state.viewPly === state.snapshots.length - 1) {
        updateEvalUI(postEval.whiteCp, postEval.whiteMate);
      }
    }

    if (!baselineEval) return;
    const sign = state.playerColor === 'white' ? 1 : -1;
    const deltaCp = sign * ((postEval.whiteCp ?? 0) - (baselineEval.whiteCp ?? 0));

    if (deltaCp <= -150) {
      setOrbState('blunder');
      const bestSanList = uciLineToSan(preFen, baselineEval.pvUci, 4);
      const bestMoveSan = bestSanList[0] || '';
      const ponderSan = bestSanList[1] || undefined;

      const coachRes = await requestCoachExplanation({
        lang: state.lang,
        event: 'move_review',
        playerColor: state.playerColor,
        botLevel: state.level,
        phase: getGamePhase(chess),
        fen: preFen,
        userMoveSan: userMove.san,
        recentMoves: buildRecentMovesList(10),
        engine: {
          bestMoveSan,
          bestMoveUci: baselineEval.bestMoveUci,
          ponderSan,
          pvSan: bestSanList,
          scoreType: baselineEval.scoreType || 'cp',
          scoreValue: baselineEval.scoreValue ?? 0,
          deltaCp: Math.round(deltaCp),
        },
      });
      if (state.gameId !== gameIdAtMove) return;
      setCoachSpeech(coachRes.reply, coachRes.badgeState);
      if (coachRes.rateLimited) setOrbState('sleepy');
    } else if (deltaCp >= -20 && (userMove.captured || chess.inCheck())) {
      setOrbState('great');
    }
  } catch {
    // non-fatal background review
  }
}

async function triggerBotReply(gameIdAtStart) {
  if (chess.isGameOver()) return;
  const botColor = state.playerColor === 'white' ? 'black' : 'white';
  const turnColor = chess.turn() === 'w' ? 'white' : 'black';
  if (turnColor !== botColor) return;

  state.botThinking = true;
  setOrbState('thinking');
  syncBoardDisplay();

  try {
    const result = await engine.getBotMove(chess.fen(), state.level, chess.history().length);
    if (result.cancelled || state.gameId !== gameIdAtStart || chess.isGameOver()) {
      return;
    }

    const moveObj = uciToMoveObj(result.bestMoveUci);
    let moved = moveObj ? chess.move(moveObj) : null;
    if (!moved) {
      const legal = chess.moves({ verbose: true });
      if (legal.length > 0) {
        moved = chess.move(legal[0]);
      }
    }

    if (moved) {
      pushSnapshot(moved, result.whiteCp, result.whiteMate);
      sfx.playMove(moved, chess.inCheck(), chess.isGameOver());
    }
  } catch (err) {
    console.warn('[i.chess] Bot move error:', err?.message || err);
  } finally {
    if (state.gameId === gameIdAtStart) {
      state.botThinking = false;
      const gameOverInfo = checkGameOverBanner();
      if (!gameOverInfo) {
        setOrbState(chess.inCheck() ? 'check' : 'neutral');
      } else {
        void handleGameOverCoach(gameOverInfo, gameIdAtStart);
      }
      syncBoardDisplay();

      if (!gameOverInfo && state.coachMode) {
        void primeTurnBaselineEval(gameIdAtStart);
      }
    }
  }
}

async function primeTurnBaselineEval(gameIdAtStart) {
  try {
    const res = await engine.evaluatePosition(chess.fen(), { depth: 9, movetime: 200 });
    if (state.gameId === gameIdAtStart && state.viewPly === state.snapshots.length - 1) {
      state.turnBaselineEval = res;
      const snap = state.snapshots[state.snapshots.length - 1];
      if (snap) {
        snap.evalWhiteCp = res.whiteCp;
        snap.evalWhiteMate = res.whiteMate;
        updateEvalUI(res.whiteCp, res.whiteMate);
      }
    }
  } catch {
    // ignore
  }
}

async function handleGameOverCoach(gameOverInfo, gameIdAtStart) {
  const payload = {
    lang: state.lang,
    event: 'game_over',
    playerColor: state.playerColor,
    botLevel: state.level,
    phase: 'endgame',
    fen: chess.fen(),
    recentMoves: buildRecentMovesList(12),
    gameResult: gameOverInfo,
    engine: {
      bestMoveSan: '',
      bestMoveUci: '',
      pvSan: [],
      scoreType: 'cp',
      scoreValue: 0,
    },
  };

  if (!state.coachMode) {
    setCoachSpeech(buildLocalExplanation(payload), 'local');
    return;
  }

  const res = await requestCoachExplanation(payload);
  if (state.gameId !== gameIdAtStart) return;
  setCoachSpeech(res.reply, res.badgeState);
  if (res.rateLimited) setOrbState('sleepy');
}

async function handleBestMoveHint() {
  if (state.analyzingHint) return;
  const targetSnap = state.snapshots[state.viewPly];
  const targetFen = targetSnap ? targetSnap.fen : chess.fen();
  const sim = new Chess(targetFen);

  if (sim.isGameOver()) {
    setCoachSpeech(t('gameOverHint'), 'local');
    return;
  }

  state.analyzingHint = true;
  setHintButtonsBusy(true);
  setOrbState('thinking');

  try {
    const analysis = await engine.analyzeBestMove(targetFen);
    if (!analysis.bestMoveUci) {
      setCoachSpeech(t('gameOverHint'), 'local');
      setOrbState('neutral');
      return;
    }

    const shapes = [
      {
        orig: analysis.bestMoveUci.slice(0, 2),
        dest: analysis.bestMoveUci.slice(2, 4),
        brush: 'best',
      },
    ];
    if (analysis.ponderUci && analysis.ponderUci.length >= 4) {
      shapes.push({
        orig: analysis.ponderUci.slice(0, 2),
        dest: analysis.ponderUci.slice(2, 4),
        brush: 'ponder',
      });
    }

    state.autoShapes = shapes;
    ground.setAutoShapes(shapes);

    if (targetSnap) {
      targetSnap.evalWhiteCp = analysis.whiteCp;
      targetSnap.evalWhiteMate = analysis.whiteMate;
      updateEvalUI(analysis.whiteCp, analysis.whiteMate);
    }

    const pvSan = uciLineToSan(targetFen, analysis.pvUci, 5);
    const bestMoveSan = pvSan[0] || analysis.bestMoveUci;
    const ponderSan = pvSan[1] || undefined;

    const coachRes = await requestCoachExplanation({
      lang: state.lang,
      event: 'hint',
      playerColor: state.playerColor,
      botLevel: state.level,
      phase: getGamePhase(sim),
      fen: targetFen,
      recentMoves: buildRecentMovesList(10),
      engine: {
        bestMoveSan,
        bestMoveUci: analysis.bestMoveUci,
        ponderSan,
        pvSan,
        scoreType: analysis.scoreType,
        scoreValue: analysis.scoreValue,
      },
    });

    setCoachSpeech(coachRes.reply, coachRes.badgeState);
    if (coachRes.rateLimited) {
      setOrbState('sleepy');
    } else if (sim.inCheck()) {
      setOrbState('check');
    } else {
      setOrbState('neutral');
    }
  } catch (err) {
    console.warn('[i.chess] Best move hint error:', err?.message || err);
    setOrbState('neutral');
  } finally {
    state.analyzingHint = false;
    setHintButtonsBusy(false);
  }
}

function setHintButtonsBusy(busy) {
  for (const btn of [el.btnBestMove, el.btnBestMoveMobile]) {
    btn.disabled = busy;
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    const span = btn.querySelector('[data-i18n]');
    if (span) {
      span.textContent = busy ? t('analyzingBtn') : t('bestMoveBtn');
    }
  }
}

async function handleCoachQuestion(rawText, inputEl) {
  const question = String(rawText || '').trim();
  if (!question) return;

  const targetSnap = state.snapshots[state.viewPly];
  const targetFen = targetSnap ? targetSnap.fen : chess.fen();
  const sim = new Chess(targetFen);

  el.btnAskCoach.disabled = true;
  setOrbState('thinking');

  try {
    let enginePayload = {
      bestMoveSan: '',
      bestMoveUci: '',
      pvSan: [],
      scoreType: 'cp',
      scoreValue: 0,
    };

    if (!sim.isGameOver()) {
      const analysis = await engine.analyzeBestMove(targetFen);
      const pvSan = uciLineToSan(targetFen, analysis.pvUci, 5);
      enginePayload = {
        bestMoveSan: pvSan[0] || analysis.bestMoveUci || '',
        bestMoveUci: analysis.bestMoveUci || '',
        ponderSan: pvSan[1] || undefined,
        pvSan,
        scoreType: analysis.scoreType,
        scoreValue: analysis.scoreValue,
      };
    }

    const res = await requestCoachExplanation({
      lang: state.lang,
      event: 'chat',
      playerColor: state.playerColor,
      botLevel: state.level,
      phase: getGamePhase(sim),
      fen: targetFen,
      recentMoves: buildRecentMovesList(10),
      question,
      engine: enginePayload,
    });

    setCoachSpeech(res.reply, res.badgeState);
    setOrbState(res.rateLimited ? 'sleepy' : 'neutral');
    if (inputEl) inputEl.value = '';
  } finally {
    el.btnAskCoach.disabled = false;
  }
}

async function startNewGame(colorPref = state.colorPref) {
  state.gameId += 1;
  const activeGameId = state.gameId;
  state.colorPref = colorPref;
  state.playerColor =
    colorPref === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : colorPref;
  state.orientation = state.playerColor;
  state.botThinking = false;
  state.autoShapes = [];
  state.pendingPromo = null;
  state.turnBaselineEval = null;

  el.promoModal.classList.add('hidden');
  el.boardStatusBanner.classList.add('hidden');

  chess.reset();
  state.snapshots = [
    {
      fen: chess.fen(),
      san: null,
      from: null,
      to: null,
      color: null,
      evalWhiteCp: 0,
      evalWhiteMate: null,
    },
  ];
  state.viewPly = 0;

  syncColorSelectors();
  setOrbState('neutral');
  setCoachSpeech(
    state.playerColor === 'black' ? t('welcomeBlack') : t('welcome'),
    state.lastBadgeState
  );
  syncBoardDisplay();

  try {
    await engine.newGame();
  } catch {
    // init error handled in bootEngine
  }

  if (state.gameId !== activeGameId) return;

  if (state.playerColor === 'black') {
    await triggerBotReply(activeGameId);
  } else if (state.coachMode) {
    void primeTurnBaselineEval(activeGameId);
  }
}

function handleUndo() {
  if (state.snapshots.length <= 1) return;
  if (state.pendingPromo) {
    closePromotionModal(null);
  }

  const wasBotThinking = state.botThinking;
  engine.cancelPendingSearches();
  state.botThinking = false;
  state.autoShapes = [];
  state.turnBaselineEval = null;
  el.boardStatusBanner.classList.add('hidden');

  const turnFull = chess.turn() === 'w' ? 'white' : 'black';
  const shouldUndoTwo =
    !wasBotThinking &&
    turnFull === state.playerColor &&
    state.snapshots.length >= 3;

  const undoCount = shouldUndoTwo ? 2 : 1;
  for (let i = 0; i < undoCount; i += 1) {
    if (chess.history().length === 0) break;
    // Prevent undoing the bot's mandatory 1st move when player is black unless restarting
    if (state.playerColor === 'black' && chess.history().length === 1) break;
    chess.undo();
    state.snapshots.pop();
  }

  state.viewPly = state.snapshots.length - 1;
  setOrbState(chess.inCheck() ? 'check' : 'neutral');
  syncBoardDisplay();

  // If after undoing it's somehow bot's turn (e.g. game ended on bot move), stay or trigger
  const nowTurn = chess.turn() === 'w' ? 'white' : 'black';
  if (nowTurn !== state.playerColor && !chess.isGameOver()) {
    void triggerBotReply(state.gameId);
  } else if (state.coachMode) {
    void primeTurnBaselineEval(state.gameId);
  }
}

function handleFlip() {
  state.orientation = state.orientation === 'white' ? 'black' : 'white';
  syncBoardDisplay();
}

function setLevel(levelId) {
  if (!ENGINE_PRESETS[levelId]) return;
  state.level = levelId;
  engine.setLevel(levelId);

  for (const btn of el.levelSelector.querySelectorAll('.seg-btn')) {
    btn.classList.toggle('is-active', btn.dataset.level === levelId);
  }
  el.mobileLevelSelect.value = levelId;
  updatePlayerBars();
}

function syncColorSelectors() {
  for (const group of [el.colorSelector, el.colorSelectorMobile]) {
    for (const btn of group.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('is-active', btn.dataset.color === state.colorPref);
    }
  }
}

function setCoachMode(enabled) {
  state.coachMode = Boolean(enabled);
  el.coachToggleDesktop.checked = state.coachMode;
  el.coachToggleMobile.checked = state.coachMode;
  setCoachSpeech(state.coachMode ? t('coachEnabledMsg') : t('coachDisabledMsg'), state.lastBadgeState);

  if (state.coachMode && !chess.isGameOver() && !state.botThinking) {
    const turnFull = chess.turn() === 'w' ? 'white' : 'black';
    if (turnFull === state.playerColor) {
      void primeTurnBaselineEval(state.gameId);
    }
  }
}

function applyLanguage(nextLang, { notifyParent = true } = {}) {
  state.lang = nextLang === 'en' ? 'en' : 'pt';
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');

  for (const btn of el.langButtons) {
    const active = btn.dataset.lang === state.lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.getAttribute('data-i18n');
    if (key) node.textContent = t(key);
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = node.getAttribute('data-i18n-placeholder');
    if (key) node.setAttribute('placeholder', t(key));
  }

  const opts = el.mobileLevelSelect.options;
  if (opts[0]) opts[0].textContent = t('lvlBeginnerFull');
  if (opts[1]) opts[1].textContent = t('lvlIntermediateFull');
  if (opts[2]) opts[2].textContent = t('lvlAdvancedFull');

  if (state.engineBackend === 'wasm') {
    el.engineStatusLine.textContent = t('engineReadyWasm');
  } else if (state.engineBackend === 'asm') {
    el.engineStatusLine.textContent = t('engineReadyAsm');
  }

  if (state.snapshots.length <= 1) {
    setCoachSpeech(state.playerColor === 'black' ? t('welcomeBlack') : t('welcome'), state.lastBadgeState);
  } else {
    setCoachSpeech(state.lastCoachText || t('welcome'), state.lastBadgeState);
  }

  checkGameOverBanner();
  updatePlayerBars();
  renderMoveLists();

  if (notifyParent && window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'ichess:lang-changed', lang: state.lang }, '*');
    } catch {
      // ignore postMessage errors
    }
  }
}

function setDrawerOpen(open) {
  el.mobileDrawer.classList.toggle('hidden', !open);
  el.mobileDrawerBackdrop.classList.toggle('hidden', !open);
}

function bindEvents() {
  for (const btn of el.langButtons) {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
  }

  window.addEventListener('message', (event) => {
    const data = event?.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'ichess:set-lang' && (data.lang === 'pt' || data.lang === 'en')) {
      applyLanguage(data.lang, { notifyParent: false });
    } else if (data.lang === 'pt' || data.lang === 'en') {
      applyLanguage(data.lang, { notifyParent: false });
    }
  });

  el.btnSound.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    el.btnSound.setAttribute('aria-pressed', sfx.enabled ? 'true' : 'false');
    el.btnSound.querySelector('.icon-sound-on')?.classList.toggle('hidden', !sfx.enabled);
    el.btnSound.querySelector('.icon-sound-off')?.classList.toggle('hidden', sfx.enabled);
  });

  for (const group of [el.colorSelector, el.colorSelectorMobile]) {
    for (const btn of group.querySelectorAll('.seg-btn')) {
      btn.addEventListener('click', () => {
        setDrawerOpen(false);
        void startNewGame(btn.dataset.color || 'white');
      });
    }
  }

  for (const btn of el.levelSelector.querySelectorAll('.seg-btn')) {
    btn.addEventListener('click', () => setLevel(btn.dataset.level || 'beginner'));
  }
  el.mobileLevelSelect.addEventListener('change', (e) => setLevel(e.target.value));

  el.coachToggleDesktop.addEventListener('change', (e) => setCoachMode(e.target.checked));
  el.coachToggleMobile.addEventListener('change', (e) => setCoachMode(e.target.checked));

  for (const evalToggle of [el.evalToggleDesktop, el.evalToggleMobile]) {
    evalToggle.addEventListener('change', (e) => {
      state.showEval = Boolean(e.target.checked);
      updateEvalVisibility();
    });
  }

  el.btnBestMove.addEventListener('click', () => void handleBestMoveHint());
  el.btnBestMoveMobile.addEventListener('click', () => void handleBestMoveHint());

  el.btnUndo.addEventListener('click', handleUndo);
  el.btnUndoMobile.addEventListener('click', handleUndo);

  el.btnFlip.addEventListener('click', handleFlip);
  el.btnFlipMobile.addEventListener('click', handleFlip);

  el.btnNew.addEventListener('click', () => void startNewGame(state.colorPref));
  el.btnNewMobile.addEventListener('click', () => void startNewGame(state.colorPref));
  el.btnStatusNew.addEventListener('click', () => void startNewGame(state.colorPref));

  el.btnNavFirst.addEventListener('click', () => goToPly(0));
  el.btnNavPrev.addEventListener('click', () => goToPly(state.viewPly - 1));
  el.btnNavNext.addEventListener('click', () => goToPly(state.viewPly + 1));
  el.btnNavLast.addEventListener('click', () => goToPly(state.snapshots.length - 1));

  el.btnNavFirstMobile.addEventListener('click', () => goToPly(0));
  el.btnNavPrevMobile.addEventListener('click', () => goToPly(state.viewPly - 1));
  el.btnNavNextMobile.addEventListener('click', () => goToPly(state.viewPly + 1));
  el.btnNavLastMobile.addEventListener('click', () => goToPly(state.snapshots.length - 1));

  el.mobileCoachBanner.addEventListener('click', () => {
    const expanded = el.mobileCoachBanner.classList.toggle('is-expanded');
    el.mobileCoachBanner.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  });

  el.btnMovesMobile.addEventListener('click', () => setDrawerOpen(true));
  el.btnCloseDrawer.addEventListener('click', () => setDrawerOpen(false));
  el.mobileDrawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

  for (const btn of el.promoModal.querySelectorAll('.promo-choice')) {
    btn.addEventListener('click', () => closePromotionModal(btn.dataset.piece || 'q'));
  }
  el.promoCancel.addEventListener('click', () => closePromotionModal(null));

  el.coachQuestionForm.addEventListener('submit', (e) => {
    e.preventDefault();
    void handleCoachQuestion(el.coachQuestionInput.value, el.coachQuestionInput);
  });

  el.coachQuestionFormMobile.addEventListener('submit', (e) => {
    e.preventDefault();
    setDrawerOpen(false);
    void handleCoachQuestion(el.coachQuestionInputMobile.value, el.coachQuestionInputMobile);
  });

  document.addEventListener('keydown', (e) => {
    if (state.pendingPromo && e.key === 'Escape') {
      closePromotionModal(null);
      return;
    }
    if (!el.mobileDrawer.classList.contains('hidden') && e.key === 'Escape') {
      setDrawerOpen(false);
      return;
    }
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
      return;
    }
    if (e.key === 'ArrowLeft') goToPly(state.viewPly - 1);
    if (e.key === 'ArrowRight') goToPly(state.viewPly + 1);
  });
}

async function boot() {
  state.snapshots = [
    {
      fen: chess.fen(),
      san: null,
      from: null,
      to: null,
      color: null,
      evalWhiteCp: 0,
      evalWhiteMate: null,
    },
  ];
  state.viewPly = 0;

  bindEvents();
  updateEvalVisibility();
  applyLanguage(state.lang, { notifyParent: false });
  syncBoardDisplay();

  try {
    const backend = await engine.init();
    state.engineBackend = backend;
    el.engineStatusLine.textContent =
      backend === 'wasm' ? t('engineReadyWasm') : t('engineReadyAsm');
  } catch (err) {
    console.error('[i.chess] Stockfish failed to initialize:', err);
    el.engineStatusLine.textContent = t('engineError');
  }

  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'ichess:ready', lang: state.lang }, '*');
    } catch {
      // ignore
    }
  }
}

void boot();
