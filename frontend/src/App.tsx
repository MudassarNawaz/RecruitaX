// src/App.tsx
import { AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { AppRouter } from './routes/AppRouter';
import { ThemeToggle } from './components/ui/ThemeToggle';

export default function App() {
  const location = useLocation();
  return (
    <><ThemeToggle/><AnimatePresence mode="wait">
      <AppRouter key={location.pathname} />
    </AnimatePresence></>
  );
}
