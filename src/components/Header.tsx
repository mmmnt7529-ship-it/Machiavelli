import { useEffect, useRef, useState } from 'react';
import { Brand } from './Brand';
import { VoiceToggle } from './VoiceToggle';
import { IconClose, IconMenu } from './Icons';
import { WhatsAppMark } from './BrandIcons';
import { QUESTION_LINK } from '../config/business';
import { setState, useApp } from '../lib/store';
import { resetSpoken } from '../character/director';
import { stopSpeech } from '../speech/engine';

export function Header() {
  const [open, setOpen] = useState(false);
  const reduce = useApp((s) => s.userReducedMotion);
  const systemReduce = useApp((s) => s.systemReducedMotion);
  const panelRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    panelRef.current?.querySelector<HTMLElement>('a,button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const replay = () => {
    setOpen(false);
    stopSpeech();
    resetSpoken();
    window.scrollTo({ top: 0, behavior: 'auto' });
    setState({ intro: 'playing', seatLine: {} });
  };

  return (
    <header className="site-header">
      <Brand />
      <nav className="nav-cluster" aria-label="التحكم">
        <VoiceToggle />
        <button
          ref={btnRef}
          type="button"
          className="chip chip--icon"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? 'اقفل القائمة' : 'افتح القائمة'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <IconClose /> : <IconMenu />}
        </button>
        <div ref={panelRef} id="site-menu" className="menu" hidden={!open}>
          <ul className="menu__links">
            <li><a href="#room" onClick={() => setOpen(false)}>جوه الغرفة</a></li>
            <li><a href="#demo" onClick={() => setOpen(false)}>شكل المتابعة</a></li>
            <li><a href="#trust" onClick={() => setOpen(false)}>قبل ما تدفع</a></li>
            <li><a href="#pricing" onClick={() => setOpen(false)}>الاشتراك</a></li>
          </ul>
          <div className="menu__controls">
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                checked={reduce || systemReduce}
                disabled={systemReduce}
                aria-checked={reduce || systemReduce}
                onChange={(e) => setState({ userReducedMotion: e.target.checked })}
              />
              <span className="switch__track" aria-hidden="true" />
              <span>تقليل الحركة{systemReduce ? ' (من إعدادات جهازك)' : ''}</span>
            </label>
            <button type="button" className="menu__action" onClick={replay}>
              إعادة المقدمة
            </button>
            <a className="menu__action" href={QUESTION_LINK} target="_blank" rel="noopener noreferrer">
              <WhatsAppMark size={18} />
              اسأل ميكافيلي على واتساب
            </a>
          </div>
        </div>
      </nav>
    </header>
  );
}
