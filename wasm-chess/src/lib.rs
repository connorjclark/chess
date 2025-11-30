mod magic;

use js_sys::Array;
use lazy_static::lazy_static;
use rand::Rng;
use std::collections::HashSet;
use wasm_bindgen::prelude::*;

// When the `wee_alloc` feature is enabled, use `wee_alloc` as the global
// allocator.
#[cfg(feature = "wee_alloc")]
#[global_allocator]
static ALLOC: wee_alloc::WeeAlloc = wee_alloc::WeeAlloc::INIT;

// #[wasm_bindgen]
// extern "C" {
//     // Use `js_namespace` here to bind `console.log(..)` instead of just
//     // `log(..)`
//     #[wasm_bindgen(js_namespace = console)]
//     fn log(s: &str);

//     #[wasm_bindgen(js_namespace = console, js_name = log)]
//     fn log_char(s: char);

//     // The `console.log` is quite polymorphic, so we can bind it with multiple
//     // signatures. Note that we need to use `js_name` to ensure we always call
//     // `log` in JS.
//     #[wasm_bindgen(js_namespace = console, js_name = log)]
//     fn log_u32(a: u32);

//     #[wasm_bindgen(js_namespace = console, js_name = log)]
//     fn log_u64(a: u64);

//     // Multiple arguments too!
//     #[wasm_bindgen(js_namespace = console, js_name = log)]
//     fn log_many(a: &str, b: &str);
// }

fn RANK(rank: u8) -> u64 {
    0b11111111 << (rank * 8)
}

fn FILE(file: u8) -> u64 {
    0b0000000100000001000000010000000100000001000000010000000100000001 << file
}

fn SQUARE(rank: u8, file: u8) -> u64 {
    RANK(rank) & FILE(file)
}

fn log_bitboard(bb: u64) {
    let mut res = String::from("");
    res.push_str(format!("{:064b}\n", bb).as_str());
    for rank in 0..8 {
        for file in 0..8 {
            res.push(match bb & SQUARE(rank, file) {
                0 => '.',
                _ => 'x',
            });
            // res.push_str(format!("{:02} ", SQUARE(rank, file).trailing_zeros()).as_str());
        }
        res.push('\n');
    }
    // log(res.as_str());
}

#[wasm_bindgen]
#[derive(Debug, PartialEq, Copy, Clone)]
pub enum PieceType {
    Any,
    Pawn,
    Rook,
    Knight,
    Bishop,
    King,
    Queen,
}
impl PieceType {
    const VALUES: [Self; 6] = [
        Self::Pawn,
        Self::Rook,
        Self::Knight,
        Self::Bishop,
        Self::King,
        Self::Queen,
    ];
}

#[derive(Debug, PartialEq, Copy, Clone)]
pub enum PieceColor {
    White,
    Black,
}

#[derive(Debug, Copy, Clone)]
pub struct Piece {
    piece_type: PieceType,
    color: PieceColor,
}

#[derive(Copy, Clone)]
pub struct Move {
    pub from: u64,
    pub to: u64,
    pub captured_piece: Option<Piece>,
    pub en_passant: bool,
}

// #[wasm_bindgen]
pub struct Chess {
    white_bbs: [u64; 7],
    black_bbs: [u64; 7],
    en_passant_target_square: Option<u64>,
    is_white_turn: bool,
    move_history: Vec<Move>,
}

macro_rules! board_range_check {
    ($rank:expr, $file:expr) => {
        // {
        //     let r = $rank.checked_add($rank_add);
        //     let f = $file.checked_add($file_add);
        //     match (r, f) {
        //         (_, None) => 0,
        //         (None, _) => 0,
        //         (Some(0..=7), Some(0..=7)) => SQUARE(r.unwrap() as u8, f.unwrap() as u8),
        //     }
        // }

        // match $rank.checked_add($rank_add) {
        //     None => 0,
        //     r => match $file.checked_add($file_add) {
        //         None => 0,
        //         f => SQUARE($rank, $file),
        //     },
        // }
        if $rank >= 0 && $rank < 8 && $file >= 0 && $file < 8 {
            SQUARE($rank as u8, $file as u8)
        } else {
            0
        }
    };
}

fn create_bb_permutation(index: u64, blocker_mask_bb: u64) -> u64 {
    let mut bb = 0;
    let n = blocker_mask_bb.count_ones();
    let mut m = blocker_mask_bb;
    for i in 0..n {
        let mi = m as i64;
        let lowest_set_bit_index = mi.trailing_zeros();
        if index & (1 << i) > 0 {
            bb |= 1 << lowest_set_bit_index;
        }
        m &= m - 1;
    }
    bb
}

fn rand_u64_few_bits() -> u64 {
    let mut rng = rand::thread_rng();
    rng.gen::<u64>() & rng.gen::<u64>() & rng.gen::<u64>()
}

// TODO: why is this so slow?
fn find_magic_value(blocker_masks: [u64; 64], square_index: u8) -> u64 {
    let blocker_mask_bb = ROOK_BLOCKER_MASKS[square_index as usize];
    let n = blocker_mask_bb.count_ones();
    let mut permutations = vec![];
    for i in 0..1<<n {
        permutations.push(create_bb_permutation(i, blocker_mask_bb));
    }

    'outer: loop {
        let value = rand_u64_few_bits();

        let mut seen_index = HashSet::new();
        for i in 0..1<<n {
            let blocker_bb = permutations[i];
            let index = blocker_bb.wrapping_mul(value) >> (64 - n);
            if seen_index.contains(&index) {
                continue 'outer;
            }
            seen_index.insert(index);
        }

        return value
    }
}

lazy_static! {
    static ref KNIGHT_ATTACKS: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            let rank: i8 = i / 8;
            let file: i8 = i % 8;
            res[i as usize] |= board_range_check!(rank + 2, file + 1);
            res[i as usize] |= board_range_check!(rank + 2, file - 1);
            res[i as usize] |= board_range_check!(rank - 2, file + 1);
            res[i as usize] |= board_range_check!(rank - 2, file - 1);
            res[i as usize] |= board_range_check!(rank + 1, file + 2);
            res[i as usize] |= board_range_check!(rank + 1, file - 2);
            res[i as usize] |= board_range_check!(rank - 1, file + 2);
            res[i as usize] |= board_range_check!(rank - 1, file - 2);
        }
        res
    };
    static ref KING_ATTACKS: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            let rank: i8 = i / 8;
            let file: i8 = i % 8;
            res[i as usize] |= board_range_check!(rank + 1, file + 1);
            res[i as usize] |= board_range_check!(rank + 1, file - 1);
            res[i as usize] |= board_range_check!(rank + 1, file);
            res[i as usize] |= board_range_check!(rank, file + 1);
            res[i as usize] |= board_range_check!(rank, file - 1);
            res[i as usize] |= board_range_check!(rank - 1, file + 1);
            res[i as usize] |= board_range_check!(rank - 1, file - 1);
            res[i as usize] |= board_range_check!(rank - 1, file);
        }
        res
    };
    static ref PAWN_ATTACKS: [[u64; 64]; 2] = {
        let mut white = [0; 64];
        let mut black = [0; 64];
        for i in 0..64 {
            let rank: i8 = i / 8;
            let file: i8 = i % 8;
            if rank == 0 || rank == 7 {
                continue;
            }

            white[i as usize] |= board_range_check!(rank - 1, file + 1);
            white[i as usize] |= board_range_check!(rank - 1, file - 1);
            black[i as usize] |= board_range_check!(rank + 1, file + 1);
            black[i as usize] |= board_range_check!(rank + 1, file - 1);
        }
        [white, black]
    };
    // https://stackoverflow.com/a/30703816/2788187
    // https://stackoverflow.com/a/67564118/2788187
    // https://www.rhysre.net/fast-chess-move-generation-with-magic-bitboards.html
    static ref ROOK_BLOCKER_MASKS: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            let rank = i / 8;
            let file = i % 8;
            let mut bb = 0;
            for r in 1..7 {
                if r == rank {continue;}
                bb |= SQUARE(r, file);
            }
            for f in 1..7 {
                if f == file {continue;}
                bb |= SQUARE(rank, f);
            }
            res[i as usize] = bb;
        }
        res
    };
    static ref BISHOP_BLOCKER_MASKS: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            let rank = i / 8;
            let file = i % 8;
            let mut bb = 0;
            for i in 1..7 {
                let r = rank + i;
                let f = file + i;
                if r <= 7 && f <= 7 {
                    bb |= SQUARE(r, file);
                }
            }
            for i in 1..7 {
                let r = rank - i;
                let f = file - i;
                if r >= 1 && f >= 1 {
                    bb |= SQUARE(r, file);
                }
            }
            res[i as usize] = bb;
        }
        res
    };

    static ref ROOK_MAGIC_VALUES: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            res[i as usize] = magic::ROOK_MAGIC_VALUES_CACHED[i];
            // res[i as usize] = find_magic_value(*ROOK_BLOCKER_MASKS, i);
        }

        res
    };
    static ref BISHOP_MAGIC_VALUES: [u64; 64] = {
        let mut res = [0; 64];
        for i in 0..64 {
            // res[i as usize] = magic::BISHOP_MAGIC_VALUES_CACHED[i];
            res[i as usize] = find_magic_value(*BISHOP_BLOCKER_MASKS, i);
        }

        res
    };

    static ref ROOK_MAGIC_LOOKUP: Vec<[u64; 4096]> = {
        fn cast_ray(bb_out: &mut u64, blocking_bb: u64, start_rank: u8, start_file: u8, rank_delta: i8, file_delta: i8) {
            let mut r = start_rank as i8;
            let mut f = start_file as i8;
            loop {
                r += rank_delta;
                f += file_delta;
                if r == 0 || r == 8 || f == 0 || f == 8 {
                    break;
                }

                let square = SQUARE(r as u8, f as u8);
                *bb_out |= square;
                if blocking_bb & square > 0 {
                    break;
                }
            }
        }

        let mut res: Vec<[u64; 4096]> = vec![];

        for i in 0..64 {
            res.push([0; 4096]);

            let rank: u8 = i / 8;
            let file: u8 = i % 8;

            let n = ROOK_BLOCKER_MASKS[i as usize].count_ones();
            let magic_value = ROOK_MAGIC_VALUES[i as usize];

            let mut seen_index = HashSet::new();
            for j in 0..1<<n {
                let blocking_bb = create_bb_permutation(j, ROOK_BLOCKER_MASKS[i as usize]);
                let mut blockers_bb = 0u64;

                cast_ray(&mut blockers_bb, blocking_bb, rank, file, 1, 0);
                cast_ray(&mut blockers_bb, blocking_bb, rank, file, -1, 0);
                cast_ray(&mut blockers_bb, blocking_bb, rank, file, 0, 1);
                cast_ray(&mut blockers_bb, blocking_bb, rank, file, 0, -1);

                // for r in rank+1..7 {
                //     let square = SQUARE(r, file);
                //     blockers_bb |= square;
                //     if blocking_bb & square > 0 {
                //         break;
                //     }
                // }
                // if rank > 0 {
                //     for r in (1..rank-1).rev() {
                //         let square = SQUARE(r, file);
                //         blockers_bb |= square;
                //         if blocking_bb & square > 0 {
                //             break;
                //         }
                //     }
                // }
                // for f in file+1..7 {
                //     let square = SQUARE(rank, f);
                //     blockers_bb |= square;
                //     if blocking_bb & square > 0 {
                //         break;
                //     }
                // }
                // if file > 0 {
                //     for f in (1..file-1).rev() {
                //         let square = SQUARE(rank, f);
                //         blockers_bb |= square;
                //         if blocking_bb & square > 0 {
                //             break;
                //         }
                //     }
                // }

                let index = blocking_bb.wrapping_mul(magic_value) >> (64 - n);
                if seen_index.contains(&index) {
                    panic!("????");
                }
                seen_index.insert(index);
                res[i as usize][index as usize] = blockers_bb;
            }
        }

        res
    };
}

fn bitboard_each(mut bb: u64, cb: &mut dyn FnMut(u64) -> ()) {
    while bb > 0 {
        let lsb = bb.trailing_zeros() as u8;
        let square = 1 << lsb;
        cb(square);
        bb ^= square;
    }
}

pub fn square_to_string<'life>(square: u64) -> String {
    let lsb = square.trailing_zeros();
    let rank = 7 - (lsb / 8) as u8;
    let file = (lsb % 8) as u8;
    return format!("{}{}", (97 + file) as char, rank + 1);
}

// #[wasm_bindgen]
impl Chess {
    pub fn new() -> Chess {
        // log_u64(ROOK_MAGIC_VALUES[0]);
        // log_u64(ROOK_MAGIC_LOOKUP[0][0]);
        // println!("ROOK_BLOCKER_MASKS[0]: {}", ROOK_BLOCKER_MASKS[0]);
        // println!("ROOK_MAGIC_LOOKUP[0][0]: {}", ROOK_MAGIC_LOOKUP[0][0]);

        let mut chess = Chess {
            white_bbs: [0; 7],
            black_bbs: [0; 7],
            en_passant_target_square: None,
            is_white_turn: true,
            move_history: vec![],
        };
        chess.set_board(String::from(
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        ));

        chess
    }

    fn get_piece_at(&self, mask: u64) -> Option<Piece> {
        for &piece_type in PieceType::VALUES.iter() {
            if piece_type == PieceType::Any {
                continue;
            }

            let is_white = self.white_bbs[piece_type as usize] & mask != 0;
            let is_black = self.black_bbs[piece_type as usize] & mask != 0;
            if !is_white && !is_black {
                continue;
            }

            let piece = Piece {
                piece_type,
                color: if is_white {
                    PieceColor::White
                } else {
                    PieceColor::Black
                },
            };
            return Some(piece);
        }

        None
    }

    fn get_bb(&mut self, piece: Piece) -> &mut u64 {
        if piece.color == PieceColor::White {
            &mut self.white_bbs[piece.piece_type as usize]
        } else {
            &mut self.black_bbs[piece.piece_type as usize]
        }
    }

    pub fn set_board(&mut self, fen: String) {
        self.white_bbs = [0; 7];
        self.black_bbs = [0; 7];

        let parts: Vec<&str> = fen.split(' ').collect();

        let pieces = parts[0];

        let mut rank: u8 = 0;
        let mut file: u8 = 0;
        for l in pieces.split('/') {
            for c in l.chars() {
                if c.is_digit(10) {
                    file += c.to_digit(10).unwrap() as u8;
                } else {
                    let is_white = c.is_uppercase();
                    let piece_char_lower = c.to_lowercase().next().unwrap();

                    let x = match piece_char_lower {
                        'p' => PieceType::Pawn,
                        'r' => PieceType::Rook,
                        'n' => PieceType::Knight,
                        'b' => PieceType::Bishop,
                        'k' => PieceType::King,
                        'q' => PieceType::Queen,
                        _ => PieceType::Any,
                    };
                    if x == PieceType::Any {
                        panic!("unexpected character")
                    }
                    let piece = Piece {
                        piece_type: x,
                        color: if is_white {
                            PieceColor::White
                        } else {
                            PieceColor::Black
                        },
                    };
                    *self.get_bb(piece) |= SQUARE(rank, file);

                    file += 1;
                }
            }

            rank += 1;
            file = 0;
        }

        for bb in self.white_bbs {
            self.white_bbs[PieceType::Any as usize] |= bb;
        }
        for bb in self.black_bbs {
            self.black_bbs[PieceType::Any as usize] |= bb;
        }

        self.is_white_turn = parts[1] == "w";

        self.en_passant_target_square = None;
        if parts[1].len() == 2 {
            let file = match parts[1 as usize].chars().nth(0) {
                Some('a'..='h') => 1,
                _ => panic!("bad square")
            };
            let rank = match parts[1 as usize].chars().nth(1) {
                Some('1'..='8') => 1,
                _ => panic!("bad square")
            };
            self.en_passant_target_square = Some(SQUARE(rank, file));
        }
    }

    pub fn get_fen(&self) -> String {
        let mut parts = vec![];

        let mut piece_part = String::from("");
        let mut blanks = 0;
        for rank in 0..8 {
            for file in 0..8 {
                let piece = self.get_piece_at(SQUARE(rank, file));
                if piece.is_none() {
                    blanks += 1;
                    continue;
                };

                if blanks > 0 {
                    piece_part.push_str(&blanks.to_string());
                    blanks = 0;
                }

                let piece_char = match piece.unwrap().piece_type {
                    PieceType::Pawn => 'p',
                    PieceType::Rook => 'r',
                    PieceType::Knight => 'n',
                    PieceType::Bishop => 'b',
                    PieceType::King => 'k',
                    PieceType::Queen => 'q',
                    _ => '?',
                };
                if piece.unwrap().color == PieceColor::White {
                    piece_part.push(piece_char.to_ascii_uppercase());
                } else {
                    piece_part.push(piece_char);
                }
            }

            if blanks > 0 {
                piece_part.push_str(&blanks.to_string());
                blanks = 0;
            }
            if rank != 7 {
                piece_part.push('/');
            }
        }

        parts.push(piece_part);
        parts.push(String::from(if self.is_white_turn { "w" } else { "b" }));
        parts.push(String::from("KQkq"));
        parts.push(match self.en_passant_target_square {
            Some(x) => square_to_string(x),
            None => String::from("-"),
        });
        parts.push(String::from("0"));
        parts.push(String::from("1"));

        return parts.join(" ");
    }

    fn pawn_fill_pseudolegal_moves(&self, moves: &mut Vec<Move>) {
        let bbs = if self.is_white_turn {
            self.white_bbs
        } else {
            self.black_bbs
        };
        let enemy_bbs = if self.is_white_turn {
            self.black_bbs
        } else {
            self.white_bbs
        };
        let mut bb = bbs[PieceType::Pawn as usize];
        let empty_bb =
            !(self.white_bbs[PieceType::Any as usize] | self.black_bbs[PieceType::Any as usize]);
        let enemy_bb = enemy_bbs[PieceType::Any as usize];
        let double_push_target_rank = if self.is_white_turn { RANK(4) } else { RANK(3) };

        fn shift(num: u64, amount: u8, right: bool) -> u64 {
            if right {
                num >> amount
            } else {
                num << amount
            }
        }

        while bb > 0 {
            let lsb = bb.trailing_zeros() as u8;
            let square = 1 << lsb;
            debug_assert_eq!(
                self.get_piece_at(square).unwrap().piece_type,
                PieceType::Pawn
            );

            if shift(square, 8, self.is_white_turn) & empty_bb > 0 {
                moves.push(Move {
                    from: square,
                    to: shift(square, 8, self.is_white_turn),
                    captured_piece: None,
                    en_passant: false,
                });
                if shift(square, 16, self.is_white_turn) & empty_bb & double_push_target_rank > 0 {
                    moves.push(Move {
                        from: square,
                        to: shift(square, 16, self.is_white_turn),
                        captured_piece: None,
                        en_passant: false,
                    });
                }
            }

            let attacking_bb =
                PAWN_ATTACKS[if self.is_white_turn { 0 } else { 1 }][lsb as usize] & enemy_bb;
            bitboard_each(attacking_bb, &mut |attacking_square| {
                moves.push(Move {
                    from: square,
                    to: attacking_square,
                    captured_piece: self.get_piece_at(attacking_square),
                    en_passant: false,
                });
            });

            // TODO en passant
            // TODO promotion

            bb ^= square;
        }
    }

    // For Knight and King.
    fn simple_fill_pseudolegal_moves(&self, moves: &mut Vec<Move>, piece_type: PieceType) {
        let bbs = if self.is_white_turn {
            self.white_bbs
        } else {
            self.black_bbs
        };
        let mut bb = bbs[piece_type as usize];
        let blocking_bb = bbs[PieceType::Any as usize];

        while bb > 0 {
            let lsb = bb.trailing_zeros() as u8;
            let square = 1 << lsb;
            debug_assert_eq!(self.get_piece_at(square).unwrap().piece_type, piece_type);
            let attacking_bb_cached = match piece_type {
                PieceType::Knight => KNIGHT_ATTACKS[lsb as usize],
                PieceType::King => KING_ATTACKS[lsb as usize],
                _ => panic!("Unsupported"),
            };
            let mut attacking_bb = attacking_bb_cached & !blocking_bb;
            while attacking_bb > 0 {
                let lsb = attacking_bb.trailing_zeros() as u8;
                let attacking_square = 1 << lsb;
                moves.push(Move {
                    from: square,
                    to: attacking_square,
                    captured_piece: self.get_piece_at(attacking_square),
                    en_passant: false,
                });
                attacking_bb ^= attacking_square;
            }

            bb ^= square;
        }
    }

    // For Rook, Bishop and Queen.
    fn sliding_fill_pseudolegal_moves(&self, moves: &mut Vec<Move>, piece_type: PieceType) {
        let bbs = if self.is_white_turn {
            self.white_bbs
        } else {
            self.black_bbs
        };
        let mut bb = bbs[piece_type as usize];
        let pieces_bb =
            self.white_bbs[PieceType::Any as usize] & self.black_bbs[PieceType::Any as usize];

        let blocker_masks = match piece_type {
            PieceType::Rook => &ROOK_BLOCKER_MASKS,
            // PieceType::Bishop => &BISHOP_BLOCKER_MASKS,
            _ => {
                panic!("unsupported")
            }
        };
        let magic_values = match piece_type {
            PieceType::Rook => &ROOK_MAGIC_VALUES,
            // PieceType::Bishop => &BISHOP_MAGIC_VALUES,
            _ => {
                panic!("unsupported")
            }
        };
        let magic_lookup = match piece_type {
            PieceType::Rook => &ROOK_MAGIC_LOOKUP,
            // PieceType::Bishop => &BISHOP_MAGIC_LOOKUP,
            _ => {
                panic!("unsupported")
            }
        };

        while bb > 0 {
            let lsb = bb.trailing_zeros() as u8;
            let square = 1 << lsb;
            debug_assert_eq!(self.get_piece_at(square).unwrap().piece_type, piece_type);

            let blocker_mask_bb = blocker_masks[lsb as usize];
            let blocking_pieces_bb = blocker_mask_bb & pieces_bb;
            let magic_value = magic_values[lsb as usize];
            let n = blocking_pieces_bb.count_ones(); // TODO cache
            let lookup_key = (blocking_pieces_bb.wrapping_mul(magic_value)) >> (64 - n);
            let attacking_bb = magic_lookup[lsb as usize][lookup_key as usize];
            bitboard_each(attacking_bb, &mut |attacking_square| {
                moves.push(Move {
                    from: square,
                    to: attacking_square,
                    captured_piece: self.get_piece_at(attacking_square),
                    en_passant: false,
                });
            });

            bb ^= square;
        }
    }

    fn get_pseudolegal_moves(&self) -> Vec<Move> {
        let mut moves = vec![];

        self.pawn_fill_pseudolegal_moves(&mut moves);
        self.simple_fill_pseudolegal_moves(&mut moves, PieceType::Knight);
        self.simple_fill_pseudolegal_moves(&mut moves, PieceType::King);
        // self.sliding_fill_pseudolegal_moves(&mut moves, PieceType::Rook);

        moves
    }

    pub fn get_moves(&mut self) -> Vec<Move> {
        let mut moves = self.get_pseudolegal_moves();
        let bbs = if self.is_white_turn {
            self.white_bbs
        } else {
            self.black_bbs
        };

        moves = moves
            .into_iter()
            .filter(|m| {
                // TODO: if king is moving, check that target square is not under attack by other King or pawn
                self.make_move_(m.clone());
                let other_side_moves = self.get_pseudolegal_moves();
                let under_attack_bb = other_side_moves.iter().fold(0, |acc, cur| acc | cur.to);
                let is_king_safe = bbs[PieceType::King as usize] & under_attack_bb == 0;
                self.undo_move();
                is_king_safe
            })
            .collect();

        moves
    }

    // #[wasm_bindgen(js_name = get_moves)]
    pub fn get_moves_wasm(&mut self) -> Array {
        let moves = self.get_moves();

        // Array::from(moves.iter().map(|m| {
        //     let move_str = format!(
        //         "{}{}",
        //         square_to_string(m.from),
        //         square_to_string(m.to)
        //     );
        //     &JsValue::from_str(move_str.as_str())
        // }).collect());
        let result = Array::new();
        for move_ in moves {
            let move_str = format!(
                "{}{}",
                square_to_string(move_.from),
                square_to_string(move_.to)
            );
            result.push(&JsValue::from_str(move_str.as_str()));
        }
        return result;
    }

    pub fn make_move(&mut self, from_rank: u8, from_file: u8, to_rank: u8, to_file: u8) -> bool {
        let from = SQUARE(from_rank, from_file);
        let to = SQUARE(to_rank, to_file);
        let possible_moves = self.get_moves();
        let move_ = possible_moves
            .iter()
            .find(|m| m.from == from && m.to == to)
            .unwrap();
        self.make_move_(move_.clone())
    }

    fn make_move_(&mut self, move_: Move) -> bool {
        let from = move_.from;
        let to = move_.to;
        let from_piece = self.get_piece_at(from).unwrap();
        let to_piece_opt = move_.captured_piece;
        let cur_side_any_piece = Piece {
            piece_type: PieceType::Any,
            color: if self.is_white_turn {
                PieceColor::White
            } else {
                PieceColor::Black
            },
        };
        let other_side_any_piece = Piece {
            piece_type: PieceType::Any,
            color: if self.is_white_turn {
                PieceColor::Black
            } else {
                PieceColor::White
            },
        };

        if to_piece_opt.is_none() {
            *self.get_bb(from_piece) ^= from | to;
            *self.get_bb(cur_side_any_piece) ^= from | to;
        } else {
            let to_piece = to_piece_opt.unwrap();
            *self.get_bb(from_piece) ^= from | to;
            *self.get_bb(cur_side_any_piece) ^= from | to;
            *self.get_bb(to_piece) ^= to;
            *self.get_bb(other_side_any_piece) ^= to;
        }

        self.is_white_turn = !self.is_white_turn;
        self.move_history.push(move_);

        return true;
    }

    pub fn undo_move(&mut self) {
        let last_move = self.move_history.pop().unwrap();
        let cur_side_any_piece = Piece {
            piece_type: PieceType::Any,
            color: if self.is_white_turn {
                PieceColor::White
            } else {
                PieceColor::Black
            },
        };
        let other_side_any_piece = Piece {
            piece_type: PieceType::Any,
            color: if self.is_white_turn {
                PieceColor::Black
            } else {
                PieceColor::White
            },
        };

        let from_piece = self.get_piece_at(last_move.to).unwrap();

        if last_move.captured_piece.is_none() {
            *self.get_bb(from_piece) ^= last_move.from | last_move.to;
            *self.get_bb(other_side_any_piece) ^= last_move.from | last_move.to;
        } else {
            let captured_piece = last_move.captured_piece.unwrap();
            *self.get_bb(from_piece) ^= last_move.from | last_move.to;
            *self.get_bb(cur_side_any_piece) ^= last_move.from | last_move.to;
            *self.get_bb(captured_piece) ^= last_move.to;
        }

        self.is_white_turn = !self.is_white_turn;
    }

    pub fn zeroes(&self) -> u32 {
        return self.black_bbs[0].count_zeros();
    }
}
