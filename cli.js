import * as chess from './lib.js';

function main() {
  const position = process.argv[2];
  chess.init(position);
  chess.draw();

  setInterval(() => {
    const moves = chess.generateLegalMoves(true);
    if (moves.length === 0) {
      const result = chess.isKingInCheck(chess.isWhiteTurn) ? `${chess.isWhiteTurn ? 'black' : 'white'} wins` : 'draw';
      console.log({ result, isWhiteTurn: chess.isWhiteTurn });
      process.exit(0);
    }

    // const nextMove = moves[Math.floor(Math.random() * moves.length)];
    const nextMove = moves[0];
    chess.makeMove(nextMove);
    console.log(chess.draw());
    chess.toggleTurn();
  }, 300);
}

main();
