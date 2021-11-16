const STARTING_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// TODO: encode pieces in 64 bit number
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

let board = [];

let isWhiteTurn = true;

/**
 * @param {string} fen
 */
function init(fen) {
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
      const isWhite = /[a-z]/.test(char);
      const type = PIECES_BY_SHORTHAND[char.toLowerCase()];
      board[rank][file] = { isWhite, type };
      if (type === PIECES.PAWN) {
        board[rank][file].enPassantVulnerable = false;
      }
      file += 1;
    }
  }

  isWhiteTurn = next === 'w';
}

const moveStack = [];
let squaresUnderAttackByWhite = [];
let squaresUnderAttackByBlack = [];

function makeMove(move) {
  const { from, to } = move;
  const fromPiece = board[from.r][from.f];
  if (!fromPiece) throw new Error('invalid move');

  const toPiece = board[to.r][to.f];
  if (toPiece && toPiece.isWhite === fromPiece.isWhite) throw new Error('invalid move');

  squaresUnderAttackByWhite = [];
  squaresUnderAttackByBlack = [];
  moveStack.push({ move, from: board[from.r][from.f], to: board[to.r][to.f], squaresUnderAttackByWhite, squaresUnderAttackByBlack });
  board[to.r][to.f] = board[from.r][from.f];
  board[from.r][from.f] = null;

  for (const move of generateMoves(true)) {
    squaresUnderAttackByWhite.push(move.to);
  }

  for (const move of generateMoves(false)) {
    squaresUnderAttackByBlack.push(move.to);
  }
}

function undoMove(move) {
  const moveState = moveStack.pop();
  if (moveState.move !== move) throw new Error('unexpected undo');

  const { from, to } = moveState.move;
  board[from.r][from.f] = moveState.from;
  board[to.r][to.f] = moveState.to;
  squaresUnderAttackByWhite = moveState.squaresUnderAttackByWhite;
  squaresUnderAttackByBlack = moveState.squaresUnderAttackByBlack;
}

function isUnderAttack(square, byWhite) {
  const underAttack = byWhite ? squaresUnderAttackByWhite : squaresUnderAttackByBlack;
  for (const { r, f } of underAttack) {
    if (square.r === r && square.f === f) return true;
  }
  return false;
}

function generateMoves(forWhite) {
  const moves = [];
  const pawnDir = forWhite ? 1 : -1;
  const pawnStartingRank = forWhite ? 1 : 6;
  const pawnPromotionRank = forWhite ? 7 : 0;

  function isInBounds(loc) {
    if (loc.f < 0 || loc.f >= 8) return false;
    if (loc.r < 0 || loc.r >= 8) return false;
    return true;
  }

  // Only used for pawns.
  function addMoveIfCapture({ from, to }) {
    if (!isInBounds(to)) return;

    const piece = board[to.r][to.f];
    if (!piece) return;
    if (piece.isWhite === forWhite) return;

    moves.push({ from, to, pieceState: { enPassantVulnerable: false } });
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

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece || piece.isWhite !== forWhite) continue;

      const from = { r: rank, f: file };
      if (piece.type === PIECES.PAWN) {
        if (isInBounds({ r: rank + pawnDir, f: file }) && !board[rank + pawnDir][file]) {
          if (rank + pawnDir === pawnPromotionRank) {
            for (let pieceType of Object.values(PIECES)) {
              moves.push({
                from,
                to: { r: rank + pawnDir, f: file },
                // TODO handle promotion
                promotion: pieceType,
                pieceState: { enPassantVulnerable: false },
              });
            }
          } else {
            moves.push({
              from,
              to: { r: rank + pawnDir, f: file },
              pieceState: { enPassantVulnerable: false },
            });
          }
        }

        if (rank === pawnStartingRank && isInBounds({ r: rank + pawnDir * 2, f: file }) && !board[rank + pawnDir][file] && !board[rank + pawnDir * 2][file]) {
          moves.push({
            from,
            to: { r: rank + pawnDir * 2, f: file },
            // TODO
            pieceState: { enPassantVulnerable: true },
          });
        }

        addMoveIfCapture({ from, to: { r: rank + pawnDir, f: file - 1 } });
        addMoveIfCapture({ from, to: { r: rank + pawnDir, f: file + 1 } });
      } else if (piece.type === PIECES.KING) {
        tryDirections(from, ALL_DIRECTIONS, 1);
        // TODO castling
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
  return isUnderAttack(kingSquare, !forWhite);
}

function generateLegalMoves() {
  const moveScores = new Map();

  const legalMoves = generateMoves(isWhiteTurn).filter((move) => {
    makeMove(move);
    const putsKingInCheck = isKingInCheck(isWhiteTurn);
    if (!putsKingInCheck) {
      moveScores.set(move, evaluatePosition());
    }
    undoMove(move);

    return !putsKingInCheck;
  });

  legalMoves.sort((a, b) => moveScores.get(b) - moveScores.get(a));

  return legalMoves;
}

function draw() {
  let str = '';

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece) {
        str += '.';
        continue;
      }

      const char = SHORTHAND_BY_PIECE[piece.type];
      if (piece.isWhite) str += char;
      else str += char.toUpperCase();
    }

    str += '\n';
  }

  console.log(str);
}

function main() {
  init(STARTING_POSITION);
  draw();

  setInterval(() => {
    const moves = generateLegalMoves();
    if (moves.length === 0) {
      const result = isKingInCheck(isWhiteTurn) ? `${isWhiteTurn ? 'black' : 'white'} wins` : 'draw';
      console.log({ result, isWhiteTurn });
      process.exit(0);
    }

    const nextMove = moves[Math.floor(Math.random() * moves.length)];
    makeMove(nextMove);
    draw();
    isWhiteTurn = !isWhiteTurn;
  }, 10);
}

/**
 * @param {number} depth number of moves (1st by white, 2nd by black...)
 */
function countAllMoves(depth) {
  if (depth === 0) return 1;

  let sum = 0;
  const moves = generateLegalMoves();

  for (const move of moves) {
    makeMove(move);
    isWhiteTurn = !isWhiteTurn;
    sum += countAllMoves(depth - 1);
    undoMove(move);
    isWhiteTurn = !isWhiteTurn;
  }

  return sum;
}

function test() {
  for (let i = 0; i <= 8; i++) {
    init(STARTING_POSITION);
    const numMoves = countAllMoves(i);
    console.log(`depth: ${i}, num moves: ${numMoves}`);
  }

  // 1	20
  // 2	400
  // 3	8,902
  // 4	197,281 --- good to here.
  // 5	4,865,609
  // 6	119,060,324
  // 7	3,195,901,860
  // 8	84,998,978,956
  // 9	2,439,530,234,167
  // 10	69,352,859,712,417
  // 11	2,097,651,003,696,806
  // 12	62,854,969,236,701,747
  // 13	1,981,066,775,000,396,239
}

// main();
test();
