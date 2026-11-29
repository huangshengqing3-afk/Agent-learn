import { useId } from "react";
import lidNormal from "./lid-normal.png";
import trayNormal from "./tray-normal.png";

export function useAcrylicFilters() {
  const id = useId().replaceAll(":", "");
  const filter = (part: string) => `acrylic-${id}-${part}`;
  return {
    lidFilter: `url(#${filter("lid")})`,
    trayFilter: `url(#${filter("tray")})`,
    definitions: (
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
      >
        <defs>
          {(
            [
              ["lid", lidNormal],
              ["tray", trayNormal],
            ] as const
          ).map(([part, map]) => (
            <filter
              key={part}
              id={filter(part)}
              x="0"
              y="0"
              width="1"
              height="1"
              filterUnits="objectBoundingBox"
              primitiveUnits="objectBoundingBox"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={map}
                x="0"
                y="0"
                width="1"
                height="1"
                preserveAspectRatio="none"
                result="normal"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="normal"
                scale=".083"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          ))}
        </defs>
      </svg>
    ),
  };
}
