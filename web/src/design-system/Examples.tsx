import {useState, type ComponentProps} from "react";
import Catalog from "../components/Catalog";
import {ActionButton} from "../components/ActionButton";
import type {Card} from "../catalog";
import {demo} from "../demo";

// UI fixtures only. The type-only import cannot load the server's data reader.
const bridge = demo.contests[0];
const cards: Card[] = [
  {
    id:"sample-bridge", path:"#sample-bridge", title:bridge.title, organizer:bridge.organizer,
    grades:bridge.grades, gradeLabel:bridge.sections[0].targetGrades, level:"Инженерный конкурс",
    profile:["Строительство","Механика"], universities:bridge.universities.map(({id,name})=>({id,name})),
    benefits:["points"], benefit:"Дополнительные баллы", points:bridge.benefitPoints,
    next:"2027-02-12", deadline:"2027-02-12", deadlineLabel:"12 февраля 2027", subtitle:bridge.regulations,
  },
  {
    id:"sample-orbit", path:"#sample-orbit", title:"Орбита: малые спутники", organizer:"Лаборатория «Апогей»",
    grades:[7,8,9], gradeLabel:"7–9 классы", level:"Олимпиада", profile:["Робототехника","Физика"],
    universities:[{id:"sample-polytech",name:"Учебный политехнический институт"}],
    benefits:["bvi"], benefit:"Особые права", points:"",
    next:"2027-01-24", deadline:"2027-01-24", deadlineLabel:"24 января 2027",
    subtitle:"Соберите макет спутника и запрограммируйте передачу показаний датчиков на наземную станцию.",
  },
];
const presets = {
  clear:{},
  selected:{q:"Мост",grade:"10",benefit:"points",university:bridge.universities[0].id,profile:"Механика",sort:"date"},
  empty:{grade:"7",benefit:"points"},
} satisfies Record<string,ComponentProps<typeof Catalog>["initialFilters"]>;

export default function Examples({enabled}:{enabled:boolean}) {
  const [sample, setSample] = useState({key:0, filters:presets.clear});
  const apply = (preset:keyof typeof presets) => setSample(old=>({key:old.key+1,filters:presets[preset]}));
  return <>
    <section id="components" aria-labelledby="sample-title">
      <div className="lab-caption">
        <h2 id="sample-title">Фильтры и карточки</h2>
        <div className="lab-presets" role="group" aria-label="Примеры заполнения">
          <ActionButton enabled={enabled} onClick={()=>apply("selected")}>Заполнить</ActionButton>
          <ActionButton enabled={enabled} onClick={()=>apply("empty")}>Пустая выдача</ActionButton>
          <ActionButton enabled={enabled} onClick={()=>apply("clear")}>Сначала</ActionButton>
        </div>
      </div>
      <Catalog key={sample.key} cards={cards} demo={false} initialFilters={sample.filters}/>
      {cards.map(card=><article className="lab-details" key={card.id} id={card.id} tabIndex={-1}>
        <div className="subject"><span>{card.level}</span><span>{card.gradeLabel}</span></div>
        <h2>{card.title}</h2>
        <p>{card.subtitle}</p>
        <dl className="timeline">
          <div><dt>Профиль</dt><dd>{card.profile.join(", ")}</dd></div>
          <div><dt>Приём заявок до</dt><dd>{card.deadlineLabel}</dd></div>
          <div><dt>Вуз</dt><dd>{card.universities[0].name}</dd></div>
        </dl>
        <ActionButton asChild enabled={enabled}><a className="reset" href="#components">← К примерам</a></ActionButton>
      </article>)}
    </section>
    <section className="lab-actions" id="states" aria-labelledby="states-title">
      <h2 id="states-title">Кнопки и метки</h2>
      <div className="lab-specimens">
        <div><h3>Основная</h3><ActionButton enabled={enabled} asChild material="tinted"><a href="#sample-bridge" className="cta">Условия конкурса <span aria-hidden="true">→</span></a></ActionButton></div>
        <div><h3>Текстовая</h3><ActionButton enabled={enabled} className="reset" onClick={()=>{
          apply("clear"); document.getElementById("components")?.scrollIntoView();
        }}>Очистить поля</ActionButton></div>
        <div><h3>Недоступная</h3><ActionButton material="tinted" className="cta" disabled>Приём завершён</ActionButton></div>
        <div><h3>Тип и классы</h3><div className="subject"><span>Олимпиада</span><span>7–9 классы</span></div></div>
      </div>
    </section>
  </>;
}
