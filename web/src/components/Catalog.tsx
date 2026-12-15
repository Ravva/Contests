import { useEffect, useLayoutEffect, useMemo, useState, useRef, type MouseEvent } from "react";
import type { Card } from "../catalog";
import { GlassInput } from "./liquid-glass/glass-input";
import { GlassSelect } from "./liquid-glass/glass-select";
import { CardGlass, useAppearance, useCardBudget } from "./CardGlass";
import { ActionButton } from "./ActionButton";
import { materials, palettes, type Palette, type Scheme } from "../design-system/tokens";
import { gradeOptions as grades } from "../grade-options";

const benefits = [
  { value: "all", label: "Все виды" },
  { value: "points", label: "Доп. баллы" },
  { value: "special", label: "БВИ или 100" },
];
const sorting = [
  {value:"rank",label:"По значимости"},
  {value:"date",label:"Ближайший срок"},
];
const defaults = { q: "", grade: "all", benefit: "all", university: "all", profile: "", sort: "rank" };
type Filters = typeof defaults;
type Option = {value: string; label: string};
const normalize = (value: string) => value.trim().toLocaleLowerCase("ru").replace(/ё/g, "е");
function fromURL(universities: Option[]): Filters {
  const params = new URLSearchParams(location.search);
  const selected = (list: Option[], key: string) => list.find(o => o.value === params.get(key))?.value ?? "all";
  return {
    q: (params.get("q") || "").slice(0,100),
    grade: selected(grades, "grade"),
    benefit: selected(benefits, "benefit"),
    university: selected(universities, "university"),
    profile: (params.get("profile") || "").slice(0,100),
    sort: params.get("sort") === "date" ? "date" : "rank",
  };
}

function matches(item: Card, filters: Filters) {
  const field = normalize(item.profile.join(" "));
  const text = normalize([item.title, item.organizer, item.level, field, ...item.universities.map(u => u.name)].join(" "));
  const type = filters.benefit;
  return normalize(filters.q).split(/\s+/).every(token => text.includes(token)) &&
    (filters.grade === "all" || item.grades.includes(Number(filters.grade))) &&
    (type === "all" || (type === "special" ? item.benefits.some(t => t === "bvi" || t === "ege100") : item.benefits.includes(type))) &&
    (filters.university === "all" || item.universities.some(u => u.id === filters.university)) &&
    (!filters.profile || field.includes(normalize(filters.profile)));
}

const searchIcon = (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="10.5" cy="10.5" r="7" />
    <path d="m16 16 5 5" />
  </svg>
);
const arrow = <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
  <path d="M4 12h16m-7-7 7 7-7 7" />
</svg>;

function DemoCard({item,enabled}: {item: Card; enabled:boolean}) {
  return (
    <article className="contest-card">
      <div className="art">
        <img src="/bridge.svg" width="528" height="390" alt="Модель ферменного моста на чертеже" />
      </div>
      <div className="card-content">
        <div className="subject"><span>{item.profile[0]}</span><span>{item.gradeLabel}</span></div>
        <h2>{item.title}</h2>
        <p className="brief">{item.subtitle}</p>
        <dl className="card-facts">
          <div><dt>За победу</dt><dd className="points">{item.points}</dd></div>
          <div><dt>Заявки до</dt><dd><time dateTime={item.deadline}>{item.deadlineLabel}</time></dd></div>
        </dl>
        <ActionButton enabled={enabled} asChild material="tinted" size="lg">
          <a className="cta" href={item.path}>Условия конкурса{arrow}</a>
        </ActionButton>
        <span className="example-note">Вымышленный пример</span>
      </div>
    </article>
  );
}

function LiveCard({item,glass,scheme,palette,onOpen}: {item:Card;glass:boolean;scheme:Scheme;palette:Palette;onOpen?:(event:MouseEvent<HTMLAnchorElement>)=>void}) {
  const related = item.profile.join(", ");
  return (
    <article className="live-card button-glass" data-contest-id={item.id} data-glass-host="">
      {glass && <CardGlass scheme={scheme} palette={palette}/>}
      <div className="subject">
        <span>{item.level || "Конкурс"}</span>
        <span>{item.gradeLabel}</span>
      </div>
      <h2><a href={item.path} onClick={onOpen}>{item.title}</a></h2>
      <p className="organizer">{item.organizer}</p>
      {related && <p className="profile-summary" title={related}>{related}</p>}
      <div className="live-bottom">
        <dl className="live-facts">
          <div><dt>При поступлении</dt><dd>{item.benefit}</dd></div>
          <div><dt>{item.deadlineAction ?? "Срок · уточните трек"}</dt><dd>{item.deadline ? <time dateTime={item.deadline}>{item.deadlineLabel}</time> : item.deadlineLabel}</dd></div>
        </dl>
        {/* The existing title link covers this cue. Do not duplicate its tab stop
            or add a canvas inside an already-glazed surface on every card. */}
        <ActionButton asChild material="tinted">
          <span className="explore" aria-hidden="true">Условия {arrow}</span>
        </ActionButton>
      </div>
    </article>
  );
}

function found(n: number) {
  if (n === 0) return "Найдено: 0";
  const mod = n % 100;
  const last = n % 10;
  if (last === 1 && mod !== 11) return `Найден ${n} конкурс`;
  return `Найдено ${n} ${last > 1 && last < 5 && (mod < 12 || mod > 14) ? "конкурса" : "конкурсов"}`;
}

type CatalogProps = {
  cards: Card[];
  demo: boolean;
  /** Embedded examples use their own state, not the host page's query string. */
  initialFilters?: Partial<Filters>;
};
export default function Catalog({cards, demo, initialFilters}: CatalogProps) {
  const [filters, setFilters] = useState(() => ({...defaults, ...initialFilters}));
  const [ready, setReady] = useState(false);
  const universities = useMemo(() => {
    const entries = new Map(cards.flatMap(c => c.universities.map(u => [u.id, u.name] as const)));
    return [{value:"all", label:"Все вузы"},
      ...Array.from(entries, ([value,label]) => ({value,label})).sort((a,b) => a.label.localeCompare(b.label,"ru"))];
  }, [cards]);

  useEffect(() => {
    if (initialFilters) { setReady(true); return; }
    const restore = () => {
      const current = fromURL(universities);
      // Remove obsolete deep links (e.g. ?grade=6), keeping the remaining query and hash.
      const url = new URL(location.href);
      if (current.grade === "all" && url.searchParams.has("grade")) {
        url.searchParams.delete("grade");
        history.replaceState(history.state,"",url);
      }
      setFilters(current);
    };
    restore();
    setReady(true);
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [universities, initialFilters]);

  function update(values: Partial<Filters>) {
    const next = { ...filters, ...values };
    setFilters(next);
    if (initialFilters) return;
    const params = new URLSearchParams();
    for (const key of Object.keys(defaults) as (keyof Filters)[]) {
      if (next[key].trim() && next[key] !== defaults[key]) params.set(key, next[key]);
    }
    history.replaceState(history.state, "", params.size ? `/?${params}` : "/");
  }

  function reset() {
    update(defaults);
    document.getElementById("search")?.focus({ preventScroll: true });
  }
  const visible = cards.filter(item => matches(item,filters));
  if (filters.sort === "date") visible.sort((a,b) => (a.next || "z").localeCompare(b.next || "z"));
  const grid = useRef<HTMLDivElement>(null);
  // A fresh history visit may restore scroll before the filtered grid hydrates.
  // Leave native restoration untouched unless the previously opened card is
  // outside the restored viewport. This uses no animation or page transition.
  useLayoutEffect(()=>{
    if (!ready || initialFilters || history.scrollRestoration !== "auto"
      || (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined)?.type !== "back_forward") return;
    const id = history.state?.contestReturn;
    if (typeof id !== "string") return;
    const card = grid.current?.querySelector('[data-contest-id="'+CSS.escape(id)+'"]');
    const rect = card?.getBoundingClientRect();
    if (rect && (rect.top >= innerHeight || rect.bottom <= 0)) card?.scrollIntoView({block:"center",behavior:"instant"});
  },[ready,initialFilters]);
  function remember(event:MouseEvent<HTMLAnchorElement>,id:string) {
    if (initialFilters || event.defaultPrevented || event.button!==0
        || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    history.replaceState({...history.state,contestReturn:id},"");
  }
  const {scheme,palette,enabled} = useAppearance();
  const active = useCardBudget(grid,visible.map(c=>c.id).join("|"),enabled && !demo);
  const optics = {tintColor:palettes[palette][scheme].paper};
  const appearance = palette + scheme;
  const resetAction = <ActionButton enabled={enabled} className="reset" onClick={reset}>Сбросить фильтры</ActionButton>;
  const changed = (Object.keys(defaults) as (keyof Filters)[]).some(k => filters[k] !== defaults[k]);
  return (
    <section aria-label="Каталог конкурсов" data-hydrated={ready}>
      <div key={appearance} className="filters" role="search" aria-label="Поиск и фильтры">
        <div className="search-field">
          <label htmlFor="search">Поиск</label>
          <GlassInput
            id="search" type="text" inputMode="search" maxLength={100}
            tint={materials.filter.tint[scheme]} blur={materials.filter.blur} optics={optics}
            size="lg" placeholder="Название, направление" autoComplete="off"
            start={searchIcon} clearLabel="Очистить поиск" className="w-full"
            value={filters.q} onValueChange={(q) => update({ q })}
          />
        </div>
        <GlassSelect tempo="quick" className="select-field grade-select" label="Класс" options={grades}
          value={filters.grade} onValueChange={(grade) => update({ grade: grade ?? "all" })} />
        <GlassSelect tempo="quick" className="select-field" label="Льгота" options={benefits}
          value={filters.benefit} onValueChange={(benefit) => update({ benefit: benefit ?? "all" })} />
        <GlassSelect tempo="quick" className="select-field uni-select" label="Вуз" options={universities}
          value={filters.university} onValueChange={(university) => update({ university: university ?? "all" })} />
        <div className="search-field profile-field">
          <label htmlFor="profile">Профиль</label>
          <GlassInput id="profile" maxLength={100} size="lg" placeholder="Например, физика"
            tint={materials.filter.tint[scheme]} blur={materials.filter.blur} optics={optics}
            clearLabel="Очистить профиль" className="w-full"
            value={filters.profile} onValueChange={(profile)=>update({profile})} />
        </div>
      </div>
      <div className="results-bar">
        <p role="status" aria-live="polite" aria-atomic="true">{found(visible.length)}</p>
        {changed && !!visible.length && resetAction}
        {!demo && <GlassSelect tempo="quick" key={appearance} className="sorting" label="Сортировка"
          options={sorting} value={filters.sort} onValueChange={sort=>update({sort:sort ?? "rank"})}/>}
      </div>
      {visible.length ? (
        <div ref={grid} className={demo ? "demo-results" : "live-results"}>
          {visible.map(item => demo ? <DemoCard key={item.id} item={item} enabled={enabled}/> :
            <LiveCard key={item.id} item={item} scheme={scheme} palette={palette} glass={enabled && active.includes(item.id)}
              onOpen={event=>remember(event,item.id)}/>)}
        </div>
      ) : (
        <div className="empty">
          <span aria-hidden="true">{searchIcon}</span>
          <h2>Ничего не найдено</h2>
          <p>Измените запрос или сбросьте фильтры.{demo && " В демоверсии один конкурс."}</p>
          {changed && resetAction}
        </div>
      )}
    </section>
  );
}
