import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="grid-bg flex min-h-[70vh] flex-col items-center justify-center rounded-md border border-dashed border-border text-center">
      <div className="font-mono text-xs uppercase tracking-[0.3em] text-accent">LLDP neighbor not found</div>
      <div className="font-display text-7xl font-bold tnum">404</div>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">No port answers at this address. The route was never mapped, or the link went dark.</p>
      <Link href="/" data-testid="link-home" className="mt-5 rounded-sm bg-primary px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary-foreground">Return to NOC</Link>
    </div>
  );
}
