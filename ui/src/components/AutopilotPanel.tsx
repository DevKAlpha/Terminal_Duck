import { useState, type CSSProperties } from 'react';
import type { AutopilotEntry } from '../stores/attention';
import type { RuleError } from '../stores/autopilot';
import { describeRequest, type PermissionRequest } from '../stores/permissions';
import { PLANNING_AGENT } from '../stores/planning';
import { AutopilotMark } from './AttentionMarks';

/** What the autopilot needs to say above a terminal. */
export type PanelState =
  /** Turned on without a rules file. */
  | { kind: 'setup' }
  /** Rules read: how many, from where, and the lines that are not rules. */
  | { kind: 'loaded'; path: string; count: number; errors: RuleError[] }
  /**
   * A request the rules do not answer: the user decides. While the rules
   * are prepared during a plan (`learning`), the rule is added unless unticked.
   */
  | {
      kind: 'ask';
      request: PermissionRequest;
      reason: string;
      proposal: string | null;
      learning?: boolean;
    }
  /** The user plans with an agent: preparing the rules is offered. */
  | { kind: 'suggest' }
  /** The rules are being prepared while the user plans. */
  | { kind: 'learning'; path: string }
  /** The plan waits for approval: the rules are ready, and the user says how to go on. */
  | { kind: 'review'; path: string; fromPlan: number; fromAnswers: number; total: number }
  /** A request of an agent the autopilot cannot answer yet. */
  | { kind: 'manual'; request: PermissionRequest }
  /** What it decided so far. */
  | { kind: 'log' };

interface AutopilotPanelProps {
  state: PanelState;
  log: AutopilotEntry[];
  /** Whether the autopilot of the terminal is on: its mark is then the robot duck. */
  on: boolean;
  /** The letter of the look and its size, like the sidebar. */
  font?: CSSProperties;
  onChoose: () => void;
  onCreate: () => void;
  onOpenRules: () => void;
  /** The user's answer, and the rule to add with it (`null`: none). */
  onAnswer: (accept: boolean, rule: string | null) => void;
  /** The answer to the offer of preparing the rules while planning. */
  onSuggestion: (answer: 'yes' | 'later' | 'never') => void;
  /** How the autopilot goes on once the plan is approved. */
  onReview: (choice: 'use' | 'choose' | 'none') => void;
  onClose: () => void;
}

const button =
  'shrink-0 rounded border border-fg/30 px-2 py-0.5 outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent';
const VERDICTS = { allow: 'Aceptada', deny: 'Rechazada', ask: 'Preguntada' } as const;

const time = (at: number) =>
  new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * The autopilot's bar above a terminal: asks for the rules file, says what
 * it read, asks the user about a request the rules do not cover (offering
 * the rule) and shows what it decided. Presentational: the pane acts.
 * The pane gives it a new `key` for each request, so its proposal starts fresh.
 */
export function AutopilotPanel({
  state,
  log,
  on,
  font,
  onChoose,
  onCreate,
  onOpenRules,
  onAnswer,
  onSuggestion,
  onReview,
  onClose,
}: AutopilotPanelProps) {
  const proposal = state.kind === 'ask' ? state.proposal : null;
  const [rule, setRule] = useState(proposal ?? '');
  const [keep, setKeep] = useState(state.kind === 'ask' && state.learning === true);
  const rules = (count: number) => (count === 1 ? '1 regla' : `${count} reglas`);

  return (
    <section
      aria-label="Piloto automático"
      style={font}
      className="flex shrink-0 flex-col gap-1.5 border-t border-fg/10 bg-fg/[0.07] px-3 py-2 text-sm"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex items-start gap-2">
        <AutopilotMark on={on} className="mt-0.5 size-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1 space-y-1.5">
          {state.kind === 'setup' && (
            <p>
              El piloto automático responde por ti a los agentes de IA según tus reglas, escritas en
              un archivo .md: qué permitir, qué rechazar y qué preguntarte.
            </p>
          )}

          {state.kind === 'loaded' && (
            <>
              <p>
                Piloto automático encendido:{' '}
                {state.count === 1 ? '1 regla' : `${state.count} reglas`} de{' '}
                <span className="select-text text-fg/70">{state.path}</span>.
              </p>
              {state.errors.length > 0 && (
                <ul className="space-y-0.5 text-fg/80" role="alert">
                  {state.errors.map((error) => (
                    <li key={error.line}>
                      Línea {error.line}: «{error.text}» no se aplica: {error.reason}.
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {state.kind === 'ask' && (
            <>
              <p>
                <strong>{state.request.agent}</strong> pide permiso:{' '}
                <code className="rounded bg-fg/10 px-1 select-text">
                  {describeRequest(state.request)}
                </code>{' '}
                <span className="text-fg/65">· {state.reason}</span>
              </p>
              {state.proposal !== null && (
                <label className="flex flex-wrap items-center gap-2 text-fg/85">
                  <input
                    type="checkbox"
                    checked={keep}
                    onChange={(event) => setKeep(event.target.checked)}
                    className="accent-accent"
                  />
                  Añadir la regla a tus reglas:
                  <input
                    aria-label="Regla que se añade"
                    value={rule}
                    spellCheck={false}
                    onChange={(event) => {
                      setRule(event.target.value);
                      setKeep(true);
                    }}
                    className="min-w-[14em] flex-1 rounded border border-fg/25 bg-transparent px-1.5 py-0.5 font-mono text-xs outline-none select-text focus-visible:ring-2 focus-visible:ring-accent"
                  />
                </label>
              )}
            </>
          )}

          {state.kind === 'suggest' && (
            <p>
              Estás planeando con {PLANNING_AGENT}. ¿Preparo un archivo de reglas para el piloto
              automático de este proyecto? Se llenará con los permisos que respondas en esta barra
              y, al aprobar el plan, con los archivos y comandos que nombre. Al final eliges si
              usarlo.
            </p>
          )}

          {state.kind === 'learning' && (
            <p>
              Preparando las reglas mientras planeas, en{' '}
              <span className="select-text text-fg/70">{state.path}</span>. Se apuntan los permisos
              que respondas en esta barra; lo que respondas en el propio agente, no.
            </p>
          )}

          {state.kind === 'review' && (
            <>
              <p>
                Plan listo para aprobar. Las reglas tienen {rules(state.total)}: {state.fromPlan}{' '}
                del plan y {state.fromAnswers} de tus respuestas, en{' '}
                <span className="select-text text-fg/70">{state.path}</span>.
              </p>
              <p>
                ¿Cómo sigue el piloto automático cuando el agente se ponga a trabajar? El plan lo
                apruebas tú en el agente.
              </p>
            </>
          )}

          {state.kind === 'manual' && (
            <p>
              <strong>{state.request.agent}</strong> pide permiso:{' '}
              <code className="rounded bg-fg/10 px-1 select-text">
                {describeRequest(state.request)}
              </code>
              . El piloto automático aún no sabe responder a {state.request.agent}: responde tú en
              el agente.
            </p>
          )}

          {state.kind === 'log' &&
            (log.length === 0 ? (
              <p>El piloto automático aún no ha decidido nada en esta terminal.</p>
            ) : (
              <ol className="max-h-40 space-y-0.5 overflow-y-auto pr-1 select-text">
                {[...log].reverse().map((entry) => (
                  <li key={`${entry.at}-${entry.request}`} className="text-fg/85">
                    <span className="text-fg/55">{time(entry.at)}</span> · {VERDICTS[entry.verdict]}{' '}
                    ({entry.by}): <code className="rounded bg-fg/10 px-1">{entry.request}</code>{' '}
                    <span className="text-fg/55">· {entry.reason}</span>
                  </li>
                ))}
              </ol>
            ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {state.kind === 'setup' && (
          <>
            <button type="button" onClick={onChoose} className={button}>
              Elegir archivo .md
            </button>
            <button type="button" onClick={onCreate} className={button}>
              Crear uno de ejemplo
            </button>
          </>
        )}
        {(state.kind === 'loaded' || state.kind === 'log') && (
          <button type="button" onClick={onOpenRules} className={button}>
            Editar reglas
          </button>
        )}
        {(state.kind === 'learning' || state.kind === 'review') && (
          <button type="button" onClick={onOpenRules} className={button}>
            Ver archivo
          </button>
        )}
        {state.kind === 'suggest' ? (
          <>
            <button type="button" onClick={() => onSuggestion('yes')} className={button}>
              Sí, prepáralo
            </button>
            <button type="button" onClick={() => onSuggestion('later')} className={button}>
              Ahora no
            </button>
            <button type="button" onClick={() => onSuggestion('never')} className={button}>
              No volver a proponerlo
            </button>
          </>
        ) : state.kind === 'review' ? (
          <>
            <button type="button" onClick={() => onReview('use')} className={button}>
              Usar estas reglas
            </button>
            <button type="button" onClick={() => onReview('choose')} className={button}>
              Usar un archivo mío…
            </button>
            <button type="button" onClick={() => onReview('none')} className={button}>
              Sin piloto
            </button>
          </>
        ) : state.kind === 'ask' ? (
          <>
            <button
              type="button"
              onClick={() => onAnswer(true, keep && rule.trim() ? rule.trim() : null)}
              className={button}
            >
              Aceptar
            </button>
            <button
              type="button"
              onClick={() => onAnswer(false, keep && rule.trim() ? rule.trim() : null)}
              className={button}
            >
              Rechazar
            </button>
          </>
        ) : (
          <button type="button" onClick={onClose} className={button}>
            {state.kind === 'setup' ? 'Cancelar' : 'Cerrar'}
          </button>
        )}
      </div>
    </section>
  );
}
