// Pose library. Each animation is a small parametric cycle rather than a set
// of hand-placed pixels, so the same motion works for all three body sizes.

const TAU = Math.PI * 2;

function basePose() {
  return {
    lean: 4,
    head: 0,
    legs: [
      { hip: -6, knee: 3 },
      { hip: 6, knee: 3 },
    ],
    arms: [
      { sh: -16, el: 18 },
      { sh: 14, el: 26 },
    ],
    weaponAngle: 72,
    flame: 0,
    flameAngle: -18,
    cape: 0,
    rot: 0,
    lift: 0,
    ground: "feet",
    dx: 0,
  };
}

function idle(index, count, role) {
  const pose = basePose();
  const breath = Math.sin((index / count) * TAU);
  pose.lift = breath * 0.5;
  pose.lean = (role === "worker" ? 8 : 4) + breath * 1.4;
  pose.head = -breath * 1.2;
  pose.arms = [
    { sh: -16 + breath * 2, el: 18 },
    { sh: 14 + breath * 1.5, el: 26 - breath * 2 },
  ];
  pose.weaponAngle = 72 + breath * 2;
  pose.cape = breath * 0.8;
  return pose;
}

// One full stride per loop: contact, down, pass, contact (mirrored), down,
// pass. The far leg runs half a cycle behind the near one.
function walk(index, count, role) {
  const pose = basePose();
  const t = index / count;
  const legAt = (phase) => {
    const angle = TAU * phase;
    const hip = 24 * Math.cos(angle);
    const knee = 6 + 34 * Math.max(0, Math.sin(angle - 0.9));
    return { hip, knee };
  };
  pose.legs = [legAt(t + 0.5), legAt(t)];
  pose.lift = -0.9 + 1.6 * (0.5 - 0.5 * Math.cos(TAU * 2 * t));
  pose.lean = (role === "worker" ? 10 : 6) + 1.5 * Math.cos(TAU * t);
  pose.head = -1.5;
  const swing = 18 * Math.cos(TAU * t);
  const nearArm = 14 - swing;
  pose.arms = [
    { sh: -16 + swing, el: 18 + 6 * Math.cos(TAU * t) },
    { sh: nearArm, el: 26 - 4 * Math.cos(TAU * t) },
  ];
  pose.weaponAngle = 72 + (nearArm - 14) * 0.8;
  pose.cape = -Math.cos(TAU * t) * 1.4;
  return pose;
}

function air(index, count, role) {
  const pose = basePose();
  const t = index / count;
  const flicker = 0.5 + 0.5 * Math.sin(t * TAU);
  pose.ground = "none";
  pose.lift = Math.sin(t * TAU) * 0.6;

  if (role === "worker") {
    // A plain jump: no jets, arms up, knees tucked.
    pose.lean = 2 + Math.cos(t * TAU) * 2;
    pose.legs = [
      { hip: -22, knee: 55 },
      { hip: 18, knee: 45 },
    ];
    pose.arms = [
      { sh: -58, el: 26 },
      { sh: -44, el: 18 },
    ];
    return pose;
  }

  pose.lean = 22;
  pose.head = -10;
  pose.legs = [
    { hip: -44, knee: 26 },
    { hip: -28, knee: 16 },
  ];
  pose.arms = [
    { sh: -20, el: 24 },
    { sh: 58, el: 30 },
  ];
  pose.weaponAngle = 60;
  pose.flame = 1.4 + flicker * 0.7;
  pose.flameAngle = -72;
  pose.cape = Math.sin(t * TAU) * 1.8;
  return pose;
}

// Dive attack, four frames: wind-up, tip over, plunge, recover. The blade is
// aimed in world space, so it reads as a downward stab even as the torso leans.
function attack(index) {
  const pose = basePose();
  pose.ground = "none";
  pose.dx = -2;
  pose.flame = [0.8, 1.6, 2.3, 1.1][index];
  pose.flameAngle = [-30, -55, -65, -45][index];

  if (index === 0) {
    pose.lean = -14;
    pose.head = -8;
    pose.legs = [
      { hip: -18, knee: 40 },
      { hip: 16, knee: 34 },
    ];
    pose.arms = [
      { sh: -50, el: 40 },
      { sh: -70, el: 30 },
    ];
    pose.weaponAngle = 20;
  } else if (index === 1) {
    pose.lean = 28;
    pose.legs = [
      { hip: -20, knee: 46 },
      { hip: 20, knee: 30 },
    ];
    pose.arms = [
      { sh: -20, el: 30 },
      { sh: -30, el: 25 },
    ];
    pose.weaponAngle = 70;
  } else if (index === 2) {
    pose.lean = 52;
    pose.legs = [
      { hip: -26, knee: 50 },
      { hip: 24, knee: 26 },
    ];
    pose.arms = [
      { sh: -10, el: 20 },
      { sh: -14, el: 12 },
    ];
    pose.weaponAngle = 92;
  } else {
    pose.lean = 16;
    pose.legs = [
      { hip: -16, knee: 30 },
      { hip: 16, knee: 20 },
    ];
    pose.arms = [
      { sh: -6, el: 20 },
      { sh: 16, el: 22 },
    ];
    pose.weaponAngle = 100;
  }
  return pose;
}

// Five frames: hit reaction, knees buckle, fall, impact, settle. The whole
// body rotates about the ground point; grounding uses every joint so the
// character ends up lying on the floor instead of standing on its feet.
function death(index) {
  const pose = basePose();
  pose.flame = 0;

  if (index === 0) {
    pose.lean = -16;
    pose.head = -12;
    pose.legs = [
      { hip: -10, knee: 8 },
      { hip: 10, knee: 6 },
    ];
    pose.arms = [
      { sh: -70, el: 20 },
      { sh: -55, el: 25 },
    ];
    pose.weaponAngle = 70;
    pose.lift = 1;
    pose.ground = "feet";
  } else if (index === 1) {
    pose.lean = 14;
    pose.legs = [
      { hip: -14, knee: 65 },
      { hip: 12, knee: 55 },
    ];
    pose.arms = [
      { sh: 30, el: 30 },
      { sh: 35, el: 35 },
    ];
    pose.weaponAngle = 110;
    pose.lift = -4;
    pose.ground = "feet";
  } else if (index === 2) {
    pose.rot = 32;
    pose.dx = -8;
    pose.ground = "all";
    pose.legs = [
      { hip: -10, knee: 70 },
      { hip: 20, knee: 60 },
    ];
    pose.arms = [
      { sh: 50, el: 20 },
      { sh: 55, el: 25 },
    ];
    pose.weaponAngle = 120;
  } else if (index === 3) {
    pose.rot = 64;
    pose.dx = -14;
    pose.ground = "all";
    pose.legs = [
      { hip: -30, knee: 95 },
      { hip: 10, knee: 80 },
    ];
    pose.arms = [
      { sh: 62, el: 16 },
      { sh: 48, el: 22 },
    ];
    pose.weaponAngle = 140;
  } else {
    pose.rot = 88;
    pose.dx = -16;
    pose.ground = "all";
    pose.legs = [
      { hip: -40, knee: 100 },
      { hip: 0, knee: 90 },
    ];
    pose.arms = [
      { sh: 70, el: 18 },
      { sh: 42, el: 28 },
    ];
    pose.weaponAngle = 150;
  }
  return pose;
}

export function poseFor(role, anim, index, count) {
  switch (anim) {
    case "idle":
      return idle(index, count, role);
    case "walk":
      return walk(index, count, role);
    case "air":
      return air(index, count, role);
    case "attack":
      return attack(index, count, role);
    case "death":
      return death(index, count, role);
    default:
      throw new Error(`unknown animation: ${anim}`);
  }
}
