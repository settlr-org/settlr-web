"use client";
import { PieChartOutlined } from "@ant-design/icons";
import { Card, EmptyState, formatAmount, Section, Segmented } from "../../ui";
import {
  donutArcs,
  donutSummary,
  type Breakdown,
  type Slice,
} from "../../../lib/reports";
import { amountScale, colourCss, HIDDEN_AMOUNT } from "../../../lib/wallet";

/** Slice colour: the category's own colour, else a chart palette slot. */
const sliceColour = (s: { color?: string; slot: number }) =>
  s.color ? colourCss(s.color) : `var(--st-chart${(s.slot % 8) + 1})`;

/**
 * Category donut. The SVG is a picture (role=img with a text summary); the
 * legend rows below are the real, keyboard-operable controls and carry the
 * name, share, amount and count for every slice.
 */
export function CategoryDonut({
  slices,
  total,
  currency,
  breakdown,
  onBreakdown,
  onDrill,
  hidden = false,
}: {
  slices: Slice[];
  total: number;
  currency: string;
  breakdown: Breakdown;
  onBreakdown: (b: Breakdown) => void;
  onDrill: (slice: Slice) => void;
  hidden?: boolean;
}) {
  const noun = breakdown === "income" ? "Income" : "Spending";
  const arcs = donutArcs(slices);
  const amount = (n: number) =>
    hidden ? `${currency} ${HIDDEN_AMOUNT}` : formatAmount(n, currency);
  return (
    <Card>
      <Section
        title={`${noun} by category`}
        action={
          <Segmented<Breakdown>
            label="Breakdown"
            value={breakdown}
            onChange={onBreakdown}
            options={[
              { id: "expense", label: "Spending" },
              { id: "income", label: "Income" },
            ]}
          />
        }
      >
        {slices.length === 0 ? (
          <EmptyState
            icon={<PieChartOutlined />}
            title={`No ${noun.toLowerCase()} in this range`}
            text="Change the period or loosen a filter to see a breakdown."
          />
        ) : (
          <div className="donut-layout">
            <div className="donut-wrap">
              <svg
                viewBox="0 0 200 200"
                role="img"
                aria-label={donutSummary(`${noun} by category`, slices)}
                className="donut"
              >
                {slices.map((s, i) => (
                  <path
                    key={s.key}
                    d={arcs[i]}
                    className="donut-slice"
                    style={{ fill: sliceColour(s) }}
                    onClick={() => onDrill(s)}
                  />
                ))}
              </svg>
              <div className="donut-centre" aria-hidden="true">
                <span>{noun === "Income" ? "Income" : "Spent"}</span>
                <strong data-amount-scale={amountScale(amount(total))}>
                  {amount(total)}
                </strong>
              </div>
            </div>
            <ul className="legend" aria-label="Categories">
              {slices.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    className="legend-row"
                    onClick={() => onDrill(s)}
                    aria-label={`${s.name}: ${s.percent} percent, ${amount(s.amount)}, ${s.count} ${s.count === 1 ? "entry" : "entries"}. Show these entries`}
                  >
                    <span
                      className="legend-swatch"
                      style={{ background: sliceColour(s) }}
                      aria-hidden="true"
                    />
                    <span className="legend-name">{s.name}</span>
                    <span className="legend-pct">{s.percent}%</span>
                    <span className="legend-amount">{amount(s.amount)}</span>
                    <span className="legend-count">{s.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>
    </Card>
  );
}
