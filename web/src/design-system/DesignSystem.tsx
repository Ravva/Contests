import {useEffect, useState, type CSSProperties} from "react";
import {GlassLayer} from "../components/liquid-glass/glass-layer";
import {getGlassEngine} from "../components/liquid-glass/engine";
import {demo} from "../demo";
import {gradeOptions} from "../grade-options";
import {Bridge} from "./Bridge";
import {contrast, keys, materials, palettes, version, type Paint, type Palette, type Scheme} from "./tokens";

const paths = {
  logo:"M20 6 12 1.8 3.2 6.7V17L12 22l8-4.4M19 11l-7 4-4.4-2.6V9L12 6.5",
  arrow:"M4 12h16m-6-6 6 6-6 6",
  sun:"M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42",
  moon:"M21 13A9.2 9.2 0 0 1 11 3a9 9 0 1 0 10 10Z",
  check:"M4.5 12.5 10 18l10-12",
  search:"M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12.2 5.2L21 21",
  caret:"m6 9 6 6 6-6",
  trophy:"M6 4h12v5a6 6 0 1 1-12 0V4ZM6 6H2v1a6 6 0 0 0 6 6m10-7h4v1a6 6 0 0 1-6 6M12 15v5m-4 0h8",
  calendar:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2",
  close:"m6 6 12 12M6 18 18 6",
  stages:"m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5",
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}

type Settings = {palette: Palette; scheme: Scheme; glass:boolean};
const defaults:Settings = {palette:"amber", scheme:"light",glass:true};

function Material({kind, paint, enabled, scheme}:{kind:keyof typeof materials; paint:Paint;enabled:boolean;scheme:Scheme}) {
  const values = materials[kind];
  return <GlassLayer
    key={paint.paper} material="clear" backdrop=".ds-scene" live={false}
    tint={values.tint[scheme]} blur={values.blur} disabled={!enabled}
    swell={false} pull={false}
    optics={{tintColor:paint.paper, saturation:1.28, refraction:1.03, rim:1.05, rimWidth:1,
      bevel:1, frostMix:1, frostEdge:.75, cursorLight:false, borderColor:"#ffffff",
      borderAlpha:scheme==="light"?.55:.26, borderWidth:1, shadow:.96, shadowFlush:true,
      shadowSoftness:1.15, shadowOffset:1.14, reflection:.7, inner:.56, caustic:.6}}
  />;
}

const example = demo.contests[0];
function Preview({scheme, paint, glass}:{scheme:Scheme; paint:Paint;glass:boolean}) {
  const [query,setQuery] = useState("");
  const [grade,setGrade] = useState("all");
  const [open,setOpen] = useState(false);
  const match = (grade==="all" || example.grades.includes(Number(grade))) &&
    [example.title, example.sections[0].name, example.regulations].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const layer = (kind:keyof typeof materials) => <Material kind={kind} paint={paint} enabled={glass} scheme={scheme}/>;
  return <section className="ds-scene" aria-label="Образец каталога">
    <Bridge key={paint.ground} paint={paint} scheme={scheme} />
    <div className="ds-demo">
      <div role="search" className="ds-search">
        <div className="ds-field" data-glass-host="">
          {layer("filter")}<Icon name="search"/>
          <input type="text" inputMode="search" maxLength={70} aria-label="Поиск конкурса" placeholder="Поиск конкурса"
            value={query} onChange={event=>setQuery(event.target.value)} />
          {query && <button type="button" aria-label="Очистить поиск" onClick={()=>setQuery("")}><Icon name="close"/></button>}
        </div>
        <div className="ds-grade" data-glass-host="">
          {layer("filter")}
          <select aria-label="Класс" value={grade} onChange={event=>setGrade(event.target.value)}>
            {gradeOptions.map(({value,label})=><option value={value} key={value}>{label}</option>)}
          </select>
          <Icon name="caret"/>
        </div>
      </div>
      <article className="ds-card" data-glass-host="">
        {layer("card")}
        {match ? <>
          <div className="ds-meta">
            <span className="ds-tag">{example.sections[0].name}</span>
            <span>{example.sections[0].targetGrades}</span>
          </div>
          <h2>{example.title}</h2>
          <p>{example.regulations}</p>
          <dl className="ds-facts">
            <div><dt><Icon name="trophy"/>За победу</dt><dd>{example.benefitPoints}</dd></div>
            <div><dt><Icon name="calendar"/>Заявки до</dt><dd>12 февраля 2027</dd></div>
          </dl>
          <div className="ds-actions">
            <button type="button" className="ds-primary" aria-expanded={open} aria-controls="sample-rules" onClick={()=>setOpen(!open)}>
              {open ? "Скрыть условия" : "Условия конкурса"}<Icon name="arrow"/>
            </button>
            <span>Учебный пример</span>
          </div>
          <div id="sample-rules" hidden={!open}>
            <p>{example.sections[0].description}</p>
            <p>{example.benefitScope}</p>
          </div>
        </> : <div className="ds-empty">
          <h2>Ничего не найдено</h2>
          <p>В этом примере один конкурс для 8–11 классов.</p>
          <button type="button" className="ds-primary" onClick={()=>{setQuery(""); setGrade("all");}}>Сбросить фильтры</button>
        </div>}
      </article>
    </div>
  </section>;
}

function Tokens({paint:p}:{paint:Paint}) {
  return <section className="ds-token-grid" aria-label="Токены">
    <div>
      <h2>Цвета</h2>
      <div className="ds-colors">
        {[["Фон",p.ground],["Текст",p.ink],["Акцент",p.accent],["Фокус",p.focus]].map(([label,color])=>
          <div key={label}><i style={{background:color}}/>{label}<code>{color}</code></div>)}
      </div>
    </div>
    <div className="ds-type">
      <h2>Типографика</h2>
      <strong>Manrope</strong>
      <p>Заголовок 32/36 · Текст 16/24 · Подпись 14/20</p>
    </div>
    <div className="ds-rhythm">
      <h2>Ритм и форма</h2>
      <div aria-hidden="true">{[4,8,12,16,24,32].map(n=><i style={{width:n}} key={n}/>)}</div>
      <p>Шаг 4 px · Радиусы 12, 16, 28 px и капсула</p>
    </div>
  </section>;
}

export default function DesignSystem() {
  const [settings,setSettings] = useState(defaults);
  const [ready,setReady] = useState(false);
  const [reduced,setReduced] = useState(false);
  const [webgl,setWebgl] = useState<boolean>();
  useEffect(()=>{
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      setReduced(media.matches);
      if (media.matches) return;
      // Reuse the vendor's singleton instead of creating a second context to probe support.
      try { setWebgl(!!getGlassEngine()); }
      catch { setWebgl(false); }
    };
    const restore = () => {
      const params = new URLSearchParams(location.search);
      const palette = keys.find(k=>k===params.get("palette")) ?? "amber";
      setSettings({palette,scheme:params.get("theme")==="dark"?"dark":"light",glass:params.get("glass")!=="off"});
    };
    updateMotion(); restore(); setReady(true);
    media.addEventListener("change",updateMotion);
    window.addEventListener("popstate",restore);
    return ()=>{media.removeEventListener("change",updateMotion);window.removeEventListener("popstate",restore);};
  },[]);
  const change = (patch:Partial<Settings>) => {
    const next = {...settings,...patch};
    const url = new URL(location.href);
    url.search = "";
    if(next.palette!=="amber")url.searchParams.set("palette",next.palette);
    if(next.scheme!=="light")url.searchParams.set("theme",next.scheme);
    if(!next.glass)url.searchParams.set("glass","off");
    history.replaceState(history.state,"",url);
    setSettings(next);
  };
  const {palette,scheme,glass} = settings;
  const action = scheme==="light" ? "Включить тёмную тему" : "Включить светлую тему";
  const p = palettes[palette][scheme];
  const style = {
    ...Object.fromEntries(Object.entries(p).map(([name,value])=>["--ds-"+name,value])),
    "--ds-filter-frost":materials.filter.blur+"px", "--ds-card-frost":materials.card.blur+"px",
    "--ds-card-radius":materials.card.radius+"px","--ds-filter-radius":materials.filter.radius+"px",
    colorScheme:scheme,
  } as CSSProperties;
  const enabled = ready && glass && !reduced && webgl===true;
  return <div className="ds" style={style} data-palette={palette} data-theme={scheme} data-ready={ready} data-optics={enabled}>
    <header className="ds-bar">
      <div className="ds-width">
        <a className="ds-brand" href="/"><span><Icon name="logo"/></span>Contests</a>
        <a className="ds-catalog" href="/">Каталог <Icon name="arrow"/></a>
      </div>
    </header>
    <main className="ds-width">
      <div className="ds-head">
        <h1>Дизайн-система</h1><code>v{version}</code>
      </div>
      <div className="ds-layout">
        <aside className="ds-tools" aria-label="Настройки образца">
          <fieldset className="ds-palette">
            <legend>Палитра</legend>
            {keys.map(key=>{
              const option = palettes[key];
              const sample = option[scheme];
              return <label key={key}>
                <input type="radio" name="palette" value={key} checked={palette===key} aria-label={option.title} onChange={()=>change({palette:key})}/>
                <span className="ds-swatch">
                  <i style={{background:sample.ink}}/><i style={{background:sample.accent}}/>
                </span>
                <span className="ds-long">{option.title}</span><span className="ds-short">{option.short}</span>
                <span className="ds-check"><Icon name="check"/></span>
              </label>;
            })}
          </fieldset>
          <div className="ds-options">
            <button type="button" className="ds-theme" aria-label={action} title={action}
              onClick={()=>change({scheme:scheme==="light"?"dark":"light"})}>
              <Icon name={scheme==="light"?"moon":"sun"}/>
            </button>
            <button type="button" className="ds-optics" role="switch" aria-checked={enabled} disabled={reduced || webgl===false}
              onClick={()=>change({glass:!glass})} aria-label="Liquid Glass">
              <Icon name="stages"/><span>Liquid Glass</span><i/>
            </button>
          </div>
          {reduced && <p className="ds-reduced">Статичное стекло: в системе уменьшено движение.</p>}
          {!reduced && webgl===false && <p className="ds-reduced">Статичное стекло: WebGL 2 недоступен.</p>}
          <div className="ds-contrast">
            <h2>Контраст</h2>
            <dl>
              <div><dt>Текст на фоне</dt><dd>{contrast(p.ink,p.ground)}</dd></div>
              <div><dt>Текст кнопки</dt><dd>{contrast(p.onAccent,p.accent)}</dd></div>
            </dl>
          </div>
        </aside>
        <Preview scheme={scheme} paint={p} glass={enabled} />
      </div>
      <Tokens paint={p}/>
    </main>
  </div>;
}
