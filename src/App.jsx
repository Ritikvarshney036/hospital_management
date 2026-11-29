import { useEffect, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import Hero from './components/Hero.jsx';
import Licenses from './components/Licenses.jsx';
import Services from './components/Services.jsx';
import Products from './components/Products.jsx';
import Hours from './components/Hours.jsx';
import Faq from './components/Faq.jsx';
import Contact from './components/Contact.jsx';
import Footer from './components/Footer.jsx';
import Admin from './admin/Admin.jsx';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
  } catch {}
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const isAdminPage = window.location.pathname.replace(/\/+$/, '') === '/admin';

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {}
  }, [theme]);

  if (isAdminPage) return <Admin theme={theme} onToggleTheme={toggleTheme} />;

  return (
    <>
      <Navbar theme={theme} onToggleTheme={toggleTheme} />
      <main>
        <Hero />
        <Licenses />
        <Services />
        <Products />
        <Hours />
        <Faq />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
