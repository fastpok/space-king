// A side-on, chunky pixel rig. Every role is the same skeleton with different
// limb lengths and gear; poses only rotate joints, so all animations share one
// set of drawing routines.

import { Raster, capsule, ellipse, poly, rect, rectRot } from "./raster.mjs";
import { HUMAN_PALETTE, ORC_PALETTE } from "./palettes.mjs";

const D2R = Math.PI / 180;

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const down = (angle, length) => ({
  x: Math.sin(angle * D2R) * length,
  y: Math.cos(angle * D2R) * length,
});
const up = (angle, length) => ({
  x: Math.sin(angle * D2R) * length,
  y: -Math.cos(angle * D2R) * length,
});

export const ROLES = {
  worker: {
    thigh: 5.5,
    shin: 5.5,
    footLen: 3.4,
    torsoLen: 7.5,
    waistW: 4.6,
    chestW: 6.0,
    hipHalf: 1.8,
    shoulderHalf: 3.9,
    upperArm: 4.2,
    foreArm: 3.8,
    armR: 1.4,
    thighR: 1.6,
    shinR: 1.3,
    bootR: 1.2,
    headR: 2.8,
    weapon: null,
    bladeLen: 0,
    bladeW: 0,
    pack: true,
    packW: 4.0,
    packH: 5.0,
    shoulderPad: 2.0,
    cape: false,
  },
  soldier: {
    thigh: 7,
    shin: 7,
    footLen: 4.0,
    torsoLen: 10,
    waistW: 4.6,
    chestW: 7.4,
    hipHalf: 2.2,
    shoulderHalf: 4.8,
    upperArm: 5.2,
    foreArm: 4.8,
    armR: 1.5,
    thighR: 1.9,
    shinR: 1.5,
    bootR: 1.35,
    headR: 2.9,
    weapon: "blade",
    bladeLen: 11,
    bladeW: 2.5,
    pack: true,
    packW: 4.6,
    packH: 6.4,
    shoulderPad: 2.4,
    cape: false,
  },
  king: {
    thigh: 8.5,
    shin: 8.5,
    footLen: 4.6,
    torsoLen: 12,
    waistW: 6.6,
    chestW: 10,
    hipHalf: 2.6,
    shoulderHalf: 6.2,
    upperArm: 6.4,
    foreArm: 6,
    armR: 1.8,
    thighR: 2.2,
    shinR: 1.8,
    bootR: 1.6,
    headR: 3.6,
    weapon: "greatblade",
    bladeLen: 17,
    bladeW: 2.4,
    pack: true,
    packW: 5.4,
    packH: 7.4,
    shoulderPad: 3.2,
    cape: true,
  },
};

function rotateInPlace(point, angleDeg) {
  if (!angleDeg) return;
  const a = angleDeg * D2R;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = point.x * c - point.y * s;
  const y = point.x * s + point.y * c;
  point.x = x;
  point.y = y;
}

function buildJoints(cfg, pose, anchor) {
  const legLen = cfg.thigh + cfg.shin;
  const hipCenter = { x: 0, y: -legLen };
  const neck = add(hipCenter, up(pose.lean, cfg.torsoLen));
  const chest = add(hipCenter, up(pose.lean, cfg.torsoLen - 1.4));
  const perp = { x: Math.cos(pose.lean * D2R), y: Math.sin(pose.lean * D2R) };

  const hip = [
    add(hipCenter, mul(perp, -cfg.hipHalf)),
    add(hipCenter, mul(perp, cfg.hipHalf)),
  ];
  const shoulder = [
    add(add(chest, mul(perp, -cfg.shoulderHalf * 0.46)), { x: 0, y: 0.5 }),
    add(add(chest, mul(perp, cfg.shoulderHalf * 0.46)), { x: 0, y: -0.2 }),
  ];

  const knee = [];
  const ankle = [];
  const foot = [];
  for (let i = 0; i < 2; i += 1) {
    const leg = pose.legs[i];
    knee[i] = add(hip[i], down(leg.hip, cfg.thigh));
    ankle[i] = add(knee[i], down(leg.hip + leg.knee, cfg.shin));
    foot[i] = add(ankle[i], { x: cfg.footLen, y: 0 });
  }

  const elbow = [];
  const hand = [];
  for (let i = 0; i < 2; i += 1) {
    const arm = pose.arms[i];
    elbow[i] = add(shoulder[i], down(arm.sh, cfg.upperArm));
    hand[i] = add(elbow[i], down(arm.sh + arm.el, cfg.foreArm));
  }

  const headCenter = add(neck, up(pose.lean + (pose.head ?? 0), cfg.headR + 0.4));

  const points = [
    hipCenter,
    neck,
    chest,
    headCenter,
    ...hip,
    ...shoulder,
    ...knee,
    ...ankle,
    ...foot,
    ...elbow,
    ...hand,
  ];
  if (pose.rot) {
    for (const point of points) rotateInPlace(point, pose.rot);
  }
  // `points` now shares references with the named joints, so the ground shift
  // below moves everything at once.

  let groundY = 0;
  const ground = pose.ground ?? "feet";
  if (ground === "feet") {
    groundY = Math.max(foot[0].y + cfg.bootR, foot[1].y + cfg.bootR);
  } else if (ground === "all") {
    // Lying down: rest on whatever part is lowest, including part thickness.
    const samples = [
      [hipCenter, cfg.waistW / 2],
      [chest, (cfg.chestW / 2) * 0.92],
      [neck, 2],
      [headCenter, cfg.headR],
      [foot[0], cfg.bootR],
      [foot[1], cfg.bootR],
      [hand[0], cfg.armR],
      [hand[1], cfg.armR],
    ];
    groundY = -Infinity;
    for (const [point, radius] of samples) groundY = Math.max(groundY, point.y + radius);
  }

  const offsetX = anchor.x + (pose.dx ?? 0);
  const offsetY = anchor.y - groundY - (pose.lift ?? 0);
  for (const point of points) {
    point.x += offsetX;
    point.y += offsetY;
  }

  return {
    cfg,
    lean: pose.lean,
    perp,
    hipCenter,
    neck,
    chest,
    headCenter,
    hip,
    knee,
    ankle,
    foot,
    shoulder,
    elbow,
    hand,
  };
}

function drawCape(r, cfg, pose, joints) {
  const sway = pose.cape ?? 0;
  const top = joints.chest;
  const bottom = joints.hipCenter.y + 8;
  const points = [
    { x: top.x - 3.2, y: top.y - 1.8 },
    { x: top.x + 1.6, y: top.y - 2.2 },
    { x: top.x - 1.0 + sway, y: bottom + 0.5 },
    { x: top.x - 7.0 + sway, y: bottom + 1.2 },
  ];
  r.paint("cloth", poly(points), { dim: 0.82 });
}

function drawLeg(r, cfg, joints, index, dim) {
  const hip = joints.hip[index];
  const knee = joints.knee[index];
  const ankle = joints.ankle[index];
  const foot = joints.foot[index];

  r.paint("armor", capsule(hip.x, hip.y, knee.x, knee.y, cfg.thighR, cfg.thighR * 0.82), { dim });
  r.paint("armor", capsule(knee.x, knee.y, ankle.x, ankle.y, cfg.shinR, cfg.shinR * 0.78), { dim });
  r.paint("boot", capsule(ankle.x, ankle.y, foot.x, foot.y, cfg.bootR, cfg.bootR * 0.82), { dim });
  // Knee pad: a small plate that gives the leg a joint at 1x.
  r.paint("armor2", ellipse(knee.x, knee.y - 0.2, cfg.shinR * 0.95, cfg.shinR * 0.8), { dim });
}

function drawArm(r, cfg, joints, index, dim, material = "armor") {
  const shoulder = joints.shoulder[index];
  const elbow = joints.elbow[index];
  const hand = joints.hand[index];

  r.paint(material, capsule(shoulder.x, shoulder.y, elbow.x, elbow.y, cfg.armR, cfg.armR * 0.85), { dim });
  r.paint(material, capsule(elbow.x, elbow.y, hand.x, hand.y, cfg.armR * 0.85, cfg.armR * 0.7), { dim });
  r.paint("boot", ellipse(hand.x, hand.y, cfg.armR * 0.95, cfg.armR * 0.85), { dim });
}

function packGeometry(cfg, pose, joints, perp) {
  const lean = pose.lean;
  const depth = { x: -perp.x, y: -perp.y };
  const downVec = { x: Math.sin(lean * D2R), y: Math.cos(lean * D2R) };
  const center = add(
    joints.chest,
    add(mul(depth, cfg.chestW * 0.45 + cfg.packW / 2 - 0.6), mul(downVec, 2.2)),
  );

  const nozzles = [
    add(add(center, mul(downVec, cfg.packH / 2 - 0.2)), mul(perp, -1.1)),
    add(add(center, mul(downVec, cfg.packH / 2 - 0.2)), mul(perp, 1.1)),
  ];

  return { center, nozzles, downVec, lean };
}

function drawPack(r, cfg, pack) {
  const { center, nozzles, downVec, lean } = pack;
  r.paint("pack", rectRot(center.x, center.y, cfg.packW, cfg.packH, lean));
  // Banding so the pack does not read as a plain box.
  const bandCenter = add(center, mul(downVec, -cfg.packH * 0.18));
  r.paint(
    "metal",
    rectRot(bandCenter.x, bandCenter.y, cfg.packW + 0.6, 1.1, lean),
    { rim: false, flat: true, dim: 0.9 },
  );
  for (const nozzle of nozzles) {
    r.paint("metal", ellipse(nozzle.x, nozzle.y, 0.9, 0.7), { rim: false, flat: true });
  }
}

function drawFlame(r, pose, pack) {
  if (pose.flame <= 0.05) return;
  const flameDir = down(pose.flameAngle ?? -40, 1);
  const length = 2.6 + 6.5 * pose.flame;
  for (const nozzle of pack.nozzles) {
    const tip = add(nozzle, mul(flameDir, length));
    r.paint("flame", capsule(nozzle.x, nozzle.y, tip.x, tip.y, 1.35, 0.4), { dim: 0.95 });
    r.paint(
      "flameCore",
      capsule(nozzle.x, nozzle.y, tip.x, tip.y, 0.8, 0.25),
      { rim: false, flat: true },
    );
  }
}

function drawTorso(r, cfg, joints) {
  r.paint(
    "armor",
    capsule(
      joints.hipCenter.x,
      joints.hipCenter.y,
      joints.neck.x,
      joints.neck.y,
      cfg.waistW / 2,
      (cfg.chestW / 2) * 0.92,
    ),
  );
  // Chest yoke: a plate across the shoulders that breaks up the torso mass.
  r.paint(
    "armor2",
    capsule(
      joints.shoulder[0].x,
      joints.shoulder[0].y - 0.6,
      joints.shoulder[1].x,
      joints.shoulder[1].y - 0.6,
      1.5,
    ),
    { rim: false },
  );
  // Belt across the hips.
  r.paint(
    "cloth",
    capsule(
      joints.hip[0].x - 0.4,
      joints.hip[0].y - 0.6,
      joints.hip[1].x + 0.4,
      joints.hip[1].y - 0.6,
      1.25,
    ),
    { rim: false },
  );
}

function drawShoulders(r, cfg, team, joints) {
  for (let i = 0; i < 2; i += 1) {
    const shoulder = joints.shoulder[i];
    r.paint(
      "armor2",
      ellipse(shoulder.x, shoulder.y - 0.5, cfg.shoulderPad, cfg.shoulderPad * 0.78),
      { dim: i === 0 ? 0.85 : 1 },
    );
    if (team === "gold") {
      // A small upward spike reads as orc gear at 1x.
      const spike = [
        { x: shoulder.x - 0.9, y: shoulder.y - 1.2 },
        { x: shoulder.x + 1.1, y: shoulder.y - 1.4 },
        { x: shoulder.x - 0.2, y: shoulder.y - cfg.shoulderPad - 2.1 },
      ];
      r.paint("tusk", poly(spike), { dim: i === 0 ? 0.85 : 1 });
    }
  }
}

function drawHead(r, cfg, role, team, pose, joints) {
  const head = joints.headCenter;
  const radius = cfg.headR;

  // Neck / under-suit bridge so the helmet does not float over the torso.
  r.paint(
    "boot",
    capsule(joints.neck.x - 0.2, joints.neck.y + 1.2, head.x - 0.2, head.y + radius * 0.55, 1.1),
    { rim: false },
  );

  if (team === "gold") {
    // Orc: bare head, heavy jaw, tusks, one visible eye.
    r.paint("skin", ellipse(head.x, head.y, radius, radius * 0.98));
    r.paint("skin", ellipse(head.x + radius * 0.5, head.y + radius * 0.22, radius * 0.62, radius * 0.55), {
      rim: false,
    });
    r.paint("eye", rect(head.x + radius * 0.18, head.y - radius * 0.24, 1.6, 1.2), {
      rim: false,
      flat: true,
    });
    r.paint("tusk", rect(head.x + radius * 0.82, head.y + radius * 0.34, 1.0, 2.2), {
      rim: false,
      flat: true,
    });
    r.paint("tusk", rect(head.x + radius * 0.12, head.y + radius * 0.56, 1.0, 1.6), {
      rim: false,
      flat: true,
    });
    // Leather cap, high on the skull so the green face stays visible.
    r.paint("cloth", ellipse(head.x - radius * 0.2, head.y - radius * 0.62, radius * 0.85, radius * 0.48));
    if (role === "king") {
      for (let i = -1; i <= 1; i += 1) {
        const base = {
          x: head.x + i * radius * 0.55,
          y: head.y - radius * 0.9,
        };
        r.paint(
          "tusk",
          poly([
            { x: base.x - 0.7, y: base.y },
            { x: base.x + 0.7, y: base.y },
            { x: base.x + i * 0.6, y: base.y - 2.4 },
          ]),
          { flat: true },
        );
      }
    }
    return;
  }

  // Human: sealed helmet with a glowing visor slit.
  r.paint("skin", ellipse(head.x + radius * 0.1, head.y + radius * 0.5, radius * 0.55, radius * 0.4), {
    rim: false,
  });
  r.paint("armor", ellipse(head.x, head.y, radius * 1.02, radius));
  r.paint("armor2", ellipse(head.x - radius * 0.25, head.y - radius * 0.3, radius * 0.72, radius * 0.55), {
    rim: false,
  });
  r.paint("visor", rect(head.x + radius * 0.02, head.y - radius * 0.12, radius * 0.98, 1.4), {
    rim: false,
    flat: true,
  });
  // Chin guard.
  r.paint("armor", ellipse(head.x + radius * 0.15, head.y + radius * 0.62, radius * 0.6, radius * 0.4), {
    rim: false,
  });
  if (role === "king") {
    const crownY = head.y - radius * 0.92;
    for (let i = -1; i <= 1; i += 1) {
      const x = head.x + i * radius * 0.6;
      r.paint(
        "metal",
        poly([
          { x: x - 0.8, y: crownY + 1.2 },
          { x: x + 0.8, y: crownY + 1.2 },
          { x: x, y: crownY - 2.2 - (i === 0 ? 0.6 : 0) },
        ]),
        { flat: true },
      );
    }
  }
}

function drawWeapon(r, cfg, team, pose, joints) {
  const hand = joints.hand[1];
  const angle = pose.weaponAngle;
  const dir = { x: Math.cos(angle * D2R), y: Math.sin(angle * D2R) };
  const normal = { x: -dir.y, y: dir.x };

  // Grip behind the fist.
  const grip = add(hand, mul(dir, -1.8));
  r.paint("cloth", capsule(grip.x, grip.y, hand.x + dir.x * 1.0, hand.y + dir.y * 1.0, 0.85), {
    rim: false,
  });

  const guardCenter = add(hand, mul(dir, 1.4));
  r.paint(
    "metal",
    capsule(
      guardCenter.x - normal.x * 1.7,
      guardCenter.y - normal.y * 1.7,
      guardCenter.x + normal.x * 1.7,
      guardCenter.y + normal.y * 1.7,
      0.7,
    ),
    { rim: false, flat: true },
  );

  const base = add(hand, mul(dir, 2.1));
  const tip = add(hand, mul(dir, cfg.bladeLen));
  const halfBase = cfg.bladeW / 2;
  const tipHalf = team === "gold" ? 0.55 : 0.3;
  const blade = poly([
    add(base, mul(normal, halfBase)),
    add(base, mul(normal, -halfBase)),
    add(tip, mul(normal, -tipHalf)),
    add(tip, mul(normal, tipHalf)),
  ]);
  r.paint("metal", blade);

  if (team === "gold") {
    // A heavier cleaver: an extra dark notch near the tip.
    const notch = add(tip, mul(dir, -2.4));
    r.paint("cloth", poly([
      add(notch, mul(normal, -halfBase - 0.4)),
      add(notch, mul(normal, halfBase + 0.2)),
      add(add(notch, mul(dir, -1.4)), mul(normal, halfBase + 0.2)),
    ]), { rim: false, flat: true });
  } else {
    // Energy edge along the striking side.
    r.paint(
      "visor",
      capsule(
        add(base, mul(normal, halfBase - 0.4)).x,
        add(base, mul(normal, halfBase - 0.4)).y,
        add(tip, mul(normal, tipHalf)).x,
        add(tip, mul(normal, tipHalf)).y,
        0.45,
        0.2,
      ),
      { rim: false, flat: true },
    );
  }
}

function drawFigure(r, cfg, role, team, pose, joints) {
  const pack = cfg.pack ? packGeometry(cfg, pose, joints, joints.perp) : null;
  if (cfg.cape) drawCape(r, cfg, pose, joints);
  // Exhaust sits behind the legs and body, so it is painted first.
  if (pack) drawFlame(r, pose, pack);
  const arms = team === "gold" ? "skin" : "armor2";
  drawArm(r, cfg, joints, 0, 0.66, team === "gold" ? "skin" : "armor");
  drawLeg(r, cfg, joints, 0, 0.74);
  drawLeg(r, cfg, joints, 1, 1);
  if (pack) drawPack(r, cfg, pack);
  drawTorso(r, cfg, joints);
  drawArm(r, cfg, joints, 1, 1, arms);
  drawShoulders(r, cfg, team, joints);
  drawHead(r, cfg, role, team, pose, joints);
  if (cfg.weapon) drawWeapon(r, cfg, team, pose, joints);
}

export function renderFigure(role, team, pose, options) {
  const cfg = ROLES[role];
  const palette = team === "gold" ? ORC_PALETTE : HUMAN_PALETTE;
  const raster = new Raster(options.width, options.height, palette);
  const joints = buildJoints(cfg, pose, {
    x: options.width / 2,
    y: options.feetY,
  });
  drawFigure(raster, cfg, role, team, pose, joints);

  // Keep the collapsed death poses inside the frame. Other animations are
  // built to fit; shifting them would make the body wobble between frames
  // just because a flame or blade tip crossed the edge.
  const bounds = pose.ground === "all" ? raster.bounds() : null;
  if (bounds) {
    let dx = 0;
    let dy = 0;
    if (bounds.maxX > options.width - 2) dx = options.width - 2 - bounds.maxX;
    else if (bounds.minX < 1) dx = 1 - bounds.minX;
    if (bounds.minY < 1) dy = 1 - bounds.minY;
    raster.shift(dx, dy);
  }
  return raster;
}
