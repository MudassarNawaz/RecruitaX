// src/App.tsx
import { AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { AppRouter } from './routes/AppRouter';

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <AppRouter key={location.pathname} />
    </AnimatePresence>
  );
}
