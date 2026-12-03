import Nav from './components/Nav.jsx';
import Versions from './components/versions/Versions.jsx';
import CreativeTools from './components/tools/CreativeTools.jsx';
import { LandingHero, Purpose, Showcase, EditSmarter, Footer } from './components/landing/Landing.jsx';
import { ToastProvider } from './components/Toast.jsx';

/** FLAMESONE — FLARE EDIT landing page: Hero → Purpose → Versions → Creative Tools → Promise → CTA → Footer. */
export default function App() {
  return (
    <ToastProvider>
      <Nav />
      <main>
        <LandingHero />
        <Purpose />
        <Versions />
        <CreativeTools showCta={false} />
        <Showcase />
        <EditSmarter />
      </main>
      <Footer />
    </ToastProvider>
  );
}
