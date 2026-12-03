import { ATTACK_HITBOX_REACH, type EntityBody } from "@space-king/shared";

export interface CombatTarget {
  sessionId: string;
  body: EntityBody;
  team: string;
}

// The blade's hit zone is a rect below the attacker's feet, not the body
// itself -- matches the "sword thrust below the character" attack pose.
export function findDashHitTargets(
  attackerSessionId: string,
  attacker: EntityBody,
  attackerTeam: string,
  targets: Iterable<CombatTarget>,
  alreadyHit: ReadonlySet<string>,
): CombatTarget[] {
  if (attacker.hp <= 0) return [];

  const hitboxX = attacker.x;
  const hitboxY = attacker.y + attacker.height;
  const hitboxW = attacker.width;
  const hitboxH = ATTACK_HITBOX_REACH;

  const hits: CombatTarget[] = [];
  for (const target of targets) {
    if (target.sessionId === attackerSessionId) continue;
    if (target.body.hp <= 0) continue;
    if (target.team === attackerTeam) continue;
    if (alreadyHit.has(target.sessionId)) continue;

    const body = target.body;
    const overlaps =
      hitboxX < body.x + body.width &&
      hitboxX + hitboxW > body.x &&
      hitboxY < body.y + body.height &&
      hitboxY + hitboxH > body.y;
    if (overlaps) hits.push(target);
  }

  return hits;
}
