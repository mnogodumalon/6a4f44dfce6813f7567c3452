import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import MonteurePage from '@/pages/MonteurePage';
import MonteureDetailPage from '@/pages/MonteureDetailPage';
import AuftraegePage from '@/pages/AuftraegePage';
import AuftraegeDetailPage from '@/pages/AuftraegeDetailPage';
import BaudokumentationPage from '@/pages/BaudokumentationPage';
import BaudokumentationDetailPage from '@/pages/BaudokumentationDetailPage';
import KundenPage from '@/pages/KundenPage';
import KundenDetailPage from '@/pages/KundenDetailPage';
import PublicFormMonteure from '@/pages/public/PublicForm_Monteure';
import PublicFormAuftraege from '@/pages/public/PublicForm_Auftraege';
import PublicFormBaudokumentation from '@/pages/public/PublicForm_Baudokumentation';
import PublicFormKunden from '@/pages/public/PublicForm_Kunden';
// <public:imports>
// </public:imports>
// <custom:imports>
const AuftragAnlegenPage = lazy(() => import('@/pages/intents/AuftragAnlegenPage'));
const BaudokumentationErfassenPage = lazy(() => import('@/pages/intents/BaudokumentationErfassenPage'));
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a4f44c10a9cd6edeaaa163a" element={<PublicFormMonteure />} />
              <Route path="public/6a4f44c1a438801cfe0368a7" element={<PublicFormAuftraege />} />
              <Route path="public/6a4f44c2c5f423a8d05dd8d7" element={<PublicFormBaudokumentation />} />
              <Route path="public/6a4f44bdeaad8ddc9eff4bc9" element={<PublicFormKunden />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<DashboardOverview />} />
                <Route path="monteure" element={<MonteurePage />} />
                <Route path="monteure/:id" element={<MonteureDetailPage />} />
                <Route path="auftraege" element={<AuftraegePage />} />
                <Route path="auftraege/:id" element={<AuftraegeDetailPage />} />
                <Route path="baudokumentation" element={<BaudokumentationPage />} />
                <Route path="baudokumentation/:id" element={<BaudokumentationDetailPage />} />
                <Route path="kunden" element={<KundenPage />} />
                <Route path="kunden/:id" element={<KundenDetailPage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                <Route path="intents/auftrag-anlegen" element={<Suspense fallback={null}><AuftragAnlegenPage /></Suspense>} />
                <Route path="intents/baudokumentation-erfassen" element={<Suspense fallback={null}><BaudokumentationErfassenPage /></Suspense>} />
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
