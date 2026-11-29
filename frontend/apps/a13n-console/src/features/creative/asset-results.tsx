import { useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import { CheckIcon } from "@phosphor-icons/react";
import { AssetMedia, MediaIcon, type Asset } from "./asset-media";
import styles from "./asset-panel.module.css";

type Row = { date: string; items?: Asset[] };
export function AssetResults({
  items,
  list,
  selection,
  onPick,
  expanded,
}: {
  items: Asset[];
  list: boolean;
  selection: Set<string> | null;
  onPick: (asset: Asset) => void;
  expanded: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const { i18n } = useTranslation();
  const columns = list ? 1 : expanded ? 3 : 2;
  const rows = useMemo(() => {
    const out: Row[] = [];
    let day = "";
    let row: Asset[] = [];
    const dateFormat = new Intl.DateTimeFormat("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    for (const asset of items) {
      const date = dateFormat.format(new Date(asset.created_at));
      if (date !== day) {
        day = date;
        out.push({ date });
        row = [];
      }
      if (!row.length || row.length === columns) {
        row = [];
        out.push({ date, items: row });
      }
      row.push(asset);
    }
    return out;
  }, [items, columns]);
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (rows[i].items ? (list ? 44 : 172) : 38),
    overscan: 8,
    getItemKey: (i) => rows[i].items?.[0].id ?? rows[i].date,
  });
  return (
    <div className={styles.scroll} ref={scroller}>
      <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
        {virtual.getVirtualItems().map((slot) => {
          const row = rows[slot.index];
          return (
            <div
              key={slot.key}
              ref={virtual.measureElement}
              data-index={slot.index}
              className={styles.virtualRow}
              style={{ transform: `translateY(${slot.start}px)` }}
            >
              {row.items ? (
                <div
                  className={list ? styles.list : styles.grid}
                  style={{
                    gridTemplateColumns: `repeat(${columns},minmax(0,1fr))`,
                  }}
                >
                  {row.items.map((asset) => (
                    <button
                      type="button"
                      key={asset.id}
                      aria-label={asset.name}
                      title={asset.name}
                      aria-pressed={
                        selection ? selection.has(asset.id) : undefined
                      }
                      onClick={() => onPick(asset)}
                    >
                      <span className={styles.thumb}>
                        <AssetMedia asset={asset} />
                      </span>
                      <span className={styles.badge}>
                        {selection?.has(asset.id) ? (
                          <CheckIcon />
                        ) : (
                          <MediaIcon asset={asset} />
                        )}
                      </span>
                      {list && (
                        <span className={styles.fileName}>{asset.name}</span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <h3 lang={i18n.resolvedLanguage}>{row.date}</h3>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
