import StarBackground from "@/components/main/star-background";
import BuracoNegroLanding from "./BuracoNegroLanding";
import Borboletas from "./Borboletas";
import styles from "./hero-aquario.module.css";

const nos = [
  [8, 15], [19, 25], [12, 49], [23, 67], [14, 83], [32, 12],
  [34, 36], [29, 55], [37, 80], [48, 8], [47, 28], [52, 49],
  [50, 73], [62, 17], [65, 38], [71, 60], [63, 86], [80, 12],
  [82, 32], [91, 47], [83, 71], [94, 86],
] as const;
const conexoes = [
  [0,1],[0,5],[1,2],[1,6],[2,3],[2,6],[3,4],[3,7],[3,8],
  [5,6],[5,9],[6,7],[6,10],[7,8],[7,11],[8,12],[9,10],[9,13],
  [10,11],[10,13],[10,14],[11,12],[11,14],[11,15],[12,16],
  [13,14],[13,17],[14,15],[14,18],[15,16],[15,19],[15,20],
  [16,20],[17,18],[18,19],[19,20],[20,21],
] as const;

export default function CiclosAquario() {
  return (
    <div className={styles.ciclos} aria-hidden="true">
      <div className={styles.dnaOriginal}>
        <div className={styles.cosmos}>
          <div className={styles.buracoNegro}><BuracoNegroLanding /></div>
        </div>
        <StarBackground central />
      </div>
      <Borboletas />
      <div className={styles.anatomia}>
        <div className={styles.corpoAnatomico}>
          <i className={styles.anatomiaFrente} />
          <i className={styles.anatomiaTresQuartos} />
          <i className={styles.anatomiaPerfil} />
        </div>
        <div className={styles.coracaoAnatomico} />
        <div className={styles.cerebroAnatomico} />
      <svg className={styles.redeNeural} viewBox="0 0 100 100" preserveAspectRatio="none">
        <g className={styles.sinapses}>
          {conexoes.map(([a, b]) => <line key={`${a}-${b}`} x1={nos[a][0]} y1={nos[a][1]} x2={nos[b][0]} y2={nos[b][1]} />)}
        </g>
        {nos.map(([x, y], i) => <g key={`${x}-${y}`} className={styles.noNeural} style={{ animationDelay: `${-(i % 7) * .7}s` }}><circle cx={x} cy={y} r="1.2" className={styles.haloNeural} /><circle cx={x} cy={y} r=".35" /></g>)}
      </svg>
      </div>
      <div className={styles.camadaAtomica}>
        <div className={styles.mapaAtomico}>
          {Array.from({ length: 36 }, (_, i) => <i key={i} />)}
        </div>
      </div>
    </div>
  );
}
