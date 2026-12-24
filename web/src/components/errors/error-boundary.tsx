import { Component, type ReactNode } from "react";

import { SectionError } from "@/components/errors/section-error";
import { useMarket } from "@/components/market-context";
import { failureText } from "@/lib/messages";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Por defecto, `SectionError`. */
  fallback?: ReactNode;
}

export const reloadPage = () => window.location.reload();

/**
 * Un error de programación al pintar no debe dejar un hueco en la página. Va en
 * la raíz de cada isla que carga datos.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback ?? <Crashed />;
  }
}

function Crashed() {
  const { country, t } = useMarket();
  return (
    <SectionError
      kind="serverError"
      title={t.failure.crashed}
      body={failureText("server", country)}
      onRetry={reloadPage}
    />
  );
}
