/**
 * Serialized Stockfish UCI Web Worker wrapper for i.chess.
 * Uses single-threaded Stockfish 19 WASM (GitHub Pages compatible, no SharedArrayBuffer)
 * with automatic fallback to stockfish-19-asm.js if WASM fails to load.
 */

export const ENGINE_PRESETS = {
  beginner: {
    id: 'beginner',
    elo: '~600',
    skillLevel: 1,
    depth: 4,
    movetime: 160,
    openingMultiPvPlies: 6,
    openingMultiPv: 3,
  },
  intermediate: {
    id: 'intermediate',
    elo: '~1200',
    skillLevel: 6,
    depth: 8,
    movetime: 320,
    openingMultiPvPlies: 0,
    openingMultiPv: 1,
  },
  advanced: {
    id: 'advanced',
    elo: '~1800+',
    skillLevel: 15,
    depth: 13,
    movetime: 650,
    openingMultiPvPlies: 0,
    openingMultiPv: 1,
  },
};

const WASM_WORKER_URL = new URL('../vendor/stockfish/stockfish-19-lite-single.js', import.meta.url).href;
const ASM_WORKER_URL = new URL('../vendor/stockfish/stockfish-19-asm.js', import.meta.url).href;

function parseSideToMoveFromFen(fen) {
  const parts = String(fen || '').trim().split(/\s+/);
  return parts[1] === 'b' ? 'b' : 'w';
}

function toWhitePerspective(scoreType, scoreValue, sideToMove) {
  if (scoreType === 'mate') {
    const whiteMate = sideToMove === 'w' ? scoreValue : -scoreValue;
    return {
      whiteCp: whiteMate > 0 ? 10000 : -10000,
      whiteMate,
    };
  }
  const whiteCp = sideToMove === 'w' ? scoreValue : -scoreValue;
  return { whiteCp, whiteMate: null };
}

function parseInfoLine(line) {
  if (!line.startsWith('info ')) return null;
  const tokens = line.split(/\s+/);
  let depth = null;
  let multipv = 1;
  let scoreType = null;
  let scoreValue = null;
  let pv = [];

  for (let i = 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'depth' && tokens[i + 1]) {
      depth = Number.parseInt(tokens[i + 1], 10);
      i += 1;
    } else if (tok === 'multipv' && tokens[i + 1]) {
      multipv = Number.parseInt(tokens[i + 1], 10) || 1;
      i += 1;
    } else if (tok === 'score' && tokens[i + 1] && tokens[i + 2]) {
      const kind = tokens[i + 1];
      const val = Number.parseInt(tokens[i + 2], 10);
      if ((kind === 'cp' || kind === 'mate') && Number.isFinite(val)) {
        scoreType = kind;
        scoreValue = val;
      }
      i += 2;
    } else if (tok === 'pv') {
      pv = tokens.slice(i + 1).filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
      break;
    }
  }

  if (pv.length === 0 && scoreType === null) return null;
  return { depth, multipv, scoreType, scoreValue, pv };
}

function pickNaturalBeginnerMove(candidates) {
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const top = candidates[0];
  // Never blunder out of a forced mate or play into an immediate mate if alternatives exist
  const viable = candidates.filter((c, idx) => {
    if (idx === 0) return true;
    if (top.scoreType === 'mate' && top.scoreValue > 0) return false;
    if (c.scoreType === 'mate' && c.scoreValue < 0) return false;
    const topCp = top.scoreType === 'cp' ? top.scoreValue : 0;
    const curCp = c.scoreType === 'cp' ? c.scoreValue : -9999;
    const maxDrop = idx === 1 ? 115 : 170;
    return topCp - curCp <= maxDrop;
  });

  if (viable.length <= 1) return top;
  const roll = Math.random();
  if (roll < 0.56) return viable[0];
  if (roll < 0.86 || viable.length === 2) return viable[1];
  return viable[2];
}

export class ChessEngine {
  constructor() {
    this.worker = null;
    this.backend = null; // 'wasm' | 'asm'
    this.ready = false;
    this.currentLevel = 'beginner';
    this._appliedSkill = null;
    this._appliedMultiPv = 1;
    this._queue = Promise.resolve();
    this._listeners = new Set();
    this._activeSearchToken = 0;
    this._cancelledTokens = new Set();
    this._initPromise = null;
  }

  async init() {
    if (this.ready && this.worker) return this.backend;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      try {
        await this._bootWorker(WASM_WORKER_URL, 'wasm', 10000);
        return 'wasm';
      } catch (wasmErr) {
        console.warn('[i.chess] Stockfish WASM unavailable, falling back to asm.js:', wasmErr?.message || wasmErr);
        this.terminateWorkerOnly();
        await this._bootWorker(ASM_WORKER_URL, 'asm', 12000);
        return 'asm';
      } finally {
        this._initPromise = null;
      }
    })();

    return this._initPromise;
  }

  _bootWorker(url, backendName, timeoutMs) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let timerId = null;

      const fail = (err) => {
        if (settled) return;
        settled = true;
        if (timerId) clearTimeout(timerId);
        reject(err instanceof Error ? err : new Error(String(err)));
      };

      let worker;
      try {
        worker = new Worker(url);
      } catch (err) {
        fail(err);
        return;
      }

      this.worker = worker;
      this.backend = backendName;
      this.ready = false;

      let gotUciOk = false;

      const onBootMessage = (event) => {
        const raw = typeof event.data === 'string' ? event.data : String(event.data || '');
        const lines = raw.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (!gotUciOk && trimmed === 'uciok') {
            gotUciOk = true;
            worker.postMessage('isready');
          } else if (gotUciOk && trimmed === 'readyok') {
            if (!settled) {
              settled = true;
              if (timerId) clearTimeout(timerId);
              worker.removeEventListener('message', onBootMessage);
              this.ready = true;
              this._attachRuntimeListeners(worker);
              resolve(backendName);
            }
          }
        }
      };

      worker.addEventListener('message', onBootMessage);
      worker.addEventListener('error', (errEvent) => {
        const msg = errEvent?.message || 'Stockfish worker error';
        if (!settled) {
          fail(new Error(msg));
        }
      });

      timerId = setTimeout(() => {
        fail(new Error(`Stockfish (${backendName}) init timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      worker.postMessage('uci');
    });
  }

  _attachRuntimeListeners(worker) {
    worker.addEventListener('message', (event) => {
      const raw = typeof event.data === 'string' ? event.data : String(event.data || '');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        for (const fn of this._listeners) {
          try {
            fn(trimmed);
          } catch {
            // ignore individual listener errors
          }
        }
      }
    });
  }

  _enqueue(taskFn) {
    const run = this._queue.then(taskFn, taskFn);
    this._queue = run.catch(() => {});
    return run;
  }

  _send(cmd) {
    if (!this.worker) throw new Error('Stockfish worker is not initialized');
    this.worker.postMessage(cmd);
  }

  _waitForLine(predicate, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      let timer = null;
      const handler = (line) => {
        if (predicate(line)) {
          cleanup();
          resolve(line);
        }
      };
      const cleanup = () => {
        this._listeners.delete(handler);
        if (timer) clearTimeout(timer);
      };
      this._listeners.add(handler);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error('Stockfish response timeout'));
      }, timeoutMs);
    });
  }

  async _syncReady() {
    this._send('isready');
    await this._waitForLine((line) => line === 'readyok', 6000);
  }

  async _applyOptions(skillLevel, multiPv = 1) {
    let changed = false;
    if (this._appliedSkill !== skillLevel) {
      this._send(`setoption name Skill Level value ${skillLevel}`);
      this._appliedSkill = skillLevel;
      changed = true;
    }
    if (this._appliedMultiPv !== multiPv) {
      this._send(`setoption name MultiPV value ${multiPv}`);
      this._appliedMultiPv = multiPv;
      changed = true;
    }
    if (changed) {
      await this._syncReady();
    }
  }

  cancelPendingSearches() {
    this._activeSearchToken += 1;
    this._cancelledTokens.add(this._activeSearchToken - 1);
    if (this.worker && this.ready) {
      try {
        this._send('stop');
      } catch {
        // ignore
      }
    }
  }

  setLevel(levelId) {
    if (!ENGINE_PRESETS[levelId]) return;
    this.currentLevel = levelId;
  }

  async newGame() {
    this.cancelPendingSearches();
    return this._enqueue(async () => {
      await this.init();
      this._send('ucinewgame');
      const preset = ENGINE_PRESETS[this.currentLevel] || ENGINE_PRESETS.beginner;
      this._appliedSkill = null;
      this._appliedMultiPv = null;
      await this._applyOptions(preset.skillLevel, 1);
    });
  }

  async _runSearch({ fen, skillLevel, multiPv, depth, movetime, token }) {
    await this.init();
    if (token !== undefined && this._cancelledTokens.has(token)) {
      return { cancelled: true };
    }

    await this._applyOptions(skillLevel, multiPv);

    if (token !== undefined && this._cancelledTokens.has(token)) {
      return { cancelled: true };
    }

    const sideToMove = parseSideToMoveFromFen(fen);
    const pvMap = new Map();
    let bestLineMeta = {
      scoreType: 'cp',
      scoreValue: 0,
      pvUci: [],
      depth: 0,
    };

    return new Promise((resolve, reject) => {
      let finished = false;
      let timeoutId = null;

      const cleanup = () => {
        this._listeners.delete(onLine);
        if (timeoutId) clearTimeout(timeoutId);
      };

      const onLine = (line) => {
        if (line.startsWith('info ')) {
          const parsed = parseInfoLine(line);
          if (!parsed) return;
          const slot = parsed.multipv || 1;
          const prev = pvMap.get(slot);
          if (!prev || (parsed.depth ?? 0) >= (prev.depth ?? 0)) {
            pvMap.set(slot, {
              multipv: slot,
              depth: parsed.depth ?? 0,
              scoreType: parsed.scoreType || prev?.scoreType || 'cp',
              scoreValue: parsed.scoreValue ?? prev?.scoreValue ?? 0,
              pvUci: parsed.pv.length > 0 ? parsed.pv : prev?.pvUci || [],
            });
          }
          if (slot === 1) {
            bestLineMeta = pvMap.get(1);
          }
          return;
        }

        if (line.startsWith('bestmove ')) {
          if (finished) return;
          finished = true;
          cleanup();

          if (token !== undefined && this._cancelledTokens.has(token)) {
            resolve({ cancelled: true });
            return;
          }

          const parts = line.split(/\s+/);
          const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          const ponderIdx = parts.indexOf('ponder');
          const ponderUci =
            ponderIdx !== -1 && parts[ponderIdx + 1] && parts[ponderIdx + 1] !== '(none)'
              ? parts[ponderIdx + 1]
              : null;

          const multipvMoves = [...pvMap.values()]
            .sort((a, b) => a.multipv - b.multipv)
            .map((entry) => ({
              ...entry,
              bestMoveUci: entry.pvUci[0] || null,
            }))
            .filter((entry) => entry.bestMoveUci);

          const primary = multipvMoves[0] || bestLineMeta;
          const scoreType = primary.scoreType || 'cp';
          const scoreValue = Number.isFinite(primary.scoreValue) ? primary.scoreValue : 0;
          const { whiteCp, whiteMate } = toWhitePerspective(scoreType, scoreValue, sideToMove);

          resolve({
            cancelled: false,
            bestMoveUci,
            ponderUci,
            pvUci: primary.pvUci.length > 0 ? primary.pvUci : bestMoveUci ? [bestMoveUci] : [],
            scoreType,
            scoreValue,
            whiteCp,
            whiteMate,
            multipvMoves,
          });
        }
      };

      this._listeners.add(onLine);
      timeoutId = setTimeout(() => {
        if (finished) return;
        finished = true;
        cleanup();
        try {
          this._send('stop');
        } catch {
          // ignore
        }
        reject(new Error('Stockfish search timed out'));
      }, Math.max(5000, movetime + 4500));

      this._send(`position fen ${fen}`);
      this._send(`go depth ${depth} movetime ${movetime}`);
    });
  }

  /**
   * Compute bot move according to active difficulty preset and opening ply count.
   */
  async getBotMove(fen, levelId = this.currentLevel, plyCount = 0) {
    const preset = ENGINE_PRESETS[levelId] || ENGINE_PRESETS.beginner;
    this.currentLevel = preset.id;
    const token = ++this._activeSearchToken;

    return this._enqueue(async () => {
      const useOpeningMultiPv =
        preset.openingMultiPv > 1 && plyCount < preset.openingMultiPvPlies;
      const multiPv = useOpeningMultiPv ? preset.openingMultiPv : 1;

      const result = await this._runSearch({
        fen,
        skillLevel: preset.skillLevel,
        multiPv,
        depth: preset.depth,
        movetime: preset.movetime,
        token,
      });

      if (result.cancelled) return result;

      if (useOpeningMultiPv && result.multipvMoves.length > 1) {
        const chosen = pickNaturalBeginnerMove(result.multipvMoves);
        if (chosen && chosen.bestMoveUci) {
          const sideToMove = parseSideToMoveFromFen(fen);
          const { whiteCp, whiteMate } = toWhitePerspective(
            chosen.scoreType,
            chosen.scoreValue,
            sideToMove
          );
          return {
            ...result,
            bestMoveUci: chosen.bestMoveUci,
            ponderUci: chosen.pvUci[1] || null,
            pvUci: chosen.pvUci,
            scoreType: chosen.scoreType,
            scoreValue: chosen.scoreValue,
            whiteCp,
            whiteMate,
          };
        }
      }

      return result;
    });
  }

  /**
   * Analyze best move at full strength (Skill Level 20, depth 12, movetime 450ms),
   * then restore the player's selected bot preset.
   */
  async analyzeBestMove(fen) {
    return this._enqueue(async () => {
      const result = await this._runSearch({
        fen,
        skillLevel: 20,
        multiPv: 1,
        depth: 12,
        movetime: 450,
      });

      const activePreset = ENGINE_PRESETS[this.currentLevel] || ENGINE_PRESETS.beginner;
      await this._applyOptions(activePreset.skillLevel, 1);

      return {
        bestMoveUci: result.bestMoveUci,
        ponderUci: result.ponderUci,
        pvUci: result.pvUci,
        scoreType: result.scoreType,
        scoreValue: result.scoreValue,
        whiteCp: result.whiteCp,
        whiteMate: result.whiteMate,
      };
    });
  }

  /**
   * Lightweight serialized evaluation for eval bar / blunder deltaCp calculation.
   */
  async evaluatePosition(fen, { depth = 9, movetime = 220 } = {}) {
    return this._enqueue(async () => {
      const result = await this._runSearch({
        fen,
        skillLevel: 20,
        multiPv: 1,
        depth,
        movetime,
      });

      const activePreset = ENGINE_PRESETS[this.currentLevel] || ENGINE_PRESETS.beginner;
      await this._applyOptions(activePreset.skillLevel, 1);

      return {
        bestMoveUci: result.bestMoveUci,
        ponderUci: result.ponderUci,
        pvUci: result.pvUci,
        scoreType: result.scoreType,
        scoreValue: result.scoreValue,
        whiteCp: result.whiteCp,
        whiteMate: result.whiteMate,
      };
    });
  }

  terminateWorkerOnly() {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    this.ready = false;
  }

  destroy() {
    this.cancelPendingSearches();
    this._listeners.clear();
    this.terminateWorkerOnly();
  }
}
