import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Shell } from '@/components/shell';
import { ThemeProvider } from '@/components/theme-provider';
import NotFound from '@/pages/not-found';
import Overview from '@/pages/overview';
import Topology from '@/pages/topology';
import Clusters from '@/pages/clusters';
import Agents from '@/pages/agents';
import AIOps from '@/pages/aiops';
import EnterprisePlan from '@/pages/enterprise-plan';
import Studio from '@/pages/studio';
import Profile from '@/pages/profile';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 15000 } } });

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Overview} />
          <Route path="/studio" component={Studio} />
          <Route path="/topology" component={Topology} />
          <Route path="/clusters" component={Clusters} />
          <Route path="/agents" component={Agents} />
          <Route path="/aiops" component={AIOps} />
          <Route path="/enterprise-plan" component={EnterprisePlan} />
          <Route path="/profile" component={Profile} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
