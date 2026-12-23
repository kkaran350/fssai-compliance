import React, { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { GLOSSARY, type GlossaryKey } from '../data/glossary';

/**
 * A regulatory word with a small "i" next to it that explains it in plain language.
 * Opens on hover (mouse) or tap (touch, keyboard); closes on leaving, tapping elsewhere or Escape.
 */
export const Term: React.FC<{ k: GlossaryKey; children?: React.ReactNode; className?: string }> = ({ k, children, className }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const hovered = useRef(false);
  const entry = GLOSSARY[k];

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('touchstart', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <span ref={box} className={`relative inline-flex items-center gap-1 ${className ?? ''}`} onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        hovered.current = false;
        setOpen(false);
      }}>
      {children ?? entry.term}
      <button
        type="button"
        aria-label={`What is "${entry.term}"?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        // Mouse: open on hover. Touch: a tap also fires hover events, so only the click below toggles it.
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return;
          hovered.current = true;
          setOpen(true);
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          // A click after hovering keeps it open; otherwise (tap, keyboard) it toggles.
          if (hovered.current) {
            hovered.current = false;
            setOpen(true);
          } else setOpen((o) => !o);
        }}
        className="text-slate-400 hover:text-brand-600 focus:text-brand-600 focus:outline-none rounded-full"
        data-testid={`term-${k}`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute left-0 top-full mt-1.5 z-40 w-72 max-w-[80vw] rounded-lg bg-slate-900 text-white text-xs font-normal leading-relaxed normal-case tracking-normal text-left px-3 py-2.5 shadow-lg"
        >
          <span className="block font-semibold mb-0.5">{entry.term}</span>
          {entry.text}
        </span>
      )}
    </span>
  );
};
