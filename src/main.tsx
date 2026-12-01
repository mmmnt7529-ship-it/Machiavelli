import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// self-hosted fonts — only the subsets we actually use
import '@fontsource-variable/alexandria/wght.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/character.css';
import './styles/checkout.css';

import { App } from './App';
import { armVoiceUnlock, preloadFirstLine, preloadVoice } from './speech/engine';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ overwrite: 'auto' });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

armVoiceUnlock();
window.addEventListener(
  'load',
  () => {
    preloadFirstLine();
    // voice is on by default: have all six short recordings ready (~420 KB)
    preloadVoice();
  },
  { once: true },
);
