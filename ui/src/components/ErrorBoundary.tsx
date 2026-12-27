import { Component, type ErrorInfo, type ReactNode } from 'react';
import { recordWindowError } from '../watchErrors';
import { tr } from '../i18n';

interface State {
  failed: boolean;
}

/**
 * When drawing the window fails, says so instead of leaving it blank, and
 * writes the error to the log of the app. Reloading draws the window
 * again, with its tabs brought back as when the app opens.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    const where = (info.componentStack ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(' < ');
    recordWindowError(
      'render_crash',
      where
        ? new Error(tr(`${error.message} (en ${where})`, `${error.message} (in ${where})`))
        : error,
    );
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="grid h-full place-items-center bg-bg p-6 text-fg">
        <div className="max-w-md space-y-3 text-center">
          <p className="text-base font-semibold">
            {tr('Algo falló al dibujar la ventana.', 'Something failed while drawing the window.')}
          </p>
          <p className="text-fg/75">
            {tr(
              'Quedó anotado en el registro: después de recargar lo ves en la ayuda (?), en «Registro y fallos», y desde ahí puedes reportarlo.',
              'It was written in the log: after reloading you see it in the help (?), in «Log and faults», and you can report it from there.',
            )}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded border border-fg/30 px-3 py-1 outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Recargar', 'Reload')}
          </button>
        </div>
      </div>
    );
  }
}
