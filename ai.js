import * as chess from './lib.js';

/**
 * Negative score is black advantage, positive is white advantage.
 */
function evaluatePosition() {
  const pieceValues = {
    [chess.PIECES.PAWN]: 1,
    [chess.PIECES.ROOK]: 5,
    [chess.PIECES.QUEEN]: 9,
    [chess.PIECES.KING]: 0,
    [chess.PIECES.BISHOP]: 3,
    [chess.PIECES.KNIGHT]: 3,
  }

  let whiteScore = 0;
  let blackScore = 0;

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = chess.get({ r: rank, f: file });
      if (!piece) continue;

      const pieceScore = pieceValues[chess.PIECE_TYPE(piece)];
      if (chess.PIECE_ISWHITE(piece)) whiteScore += pieceScore;
      else blackScore += pieceScore;
    }
  }

  return whiteScore - blackScore;
}

export function determineNextMove() {
  const moveScores = new Map();
  const moves = chess.generateLegalMoves();

  for (const move of moves) {
    chess.makeMove(move);
    const score = evaluatePosition();
    moveScores.set(move, score * (chess.isWhiteTurn ? -1 : 1));
    chess.undoMove(move);
  }

  let bestMoveScore = 0;
  let bestMove;
  for (const move of moves) {
    const score = moveScores.get(move);
    if (score > bestMoveScore) {
      bestMoveScore = score;
      bestMove = move;
    }
  }

  const nextMove = moves[Math.floor(Math.random() * moves.length)];
  return nextMove;
}
