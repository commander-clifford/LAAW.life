import { expect, test } from "@playwright/test";

test("search finds current downloaded events and clears using the keyboard", async ({ page }) => {
  await page.goto("ivy/");
  const input = page.getByRole("searchbox", { name: "Search events" });
  await expect(input).toBeVisible();
  await input.fill("not-an-event-6cc782");
  await expect(page.getByText("0 matching listings · 0 dates")).toBeVisible();
  await expect(page.getByText(/No matches for/)).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(input).toHaveValue("");
  await expect(page.getByRole("status").filter({ hasText: /matching listings?/ })).toHaveCount(0);
});

for (const width of [390, 1280]) {
  test(`search covers historical/future descriptions and paginates at ${width}px`, async ({ page }) => {
    const { readFileSync } = await import("node:fs");
    const agendas = JSON.parse(readFileSync(new URL("../.calendar-data/agendas.json", import.meta.url), "utf8"));
    const source = agendas["ivy-station"];
    const generatedAt = new Date(Date.parse(source.generatedAt) + 1000).toISOString();
    await page.clock.setFixedTime(new Date(Date.parse(source.generatedAt) + 2000));
    await page.setViewportSize({ width, height: 900 });
    const dates = [source.availableDateKeys[0], source.availableDateKeys.at(-1)];
    const events = Array.from({ length: 70 }, (_, index) => ({
      id: `fixture-${index}`, allDay: true, title: `Watch party ${index + 1}`,
      description: `Seahawks football club <img src=x onerror=alert(1)>`, location: "Community room", sourceName: "Search fixture",
      start: `${dates[index % 2]}T19:00:00.000Z`, end: `${dates[index % 2]}T20:00:00.000Z`, dateKeys: [dates[index % 2]],
    }));
    await page.route("**/calendar-data/agendas.json", route => route.fulfill({ json: { ...agendas, "ivy-station": { ...source, generatedAt, events } } }));
    await page.goto("ivy/");
    const input = page.getByRole("searchbox", { name: "Search events" });
    await input.fill("SEAHAWKS football");
    await expect(page.getByText("70 matching listings · 70 dates")).toBeVisible();
    const results = page.locator("section[aria-labelledby]").filter({ has: input }).locator("ul[aria-label=\"Matching listings\"] > li");
    await expect(results).toHaveCount(20);
    await page.getByRole("button", { name: /Show more listings/ }).click();
    await expect(results).toHaveCount(40);
    await page.getByRole("button", { name: /Show more listings/ }).click();
    await expect(results).toHaveCount(60);
    await page.getByRole("button", { name: /Show more listings/ }).click();
    await expect(results).toHaveCount(70);
    await results.first().getByText("Event details").click();
    await expect(results.first().getByText(/<img src=x/)).toBeVisible();
    await expect(results.locator("img")).toHaveCount(0);
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
  });
}

for (const width of [320, 393, 600, 1440]) {
  test(`search shares the location and active-card side margins at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("ivy/");
    await page.locator('.day-carousel[aria-busy="false"]').waitFor();
    const heading = await page.locator('.location-heading-section').boundingBox();
    const card = await page.locator('[data-day-card][data-active="true"]').boundingBox();
    const search = await page.locator('section').filter({ has: page.getByRole('searchbox') }).boundingBox();
    const disclosure = await page.locator('.calendar-disclosure').boundingBox();
    for (const box of [search, disclosure, heading]) {
      expect(Math.abs(box!.x - card!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(box!.width - card!.width)).toBeLessThanOrEqual(1);
    }
  });
}

test("known recurring host shows one listing with upcoming and newest-first past dates",async({page})=>{
  const {readFileSync}=await import("node:fs");
  const agendas=JSON.parse(readFileSync(new URL("../.calendar-data/agendas.json",import.meta.url),"utf8"));
  const source=agendas["ivy-station"];
  const now=new Date(Date.parse(source.generatedAt)+2000);
  const generatedAt=new Date(Date.parse(source.generatedAt)+1000).toISOString();
  const rows=[-14,-7,7,14].map((offset,index)=>{
    const start=new Date(now.getTime()+offset*86400000);
    return {id:`series-fixture-${index}`,title:"@Luckyguesstrivia",sourceName:"Search fixture",location:null,allDay:false,start:start.toISOString(),end:new Date(start.getTime()+7200000).toISOString(),dateKeys:[start.toISOString().slice(0,10)]};
  });
  await page.clock.setFixedTime(now);
  await page.route("**/calendar-data/agendas.json",route=>route.fulfill({json:{...agendas,"ivy-station":{...source,generatedAt,events:rows}}}));
  await page.goto("ivy/");
  const input=page.getByRole("searchbox",{name:"Search events"});
  await input.fill("lucky guess");
  const results=page.getByRole("list",{name:"Matching listings"});
  await expect(results.locator(":scope > li")).toHaveCount(1);
  await expect(results.getByRole("heading",{name:"Lucky Guess Trivia"})).toBeVisible();
  await expect(page.getByText("1 matching listing · 4 dates")).toBeVisible();
  await expect(results.locator("time:visible")).toHaveCount(2);
  await page.getByRole("button",{name:"Past",exact:true}).click();
  await expect(page.getByText("1 matching listing · 2 dates")).toBeVisible();
  await expect(results.locator("time").first()).toHaveAttribute("datetime",rows[1].start);
  await expect(results.locator("time").last()).toHaveAttribute("datetime",rows[0].start);
  await page.getByRole("button",{name:"Upcoming",exact:true}).click();
  await expect(results.locator("time").first()).toHaveAttribute("datetime",rows[2].start);
  await input.press("Escape");
  await expect(input).toBeFocused();await expect(input).toHaveValue("");
});
