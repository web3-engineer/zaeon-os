import type { SVGProps } from "react";

/**
 * O nome ZAEON do menu (app/zaeon-name.png) em VETOR: mesmas proporções, medidas em cima do PNG (recorte 1580×340).
 * O PNG tem 130 px de altura de letra — grande, na abertura da landing, ele borra. Cada letra é feita de TRAÇOS com
 * `pathLength={1}`, então quem usa pode "desenhar" a logo só com `stroke-dashoffset` (ver abertura.module.css).
 * `recorte` = prefixo dos ids dos clipPath (dois na mesma página não podem repetir id).
 */
export default function LogoZaeonVetor({ recorte = "logo", ...svg }: { recorte?: string } & SVGProps<SVGSVGElement>) {
  const z = `${recorte}-z`, a = `${recorte}-a`, n = `${recorte}-n`;
  return (
    <svg viewBox="80 30 1465 275" fill="none" stroke="currentColor" strokeLinejoin="round" {...svg}>
      <defs>
        <clipPath id={z}><path d="M210 101H253L128 257H287V287H85V261Z" /></clipPath>
        <clipPath id={a}><path d="M340 40H690V293H340Z" /></clipPath>
        <clipPath id={n}><path d="M1308 46L1512 234V47H1536V288L1333 100V291H1308Z" /></clipPath>
      </defs>
      <g data-letra="1">
        <path pathLength={1} strokeWidth={30} d="M88 53H285" />
        <path pathLength={1} strokeWidth={46} strokeLinejoin="miter" clipPath={`url(#${z})`} d="M244 85L98 270H300" />
      </g>
      <g data-letra="2" clipPath={`url(#${a})`}>
        <path pathLength={1} strokeWidth={27} d="M357 312L473 106C486 82 498 65 520 65C542 65 555 80 567 104L618 203" />
        <path pathLength={1} strokeWidth={22} d="M465 240C457 262 481 283 510 283C552 283 556 238 578 238H638L678 312" />
      </g>
      <g data-letra="3" strokeWidth={24}>
        <path pathLength={1} strokeLinejoin="miter" d="M893 59H746V213C746 254 772 281 814 281H898" />
        <path pathLength={1} d="M746 140H889" />
      </g>
      <g data-letra="4">
        <ellipse pathLength={1} strokeWidth={24} cx={1101} cy={169} rx={120} ry={116} />
        <path data-miolo="" stroke="none" fill="currentColor" d="M1099 122L1126 168L1099 184L1072 168ZM1072 175L1099 191L1126 175L1099 216Z" />
      </g>
      <path data-letra="5" pathLength={1} strokeWidth={62} strokeLinejoin="miter" clipPath={`url(#${n})`} d="M1320 300V60L1524 275V40" />
    </svg>
  );
}
