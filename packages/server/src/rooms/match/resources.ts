import {
  BASE_ZONE_HEIGHT,
  BASE_ZONE_WIDTH,
  FLOOR_TOP_Y,
  RESOURCE_PICKUP_RADIUS,
  getTeamBase,
  type EntityBody,
} from "@space-king/shared";

// Delivery requires the carrier's AABB to touch the base marker's footprint,
// not merely to be somewhere above its x-range.
export function isInsideTeamBase(body: EntityBody, team: string): boolean {
  const base = getTeamBase(team);
  const inBaseX = team === "blue"
    ? body.x < base.markerX + BASE_ZONE_WIDTH / 2
    : body.x + body.width > base.markerX - BASE_ZONE_WIDTH / 2;
  const inBaseY = body.y + body.height > FLOOR_TOP_Y - BASE_ZONE_HEIGHT
    && body.y < FLOOR_TOP_Y;
  return inBaseX && inBaseY;
}

export function isInPickupRange(
  body: EntityBody,
  resource: { x: number; y: number },
): boolean {
  const dx = body.x + body.width / 2 - resource.x;
  const dy = body.y + body.height / 2 - resource.y;
  return dx * dx + dy * dy <= RESOURCE_PICKUP_RADIUS * RESOURCE_PICKUP_RADIUS;
}
