import { execFileSync } from 'child_process';
import * as chess from './lib.js';

/**
 * @param {number} depth number of moves (1st by white, 2nd by black...)
 */
function countAllMoves(depth) {
  const zeroCounts = { total: 0, captures: 0, checks: 0, checkmates: 0 };
  const counts = { ...zeroCounts, byRootMove: {} };

  function impl(currentDepth, rootMoveKey_) {
    // TODO: need faster checkmate test.
    // const moves = chess.generateLegalMoves();
    // if (moves.length === 0 && chess.isKingInCheck(chess.isWhiteTurn)) {
    //   counts.checkmates += 1;
    // }

    if (currentDepth === 0) {
      counts.total += 1;
      if (rootMoveKey_) counts.byRootMove[rootMoveKey_].total += 1;
      return;
    }

    const moves = chess.generateLegalMoves();
    for (const move of moves) {
      const rootMoveKey = rootMoveKey_ || chess.moveToString(move);
      counts.byRootMove[rootMoveKey] = counts.byRootMove[rootMoveKey] || { ...zeroCounts };

      if (chess.board[move.to.r][move.to.f] || move.capture) {
        counts.captures += 1;
        counts.byRootMove[rootMoveKey].captures += 1;
      }

      chess.makeMove(move);

      if (chess.isKingInCheck(!chess.isWhiteTurn)) {
        counts.checks += 1;
        counts.byRootMove[rootMoveKey].checks += 1;
      }

      chess.toggleTurn();
      impl(currentDepth - 1, rootMoveKey);
      chess.undoMove(move);
      chess.toggleTurn();
    }
  }

  impl(depth);
  return counts;
}

// https://www.chessprogramming.org/Perft_Results
// https://sites.google.com/site/numptychess/perft
function test() {
  for (let i = 0; i <= 5; i++) {
    chess.init();
    const counts = countAllMoves(i);
    console.log(`depth: ${i} ${JSON.stringify({ ...counts, byRootMove: undefined }, null, 2)}`);
  }

  // 1	20
  // 2	400
  // 3	8,902
  // 4	197,281
  // 5	4,865,609 --- good to here.
  // 6	119,060,324
  // 7	3,195,901,860
  // 8	84,998,978,956
  // 9	2,439,530,234,167
  // 10	69,352,859,712,417
  // 11	2,097,651,003,696,806
  // 12	62,854,969,236,701,747
  // 13	1,981,066,775,000,396,239
}

/**
 * Use a different chess engine to find misaccuracies.
 * @param {string} position
 * @param {number} depth
 */
function bisect(position, depth) {
  function getExpectedPerfNumber(position, depth) {
    const output = execFileSync('go', [
      'run',
      './perft',
      'pos',
      '-p', position,
      '-d', depth,
    ], {
      cwd: '/Users/connorclark/tools/MtM',
      encoding: 'utf-8',
    });
    return Number(output.match(/expanded = (\d+)/)[1]);
  }

  function getPossibleMoves(position) {
    const output = execFileSync('go', [
      'run',
      './perft',
      'moves',
      '-p', position,
    ], {
      cwd: '/Users/connorclark/tools/MtM',
      encoding: 'utf-8',
    });
    return output.trim().split(' ').map(text => {
      const move = {
        from: chess.parseSquareString(text.substr(0, 2)),
        to: chess.parseSquareString(text.substr(2, 2)),
      };
      if (text[4]) move.promotion = chess.PIECES_BY_SHORTHAND[text[4].toLowerCase()];
      return move;
    });
  }

  const expectedPerftNumber = getExpectedPerfNumber(position, depth);
  const possibleMoves = getPossibleMoves(position);

  console.log({ position, depth, expectedPerftNumber });
  console.log('root moves:');
  console.log(possibleMoves.map(chess.moveToString).sort());

  chess.init(position);
  console.log(chess.draw());
  const actualPerftStats = countAllMoves(depth);
  const actualPerftNumber = actualPerftStats.total;

  if (depth === 0) {
    if (expectedPerftNumber !== actualPerftNumber) throw new Error('what?');
    return true;
  }

  if (expectedPerftNumber !== actualPerftNumber) {
    // First, check if both engines agree on the available moves.
    for (const move of possibleMoves) {
      if (!actualPerftStats.byRootMove[chess.moveToString(move)]) {
        throw new Error('our engine did not produce this expected move: ' + chess.moveToString(move));
      }
    }
    if (possibleMoves.length !== Object.keys(actualPerftStats.byRootMove).length) {
      const ourMoves = chess.generateLegalMoves();
      for (const move of ourMoves) {
        if (!possibleMoves.some(m => chess.moveToString(m) === chess.moveToString(move))) {
          throw new Error('our engine produced an extra move: ' + chess.moveToString(move));
        }
      }
      throw new Error('root moves do not agree in some way');
    }

    // Next, find which root move contains the disagreement.
    console.log({ actualPerftNumber });

    let badRootMove;
    for (const move of possibleMoves) {
      console.log('try ' + chess.moveToString(move));
      chess.makeMove(move);
      chess.toggleTurn();
      const newPosition = chess.encodeFEN();
      const expected = getExpectedPerfNumber(newPosition, depth - 1);
      const actual = actualPerftStats.byRootMove[chess.moveToString(move)].total;
      chess.undoMove(move);
      chess.toggleTurn();

      if (expected !== actual) {
        console.log({ move: chess.moveToString(move), expected, actual });
        badRootMove = move;
        break;
      }
    }

    if (badRootMove) {
      // Recurse.
      chess.makeMove(badRootMove);
      chess.toggleTurn();
      bisect(chess.encodeFEN(), depth - 1);
    } else {
      // Could not find the difference by just looking at total move counts,
      // so instead try every potential root move.
      for (const move of possibleMoves) {
        chess.init(position);
        chess.makeMove(move);
        chess.toggleTurn();
        bisect(chess.encodeFEN(), depth - 1);
        // chess state is now all mutated, so each iteration calls init.
      }

      throw new Error('could not find the difference');
    }
  }

  if (JSON.stringify(Object.keys(actualPerftStats.byRootMove).sort()) !== JSON.stringify(possibleMoves.map(chess.moveToString).sort())) {
    console.log(Object.keys(actualPerftStats.byRootMove).sort());
    throw new Error('?');
  }

  return expectedPerftNumber === actualPerftNumber;
}

export {
  countAllMoves,
  test,
  bisect
};
