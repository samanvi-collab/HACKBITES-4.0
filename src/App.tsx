/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {BrowserRouter, Navigate, Route, Routes} from 'react-router-dom';
import {Layout} from './components/Layout.tsx';
import {LanguageProvider} from './context/LanguageContext.tsx';
import {SimulationProvider} from './context/SimulationContext.tsx';
import {ActivityHistoryPage} from './pages/ActivityHistoryPage.tsx';
import {ConflictResolutionPage} from './pages/ConflictResolutionPage.tsx';
import {EvaluationPage} from './pages/EvaluationPage.tsx';
import {IncidentsPage} from './pages/IncidentsPage.tsx';
import {NetworkSimulationPage} from './pages/NetworkSimulationPage.tsx';
import {OperationsPage} from './pages/OperationsPage.tsx';
import {OverviewPage} from './pages/OverviewPage.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <SimulationProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/incidents" element={<IncidentsPage />} />
              <Route path="/operations" element={<OperationsPage />} />
              <Route path="/network" element={<NetworkSimulationPage />} />
              <Route path="/conflicts" element={<ConflictResolutionPage />} />
              <Route path="/evaluation" element={<EvaluationPage />} />
              <Route path="/history" element={<ActivityHistoryPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </SimulationProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}
