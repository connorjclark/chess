#!/bin/bash

moves=${@: 3}
node cli.js perft-bisect-utility --depth "$1" --position "$2" --moves "$moves"
