import { setVoice } from '../speech/engine';
import { useApp } from '../lib/store';
import { IconMute, IconSpeaker } from './Icons';

/** No audio ever autoplays — the visitor opts in here. */
export function VoiceToggle({ className = '' }: { className?: string }) {
  const on = useApp((s) => s.voiceOn);
  return (
    <button
      type="button"
      className={`chip voice-toggle ${on ? 'is-on' : ''} ${className}`}
      aria-pressed={on}
      onClick={() => setVoice(!on)}
    >
      {on ? <IconSpeaker /> : <IconMute />}
      <span>{on ? 'كتم الصوت' : 'اسمع شمعة'}</span>
    </button>
  );
}
