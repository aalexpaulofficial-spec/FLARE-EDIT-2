import Nav from './components/Nav.jsx';
import Pricing from './components/landing/Pricing.jsx';
import Features from './components/landing/Features.jsx';
import { LandingHero, Purpose, Showcase, EditSmarter, Footer } from './components/landing/Landing.jsx';
import { ToastProvider } from './components/Toast.jsx';

/** FLAMESONE — FLARE EDIT landing page: Hero → Purpose → Versions → Creative Tools → Promise → CTA → Footer. */
export default function App() {
  return (
    <ToastProvider>
      <Nav />
      <main className="lp-page">
        <LandingHero />
        <Purpose />
        <Showcase />
        <Pricing />
        <Features />
        <EditSmarter />
      </main>
      <Footer />
    </ToastProvider>
  );
}
