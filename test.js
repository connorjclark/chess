import assert from 'assert';
import fs from 'fs';
import * as chess from './lib.js';

const updateSnapshots = Boolean(process.env.UPDATE);
const dir = '__snapshots__';
const file = `${dir}/test.js-snapshot.txt`;
const snapshotSeparator = '\n+++++++++++++++++++\n';
const expectedSnapshots = readSnapshots();

function readSnapshots() {
  const snapshots = {};
  const text = fs.readFileSync(file, 'utf-8');
  if (!text) return snapshots;

  const entries = text.split(snapshotSeparator);
  for (let i = 0; i < entries.length; i += 2) {
    snapshots[entries[i]] = entries[i + 1];
  }
  return snapshots;
}

function writeSnapshots() {
  const text = Object.entries(expectedSnapshots)
    .flatMap(e => e)
    .join(snapshotSeparator);
  fs.writeFileSync(file, text);
}

/**
 * @param {string} name
 */
function snapshot(text, name) {
  if (expectedSnapshots[name] === text) return;

  if (!expectedSnapshots[name] || updateSnapshots) {
    console.log('writing new snapshot ...');
    expectedSnapshots[name] = text;
    return;
  }

  console.log('----------- failed. expected: ');
  console.log(expectedSnapshots[name]);
  console.log('----------- but got: ');
  console.log(text);
  throw new Error('unexpect snapshot');
}

let text = '';
beforeEach(() => {
  text = '';
});

function add(textOrObject) {
  if (typeof textOrObject === 'string') text += textOrObject;
  else text += JSON.stringify(textOrObject, null, 2) + '\n';
}

function section(name) {
  add(`\n=== ${name}\n\n`);
}

function addAvailableMoves(pieceFilter) {
  if (pieceFilter) pieceFilter.isWhite = chess.isWhiteTurn;

  let moves = chess.generateLegalMoves();
  if (pieceFilter) {
    moves = moves.filter(move => {
      return chess.board[move.from.r][move.from.f].type === pieceFilter.type;
    });
  }

  if (pieceFilter) {
    add(`available moves for ${chess.pieceToStringSingleChar(pieceFilter)}: `);
  } else {
    add('available moves: ');
  }
  add(moves.map(move => {
    return chess.squareToString(move.from) + ' -> ' + chess.squareToString(move.to);
  }));
  return moves;
}

afterEach(function () {
  snapshot(text, this.currentTest.title);
});

after(() => {
  writeSnapshots();
});

describe('Chess', () => {
  it('starting position', () => {
    chess.init();
    text += chess.draw(false);
    add(chess.state);
    addAvailableMoves();
  });

  it('checkmate', () => {
    chess.init('r1bqk1nr/pppppppp/8/8/4n3/8/PPPPPbPP/RNBQKBNR w KQkq - 0 1');
    text += chess.draw(false);
    add(chess.state);
    addAvailableMoves();
    add({ inCheck: chess.isKingInCheck(chess.isWhiteTurn) });
  });

  it('en passant', () => {
    chess.init('8/8/8/4pP2/8/8/8/8 w - e6 0 1');
    text += chess.draw(false);
    add(chess.state);

    const moves = addAvailableMoves();

    section('perform en passant');
    const captureMove = moves.find(move => move.capture);
    chess.makeMove(captureMove);
    text += chess.draw(false);
    chess.undoMove(captureMove);

    section('ignore en passant');
    const advanceMove = moves.find(move => !move.capture);
    chess.makeMove(advanceMove);
    text += chess.draw(false);
    add(chess.state);
  });

  it('castling', () => {
    chess.init('8/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    text += chess.draw(false);
    add(chess.state);

    let moves = addAvailableMoves({ type: chess.PIECES.KING });

    section('perform queenside castling');
    const queensideMove = moves.find(move => chess.squareToString(move.to) === 'g1');
    chess.makeMove(queensideMove);
    text += chess.draw(false);
    add(chess.state);
    chess.undoMove(queensideMove);

    section('perform kingside castling');
    const kingsideMove = moves.find(move => chess.squareToString(move.to) === 'c1');
    chess.makeMove(kingsideMove);
    text += chess.draw(false);
    add(chess.state);
    chess.undoMove(kingsideMove);

    section('blocked from castling, king in check');
    chess.init('8/8/8/8/8/4r3/8/R3K2R w KQ - 0 1');
    text += chess.draw(false);
    add(chess.state);
    add({ inCheck: chess.isKingInCheck(chess.isWhiteTurn) });

    moves = addAvailableMoves({ type: chess.PIECES.KING });
    assert(!moves.find(move => chess.squareToString(move.to) === 'g1'));
    assert(!moves.find(move => chess.squareToString(move.to) === 'c1'));

    section('blocked from queenside castling, intermediate square in check');
    chess.init('8/8/8/8/8/2n5/8/R3K2R w KQ - 0 1');
    text += chess.draw(false);
    add(chess.state);

    moves = addAvailableMoves({ type: chess.PIECES.KING });
    assert(moves.find(move => chess.squareToString(move.to) === 'g1'));
    assert(!moves.find(move => chess.squareToString(move.to) === 'c1'));
  });
});

/**
 * @param {number} depth number of moves (1st by white, 2nd by black...)
 */
function countAllMoves(depth) {
  const counts = { total: 0, captures: 0, checks: 0, checkmates: 0 };

  function impl(depth) {
    if (depth === 0) {
      counts.total += 1;
      return;
    }

    const moves = chess.generateLegalMoves();
    if (moves.length === 0 && chess.isKingInCheck(chess.isWhiteTurn)) {
      counts.checkmates += 1; // TODO doesnt work ?
    }
    for (const move of moves) {
      if (chess.board[move.to.r][move.to.f]) {
        counts.captures += 1;
      }

      chess.makeMove(move);

      if (chess.isKingInCheck(!chess.isWhiteTurn)) {
        counts.checks += 1;
      }

      chess.toggleTurn();
      impl(depth - 1);
      chess.undoMove(move);
      chess.toggleTurn();
    }
  }

  impl(depth);
  return counts;
}

// https://www.chessprogramming.org/Perft_Results
function test() {
  for (let i = 0; i <= 5; i++) {
    chess.init();
    const counts = countAllMoves(i);
    console.log();

    console.log(`depth: ${i} ${JSON.stringify(counts, null, 2)}`);
  }

  // 1	20
  // 2	400
  // 3	8,902
  // 4	197,281 --- good to here.
  // 5	4,865,609 --- get ~4,865,425
  // 6	119,060,324
  // 7	3,195,901,860
  // 8	84,998,978,956
  // 9	2,439,530,234,167
  // 10	69,352,859,712,417
  // 11	2,097,651,003,696,806
  // 12	62,854,969,236,701,747
  // 13	1,981,066,775,000,396,239
}

// test();
