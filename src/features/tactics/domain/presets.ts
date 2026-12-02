import type { FrameData, Token } from "./frame";

/**
 * Starting formations (our team attacks the goal at +length/2). Positions are
 * coaching approximations in metres; coaches adjust them on the board.
 */
export const SITUATIONS = [
  "attack_6v6_4_2",
  "attack_6v6_3_3",
  "man_up_6v5",
  "man_down_5v6",
  "defence_m_drop",
  "defence_press",
  "defence_zone",
  "counterattack",
  "penalty",
  "timeout",
  "other",
] as const;
export type Situation = (typeof SITUATIONS)[number];

const own = (cap: number, x: number, y: number): Token => ({ id: `o${cap}`, kind: cap === 1 ? "own_gk" : "own", cap, x, y });
const opp = (cap: number, x: number, y: number): Token => ({ id: `p${cap}`, kind: cap === 1 ? "opp_gk" : "opp", cap, x, y });
const ball = (x: number, y: number): Token => ({ id: "ball", kind: "ball", cap: null, x, y });

export function presetFrame(situation: Situation, length: number): FrameData {
  const g = length / 2; // attacked goal line x
  const ourGk = own(1, -g + 0.8, 0);
  const theirGk = opp(1, g - 0.6, 0);
  let tokens: Token[] = [];

  switch (situation) {
    case "attack_6v6_4_2":
    case "man_up_6v5": {
      const attack = [
        own(2, g - 2.5, -3),
        own(3, g - 2.5, 3),
        own(4, g - 5.5, -6.5),
        own(5, g - 6, -2),
        own(6, g - 6, 2),
        own(7, g - 5.5, 6.5),
      ];
      const defenders =
        situation === "man_up_6v5"
          ? [opp(2, g - 1.8, -2), opp(3, g - 1.8, 2), opp(4, g - 4.2, -4), opp(5, g - 4.5, 0), opp(6, g - 4.2, 4)]
          : [
              opp(2, g - 1.8, -2.6),
              opp(3, g - 1.8, 2.6),
              opp(4, g - 4.8, -6),
              opp(5, g - 5.2, -1.8),
              opp(6, g - 5.2, 1.8),
              opp(7, g - 4.8, 6),
            ];
      tokens = [ourGk, ...attack, theirGk, ...defenders, ball(g - 6.5, 2.2)];
      break;
    }
    case "attack_6v6_3_3": {
      const attack = [
        own(2, g - 2, 0),
        own(3, g - 3, -7),
        own(4, g - 3, 7),
        own(5, g - 7, -5),
        own(6, g - 7.5, 0),
        own(7, g - 7, 5),
      ];
      const defenders = [
        opp(2, g - 1.4, 0),
        opp(3, g - 2.6, -6),
        opp(4, g - 2.6, 6),
        opp(5, g - 5.8, -4.2),
        opp(6, g - 6.3, 0),
        opp(7, g - 5.8, 4.2),
      ];
      tokens = [ourGk, ...attack, theirGk, ...defenders, ball(g - 7.8, 0.5)];
      break;
    }
    case "man_down_5v6":
    case "defence_m_drop":
    case "defence_press":
    case "defence_zone": {
      // Defending our goal at -g: opponents attack towards -x.
      const shapes: Record<string, [number, number][]> = {
        man_down_5v6: [
          [-g + 1.8, -2],
          [-g + 1.8, 2],
          [-g + 4.2, -4],
          [-g + 4.5, 0],
          [-g + 4.2, 4],
        ],
        defence_m_drop: [
          [-g + 2.2, 0],
          [-g + 3.2, -5.5],
          [-g + 3.2, 5.5],
          [-g + 4.5, -2.5],
          [-g + 4.5, 2.5],
          [-g + 6, 0],
        ],
        defence_press: [
          [-g + 1.6, 0],
          [-g + 3.4, -6.5],
          [-g + 3.4, 6.5],
          [-g + 6.5, -4.5],
          [-g + 7.2, 0],
          [-g + 6.5, 4.5],
        ],
        defence_zone: [
          [-g + 2, 0],
          [-g + 3.5, -4],
          [-g + 3.5, 4],
          [-g + 5, -1.5],
          [-g + 5, 1.5],
          [-g + 6.5, 0],
        ],
      };
      const attackers: [number, number][] =
        situation === "man_down_5v6"
          ? [
              [-g + 2.5, -3],
              [-g + 2.5, 3],
              [-g + 5.5, -6.5],
              [-g + 6, -2],
              [-g + 6, 2],
              [-g + 5.5, 6.5],
            ]
          : [
              [-g + 2, 0],
              [-g + 3, -7],
              [-g + 3, 7],
              [-g + 7, -5],
              [-g + 7.5, 0],
              [-g + 7, 5],
            ];
      tokens = [
        ourGk,
        ...shapes[situation].map(([x, y], i) => own(i + 2, x, y)),
        opp(1, g - 0.6, 0),
        ...attackers.map(([x, y], i) => opp(i + 2, x, y)),
        ball(attackers[4][0] + 0.4, attackers[4][1]),
      ];
      break;
    }
    case "counterattack": {
      tokens = [
        ourGk,
        own(2, -2, -6),
        own(3, -3, -1),
        own(4, -1, 4),
        own(5, -6, -3),
        own(6, -7, 2),
        own(7, -9, 0),
        theirGk,
        opp(2, -3, -4),
        opp(3, -4.5, 0),
        opp(4, -3.5, 5),
        opp(5, -8, -2),
        opp(6, -8.5, 2),
        opp(7, -10, 1),
        ball(-9, 0.6),
      ];
      break;
    }
    case "penalty": {
      tokens = [theirGk, own(5, g - 5, 0), ball(g - 5.4, 0)];
      break;
    }
    default:
      tokens = [ourGk, theirGk, ball(0, 0)];
  }
  return { tokens, arrows: [], texts: [], zones: [] };
}
