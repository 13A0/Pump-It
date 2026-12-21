import { assets, sounds } from "../data/assets.js";
export class AssetManager {
  constructor() {
    this.timers = new WeakMap();
    const sources = new Set();
    for (const asset of Object.values(assets)) {
      for (const src of [
        asset.src,
        ...(asset.animation?.frames || []),
        asset.animation?.sheet,
      ].filter(Boolean)) {
        sources.add(src);
      }
    }
    for (const src of sources) {
      const image = new Image();
      image.src = src;
    }
  }
  mount(element, id) {
    clearInterval(this.timers.get(element));
    this.timers.delete(element);
    element.style.backgroundSize = "";
    element.style.backgroundPosition = "";
    const asset = assets[id];
    element.style.backgroundImage = `url("${asset.src}")`;
    element.dataset.asset = id;
  }
  animate(element, id) {
    this.mount(element, id);
    const animation = assets[id].animation;
    if (!animation || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let frame = 0;
    const draw = () => {
      if (animation.frames) {
        element.style.backgroundImage = `url("${animation.frames[frame]}")`;
      } else {
        element.style.backgroundImage = `url("${animation.sheet}")`;
        const columns = animation.columns;
        const rows = Math.ceil(animation.count / columns);
        const column = frame % columns;
        const row = Math.floor(frame / columns);
        const x = columns > 1 ? (column / (columns - 1)) * 100 : 0;
        const y = rows > 1 ? (row / (rows - 1)) * 100 : 0;
        element.style.backgroundSize = `${columns * 100}% ${rows * 100}%`;
        element.style.backgroundPosition = `${x}% ${y}%`;
      }
    };
    draw();
    const timer = setInterval(
      () => {
        frame++;
        if (frame >= (animation.frames?.length || animation.count)) {
          this.mount(element, id);
        } else draw();
      },
      1000 / (animation.fps || 12),
    );
    this.timers.set(element, timer);
  }
  src(id) {
    return assets[id]?.src;
  }
}
export class AudioManager {
  constructor() {
    this.enabled = false;
    this.clips = {};
    for (const [id, src] of Object.entries(sounds)) {
      if (!src) continue;
      this.clips[id] = new Audio(src);
      this.clips[id].volume = id === "music" ? 0.15 : 0.3;
    }
    // Let the splash decay across fast taps without creating unbounded voices.
    this.pumps = [];
    if (this.clips.pump) {
      this.pumps.push(this.clips.pump);
      for (let i = 1; i < 4; i++) {
        const voice = this.clips.pump.cloneNode();
        voice.volume = this.clips.pump.volume;
        this.pumps.push(voice);
      }
    }
    if (this.clips.music) this.clips.music.loop = true;
  }
  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.play("music");
    } else {
      for (const clip of Object.values(this.clips)) clip.pause();
      for (const voice of this.pumps) voice.pause();
    }
    return this.enabled;
  }
  play(id) {
    if (!this.enabled || !this.clips[id]) return;
    const clip = id === "pump" ? this.pumps.shift() : this.clips[id];
    if (id === "pump") this.pumps.push(clip);
    clip.currentTime = 0;
    clip.play().catch(() => {});
  }
}
