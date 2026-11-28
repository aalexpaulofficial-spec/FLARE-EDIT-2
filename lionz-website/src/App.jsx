import Nav from './components/Nav.jsx';
import Hero from './components/hero/Hero.jsx';
import Versions from './components/versions/Versions.jsx';
import CreativeTools from './components/tools/CreativeTools.jsx';
import { ToastProvider } from './components/Toast.jsx';

/** FLAMESONE — FLARE EDIT landing page: Hero → Versions → Creative Tools & CTA. */
export default function App() {
  return (
    <ToastProvider>
      <Nav />
      <main>
        <Hero />
        <Versions />
        <CreativeTools />
      </main>
    </ToastProvider>
  );
}
