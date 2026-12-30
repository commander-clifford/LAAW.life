import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`pagination follows the drag and reverses with the date (${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 860 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("ivy/");
    const dots = page.locator("button.day-carousel-dot > span");
    const date = page.locator(".location-today-control");
    const cards = page.locator("[data-day-card]");
    await expect(date).toHaveAttribute("data-scroll-progress", "0.0000");
    const first = (await cards.first().boundingBox())!;
    const second = (await cards.nth(1).boundingBox())!;
    const step = second.x - first.x;
    const start = first.x + first.width * 0.95;
    const y = first.y + 25;
    const widths = () => dots.evaluateAll(elements =>
      elements.slice(0, 3).map(dot => dot.getBoundingClientRect().width),
    );
    const [wide, small] = await widths();
    expect(wide).toBeGreaterThan(small);
    const colors = () => dots.evaluateAll(elements =>
      elements.slice(0, 2).map(dot => getComputedStyle(dot).backgroundColor),
    );
    const endpoints = await colors();
    await page.mouse.move(start, y);
    await page.mouse.down();
    for (const fraction of [0.25, 0.5, 0.75, 0.25]) {
      await page.mouse.move(start - step * fraction, y);
      await expect.poll(async () => Number(await date.getAttribute("data-scroll-progress")))
        .toBeCloseTo(fraction, 2);
      const progress = Number(await date.getAttribute("data-scroll-progress"));
      const [outgoing, incoming, other] = await widths();
      expect(outgoing).toBeCloseTo(wide - (wide - small) * progress, 1);
      expect(incoming).toBeCloseTo(small + (wide - small) * progress, 1);
      expect(other).toBe(small);
      for (const color of await colors()) expect(endpoints).not.toContain(color);
      await expect(page.locator('.day-carousel-dot[aria-current="true"]')).toHaveCount(1);
    }
    await page.mouse.up();
    await expect.poll(widths).toEqual([wide, small, small]);

    // The date has finished moving, but the next pair of dots still tracks the drag.
    await dots.nth(1).click();
    await expect.poll(widths).toEqual([small, wide, small]);
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(start - step / 2, y);
    await expect.poll(async () => (await widths())[2]).toBeCloseTo((wide + small) / 2, 0);
    await page.mouse.up();
  });
}
