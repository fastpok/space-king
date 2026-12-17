import Phaser from "phaser";
import { Button, Label, Panel, RoomListItem, COLORS } from "./index";
import type { RoomInfo } from "./components/RoomListItem";

const PAGE_SIZE = 6;

export class RoomBrowser extends Phaser.GameObjects.Container {
  private empty: Phaser.GameObjects.Container;
  private status: Label;
  private prevPage: Button;
  private nextPage: Button;
  private rooms: RoomInfo[] = [];
  private items: RoomListItem[] = [];
  private page = 0;
  private request?: AbortController;
  private busy = false;

  constructor(scene: Phaser.Scene, private enter: (id?: string) => Promise<void>) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.add([
      new Panel(scene, 452, 372, 776, 452),
      new Panel(scene, 1040, 372, 352, 452),
      new Label(scene, 112, 188, "ROOM", "button", COLORS.gold).setOrigin(0, 0.5),
      new Label(scene, 344, 188, "STATUS", "button", COLORS.gold).setOrigin(0, 0.5),
      new Label(scene, 568, 188, "PLAYERS", "button", COLORS.gold),
      new Label(scene, 1040, 210, "HOST A GAME", "heading"),
      scene.add.image(1040, 332, "king-blue-idle").setScale(2),
      new Label(scene, 1040, 456, "Start a new battle."),
      new Button(scene, 1040, 528, "CREATE ROOM", {
        selected: true, width: 284, height: 60, onClick: () => this.connect(),
      }),
      new Button(scene, 1116, 656, "REFRESH", { onClick: () => this.refresh() }),
    ]);
    this.empty = scene.add.container(452, 326, [
      scene.add.image(-68, 0, "worker-blue-idle").setScale(2),
      scene.add.image(68, 0, "worker-gold-idle").setScale(2).setFlipX(true),
      new Label(scene, 0, 86, "NO ROOMS YET", "heading"),
    ]);
    this.add(this.empty);
    this.prevPage = new Button(scene, 154, 554, "< PREV", { width: 124, onClick: () => this.show(this.page - 1) });
    this.nextPage = new Button(scene, 750, 554, "NEXT >", { width: 124, onClick: () => this.show(this.page + 1) });
    this.status = new Label(scene, 452, 554, "", "body", COLORS.muted);
    this.add([this.prevPage, this.nextPage, this.status]);
    this.once("destroy", () => this.request?.abort());
    this.refresh();
  }

  private async refresh() {
    if (this.busy) return;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.rooms = [];
    this.show(0);
    this.empty.setVisible(false);
    this.status.setText("Searching for rooms...");
    try {
      const response = await fetch("/rooms", { signal: request.signal });
      if (!response.ok) throw new Error();
      const rooms = await response.json();
      if (request.signal.aborted) return;
      this.rooms = rooms;
      this.show(0);
    } catch {
      if (!request.signal.aborted) this.status.setText("Search failed. Try refresh.").setColor(COLORS.danger);
    }
  }

  private show(page: number) {
    if (this.busy) return;
    this.page = page;
    this.items.forEach(item => item.destroy());
    const start = page * PAGE_SIZE;
    this.items = this.rooms.slice(start, start + PAGE_SIZE).map((room, i) =>
      new RoomListItem(this.scene, 236 + i * 52, room, () => this.connect(room.roomId)));
    if (this.items.length) this.add(this.items);
    const pages = Math.ceil(this.rooms.length / PAGE_SIZE);
    this.prevPage.setVisible(pages > 1).setEnabled(page > 0);
    this.nextPage.setVisible(pages > 1).setEnabled(page + 1 < pages);
    this.empty.setVisible(!pages);
    this.status.setPosition(452, pages ? 554 : 462).setColor(COLORS.muted)
      .setText(pages ? "Page " + (page + 1) + " / " + pages : "Create a room to get started.");
  }

  private async connect(id?: string) {
    if (this.busy) return;
    this.busy = true;
    this.request?.abort();
    this.status.setText(id ? "Joining..." : "Creating...").setColor(COLORS.gold);
    try {
      await this.enter(id);
    } catch {
      this.busy = false;
      if (this.active) this.status.setText("Connection failed").setColor(COLORS.danger);
    }
  }
}
