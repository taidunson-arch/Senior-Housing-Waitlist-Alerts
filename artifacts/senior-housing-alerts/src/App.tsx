import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Shell } from '@/components/shell';
import { SourceCheckProvider } from '@/hooks/use-source-check';
import Home from '@/pages/home';
import NotFound from '@/pages/not-found';
import Prepare from '@/pages/prepare';
import Sources from '@/pages/sources';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SourceCheckProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Shell>
            <RoutedErrorBoundary>
              <Switch>
                <Route path="/" component={Home} />
                <Route path="/sources" component={Sources} />
                <Route path="/prepare" component={Prepare} />
                <Route component={NotFound} />
              </Switch>
            </RoutedErrorBoundary>
          </Shell>
        </WouterRouter>
      </SourceCheckProvider>
    </QueryClientProvider>
  );
}

export default App;
