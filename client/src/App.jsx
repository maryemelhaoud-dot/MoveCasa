import { useApp } from './store.jsx';
import { Footer, Header, Modals } from './components.jsx';
import { Account, Home, Infos, Quote, Select, Tracking } from './pages.jsx';

const PAGES = { '/': Home, '/biens': Select, '/infos': Infos, '/devis': Quote, '/suivi': Tracking, '/compte': Account };

export default function App() {
  const { route } = useApp();
  const Page = PAGES[route] || Home;
  return (
    <div className="app">
      <Header />
      <main><Page /></main>
      <Footer />
      <Modals />
    </div>
  );
}
