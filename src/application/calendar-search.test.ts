import { describe, expect, it } from "vitest";
import { searchCalendarEvents, searchCalendarGroups } from "@/src/application/calendar-search";
import { buildCalendarAgendaFromIcs } from "@/src/infrastructure/google-calendar-agenda-provider";

const agenda = buildCalendarAgendaFromIcs({
  now: new Date("2026-10-02T12:00:00Z"), timeZone: "America/Los_Angeles",
  feeds: [{ calendarKey: "test", body: `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:past
DTSTART:20260102T180000Z
DTEND:20260102T190000Z
SUMMARY:Tacos lunch
DESCRIPTION:Football club supporters
LOCATION:Community room
END:VEVENT
BEGIN:VEVENT
UID:future
DTSTART:20271202T180000Z
DTEND:20271202T190000Z
SUMMARY:Watch party
DESCRIPTION:Seahawks football club
END:VEVENT
END:VCALENDAR` }],
});

describe("calendar search", () => {
  it("searches downloaded historical and distant future event details", () => {
    expect(agenda.availableDateKeys[0]).toBe("2026-01-02");
    expect(agenda.availableDateKeys.at(-1)).toBe("2027-12-02");
    expect(searchCalendarEvents(agenda.events, "FOOTBALL club").map(event => event.title)).toEqual(["Watch party", "Tacos lunch"]);
    expect(searchCalendarEvents(agenda.events, "seahawks")[0].title).toBe("Watch party");
  });
  it("searches location and title, requires every word, and handles empty/no-match queries", () => {
    expect(searchCalendarEvents(agenda.events, "community tacos")).toHaveLength(1);
    expect(searchCalendarEvents(agenda.events, "tacos seahawks")).toEqual([]);
    expect(searchCalendarEvents(agenda.events, "   ")).toEqual([]);
  });
});

it("includes the end of the last finite recurring occurrence", () => {
  const finite = buildCalendarAgendaFromIcs({
    now: new Date("2026-10-02T12:00:00Z"), timeZone: "America/Los_Angeles",
    feeds: [{ calendarKey: "test", body: `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:finite
DTSTART:20271201T180000Z
DTEND:20271204T190000Z
RRULE:FREQ=WEEKLY;COUNT=2
SUMMARY:Festival
END:VEVENT
END:VCALENDAR` }],
  });
  expect(finite.availableDateKeys.at(-1)).toBe("2027-12-11");
  expect(finite.events).toHaveLength(2);
  expect(finite.events[1].dateKeys.at(-1)).toBe("2027-12-11");
});

describe("series-first search",()=>{
  const now=Date.parse("2026-12-04T12:00:00Z");
  const event=(id:string,title:string,start:string,sourceName="LAAW Culver")=>({id,title,start,end:new Date(Date.parse(start)+2*3600000).toISOString(),allDay:false,dateKeys:[start.slice(0,10)],location:null,sourceName});
  const rows=[
    event("old","@Luckyguesstrivia","2023-05-23T01:30:00Z"),
    event("recent","Lucky Guess Trivia","2026-12-02T02:30:00Z"),
    event("next","@Luckyguesstrivia","2026-12-09T02:30:00Z"),
    event("later","@Luckyguesstrivia","2026-12-16T02:30:00Z"),
    event("other","Trivia Night","2024-01-02T02:30:00Z"),
    event("distinct","Trivia Night","2026-01-02T02:30:00Z","Another calendar"),
    event("number","Trivia Night #10","2026-01-09T02:30:00Z"),
  ];
  it("groups a known handle and name, preserving all dates and exact IDs",()=>{
    const groups=searchCalendarGroups(rows,"lucky guess",now);
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe("Lucky Guess Trivia");
    expect(groups[0].upcoming.map(e=>e.id)).toEqual(["next","later"]);
    expect(groups[0].past.map(e=>e.id)).toEqual(["recent","old"]);
  });
  it("places upcoming series first, past newest first and respects filters",()=>{
    const all=searchCalendarGroups(rows,"trivia",now);
    expect(all.map(g=>g.upcoming.length)).toEqual([2,0,0,0]);
    expect(all.slice(1).map(g=>g.past[0].id)).toEqual(["number","distinct","other"]);
    expect(searchCalendarGroups(rows,"trivia",now,"upcoming")).toHaveLength(1);
    expect(searchCalendarGroups(rows,"trivia",now,"past")).toHaveLength(4);
    expect(searchCalendarGroups(rows,"trivia",now,"past")[0].past[0].id).toBe("recent");
  });
  it("does not merge different source calendars or strip meaningful numbered names",()=>{
    expect(searchCalendarGroups(rows,"trivia night",now).map(g=>g.title)).toEqual(["Trivia Night #10","Trivia Night","Trivia Night"]);
  });
  it("keeps active events upcoming until their actual end",()=>{
    const active=event("active","Live Trivia","2026-12-04T11:00:00Z");
    expect(searchCalendarGroups([active],"trivia",now,"upcoming")).toHaveLength(1);
    expect(searchCalendarGroups([active],"trivia",now+3600000,"past")).toHaveLength(1);
  });
});
