import {useEffect, useState, type CSSProperties} from "react";
import {ActionButton} from "../components/ActionButton";
import AppearanceControls from "../components/AppearanceControls";
import {CardGlass} from "../components/CardGlass";
import {getGlassEngine} from "../components/liquid-glass/engine";
import {demo} from "../demo";
import Examples from "./Examples";
import Comparison from "./Comparison";
import {Bridge} from "./Bridge";
import {contrast, keys, materials, palettes, version, type Paint, type Palette, type Scheme} from "./tokens";

const paths = {
  arrow:"M4 12h16m-6-6 6 6-6 6",
  check:"M4.5 12.5 10 18l10-12",
  trophy:"M6 4h12v5a6 6 0 1 1-12 0V4ZM6 6H2v1a6 6 0 0 0 6 6m10-7h4v1a6 6 0 0 1-6 6M12 15v5m-4 0h8",
  calendar:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2",
  stages:"m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5",
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}

type Settings = {palette: Palette; scheme: Scheme; glass:boolean};
const defaults:Settings = {palette:"mint",scheme:"dark",glass:true};

const example = demo.contests[0];
function Preview({scheme, palette, paint, glass}:{scheme:Scheme;palette:Palette;paint:Paint;glass:boolean}) {
  const [open,setOpen] = useState(false);
  return <section className="ds-scene" aria-label="Образец стекла">
    <Bridge key={paint.ground} paint={paint} scheme={scheme} />
    <div className="ds-demo">
      <article className="ds-card button-glass" data-glass-host="">
        {glass && <CardGlass scheme={scheme} palette={palette}/>}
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
            <ActionButton material="tinted" className="ds-primary" aria-expanded={open} aria-controls="sample-rules" onClick={()=>setOpen(!open)}>
              {open ? "Скрыть условия" : "Условия конкурса"}<Icon name="arrow"/>
            </ActionButton>
            <span>Учебный пример</span>
          </div>
          <div id="sample-rules" hidden={!open}>
            <p>{example.sections[0].description}</p>
            <p>{example.benefitScope}</p>
          </div>

      </article>
    </div>
  </section>;
}

function RimParity({enabled,palette,scheme}:{enabled:boolean;palette:Palette;scheme:Scheme}) {
  return <section className="rim-parity" aria-labelledby="rim-parity-title">
    <h2 id="rim-parity-title">Кант кнопки и карточки</h2>
    <p>Одинаковые размер, тон и освещение, чтобы сравнить саму кромку. Наведите мышь на любой образец.</p>
    <div>
      <ActionButton enabled={enabled} material="tinted" size="lg" className="rim-sample rounded-[16px]">Кнопка</ActionButton>
      <article className="rim-sample button-glass" data-glass-host="">
        {enabled && <CardGlass palette={palette} scheme={scheme}/>}
        Карточка
      </article>
    </div>
  </section>;
}

function Tokens({paint:p}:{paint:Paint}) {
  return <section id="tokens" className="ds-token-grid" aria-label="Токены">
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
      <p className="ds-body-example">Соберите модель моста.</p>
      <p>32/36 · 16/24 · 14/20</p>
    </div>
    <div className="ds-rhythm">
      <h2>Ритм и форма</h2>
      <div aria-hidden="true">{[4,8,12,16,24,32].map(n=><i style={{width:n}} key={n}/>)}</div>
      <p>Шаг 4 px · Радиусы 12, 16, 28 px и капсула</p>
      <code>v{version}</code>
    </div>
  </section>;
}

export default function DesignSystem() {
  const [settings,setSettings] = useState(defaults);
  const [ready,setReady] = useState(false);
  const [reduced,setReduced] = useState(false);
  const [webgl,setWebgl] = useState<boolean>();
  useEffect(()=>{
    const media = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
    const updateMotion = () => {
      setReduced(media.matches);
      if (media.matches) return;
      try { setWebgl(!!getGlassEngine()); }
      catch { setWebgl(false); }
    };
    const restore = () => {
      const params = new URLSearchParams(location.search);
      const value = params.get("palette") ?? document.documentElement.dataset.palette;
      const palette = keys.find(k=>k===value) ?? "mint";
      const chosen = params.get("theme") ?? document.documentElement.dataset.theme;
      setSettings({palette,scheme:chosen==="light"?"light":"dark",glass:params.get("glass")!=="off"});
    };
    updateMotion(); restore(); setReady(true);
    media.addEventListener("change",updateMotion);
    window.addEventListener("popstate",restore);
    return ()=>{media.removeEventListener("change",updateMotion);window.removeEventListener("popstate",restore);};
  },[]);
  useEffect(()=>{
    const root = document.documentElement;
    if (!ready || (root.dataset.theme === settings.scheme && root.dataset.palette === settings.palette)) return;
    root.dataset.theme = settings.scheme;
    root.dataset.palette = settings.palette;
    dispatchEvent(new Event("contests-theme"));
  },[ready,settings.scheme,settings.palette]);
  const change = (patch:Partial<Settings>) => {
    const next = {...settings,...patch};
    const url = new URL(location.href);
    url.searchParams.set("palette",next.palette);
    url.searchParams.set("theme",next.scheme);
    if(!next.glass) url.searchParams.set("glass","off");
    else url.searchParams.delete("glass");
    history.replaceState(history.state,"",url);
    setSettings(next);
  };
  const {palette,scheme,glass} = settings;
  const p = palettes[palette][scheme];
  const style = {
    ...Object.fromEntries(Object.entries(p).map(([name,value])=>["--ds-"+name,value])),
    "--ds-filter-frost":materials.filter.blur+"px", "--ds-card-frost":materials.card.blur+"px",
    "--ds-card-radius":materials.card.radius+"px","--ds-filter-radius":materials.filter.radius+"px",
    colorScheme:scheme,
  } as CSSProperties;
  const enabled = ready && glass && !reduced && webgl===true;
  return <div className="lab" data-ready={ready}>
    <header className="masthead">
      <div className="page-width masthead-inner">
        <a className="brand" href="/" aria-label="Contests, каталог конкурсов">
          <img width="34" height="34" src="/mark.svg" alt="" />Contests
        </a>
        <nav className="site-nav" aria-label="Разделы дизайн-системы">
          <a href="#compare">Сравнение</a>
          <a href="#components">Фильтры</a>
          <a href="#states">Кнопки</a>
          <a href="#material">Стекло</a>
          <a href="#tokens">Токены</a>
          <AppearanceControls onChange={change}/>
        </nav>
      </div>
    </header>
    <main className="page-width">
      <div className="lab-intro">
        <h1>Дизайн-система</h1>
        <p>{palettes[palette].title} <span aria-hidden="true">·</span> Вымышленные конкурсы и условия</p>
      </div>
      <Comparison quiet={!ready || reduced || !webgl} ready={ready} palette={palette} scheme={scheme}/>
      <Examples enabled={!reduced && !!webgl}/>
      <RimParity enabled={enabled} palette={palette} scheme={scheme}/>
      <section id="material" className="ds" style={style} data-palette={palette} data-theme={scheme}
        data-ready={ready} data-optics={enabled} aria-labelledby="material-title">
        <div className="lab-caption">
          <h2 id="material-title">Стекло и палитра</h2>
          <p>Палитра меняет весь стенд, эффект — только образец.</p>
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
            <ActionButton className="ds-optics" enabled={!reduced && !!webgl} role="switch" aria-checked={enabled} disabled={reduced || webgl===false}
              onClick={()=>change({glass:!glass})} aria-label="Liquid Glass">
              <Icon name="stages"/><span>Liquid Glass</span><i/>
            </ActionButton>
          </div>
          {reduced && <p className="ds-reduced">Статичное стекло: системные настройки доступности.</p>}
          {!reduced && webgl===false && <p className="ds-reduced">Статичное стекло: WebGL 2 недоступен.</p>}
          <div className="ds-contrast">
            <h2>Контраст</h2>
            <dl>
              <div><dt>Текст на фоне</dt><dd>{contrast(p.ink,p.ground)}</dd></div>
              <div><dt>Текст кнопки</dt><dd>{contrast(p.onAccent,p.accent)}</dd></div>
            </dl>
          </div>
        </aside>
        <Preview palette={palette} scheme={scheme} paint={p} glass={enabled} />
      </div>
      <Tokens paint={p}/>
      </section>
    </main>
  </div>;
}
