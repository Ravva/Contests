import type {Paint, Scheme} from "./tokens";

/** Vector backdrop for the optics lab. All paints are local, explicit and themeable.
 * The renderer can sample this SVG without cross-origin images or live animation. */
export function Bridge({paint:p,scheme}:{paint:Paint;scheme:Scheme}) {
  const dark = scheme === "dark";
  const metal = dark ? p.ground : p.ink;
  const wire = dark ? p.accent : metal;
  return (
    <svg className="ds-bridge" viewBox="0 0 820 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="scene-sky" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor={p.sky} /><stop offset=".46" stopColor={p.paper}/><stop offset="1" stopColor={p.accent}/>
        </linearGradient>
        <linearGradient id="sunlight" x1=".2" y1="0" x2=".95" y2="1">
          <stop stopColor={p.accent}/><stop offset="1" stopColor={p.shade}/>
        </linearGradient>
        <linearGradient id="steel" x1=".2" y1="0" x2=".85" y2=".6">
          <stop stopColor={dark ? p.shade : p.muted}/><stop offset=".8" stopColor={metal}/>
        </linearGradient>
        <linearGradient id="deck" x1="0" x2=".9" y1=".1" y2=".95">
          <stop stopColor={p.shade}/><stop offset=".5" stopColor={p.accent}/><stop offset="1" stopColor={p.shade}/>
        </linearGradient>
        <pattern id="dot-grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill={p.ink} fillOpacity=".28"/>
        </pattern>
      </defs>
      <rect width="820" height="600" fill="url(#scene-sky)"/>
      <rect width="820" height="600" fill="url(#dot-grid)"/>
      <circle cx="125" cy="186" r="151" fill="url(#sunlight)"/>
      <g fill="none" stroke={p.ink} opacity=".35">
        <circle cx="125" cy="186" r="164" strokeDasharray="3 5"/>
        <path d="M125 14V358M-45 186H296M117 16h16M117 356h16M23 32h14m-7-7v14M780 544h14m-7-7v14"/>
      </g>
      <path d="M-20 518 850 288V630H-20Z" fill={p.shade} opacity=".18"/>
      <path d="M-20 438 850 562V630H-20Z" fill={metal} opacity=".23"/>
      <path d="M-20 346 850 556V630H-20Z" fill={metal} opacity=".16"/>
      <g stroke={wire} strokeWidth="1.1" opacity=".8">
        {Array.from({length:18},(_,i)=><path key={i} d={`M${674-i*1.6} ${40+i*7}L${886+i*20} ${282+i*13}`}/>)}
        {Array.from({length:28},(_,i)=><path key={i} d={`M${673-i*1.67} ${37+i*7}L${-110+i*23} ${508-i*6.05}`}/>)}
      </g>
      <path d="M672 33 694 23 748 624H695Z" fill={metal}/>
      <path d="M694 23 710 31 773 625H748Z" fill="url(#deck)"/>
      <path d="M690 24 673 32 523 626H565Z" fill="url(#steel)"/>
      <path d="M690 24 696 30 589 626H565Z" fill="url(#sunlight)"/>
      <path d="M-12 471 852 243 852 254-12 491Z" fill={p.accent}/>
      <path d="M-12 489 852 252 852 264-12 519Z" fill="url(#steel)"/>
      <g fill="none" stroke={metal}>
        <path d="M-12 455 852 232" strokeWidth="2"/>
        {Array.from({length:57},(_,i)=><path key={i} d={`M${i*15} ${452-i*3.87}v${18-i*.14}`}/>)}
      </g>
      <path d="M-12 517 852 265 852 284-12 567Z" fill="url(#deck)"/>
      <path d="M-12 571 852 286" stroke={metal} strokeWidth="4"/>
      <path d="M0 593 470 430 84 612Z" fill={p.shade}/>
      <g stroke={p.paper} opacity=".5">
        {Array.from({length:22},(_,i)=><path key={i} d={`M${420+i*21} ${621}l${7+i*2} -${92+i*9}`}/>)}
      </g>
    </svg>
  );
}
