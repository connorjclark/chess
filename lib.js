// https://www.chessprogramming.org/
// TODO: encode pieces in 64 bit number
// TODO: moves, plys

const STARTING_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECES = {
  ROOK: 0,
  KNIGHT: 1,
  BISHOP: 2,
  QUEEN: 3,
  KING: 4,
  PAWN: 5,
};

const PIECES_BY_SHORTHAND = {
  r: PIECES.ROOK,
  n: PIECES.KNIGHT,
  b: PIECES.BISHOP,
  q: PIECES.QUEEN,
  k: PIECES.KING,
  p: PIECES.PAWN,
};
const SHORTHAND_BY_PIECE = {};
for (const [short, pieces] of Object.entries(PIECES_BY_SHORTHAND)) {
  SHORTHAND_BY_PIECE[pieces] = short;
}

const ORTHOGONAL_DIRECTIONS = [
  { r: -1, f: 0 },
  { r: 1, f: 0 },
  { r: 0, f: -1 },
  { r: 0, f: 1 },
];

const DIAGONAL_DIRECTIONS = [
  { r: -1, f: -1 },
  { r: -1, f: 1 },
  { r: 1, f: -1 },
  { r: 1, f: 1 },
];

const ALL_DIRECTIONS = [
  ...ORTHOGONAL_DIRECTIONS,
  ...DIAGONAL_DIRECTIONS,
];

const INITIAL_STATE = {
  enPassantSquare: null,
  // true if still possible.
  whiteCastlingQueenside: true,
  whiteCastlingKingside: true,
  blackCastlingQueenside: true,
  blackCastlingKingside: true,
}

let board = [];
let state = { ...INITIAL_STATE };

let isWhiteTurn = true;

/**
 * @param {string} fen
 */
function init(fen = STARTING_POSITION) {
  state = { ...INITIAL_STATE };

  const [piecePositions, next, castling, enPassant, halfMoveClock, fullMoveClock] = fen.split(' ')

  for (let rank = 0; rank < 8; rank++) {
    board[rank] = [];
    for (let file = 0; file < 8; file++) {
      board[rank][file] = null;
    }
  }

  let rank = 0;
  let file = 0;
  for (const char of piecePositions) {
    if (/\d/.test(char)) {
      file += Number(char);
    } else if (char === '/') {
      file = 0;
      rank += 1;
    } else {
      const isWhite = /[A-Z]/.test(char);
      const type = PIECES_BY_SHORTHAND[char.toLowerCase()];
      board[7 - rank][file] = { isWhite, type };
      file += 1;
    }
  }

  isWhiteTurn = next === 'w';

  if (!castling.includes('Q')) state.whiteCastlingQueenside = false;
  if (!castling.includes('K')) state.whiteCastlingKingside = false;
  if (!castling.includes('q')) state.blackCastlingQueenside = false;
  if (!castling.includes('k')) state.blackCastlingKingside = false;

  if (enPassant !== '-') {
    state.enPassantSquare = parseSquareString(enPassant);
  }

  moveStack = [];
  determineSquaresUnderAttack();
}

function determineSquaresUnderAttack() {
  squaresUnderAttackByWhite = [];
  for (const move of generateMoves(true, { determineAttackingOnly: true })) {
    squaresUnderAttackByWhite.push(move.to);
  }

  squaresUnderAttackByBlack = [];
  for (const move of generateMoves(false, { determineAttackingOnly: true })) {
    squaresUnderAttackByBlack.push(move.to);
  }
}

function encodeFEN() {
  let pieces = '';
  let blank = 0;
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[7 - rank][file];

      if (piece) {
        if (blank) {
          pieces += blank;
        }
        pieces += pieceToStringSingleChar(piece);
        blank = 0;
      } else {
        blank += 1;
      }
    }

    if (blank) {
      pieces += blank;
      blank = 0;
    }
    if (rank !== 7) pieces += '/';
  }

  return [
    pieces,
    isWhiteTurn ? 'w' : 'b',
    [
      state.whiteCastlingKingside ? 'K' : '',
      state.whiteCastlingQueenside ? 'Q' : '',
      state.blackCastlingKingside ? 'k' : '',
      state.blackCastlingQueenside ? 'q' : '',
    ].join('') || '-',
    state.enPassantSquare ? squareToString(state.enPassantSquare) : '-',
    '0', // TODO
    '1', // TODO
  ].join(' ');
}

// b2 -> {r, f}
function parseSquareString(text) {
  return {
    r: Number(text[1]) - 1,
    f: text[0].charCodeAt(0) - 'a'.charCodeAt(0),
  }
}

let moveStack = [];
let squaresUnderAttackByWhite = [];
let squaresUnderAttackByBlack = [];

function makeMove(move) {
  const { from, to, capture, secondaryFrom, secondaryTo, promotion } = move;
  const fromPiece = board[from.r][from.f];
  if (!fromPiece) {
    console.error(draw());
    console.error(encodeFEN());
    console.error(moveToString(move));
    throw new Error('invalid move');
  }

  const toPiece = board[to.r][to.f];
  if (toPiece && toPiece.isWhite === fromPiece.isWhite) {
    console.error(draw());
    console.error(encodeFEN());
    console.error(moveToString(move));
    throw new Error('invalid move');
  }

  let stateChange = move.stateChange;

  if (fromPiece.type === PIECES.PAWN && Math.abs(from.r - to.r) === 2) {
    stateChange = stateChange || {};
    stateChange.enPassantSquare = { r: (from.r + to.r) / 2, f: from.f };
  } else if (state.enPassantSquare) {
    stateChange = stateChange || {};
    stateChange.enPassantSquare = null;
  }

  if (fromPiece.type === PIECES.KING) {
    if (isWhiteTurn && (state.whiteCastlingKingside || state.whiteCastlingQueenside)) {
      stateChange = stateChange || {};
      stateChange.whiteCastlingKingside = false;
      stateChange.whiteCastlingQueenside = false;
    } else if (!isWhiteTurn && (state.blackCastlingKingside || state.blackCastlingQueenside)) {
      stateChange = stateChange || {};
      stateChange.blackCastlingKingside = false;
      stateChange.blackCastlingQueenside = false;
    }
  }

  if (fromPiece.type === PIECES.ROOK) {
    if (isWhiteTurn && from.f === 0 && state.whiteCastlingQueenside) {
      stateChange = stateChange || {};
      stateChange.whiteCastlingQueenside = false;
    } else if (isWhiteTurn && from.f === 7 && state.whiteCastlingKingside) {
      stateChange = stateChange || {};
      stateChange.whiteCastlingKingside = false;
    } else if (!isWhiteTurn && from.f === 0 && state.blackCastlingQueenside) {
      stateChange = stateChange || {};
      stateChange.blackCastlingQueenside = false;
    } else if (!isWhiteTurn && from.f === 7 && state.blackCastlingKingside) {
      stateChange = stateChange || {};
      stateChange.blackCastlingKingside = false;
    }
  }

  moveStack.push({
    move,
    from: board[from.r][from.f],
    to: board[to.r][to.f],
    secondaryFrom: secondaryFrom ? board[secondaryFrom.r][secondaryFrom.f] : null,
    secondaryTo: secondaryTo ? board[secondaryTo.r][secondaryTo.f] : null,
    captured: capture ? board[capture.r][capture.f] : null,
    squaresUnderAttackByWhite,
    squaresUnderAttackByBlack,
    state,
  });
  if (promotion !== undefined) {
    board[to.r][to.f] = { type: promotion, isWhite: isWhiteTurn };
  } else {
    board[to.r][to.f] = board[from.r][from.f];
  }
  board[from.r][from.f] = null;
  if (secondaryFrom && secondaryTo) {
    board[secondaryTo.r][secondaryTo.f] = board[secondaryFrom.r][secondaryFrom.f];
    board[secondaryFrom.r][secondaryFrom.f] = null;
  }
  if (capture) board[capture.r][capture.f] = null;
  if (stateChange) state = { ...state, ...stateChange };

  determineSquaresUnderAttack();
}

function undoMove(move) {
  const moveState = moveStack.pop();
  if (moveState.move !== move) throw new Error('unexpected undo');

  const { from, to, capture, secondaryFrom, secondaryTo } = move;
  board[from.r][from.f] = moveState.from;
  board[to.r][to.f] = moveState.to;
  if (moveState.captured) board[capture.r][capture.f] = moveState.captured;
  if (secondaryFrom && secondaryTo) {
    board[secondaryFrom.r][secondaryFrom.f] = moveState.secondaryFrom;
    board[secondaryTo.r][secondaryTo.f] = moveState.secondaryTo;
  }
  squaresUnderAttackByWhite = moveState.squaresUnderAttackByWhite;
  squaresUnderAttackByBlack = moveState.squaresUnderAttackByBlack;
  state = moveState.state;
}

function isUnderAttack(square, byWhite) {
  const underAttack = byWhite ? squaresUnderAttackByWhite : squaresUnderAttackByBlack;
  for (const { r, f } of underAttack) {
    if (square.r === r && square.f === f) return true;
  }
  return false;
}

function generateMoves(forWhite, opts = {}) {
  const moves = [];
  const pawnDir = forWhite ? 1 : -1;
  const pawnStartingRank = forWhite ? 1 : 6;
  const pawnPromotionRank = forWhite ? 7 : 0;
  const pawnEnPassantAttackRank = pawnStartingRank + pawnDir * 3;

  function isInBounds(loc) {
    if (loc.f < 0 || loc.f >= 8) return false;
    if (loc.r < 0 || loc.r >= 8) return false;
    return true;
  }

  function addMoveIfPawnCapture({ from, to }) {
    if (!isInBounds(to)) return;

    const requireCapture = !opts.determineAttackingOnly;
    const piece = board[to.r][to.f];
    if (requireCapture) {
      if (!piece) return;
      if (piece.isWhite === forWhite) return;
    }

    if (to.r === 0 || to.r === 7) {
      for (let pieceType of Object.values(PIECES)) {
        if (pieceType === PIECES.PAWN || pieceType === PIECES.KING) continue;

        moves.push({
          from,
          to,
          promotion: pieceType,
        });
      }
    } else {
      moves.push({ from, to });
    }
  }

  function addMoveIfPawnCaptureEnPassant({ from, capture }) {
    if (!isInBounds(capture)) return;

    const to = { r: from.r + pawnDir, f: state.enPassantSquare.f };

    const piece = board[capture.r][capture.f];
    if (!piece) return;
    if (piece.isWhite === forWhite) return;
    if (piece.type !== PIECES.PAWN) return;

    moves.push({ from, to, capture });
  }

  /**
   * @param {SquarePoint} from
   * @param {SquarePoint[]} directions
   * @param {number} distance
   */
  function tryDirections(from, directions, distance) {
    for (const dir of directions) {
      for (let i = 1; i <= distance; i++) {
        const to = { r: from.r + dir.r * i, f: from.f + dir.f * i };
        if (!isInBounds(to)) break;

        const piece = board[to.r][to.f];

        if (!piece) {
          moves.push({ from, to });
          continue;
        }

        if (piece.isWhite === forWhite) break;

        moves.push({ from, to });
        break;
      }
    }
  }

  function tryCastling(kingSquare) {
    // The king has not previously moved;
    // Your chosen rook has not previously moved;
    const queenside =
      (forWhite ? state.whiteCastlingQueenside : state.blackCastlingQueenside) &&
      board[kingSquare.r][0]?.type === PIECES.ROOK && board[kingSquare.r][0]?.isWhite === forWhite;
    const kingside =
      (forWhite ? state.whiteCastlingKingside : state.blackCastlingKingside) &&
      board[kingSquare.r][7]?.type === PIECES.ROOK && board[kingSquare.r][7]?.isWhite === forWhite;
    if (!queenside && !kingside) return;

    // The king is not currently in check;
    if (isUnderAttack(kingSquare, !forWhite)) return;

    function trySide(castlingSquare) {
      const dir = kingSquare.f - castlingSquare.f > 0 ? -1 : 1;
      const to = { f: kingSquare.f + dir * 2, r: kingSquare.r };

      // There must be no pieces between the king and the chosen rook;
      for (let i = kingSquare.f + dir; i >= 1 && i < 7; i += dir) {
        if (board[kingSquare.r][i]) return;
      }

      // Your king must not pass through a square that is under attack by enemy pieces;
      for (let i = kingSquare.f + dir; i !== to.f; i += dir) {
        if (isUnderAttack({ f: i, r: kingSquare.r }, !forWhite)) return;
      }

      // The king must not end up in check.
      if (isUnderAttack(to, !forWhite)) return;

      const stateChange = forWhite ?
        { whiteCastlingQueenside: false, whiteCastlingKingside: false } :
        { blackCastlingQueenside: false, blackCastlingKingside: false };
      moves.push({
        from: kingSquare,
        to: { f: kingSquare.f + dir * 2, r: kingSquare.r },
        stateChange,
        secondaryFrom: castlingSquare,
        secondaryTo: { f: kingSquare.f + dir, r: kingSquare.r },
      });
    }

    if (queenside) trySide({ f: 0, r: kingSquare.r });
    if (kingside) trySide({ f: 7, r: kingSquare.r });
  }

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece || piece.isWhite !== forWhite) continue;

      const from = { r: rank, f: file };
      if (piece.type === PIECES.PAWN) {
        if (!opts.determineAttackingOnly) {
          if (isInBounds({ r: rank + pawnDir, f: file }) && !board[rank + pawnDir][file]) {
            if (rank + pawnDir === pawnPromotionRank) {
              for (let pieceType of Object.values(PIECES)) {
                if (pieceType === PIECES.PAWN || pieceType === PIECES.KING) continue;
  
                moves.push({
                  from,
                  to: { r: rank + pawnDir, f: file },
                  promotion: pieceType,
                });
              }
            } else {
              moves.push({
                from,
                to: { r: rank + pawnDir, f: file },
              });
            }
          }
          
          if (rank === pawnStartingRank && isInBounds({ r: rank + pawnDir * 2, f: file }) && !board[rank + pawnDir][file] && !board[rank + pawnDir * 2][file]) {
            moves.push({
              from,
              to: { r: rank + pawnDir * 2, f: file },
            });
          }
        }

        addMoveIfPawnCapture({ from, to: { r: rank + pawnDir, f: file - 1 } });
        addMoveIfPawnCapture({ from, to: { r: rank + pawnDir, f: file + 1 } });

        const enPassantFileDiff =
          state.enPassantSquare && Math.abs(state.enPassantSquare.f - file);
        if (rank == pawnEnPassantAttackRank && enPassantFileDiff === 1) {
          addMoveIfPawnCaptureEnPassant({
            from,
            capture: { r: rank, f: state.enPassantSquare.f },
          });
        }
      } else if (piece.type === PIECES.KING) {
        tryDirections(from, ALL_DIRECTIONS, 1);
        tryCastling(from);
      } else if (piece.type === PIECES.BISHOP) {
        tryDirections(from, DIAGONAL_DIRECTIONS, 8);
      } else if (piece.type === PIECES.QUEEN) {
        tryDirections(from, ALL_DIRECTIONS, 8);
      } else if (piece.type === PIECES.ROOK) {
        tryDirections(from, ORTHOGONAL_DIRECTIONS, 8);
      } else if (piece.type === PIECES.KNIGHT) {
        tryDirections(from, [
          { r: -2, f: -1 },
          { r: -2, f: 1 },
          { r: 2, f: -1 },
          { r: 2, f: 1 },
          { r: -1, f: -2 },
          { r: -1, f: 2 },
          { r: 1, f: -2 },
          { r: 1, f: 2 },
        ], 1);
      }
    }
  }

  return moves;
}

/**
 * Negative score is black advantage, positive is white advantage.
 */
function evaluatePosition() {
  const pieceValues = {
    [PIECES.PAWN]: 1,
    [PIECES.ROOK]: 5,
    [PIECES.QUEEN]: 9,
    [PIECES.KING]: 0,
    [PIECES.BISHOP]: 3,
    [PIECES.KNIGHT]: 3,
  }

  let whiteScore = 0;
  let blackScore = 0;

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece) continue;

      const pieceScore = pieceValues[piece.type];
      if (piece.isWhite) whiteScore += pieceScore;
      else blackScore += pieceScore;
    }
  }

  return whiteScore - blackScore;
}

function findPiece(type, forWhite) {
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece) continue;

      if (piece.type === type && piece.isWhite === forWhite) {
        return { r: rank, f: file };
      }
    }
  }
}

function isKingInCheck(forWhite) {
  const kingSquare = findPiece(PIECES.KING, forWhite);
  return kingSquare && isUnderAttack(kingSquare, !forWhite);
}

function generateLegalMoves(sortByEvaluator = false) {
  const moveScores = new Map();

  const legalMoves = generateMoves(isWhiteTurn).filter((move) => {
    let isLegal = true;

    // King can't move to a square that is under attack.
    if (board[move.from.r][move.from.f]?.type === PIECES.KING && isUnderAttack(move.to, !isWhiteTurn)) {
      isLegal = false;
    } else if (isLegal) {
      // Can't make a move that would result in a check.
      // AKA can't move absolutely pinned pieces.
      makeMove(move);
      const putsKingInCheck = isKingInCheck(isWhiteTurn);
      if (putsKingInCheck) isLegal = false;
      if (sortByEvaluator && !putsKingInCheck) {
        moveScores.set(move, evaluatePosition());
      }
      undoMove(move);
    }

    return isLegal;
  });

  if (sortByEvaluator) {
    // Return best moves for current player first.
    if (isWhiteTurn) {
      legalMoves.sort((a, b) => moveScores.get(b) - moveScores.get(a));
    } else {
      legalMoves.sort((a, b) => moveScores.get(a) - moveScores.get(b));
    }
  }

  return legalMoves;
}

function squareToString(square) {
  const file = String.fromCharCode('a'.charCodeAt(0) + square.f);
  return `${file}${square.r + 1}`;
}

function moveToString(move) {
  const promotion = move.promotion !== undefined ? SHORTHAND_BY_PIECE[move.promotion] : '';
  return `${squareToString(move.from)}${squareToString(move.to)}${promotion}`;
}

function pieceToStringSingleChar(piece) {
  const char = SHORTHAND_BY_PIECE[piece.type];
  if (piece.isWhite) return char.toUpperCase();
  return char;
}

function draw(enableFormatting = true) {
  let str = '';
  const underline = enableFormatting ? '\x1b[4m' : '';
  const bg = enableFormatting ? '\x1b[40;47;30m' : '';
  const reset = enableFormatting ? '\x1b[0m' : '';
  const lastMove = moveStack[moveStack.length - 1]?.move;

  str += `  ${underline}abcdefgh${reset}\n`;

  for (let rank = 7; rank >= 0; rank--) {
    for (let file = -1; file < 8; file++) {
      if (file === -1) {
        str += (rank + 1) + ' ';
        continue;
      }

      const matches = lastMove &&
        ((lastMove.from.r === rank && lastMove.from.f === file) || (lastMove.to.r === rank && lastMove.to.f === file))
      if (matches) str += bg;

      const piece = board[rank][file];
      if (!piece) {
        str += '.';
      } else {
        str += pieceToStringSingleChar(piece);
      }

      if (matches) str += reset;
    }

    str += '\n';
  }

  return str;
}

function toggleTurn() {
  isWhiteTurn = !isWhiteTurn;
}

export {
  STARTING_POSITION,
  PIECES,
  PIECES_BY_SHORTHAND,
  SHORTHAND_BY_PIECE,
  init,
  draw,
  makeMove,
  undoMove,
  generateMoves,
  generateLegalMoves,
  squareToString,
  moveToString,
  parseSquareString,
  pieceToStringSingleChar,
  isKingInCheck,
  state,
  board,
  isWhiteTurn,
  toggleTurn,
  encodeFEN,
};
