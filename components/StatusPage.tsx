import type { ReactNode } from "react";
import s from "./StatusPage.module.css";

/** The brand mark and word, for pages outside the shell. */
export function Brand() {
  return (
    <div className={s.brand}>
      <span className={s.mark} aria-hidden="true">
        <span className={s.markCircle} />
      </span>
      <span>Settlr</span>
    </div>
  );
}

/** A centred message page: 404, errors, verification. */
export function StatusPage({
  eyebrow,
  title,
  text,
  actions,
  busy,
}: {
  eyebrow: string;
  title: string;
  text: ReactNode;
  actions?: ReactNode;
  busy?: boolean;
}) {
  return (
    <main className={s.page} id="main" aria-busy={busy || undefined}>
      <Brand />
      <p className={s.eyebrow}>{eyebrow}</p>
      <h1 className={s.title}>{title}</h1>
      <p className={s.copy}>{text}</p>
      {actions ? <div className={s.actions}>{actions}</div> : null}
    </main>
  );
}
