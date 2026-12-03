import styles from "./hero-aquario.module.css";

function Borboleta() {
  return (
    <svg className={styles.borboleta} viewBox="0 0 72 52">
      {[false, true].map((espelhar) => (
        <g key={String(espelhar)} transform={espelhar ? "translate(72 0) scale(-1 1)" : undefined}>
          <g className={styles.asaBorboleta}>
            <path d="M35 27C27 15 9 3 4 8S5 28 15 31C5 34 12 49 22 47S33 38 35 27Z" fill="currentColor" stroke="#302018" strokeWidth="2.4" />
            <path d="M35 27Q20 22 6 11M35 27Q19 29 10 24M35 27Q23 36 17 43M35 27Q31 35 26 43M15 31Q26 29 35 27" fill="none" stroke="#482b20" strokeWidth="1.1" />
            <path d="M8 13l1 3m2 3 1 2m2 16 1 2m5 4 2 0" stroke="#fff3d1" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </g>
      ))}
      <path d="M36 34V20m0 1-5-6m5 6 5-6" stroke="#2e221c" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Borboletas() {
  return <div className={styles.natureza} aria-hidden="true">
    {[0, 1, 2, 3, 4].map((i) => <div key={i} className={styles.trajetoriaBorboleta}><Borboleta /></div>)}
  </div>;
}
