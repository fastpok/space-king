// Two factions, one palette shape: every material has dark / base / light
// and shares a single near-black outline. Team identity comes from colour and
// a handful of silhouette details, never from a different body layout -- role
// readability has to survive the colour swap.

export const HUMAN_PALETTE = {
  outline: [11, 14, 24],
  armor: { dark: [26, 42, 70], base: [46, 76, 120], light: [86, 130, 180] },
  armor2: { dark: [30, 52, 84], base: [58, 94, 145], light: [104, 150, 198] },
  cloth: { dark: [34, 24, 18], base: [58, 42, 28], light: [86, 62, 40] },
  metal: { dark: [110, 132, 160], base: [180, 200, 222], light: [246, 252, 255] },
  boot: { dark: [20, 24, 34], base: [36, 44, 58], light: [54, 64, 80] },
  skin: { dark: [104, 70, 52], base: [156, 110, 82], light: [196, 148, 112] },
  visor: { dark: [10, 76, 96], base: [40, 212, 238], light: [188, 250, 255] },
  eye: { dark: [180, 140, 40], base: [244, 210, 110], light: [255, 248, 210] },
  tusk: { dark: [170, 164, 140], base: [216, 210, 184], light: [248, 246, 232] },
  pack: { dark: [26, 32, 42], base: [46, 56, 70], light: [72, 84, 100] },
  flame: { dark: [176, 52, 12], base: [250, 132, 36], light: [255, 208, 96] },
  flameCore: { dark: [250, 190, 90], base: [255, 238, 170], light: [255, 255, 240] },
};

export const ORC_PALETTE = {
  outline: [18, 13, 9],
  armor: { dark: [58, 38, 14], base: [104, 72, 26], light: [156, 112, 44] },
  armor2: { dark: [72, 48, 18], base: [128, 90, 32], light: [182, 134, 54] },
  cloth: { dark: [32, 22, 14], base: [56, 40, 24], light: [84, 60, 36] },
  metal: { dark: [78, 74, 66], base: [136, 130, 118], light: [198, 192, 178] },
  boot: { dark: [34, 26, 18], base: [56, 44, 28], light: [82, 66, 44] },
  skin: { dark: [56, 84, 34], base: [104, 140, 62], light: [146, 180, 96] },
  visor: { dark: [56, 84, 34], base: [104, 140, 62], light: [146, 180, 96] },
  eye: { dark: [196, 96, 24], base: [250, 176, 54], light: [255, 232, 140] },
  tusk: { dark: [180, 170, 142], base: [226, 218, 190], light: [255, 252, 238] },
  pack: { dark: [44, 32, 20], base: [72, 54, 32], light: [102, 78, 48] },
  flame: { dark: [176, 52, 12], base: [250, 132, 36], light: [255, 208, 96] },
  flameCore: { dark: [250, 190, 90], base: [255, 238, 170], light: [255, 255, 240] },
};
