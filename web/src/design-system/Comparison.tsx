import {useMemo, useState} from "react";
import {GlassButton} from "../../design-vendor/liquid-glass/glass-button";
import {GlassCard} from "../../design-vendor/liquid-glass/glass-card";
import {QuietGlass} from "../../design-vendor/liquid-glass/glass-layer";
import {StaticGlisseButton} from "../components/StaticGlisseButton";
import { Glass } from "glisse";
import {comparisonScene} from "./ribbons";
import type {Palette,Scheme} from "./tokens";
import {demo} from "../demo";

const sample = demo.contests[0];
function ExampleText({expanded,id}:{expanded:boolean; id:string}) {
  return <>
    <p className="pair-tag">{sample.sections[0].targetGrades} · {sample.sections[0].name}</p>
    <h3>{sample.title}</h3>
    <p>Заявки до 12 февраля</p>
    <p id={id} hidden={!expanded} className="pair-more">{sample.regulations}</p>
  </>;
}

// Keep the control and the content surface as siblings: no glass over glass.
// Both columns use the same local artwork, content, sizes and disclosure state.
type Props = {quiet:boolean;ready:boolean;palette:Palette;scheme:Scheme};
export default function Comparison({quiet,ready,palette,scheme}:Props) {
  const [expanded,setExpanded] = useState(false);
  const image = useMemo(()=>ready ? comparisonScene(palette,scheme) : undefined,[ready,palette,scheme]);
  const label = expanded ? "Скрыть" : "Условия";
  const action = {
    "aria-expanded":expanded, "aria-controls":"liquid-more glisse-more",
    "aria-label":label, onClick:()=>setExpanded(value=>!value),
  };
  return <section id="compare" aria-labelledby="compare-title">
    <div className="lab-caption">
      <h2 id="compare-title">Два варианта стекла</h2>
      <p>«Условия» раскрывает обе карточки.</p>
    </div>
    {/* A new backdrop needs new optical samples. The shared disclosure state
        lives above this key, so switching palette never closes the example. */}
    <div className="pair-grid" key={palette+scheme+ready} data-theme={ready?scheme:undefined}>
      <section aria-label="Liquid Glass UI">
        <div className="pair-label">
          <h3>Liquid Glass UI</h3>
          <code>GlassButton · GlassCard</code>
        </div>
        <QuietGlass.Provider value={quiet}>
          <div className="pair-scene">
            <img src={image} width="1120" height="836" alt="" />
            <GlassCard className="pair-card"><ExampleText expanded={expanded} id="liquid-more"/></GlassCard>
            <div className="pair-buttons">
              <GlassButton {...action} size="md" pull={false}>{label}</GlassButton>
              <GlassButton size="md" pull={false} disabled>Недоступно</GlassButton>
            </div>
          </div>
        </QuietGlass.Provider>
        <p className="pair-source">Готовая карточка GlassCard. <a href="/LICENSE-Liquid-Glass.txt" download>MIT</a></p>
      </section>
      <section aria-label="Glisse">
        <div className="pair-label">
          <h3>Glisse</h3>
          <code>Button · Glass regular</code>
        </div>
        <div className="pair-scene" data-glisse-refraction="off">
          <img src={image} width="1120" height="836" alt="" />
          <Glass variant="regular" className="pair-card"><ExampleText expanded={expanded} id="glisse-more"/></Glass>
          <div className="pair-buttons">
            <StaticGlisseButton {...action} size="lg">{label}</StaticGlisseButton>
            <StaticGlisseButton size="lg" disabled>Недоступно</StaticGlisseButton>
          </div>
        </div>
        <p className="pair-source">Поверхность Glass. В Glisse 1.0.2 нет готовой Card. <a href="/LICENSE-Glisse.txt" download>MIT</a></p>
      </section>
    </div>
  </section>;
}
