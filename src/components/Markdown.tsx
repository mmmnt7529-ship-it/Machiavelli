"use client";

import type { ReactNode } from "react";
import { StockChart } from "./chart/StockChart";
import { RichText } from "./ui/primitives";

const TZ: Record<string, string> = { EGX: "Africa/Cairo", TASI: "Asia/Riyadh", ADX: "Asia/Dubai", DFM: "Asia/Dubai", QSE: "Asia/Qatar", BK: "Asia/Kuwait", BHB: "Asia/Bahrain", MSX: "Asia/Muscat" };

function inline(s: string, key: number): ReactNode {
  // **bold**, _italic_, [label](url). Numbers isolated by RichText.
  const parts = s.split(/(\*\*[^*]+\*\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g);
  return (
    <span key={key}>
      {parts.map((p, i) => {
        if (/^\*\*.*\*\*$/.test(p)) return <strong key={i}><RichText text={p.slice(2, -2)} /></strong>;
        if (/^_.*_$/.test(p)) return <em key={i} className="text-text-2"><RichText text={p.slice(1, -1)} /></em>;
        const link = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const href = link[2]!;
          const safe = href.startsWith("/") || href.startsWith("https://");
          return safe ? <a key={i} href={href} className="text-info underline" target={href.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">{link[1]}</a> : link[1];
        }
        return <RichText key={i} text={p} />;
      })}
    </span>
  );
}

/** Minimal, safe Markdown: paragraphs, lists, tables, headings, inline chart embeds. No raw HTML. */
export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const chart = line.trim().match(/^\[\[chart:([A-Z]+):([A-Z0-9]+):([0-9A-Z]+)\]\]$/);
    if (chart) {
      const [, market, symbol, range] = chart;
      out.push(
        <div key={i} className="my-3 card p-2">
          <StockChart compact market={market!} symbol={symbol!} timezone={TZ[market!] ?? "UTC"} priceUnit={market === "BK" ? "fils" : "x"} initialRange={(range as never) ?? "3M"} height={240} />
        </div>,
      );
      i++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        <div key={i} className="relative overflow-x-auto my-2">
          <table className="tbl">
            {head && <thead><tr>{head.map((c, j) => <th key={j}>{inline(c, j)}</th>)}</tr></thead>}
            <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c, j)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && (/^\s*[-*•]\s+/.test(lines[i]!) || /^\s*\d+[.)]\s+/.test(lines[i]!))) {
        items.push(lines[i]!.replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      out.push(<ul key={i} className="list-disc ps-5 my-2 flex flex-col gap-1">{items.map((it, k) => <li key={k}>{inline(it, k)}</li>)}</ul>);
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) out.push(<h3 key={i} className="!text-[16px] mt-3 mb-1">{inline(h[2]!, 0)}</h3>);
    else if (line.trim()) out.push(<p key={i} className="my-1.5">{inline(line, 0)}</p>);
    i++;
  }
  return <div>{out}</div>;
}
