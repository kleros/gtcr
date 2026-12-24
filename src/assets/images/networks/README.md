# Network logos

Each network's own mark on its brand's background, drawn round by
`components/network-logo.tsx`. File names are the networks' names; the
component maps them to CAIP-2 ids.

- `arbitrum`, `bittorrent`, `blast`, `celo`, `ethereum`, `linea`, `scroll` and
  `solana` come from [Scout](https://github.com/kleros/scout) (`blast` and
  `solana` set on black).
- The others come from [web3icons](https://github.com/0xa3k5/web3icons),
  `raw-svgs/networks/background`, under the MIT License: Copyright (c) 2024
  0xa3k5. The licence's text is in `LICENSE-web3icons.txt`.

The marks belong to their owners and are used here only to name the network
an address is on.

`base.svg`: the white square is drawn at 72% of its size, so that it keeps
clear of the edge when the logo is cut to a circle.
