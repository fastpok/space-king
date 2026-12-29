// Per-team coordination shared by all bots on one team. It prevents two bots
// from chasing the same resource or focusing the same enemy target.
export class BotTeamMemory {
  private readonly resourceClaims = new Map<string, string>();
  private readonly targetClaims = new Map<string, string>();

  claimResource(resourceId: string, botId: string): boolean {
    const owner = this.resourceClaims.get(resourceId);
    if (owner && owner !== botId) return false;
    this.resourceClaims.set(resourceId, botId);
    return true;
  }

  resourceOwner(resourceId: string): string | undefined {
    return this.resourceClaims.get(resourceId);
  }

  releaseResource(resourceId: string, botId: string): void {
    if (this.resourceClaims.get(resourceId) === botId) {
      this.resourceClaims.delete(resourceId);
    }
  }

  claimTarget(targetId: string, botId: string): boolean {
    const owner = this.targetClaims.get(targetId);
    if (owner && owner !== botId) return false;
    this.targetClaims.set(targetId, botId);
    return true;
  }

  targetOwner(targetId: string): string | undefined {
    return this.targetClaims.get(targetId);
  }

  releaseTarget(targetId: string, botId: string): void {
    if (this.targetClaims.get(targetId) === botId) {
      this.targetClaims.delete(targetId);
    }
  }

  releaseBot(botId: string): void {
    for (const [resourceId, owner] of this.resourceClaims) {
      if (owner === botId) this.resourceClaims.delete(resourceId);
    }
    for (const [targetId, owner] of this.targetClaims) {
      if (owner === botId) this.targetClaims.delete(targetId);
    }
  }

  clear(): void {
    this.resourceClaims.clear();
    this.targetClaims.clear();
  }
}
