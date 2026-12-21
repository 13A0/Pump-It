import { Game } from "../scripts/engine.js";

export function villageGame() {
  const game = new Game(undefined, () => 0.1);
  game.state.offers = ["village"];
  game.start("village");
  return game;
}
