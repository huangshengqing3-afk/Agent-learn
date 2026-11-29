import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { StarRipples, dustFontSize, dustRowHeight } from "./star-ripples";
import styles from "./home.module.css";

const gaussian = (distance: number) => Math.exp(-0.5 * distance * distance);

function composeField(width: number, height: number) {
  let seed = 1009;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const rowCount = Math.ceil(height / dustRowHeight) + 1;
  const columnCount = Math.ceil(width / (dustFontSize * 0.6)) + 2;
  const grainRows: string[] = [];
  const glintRows: string[] = [];
  const inkRows: string[] = [];
  for (let row = 0; row < rowCount; row++) {
    let grain = "",
      glints = "",
      ink = "";
    for (let col = 0; col < columnCount; col++) {
      const x = col / columnCount;
      const y = row / rowCount;
      // A single inclined galactic plane, with a thicker core and a split dust lane.
      const spine = 0.63 - 0.53 * x + 0.048 * Math.sin(6.6 * x + 0.4);
      const core = gaussian((x - 0.31) / 0.17);
      const distance = y - spine;
      const knots =
        (Math.sin(38 * x + 19 * y) +
          Math.sin(65 * x - 31 * y) +
          0.5 * Math.sin(97 * x + 81 * y)) /
        2.5;
      const width = 0.047 + core * 0.034 + 0.014 * Math.cos(12 * x);
      const cloud = gaussian((distance + 0.018 * knots) / width);
      const halo = gaussian(distance / (width * 2.5));
      const rift = gaussian(
        (distance - 0.017 * Math.sin(19 * x) - 0.013 * knots) /
          (0.006 + 0.011 * core),
      );
      const filament = gaussian(
        (distance + width * (0.82 + knots * 0.36)) / 0.012,
      );
      const light = cloud * (1 - 0.88 * rift) * (0.76 + knots * 0.24);
      const density = Math.min(
        0.97,
        0.074 + 0.18 * halo + 0.87 * light + 0.14 * filament,
      );
      const marked = sample() < density;
      const luminous =
        marked && sample() < 0.19 + 0.66 * light + 0.12 * filament;
      const alphabet =
        light > 0.45 || filament > 0.65 ? ".,::;=i+*~" : ".....,,'::";
      const char = marked
        ? alphabet[Math.floor(sample() * alphabet.length)]
        : " ";
      grain += luminous ? " " : char;
      glints += luminous ? char : " ";
      ink += char;
    }
    inkRows.push(ink.trimEnd());
    grainRows.push(grain.trimEnd());
    glintRows.push(glints.trimEnd());
  }

  return {
    dust: grainRows.join("\n"),
    glints: glintRows.join("\n"),
    inkRows,
  };
}

export function StarField() {
  const element = useRef<HTMLDivElement>(null);
  const [field, setField] = useState<ReturnType<typeof composeField>>();
  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return;
    let lastWidth = 0,
      lastHeight = 0;
    function measure() {
      if (!node) return;
      const width = node.clientWidth,
        height = node.clientHeight;
      if (!width || !height || (lastWidth === width && lastHeight === height))
        return;
      lastWidth = width;
      lastHeight = height;
      setField(composeField(width, height));
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={styles.starField}
      ref={element}
      aria-hidden="true"
      style={
        {
          "--dust-font": dustFontSize + "px",
          "--dust-leading": dustRowHeight + "px",
        } as CSSProperties
      }
    >
      <pre className={styles.starDust}>{field?.dust}</pre>
      <pre className={styles.waterGlints}>{field?.glints}</pre>
      {field && <StarRipples rows={field.inkRows} />}
    </div>
  );
}
