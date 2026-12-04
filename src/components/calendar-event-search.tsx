"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Search, X, CalendarDays } from "lucide-react";
import type { CalendarAgenda, CalendarAgendaItem } from "@/src/application/ports";
import { searchCalendarGroups, type CalendarSearchRange } from "@/src/application/calendar-search";
import { Card } from "./card";
import { getCalendarSourceClassName } from "./calendar-source-styles";
import styles from "./calendar-event-search.module.css";

function dateLabel(dateKey: string): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${dateKey}T12:00:00Z`));
}
function DateRow({event,timeZone}:Readonly<{event:CalendarAgendaItem;timeZone:string}>) {
  const formatTime = (date:string) => new Intl.DateTimeFormat("en-US",{timeStyle:"short",timeZone}).format(new Date(date));
  return <li className={styles.dateRow}>
    <CalendarDays aria-hidden="true" className={styles.dateIcon}/>
    <div><time dateTime={event.allDay ? event.dateKeys[0] : event.start}>{dateLabel(event.dateKeys[0])}{event.dateKeys.length>1 ? `–${dateLabel(event.dateKeys.at(-1)!)}` : ""}</time>
    <p>{event.allDay?"All day":`${formatTime(event.start)} – ${formatTime(event.end)}`}{event.location? ` · ${event.location}`:""}</p>
    {event.description ? <details><summary>Event details</summary><p className={styles.details}>{event.description}</p></details> : null}</div>
  </li>;
}
function Dates({events,timeZone,label}:Readonly<{events:readonly CalendarAgendaItem[];timeZone:string;label:string}>) {
  if(!events.length)return null;
  return <div className={styles.dateGroup}><h4>{label}</h4>
    <ul className={styles.dateList}>{events.slice(0,3).map(event=><DateRow key={event.id} event={event} timeZone={timeZone}/>)}</ul>
    {events.length>3?<details className={styles.moreDates}><summary>Show {events.length-3} more {label.toLowerCase()} dates</summary><ul className={styles.dateList}>{events.slice(3).map(event=><DateRow key={event.id} event={event} timeZone={timeZone}/>)}</ul></details>:null}
  </div>;
}
export function CalendarEventSearch({ agenda, loading = false, locationName, now }: Readonly<{ agenda: CalendarAgenda; loading?: boolean; locationName:string; now:number|null }>) {
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<CalendarSearchRange>("all");
  const inputRef = useRef<HTMLInputElement>(null);
  const [visibleCount, setVisibleCount] = useState(20);
  const id = useId();
  const groups = useMemo(()=>searchCalendarGroups(agenda.events,query,now??Date.parse(agenda.generatedAt),range),[agenda.events,agenda.generatedAt,query,now,range]);
  const dates = useMemo(() => [...new Set([...agenda.availableDateKeys,...agenda.events.flatMap(event => event.dateKeys)])].sort(), [agenda.availableDateKeys, agenda.events]);
  const searching = !loading && query.trim().length > 0;
  function clear() {setQuery("");setRange("all");setVisibleCount(20);inputRef.current?.focus();}
  return (
    <section className={styles.search} data-loading={loading ? true : undefined} aria-busy={loading} aria-labelledby={`${id}-label`}>
      <Card borderless className={`${styles.searchCard} ${loading ? "schedule-loading-surface" : ""}`}>
      <label className="visually-hidden" id={`${id}-label`} htmlFor={id}>Search events</label>
      <div className={styles.field}>
        <Search className={styles.magnifier} aria-hidden="true" />
        <input id={id} ref={inputRef} type="search" autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(20); }} onKeyDown={event=>{if(event.key==="Escape"&&query){event.preventDefault();clear();}}} disabled={loading} placeholder={loading ? "" : "Search events, hosts or food trucks"} aria-describedby={loading ? undefined : `${id}-range`} />
        {searching ? <button className={styles.clear} type="button" aria-label="Clear search" onClick={clear}><X aria-hidden="true" /></button> : null}
      </div>
      <p className={styles.coverageNote} id={`${id}-range`}>
        {dates.length > 0 ? `Search ${locationName} events from ${dateLabel(dates[0])} through ${dateLabel(dates[dates.length - 1])}.` : "Calendar events are unavailable."}
      </p>
      {agenda.failedSourceCount > 0 ? <p className={styles.note}>Some calendar sources are unavailable. Search results may be incomplete.</p> : null}
      {searching?<div className={styles.filterBar} role="group" aria-label="Filter dates">{(["all","upcoming","past"] as const).map(value=><button type="button" key={value} aria-pressed={range===value} onClick={()=>{setRange(value);setVisibleCount(20);}}>{value==="all"?"All dates":value==="upcoming"?"Upcoming":"Past"}</button>)}</div>:null}
      <p role="status" aria-live="polite" className={searching?styles.resultCount:"visually-hidden"}>{searching?`${groups.length} matching ${groups.length===1?"listing":"listings"} · ${groups.reduce((sum,g)=>sum+(range==="past"?g.past.length:range==="upcoming"?g.upcoming.length:g.upcoming.length+g.past.length),0)} dates`:""}</p>
      {searching && !groups.length ? <div className={styles.empty}><strong>No {range==="all"?"":range+" "}matches for “{query.trim()}”.</strong><p>Try another name, event type or date filter. Search follows your current LAAW location.</p>{range!=="all"?<button type="button" onClick={()=>setRange("all")}>Search all dates</button>:null}</div> : null}
      {searching && groups.length > 0 ? <ul className={styles.results} tabIndex={0} aria-label="Matching listings">{groups.slice(0, visibleCount).map(group=>{
        const example=group.upcoming[0]??group.past[0];
        return <li key={group.key} className={styles.resultCard}>
          <header className={styles.resultHeader}><div><h3>{example?.sourceColor?<span className={`${styles.sourceDot} calendar-source-dot ${getCalendarSourceClassName(example)??""}`} aria-hidden="true"/>:null}{group.title}</h3>{group.handle&&group.handle!==group.title?<p className={styles.handle}>{group.handle}</p>:null}<p className={styles.note}>{locationName} · <span>{group.sourceName}</span></p></div><span className={styles.badge}>{range==="past"?"Past":group.upcoming.length?`${group.upcoming.length} upcoming`:"Past"}</span></header>
          {range!=="past"?<Dates events={group.upcoming} timeZone={agenda.timeZone} label="Upcoming"/>:null}
          {range!=="upcoming"&&group.past.length?(range==="all"&&group.upcoming.length?<details className={styles.pastDates}><summary>{group.past.length} past {group.past.length===1?"date":"dates"} · newest first</summary><Dates events={group.past} timeZone={agenda.timeZone} label="Past"/></details>:<Dates events={group.past} timeZone={agenda.timeZone} label="Past"/>):null}
        </li>})}</ul> : null}
      {searching && groups.length > visibleCount ? <button type="button" className={styles.moreListings} onClick={() => setVisibleCount(count => count + 20)}>Show more listings ({groups.length-visibleCount} remaining)</button> : null}
      </Card>
    </section>
  );
}
