import { Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './lib/ThemeContext.jsx';
import { AuthProvider, RequireAuth } from './lib/AuthContext.jsx';

import Landing from './marketing/Landing.jsx';
import Login from './marketing/Login.jsx';
import Signup from './marketing/Signup.jsx';

import AppLayout from './app/AppLayout.jsx';
import Overview from './app/Overview.jsx';
import PrepCanvas from './app/PrepCanvas.jsx';
import Workspace from './app/Workspace.jsx';
import Library from './app/Library.jsx';
import Foundations from './pages/Foundations.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          {/* public marketing shell */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          {/* the tool */}
          <Route
            path="/app"
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<Overview />} />
            <Route path="prep" element={<PrepCanvas />} />
            <Route path="workspace" element={<Workspace />} />
            <Route path="library" element={<Library />} />
          </Route>

          {/* dev-only living style guide */}
          <Route path="/foundations" element={<Foundations />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
}
