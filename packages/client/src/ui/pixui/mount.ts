import type { Scene } from "phaser";
import { SceneMount } from "./vendor";

/** Creates a PixUI mount matching the game's logical canvas size. */
export function createUiMount(scene: Scene): SceneMount {
  const viewport = () => ({ width: scene.scale.width, height: scene.scale.height });
  const mount = new SceneMount(scene, { viewport });
  const { width, height } = viewport();
  mount.node.layout.width = width;
  mount.node.layout.height = height;
  mount.resolveLayout();
  return mount;
}
