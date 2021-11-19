// https://www.chessprogramming.org/Perft_Results
// https://sites.google.com/site/numptychess/perft

import * as chess from './lib.js';
import * as perft from './perft.js';

function perftTest(fen, depth, expected) {
  const name = `perf(${fen}, ${depth}) === ${expected}`;
  it(name, () => {
    chess.init(fen);
    const actual = perft.countAllMoves(depth).total;
    if (actual !== expected) {
      throw new Error(`${name}, but got ${actual}`);
    }
  }).timeout(50_000);
}

perftTest(chess.STARTING_POSITION, 5, 4_865_609); // Confirmed up to 6.
perftTest('8/p7/8/1P6/K1k3p1/6P1/7P/8 w - -', 6, 120_995);
perftTest('r3k2r/p6p/8/B7/1pp1p3/3b4/P6P/R3K2R w KQkq -', 4, 150_072);
perftTest('8/5p2/8/2k3P1/p3K3/8/1P6/8 b - -', 5, 72_120);
perftTest('r3k2r/pb3p2/5npp/n2p4/1p1PPB2/6P1/P2N1PBP/R3K2R b KQkq -', 3, 27_990);
