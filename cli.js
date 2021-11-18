import * as chess from './lib.js';
import * as perft from './perft.js';

function main() {
  const args = {};
  for (let i = 3; i < process.argv.length; i++) {
    let key = process.argv[i];
    let value = true;
    if (key.startsWith('--')) {
      key = key.replace('--', '');
      if (process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) {
        value = process.argv[++i];
      }
    }

    args[key] = value;
  }

  const command = process.argv[2] || 'play';
  const position = args.position || chess.STARTING_POSITION;

  if (command === 'play') {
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
  } else if (command === 'perft') {
    const depth = args.depth !== undefined ? Number(args.depth) : 4;
    if (args.bisect) {
      perft.bisect(position, depth);
    } else if (args.depth !== undefined) {
      chess.init(position);
      const counts = perft.countAllMoves(depth);
      console.log(`depth: ${depth} ${JSON.stringify(counts, null, 2)}`);
    } else {
      perft.test();
    }
  } else if (command === 'perft-bisect-utility') {
    // For usage by perftree.

    chess.init(args.position);
    const moves = typeof args.moves === 'string' ? args.moves : '';
    for (const moveStr of moves.trim().split(' ')) {
      if (!moveStr) continue;

      const move = {
        from: chess.parseSquareString(moveStr.substr(0, 2)),
        to: chess.parseSquareString(moveStr.substr(2, 2)),
      };
      if (moveStr[4]) move.promotion = chess.PIECES_BY_SHORTHAND[moveStr[4]]
      chess.makeMove(move);
      chess.toggleTurn();
    }
    const fen = chess.encodeFEN();
    const counts = perft.countAllMoves(args.depth);

    for (const [rootMove, rootMoveCounts] of Object.entries(counts.byRootMove)) {
      console.log(rootMove, rootMoveCounts.total);
    }

    console.log();
    console.log(counts.total);
    console.error(fen);
  }
}

main();
