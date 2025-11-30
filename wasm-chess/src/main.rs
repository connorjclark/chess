// extern crate lazy_static;

use chess::Chess;
use chess::square_to_string;

fn main() {
  let mut chess = Chess::new();
  chess.set_board("8/5p2/8/2k3P1/p3K3/8/1P6/8 b - - 0 1".to_string());
  println!("{}", chess.get_fen());
  let moves = chess.get_moves();
  println!("{}", moves.len());
  for move_ in moves {
    println!("{}{}", square_to_string(move_.from), square_to_string(move_.to));
  }
}
