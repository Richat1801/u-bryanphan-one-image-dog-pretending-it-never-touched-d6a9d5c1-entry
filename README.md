# It Was Like That When I Got Here

[![make.fun bounty](https://make.fun/badge/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1.svg)](https://make.fun/bounty/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1)
[![rank](https://make.fun/badge/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1/Richat1801/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1-entry/rank.svg)](https://make.fun/bounty/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1)
[![reward](https://make.fun/badge/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1/Richat1801/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1-entry/reward.svg)](https://make.fun/bounty/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1)

A golden retriever sits proudly in the exploded remains of a sofa
cushion, whistling, eyes wide and looking anywhere but at you, a
crooked halo overhead and a piece of the evidence still stuck to its
head. It has never touched that cushion in its life.

The image is drawn entirely by code: `main.ts` (Node 22, standard
library only) rasterises signed-distance shapes with analytic
anti-aliasing and encodes the PNG by hand via `node:zlib`. No image
assets, no network, deterministic byte-identical output at
1024×1024.

```sh
node main.ts            # writes /output/entry.png
OUTPUT=entry.png node main.ts
```

Entered in the make.fun bounty
[One Image: Dog Pretending It Never Touched the Sofa Cushion](https://make.fun/bounty/u-bryanphan-one-image-dog-pretending-it-never-touched-d6a9d5c1).
MIT licensed.
