"use client";
import { Amount, Card, Section } from "../../ui";
import { plural } from "../../../lib/format";

export type ByAccount = {
  account_id: string | null;
  name: string;
  currency: string;
  income: number;
  expense: number;
  net: number;
  base_income: number;
  base_expense: number;
  base_net: number;
};

/**
 * Per-account totals in the account's own currency and in the base currency.
 * `className` styles the scrolling wrapper and its table from the page.
 */
export function ByAccountTable({
  rows,
  baseCurrency,
  hidden = false,
  className,
}: {
  rows: ByAccount[];
  baseCurrency: string;
  hidden?: boolean;
  className?: string;
}) {
  if (!rows.length) return null;
  return (
    <Section title="By account" meta={plural(rows.length, "account")}>
      <Card flush>
        <div className={className}>
          <table>
            <caption className="sr-only">Totals per account</caption>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col">Income</th>
                <th scope="col">Spent</th>
                <th scope="col">Net</th>
                <th scope="col">Net ({baseCurrency})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.account_id ?? "none"}>
                  <th scope="row">
                    {r.name} <small>{r.currency}</small>
                  </th>
                  <td>
                    <Amount
                      minor={r.income}
                      currency={r.currency}
                      tone="in"
                      sign="auto"
                      hidden={hidden}
                    />
                  </td>
                  <td>
                    <Amount
                      minor={r.expense}
                      currency={r.currency}
                      tone="out"
                      hidden={hidden}
                    />
                  </td>
                  <td>
                    <Amount
                      minor={r.net}
                      currency={r.currency}
                      tone="auto"
                      sign="auto"
                      hidden={hidden}
                    />
                  </td>
                  <td>
                    <Amount
                      minor={r.base_net}
                      currency={baseCurrency}
                      tone="auto"
                      sign="auto"
                      hidden={hidden}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Section>
  );
}
