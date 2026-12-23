import { frameTransform } from "@/lib/sprite";

/**
 * Movimiento ligado al scroll, sin React: las piezas con `data-turn` giran y
 * las que llevan `data-float` se desplazan un poco respecto a la página.
 */
const turning = document.querySelectorAll<HTMLElement>("[data-turn]");
const floating = document.querySelectorAll<HTMLElement>("[data-float]");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

let request = 0;

function update() {
  request = 0;
  if (reduced.matches) {
    for (const image of floating) image.style.translate = "";
    return;
  }
  const height = window.innerHeight;

  for (const image of turning) {
    const box = image.parentElement!.getBoundingClientRect();
    if (box.bottom < 0 || box.top > height) continue;
    const progress = 1 - (box.top + box.height / 2) / height;
    const turn = Math.min(1, Math.max(0, progress));
    const last = Number(image.dataset.frames) - 1;
    image.style.transform = frameTransform(
      Math.round(turn * last),
      Number(image.dataset.rows),
    );
  }

  for (const image of floating) {
    const box = image.parentElement!.getBoundingClientRect();
    if (box.bottom < -200 || box.top > height + 200) continue;
    const distance = box.top + box.height / 2 - height / 2;
    image.style.translate = `0 ${(distance * Number(image.dataset.float)).toFixed(1)}px`;
  }
}

function schedule() {
  request ||= requestAnimationFrame(update);
}

window.addEventListener("scroll", schedule, { passive: true });
window.addEventListener("resize", schedule);
reduced.addEventListener("change", schedule);
schedule();
