import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { useEffect, useState } from 'react';
import { diagIssue, diagReport, diagReveal, type Check, type Fault } from '../ipc';
import { faultKey, faultText, timesText, useDiagnostics, whenText } from '../stores/diagnostics';
import { displayVersion } from '../stores/update';
import { tr } from '../i18n';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-0.5 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

const MARK: Record<Check['verdict'], { sign: string; color: string; said: string }> = {
  ok: { sign: '✓', color: 'text-fg/60', said: 'bien' },
  warn: { sign: '▲', color: 'text-caution', said: 'aviso' },
  error: { sign: '✗', color: 'text-danger', said: 'fallo' },
};

/**
 * The live part of the «Registro y fallos» topic: the faults the app wrote
 * down, «Comprobar ahora», and the report the user may read, copy and send
 * as an issue. Nothing is sent from here: GitHub opens with a summary and
 * the user pastes the report and sends it.
 */
export function HelpLog() {
  const faults = useDiagnostics((state) => state.faults);
  const startupMs = useDiagnostics((state) => state.startupMs);
  const kept = useDiagnostics((state) => state.kept);
  const checks = useDiagnostics((state) => state.checks);
  const checking = useDiagnostics((state) => state.checking);
  // The faults that were new when the topic opened keep their mark.
  const [fresh, setFresh] = useState<Set<string> | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let gone = false;
    const store = useDiagnostics.getState();
    void store.refresh().then(() => {
      if (gone) return;
      const now = useDiagnostics.getState().faults;
      setFresh(new Set(now.filter((fault) => !fault.seen).map(faultKey)));
      void useDiagnostics.getState().markSeen();
    });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  const showReport = async () => {
    if (report !== null) {
      setReport(null);
      return;
    }
    try {
      setReport(await diagReport());
    } catch (error) {
      setNotice(
        tr(
          `No se pudo preparar el informe: ${String(error)}`,
          `Could not prepare the report: ${String(error)}`,
        ),
      );
    }
  };

  const copyReport = async (): Promise<boolean> => {
    try {
      const text = await diagReport();
      await writeText(text);
      return true;
    } catch {
      setNotice(tr('No se pudo copiar el informe.', 'Could not copy the report.'));
      return false;
    }
  };

  const issue = async (fault: Fault | null) => {
    setBusy(true);
    try {
      // Copied first: the issue says it is in the clipboard.
      if (!(await copyReport())) return;
      await diagIssue(fault);
      setNotice(
        tr(
          'Informe copiado y GitHub abierto. Pega el informe en el issue, revísalo y envíalo tú.',
          'Report copied and GitHub open. Paste the report in the issue, check it and send it yourself.',
        ),
      );
    } catch (error) {
      setNotice(
        tr(`No se pudo abrir GitHub: ${String(error)}`, `Could not open GitHub: ${String(error)}`),
      );
    } finally {
      setBusy(false);
    }
  };

  const errors = faults.filter((fault) => fault.level === 'error').length;
  const warnings = faults.length - errors;

  return (
    <div className="mt-5 space-y-4">
      <p className="text-fg/85" role="status">
        {faults.length === 0
          ? tr('Sin fallos registrados.', 'No faults recorded.')
          : tr(
              `${errors} ${errors === 1 ? 'fallo' : 'fallos'} y ${warnings} ${warnings === 1 ? 'aviso' : 'avisos'} registrados.`,
              `${errors} ${errors === 1 ? 'fault' : 'faults'} and ${warnings} ${warnings === 1 ? 'warning' : 'warnings'} recorded.`,
            )}
        {startupMs !== null &&
          tr(` La ventana se abrió en ${startupMs} ms.`, ` The window opened in ${startupMs} ms.`)}
        {!kept &&
          tr(
            ' No hay carpeta de datos: esta vez no se guarda nada en disco.',
            ' There is no folder for data: this time nothing is saved on disk.',
          )}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={checking}
          onClick={() => void useDiagnostics.getState().check()}
          className={button}
        >
          {checking ? tr('Comprobando…', 'Checking…') : tr('Comprobar ahora', 'Check now')}
        </button>
        <button type="button" onClick={() => void showReport()} className={button}>
          {report === null ? tr('Ver informe', 'See report') : tr('Ocultar informe', 'Hide report')}
        </button>
        <button
          type="button"
          onClick={() =>
            void copyReport().then(
              (done) => done && setNotice(tr('Informe copiado.', 'Report copied.')),
            )
          }
          className={button}
        >
          {tr('Copiar informe', 'Copy report')}
        </button>
        <button type="button" disabled={busy} onClick={() => void issue(null)} className={button}>
          {tr('Preparar issue en GitHub', 'Prepare issue on GitHub')}
        </button>
        <button
          type="button"
          onClick={() =>
            void diagReveal().catch((error) =>
              setNotice(
                tr(
                  `No se pudo abrir la carpeta: ${String(error)}`,
                  `Could not open the folder: ${String(error)}`,
                ),
              ),
            )
          }
          className={button}
        >
          {tr('Abrir carpeta del registro', 'Open folder of the log')}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!confirmClear) {
              setConfirmClear(true);
              return;
            }
            setConfirmClear(false);
            setReport(null);
            void useDiagnostics
              .getState()
              .clear()
              .then(() =>
                setNotice(tr('Registro e historial borrados.', 'Log and history cleared.')),
              );
          }}
          className={`${button} ${confirmClear ? 'border-danger text-danger' : ''}`}
        >
          {confirmClear
            ? tr('¿Borrar? Pulsa otra vez', 'Clear? Press again')
            : tr('Borrar registro', 'Clear log')}
        </button>
      </div>

      {notice && (
        <p className="text-xs text-fg/70" role="status">
          {notice}
        </p>
      )}

      {checks && (
        <section aria-labelledby="log-checks" className="space-y-1.5">
          <h4 id="log-checks" className="border-b border-fg/10 pb-1 font-semibold">
            {tr('Comprobación', 'Check')}
          </h4>
          <ul className="space-y-1">
            {checks.map((check) => (
              <li key={check.id} className="flex items-baseline gap-2">
                <span className={`w-4 shrink-0 text-center ${MARK[check.verdict].color}`}>
                  <span aria-hidden>{MARK[check.verdict].sign}</span>
                  <span className="sr-only">{MARK[check.verdict].said}</span>
                </span>
                <span className="shrink-0 text-fg/90">{check.label}</span>
                <span className="min-w-0 flex-1 break-words text-fg/65">{check.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {faults.length > 0 && (
        <section aria-labelledby="log-faults" className="space-y-1.5">
          <h4 id="log-faults" className="border-b border-fg/10 pb-1 font-semibold">
            {tr('Fallos y avisos', 'Faults and warnings')}
          </h4>
          <ul className="space-y-2.5">
            {faults.map((fault) => (
              <FaultRow
                key={faultKey(fault)}
                fault={fault}
                fresh={fresh?.has(faultKey(fault)) ?? !fault.seen}
                busy={busy}
                onReport={() => void issue(fault)}
              />
            ))}
          </ul>
        </section>
      )}

      {report !== null && (
        <section aria-labelledby="log-report" className="space-y-1.5">
          <h4 id="log-report" className="border-b border-fg/10 pb-1 font-semibold">
            {tr('Informe (lo que se comparte)', 'Report (what is shared)')}
          </h4>
          <pre className="max-h-72 overflow-auto rounded border border-fg/10 bg-fg/5 p-2 font-mono text-xs whitespace-pre-wrap">
            {report}
          </pre>
        </section>
      )}
    </div>
  );
}

function FaultRow(props: { fault: Fault; fresh: boolean; busy: boolean; onReport: () => void }) {
  const { fault, fresh, busy, onReport } = props;
  const mark = fault.level === 'error' ? MARK.error : MARK.warn;
  const since = displayVersion(fault.since);
  const version = displayVersion(fault.version);
  return (
    <li className="flex items-start gap-2">
      <span className={`w-4 shrink-0 text-center ${mark.color}`}>
        <span aria-hidden>{mark.sign}</span>
        <span className="sr-only">{mark.said}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-fg/90">
          {faultText(fault)}
          {fresh && (
            <span className="ml-2 rounded bg-danger/20 px-1 text-xs text-danger">
              {tr('nuevo', 'new')}
            </span>
          )}
        </p>
        <p className="line-clamp-3 break-words font-mono text-xs text-fg/60" title={fault.message}>
          {fault.message}
        </p>
        <p className="text-xs text-fg/50">
          {timesText(fault.count)} · {tr('última', 'last')} {whenText(fault.last_seen)} ·{' '}
          {since === version
            ? tr(`versión ${version}`, `version ${version}`)
            : tr(`desde ${since}, última en ${version}`, `since ${since}, last in ${version}`)}
        </p>
      </div>
      <button type="button" disabled={busy} onClick={onReport} className={button}>
        {tr('Reportar', 'Report')}
      </button>
    </li>
  );
}
