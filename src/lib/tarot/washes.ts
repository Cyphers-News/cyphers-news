/**
 * The two strongest colours in each card's own picture, strongest first: the
 * light its panel and its sleeve are washed in, for the feel of
 * a record whose page takes the colours of its cover. Measured once from the
 * site's own pictures, which are not in this copy, by hue, leaving out skin tones and what the site never
 * uses (orange, brown, purple): the pictures themselves, blurred, came out
 * brown for one card in eight. A new picture needs its two colours here.
 */
// prettier-ignore
export const WASH: Record<string, readonly [string, string]> = {
  m0: ["#00b0a5", "#39c34b"], m1: ["#0094c6", "#5cc02f"], m2: ["#0098bd", "#00aeb1"], m3: ["#0092c9", "#5cc02f"],
  m4: ["#00afae", "#5cc02f"], m5: ["#00afae", "#0099b8"], m6: ["#42c346", "#00b0a2"], m7: ["#00afae", "#5cc02f"],
  m8: ["#4ec23d", "#0097c0"], m9: ["#0093c8", "#5cc02f"], m10: ["#5cc02f", "#00aeb2"], m11: ["#d02940", "#0098bc"],
  m12: ["#00afaf", "#5cc02f"], m13: ["#0098bc", "#00aeb4"], m14: ["#5cc02f", "#00b0a4"], m15: ["#0099ba", "#00afad"],
  m16: ["#5cc02f", "#0097bd"], m17: ["#5cc02f", "#0094c5"], m18: ["#00afa8", "#43c345"], m19: ["#5cc02f", "#00afab"],
  m20: ["#0098bc", "#5cc02f"], m21: ["#4cc23e", "#00b0a4"], w1: ["#0099b8", "#00aeb5"], w2: ["#5cc02f", "#0098bb"],
  w3: ["#00afae", "#0099b9"], w4: ["#5cc02f", "#0099b8"], w5: ["#0097bf", "#5cc02f"], w6: ["#5cc02f", "#0094c6"],
  w7: ["#0099b9", "#00afb0"], w8: ["#5cc02f", "#0097bf"], w9: ["#0098bd", "#5cc02f"], w10: ["#00aeb1", "#009ab6"],
  w11: ["#5cc02f", "#0095c3"], w12: ["#5bc031", "#00afae"], w13: ["#5cc02f", "#00afae"], w14: ["#00afad", "#5cc02f"],
  c1: ["#5cc02f", "#0098bc"], c2: ["#5cc02f", "#00afa7"], c3: ["#5cc02f", "#00b0a4"], c4: ["#5cc02f", "#0099b9"],
  c5: ["#0094c5", "#5cc02f"], c6: ["#0097be", "#00afae"], c7: ["#4cc23f", "#1ab09a"], c8: ["#44c244", "#d02941"],
  c9: ["#5cc030", "#00b0a3"], c10: ["#5cc02f", "#00b0a2"], c11: ["#0095c4", "#5cc02f"], c12: ["#0097bf", "#5cc02f"],
  c13: ["#0096c2", "#00b0a5"], c14: ["#00afaa", "#46c243"], s1: ["#00afaf", "#009ab6"], s2: ["#0cb09e", "#5bc031"],
  s3: ["#d02940", "#0096c0"], s4: ["#5cc02f", "#00b0a6"], s5: ["#cf284d", "#0097be"], s6: ["#00afa7", "#0099b8"],
  s7: ["#d02940", "#0096c2"], s8: ["#0096c1", "#5cc02f"], s9: ["#d02940", "#0092ca"], s10: ["#0093c7", "#00adb8"],
  s11: ["#00b0a6", "#41c346"], s12: ["#46c243", "#00afab"], s13: ["#0095c4", "#5bc031"], s14: ["#4dc23e", "#00b0a4"],
  p1: ["#5cc02f", "#0097be"], p2: ["#5cc02f", "#0098bc"], p3: ["#5cc02f", "#0099b8"], p4: ["#00afaf", "#009ab6"],
  p5: ["#5cc02f", "#0097be"], p6: ["#00afae", "#009ab5"], p7: ["#5cc02f", "#00afab"], p8: ["#5cc02f", "#00afb0"],
  p9: ["#5cc02f", "#00afa8"], p10: ["#0099b7", "#00aeb5"], p11: ["#5cc02f", "#25b094"], p12: ["#0099b7", "#00adb8"],
  p13: ["#5cc02f", "#0096c1"], p14: ["#5cc02f", "#00afa7"],
};

const PLAIN = ["#7bbf3f", "#1f9c98"] as const;

/** The colours a card washes its panel in; lime and teal for one without a picture. */
export const washOf = (id: string): readonly [string, string] => WASH[id] ?? PLAIN;
