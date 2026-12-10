import Nav from './components/Nav.jsx';
import Pricing from './components/landing/Pricing.jsx';
import Features from './components/landing/Features.jsx';
import { LandingHero, Purpose, Showcase, EditSmarter, Footer } from './components/landing/Landing.jsx';
import { ToastProvider } from './components/Toast.jsx';
import Home from './components/home/Home.jsx';

/** true: the new light "sky" landing page (components/home). false: the previous dark landing page. */
const NEW_LANDING = true;

/** Landing page only: set to false to bring the normal landing page back. Editor, dashboard and legal pages are unaffected. */
const MAINTENANCE = false;

function Maintenance() {
  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 24,
        background: '#000',
        color: '#fff',
        textAlign: 'center',
        fontFamily: "'Inter Tight', Inter, system-ui, sans-serif",
      }}
    >
      <h1 style={{ margin: 0, fontSize: 'clamp(32px, 6vw, 64px)', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Maintenance</h1>
      <p style={{ margin: 0, fontSize: 'clamp(14px, 2vw, 18px)', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.7)' }}>FLARE EDIT admins on inspection</p>
    </main>
  );
}

/** FLAMESONE — FLARE EDIT landing page: Hero → Purpose → Versions → Creative Tools → Promise → CTA → Footer. */
export default function App() {
  if (MAINTENANCE) return <Maintenance />;
  if (NEW_LANDING)
    return (
      <ToastProvider>
        <Home />
      </ToastProvider>
    );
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
