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
      </div>
      <svg className={styles.redeNeural} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
        <g className={styles.sinapses}>
          {conexoes.map(([a, b], i) => {
            const [x1, y1] = nos[a], [x2, y2] = nos[b];
            const desvio = (i % 2 ? 1 : -1) * 3;
            return <path key={`${a}-${b}`} d={`M${x1} ${y1} Q${(x1 + x2) / 2 + desvio} ${(y1 + y2) / 2 - desvio} ${x2} ${y2}`} />;
          })}
        </g>
        {nos.map(([x, y], i) => <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <g className={styles.neuronio} style={{ animationDelay: `${-(i % 7) * .7}s` }}>
            <path d="M0 -1.8 Q-.25 -1 .05 0 M1.6 -.8 Q.7 -.45 0 0 M1.3 1.2 Q.6 .55 0 0 M-1.5 1.15 Q-.55 .55 0 0 M-1.7 -.8 Q-.7 -.35 0 0" />
            <circle className={styles.haloNeural} r="1.3" />
            <circle className={styles.nucleoNeural} r=".4" />
          </g>
        </g>)}
      </svg>
      <div className={styles.camadaAtomica}>
        <div className={styles.mapaAtomico}>
          {Array.from({ length: 36 }, (_, i) => <i key={i} />)}
        </div>
      </div>
    </div>
  );
}
