import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { Predictions } from './pages/Predictions';
import { Methodology } from './pages/Methodology';
import { Leagues } from './pages/Leagues';
import { Profile } from './pages/Profile';
import { Results } from './pages/Results';
import { NotFound } from './pages/NotFound';
import { Policies } from './pages/Policies';
import { isDemo } from './lib/demo';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="predictions" element={<Predictions />} />
              <Route path="results" element={<Results />} />
              <Route path="metodologia" element={<Methodology />} />
              <Route path="leagues" element={<Leagues />} />
              {!isDemo && <Route path="profile" element={<Profile />} />}
              <Route path="politicas" element={<Policies />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
