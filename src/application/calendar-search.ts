import type { CalendarAgendaItem } from "@/src/application/ports";

export type CalendarSearchRange = "all" | "upcoming" | "past";
export type CalendarSearchGroup = Readonly<{
  key: string;
  title: string;
  handle?: string;
  upcoming: readonly CalendarAgendaItem[];
  past: readonly CalendarAgendaItem[];
  sourceName: string;
}>;

const normalize = (value: string) => value.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
function identity(event: CalendarAgendaItem) {
  const title = event.title.trim();
  // Explicit, known calendar identity; no inferred social profile or ownership.
  if (["@luckyguesstrivia", "lucky guess trivia"].includes(normalize(title))) {
    return { key: "handle:luckyguesstrivia", title: "Lucky Guess Trivia", handle: "@LuckyGuessTrivia" };
  }
  if (/^@[a-z0-9_.]+$/i.test(title)) {
    return { key: "handle:" + normalize(title), title, handle: title };
  }
  return { key: "title:" + normalize(event.sourceCalendarId ?? event.sourceName) + ":" + normalize(title), title };
}

export function searchCalendarEvents(events: readonly CalendarAgendaItem[], query: string): CalendarAgendaItem[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  return events.filter((event) => {
    const identified = identity(event);
    const text = normalize([event.title, identified.title, identified.handle ?? "", event.description ?? "", event.location ?? "", event.sourceName].join(" "));
    return terms.every((term) => text.includes(term));
  }).sort((a, b) => b.start.localeCompare(a.start) || a.title.localeCompare(b.title));
}

export function searchCalendarGroups(events: readonly CalendarAgendaItem[], query: string, now: number, range: CalendarSearchRange = "all"): CalendarSearchGroup[] {
  const groups = new Map<string, {key:string; title:string; handle?:string; sourceName:string; upcoming:CalendarAgendaItem[]; past:CalendarAgendaItem[]}>();
  for (const event of searchCalendarEvents(events, query)) {
    const item = identity(event);
    let group = groups.get(item.key);
    if (!group) {
      group = { ...item, sourceName: event.sourceName, upcoming: [], past: [] };
      groups.set(item.key, group);
    }
    if (Date.parse(event.end) > now) group.upcoming.push(event);
    else group.past.push(event);
  }
  const result = [...groups.values()];
  for (const group of result) {
    group.upcoming.sort((a,b)=>a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
    group.past.sort((a,b)=>b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
  }
  // Useful dates first, not distant recurring placeholders; historical results newest-first.
  return result.filter(g => range === "all" || (range === "upcoming" ? g.upcoming.length : g.past.length))
    .sort((a,b)=>{
      if(range!=="past") {
        if (Boolean(a.upcoming.length)!==Boolean(b.upcoming.length)) return a.upcoming.length ? -1 : 1;
        if (a.upcoming.length && b.upcoming.length) return a.upcoming[0].start.localeCompare(b.upcoming[0].start) || a.title.localeCompare(b.title);
      }
      return (b.past[0]?.start ?? "").localeCompare(a.past[0]?.start ?? "") || a.title.localeCompare(b.title);
    });
}
