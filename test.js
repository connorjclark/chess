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
  add(moves.map(chess.moveToString));
  return moves;
}

afterEach(function () {
  snapshot(text, this.currentTest.title);
});

after(() => {
  writeSnapshots();
});

describe('Chess', () => {
  it('fen', () => {
    const positions = [
      chess.STARTING_POSITION,
      'r1bqk1nr/pppppppp/8/8/4n3/8/PPPPPbPP/RNBQKBNR w KQkq - 0 1',
      '8/8/8/4pP2/8/8/8/8 w - e6 0 1',
      '8/8/8/8/8/8/8/R3K2R w KQ - 0 1',
      '4k2r/8/8/8/8/8/8/8 b k - 0 1',
    ];
    for (const position of positions) {
      chess.init(position);
      const fen = chess.encodeFEN();
      add({
        position_: position,
        roundtrip: fen,
        equal: fen === position
      });
    }
  });

  it('starting position', () => {
    chess.init();
    text += chess.draw(false);
    add(chess.state);
    addAvailableMoves();
  });

  it('don\'t allow king to be put in check', () => {
    chess.init('8/8/8/8/8/3r4/4p3/4K3 w - - 0 1');
    text += chess.draw(false);
    add(chess.state);
    let moves = addAvailableMoves();
    assert(moves.length === 2);

    chess.init('8/5p2/8/2k3P1/p3K3/8/1P6/8 b - - 0 1');
    text += chess.draw(false);
    add(chess.state);
    moves = addAvailableMoves();
    assert(moves.length === 9);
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

    let moves = addAvailableMoves();

    section('perform en passant');
    const captureMove = moves.find(move => move.capture);
    assert(captureMove);
    chess.makeMove(captureMove);
    text += chess.draw(false);
    chess.undoMove(captureMove);

    section('ignore en passant');
    const advanceMove = moves.find(move => !move.capture);
    assert(advanceMove);
    chess.makeMove(advanceMove);
    text += chess.draw(false);
    add(chess.state);

    section('check correct pawn');
    chess.init('r3k2r/p2pqpb1/bn2pnp1/2pPN3/4P3/PPp2Q2/2PBBPpP/1R2K2R w Kkq c6 0 1');
    text += chess.draw(false);
    add(chess.state);
    moves = addAvailableMoves({ type: chess.PIECES.PAWN });
    assert(!moves.find(m => chess.moveToString(m) === 'b3c4'));
    assert(moves.find(m => chess.moveToString(m) === 'd5c6'));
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
    let kingsideMove = moves.find(move => chess.squareToString(move.to) === 'c1');
    chess.makeMove(kingsideMove);
    text += chess.draw(false);
    add(chess.state);
    chess.undoMove(kingsideMove);

    section('perform kingside castling (black)');
    chess.init('4k2r/8/8/8/8/8/8/8 b k - 0 1');
    text += chess.draw(false);

    moves = addAvailableMoves({ type: chess.PIECES.KING });
    kingsideMove = moves.find(move => chess.squareToString(move.to) === 'g8');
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

    section('can\'t castle with enemy piece');
    chess.init('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/P1N2Q2/1PPBBP1P/1R2K2n w Kkq - 0 1');
    text += chess.draw(false);
    add(chess.state);

    moves = addAvailableMoves({ type: chess.PIECES.KING });
    assert(!moves.find(move => chess.squareToString(move.to) === 'g1'));
    assert(moves.length === 2);
  });

  it('promotion', () => {
    chess.init('8/2P5/8/8/8/8/8/8 w - - 0 1');
    text += chess.draw(false);
    add(chess.state);

    const moves = addAvailableMoves({ type: chess.PIECES.PAWN });
    assert(moves.length === 4);
    assert(moves.every(m => m.promotion !== undefined));

    const queenPromotionMove = moves.find(m => m.promotion === chess.PIECES.QUEEN);
    chess.makeMove(queenPromotionMove);
    add(chess.draw(false));

    chess.undoMove(queenPromotionMove);
    add(chess.draw(false));
  });

  it('promotion and capture', () => {
    chess.init('1r6/2P5/8/8/8/8/8/8 w - - 0 1');
    text += chess.draw(false);
    add(chess.state);

    const moves = addAvailableMoves({ type: chess.PIECES.PAWN });
    assert(moves.length === 8);
    assert(moves.every(m => m.promotion !== undefined));

    const captureQueenPromotionMove = moves.find(m => m.to.f === 1 && m.promotion === chess.PIECES.QUEEN);
    chess.makeMove(captureQueenPromotionMove);
    add(chess.draw(false));

    chess.undoMove(captureQueenPromotionMove);
    add(chess.draw(false));
  });
});
