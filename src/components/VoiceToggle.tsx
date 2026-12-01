import { setVoice, unlockVoice } from '../speech/engine';
import { useApp } from '../lib/store';
import { IconMute, IconSpeaker } from './Icons';

/** No audio ever autoplays — the visitor opts in here. */
export function VoiceToggle({ className = '' }: { className?: string }) {
  const on = useApp((s) => s.voiceOn);
  const blocked = useApp((s) => s.voiceBlocked);
  // voice is on by default; while the browser holds sound, a press starts it
  const waiting = on && blocked;
  return (
    <button
      type="button"
      className={`chip voice-toggle ${on ? 'is-on' : ''} ${waiting ? 'is-waiting' : ''} ${className}`}
      aria-pressed={on}
      onClick={() => (waiting ? unlockVoice() : setVoice(!on))}
    >
      {on ? <IconSpeaker /> : <IconMute />}
      <span>{waiting ? 'المس عشان تسمع' : on ? 'كتم الصوت' : 'اسمع شمعة'}</span>
    </button>
  );
}
