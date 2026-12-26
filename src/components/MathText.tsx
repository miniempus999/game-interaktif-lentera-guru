import React from 'react';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Cleanly formats inline LaTeX-like expressions ($3, 6, 12, \dots$) without unsafe HTML injection.
 */
export function MathText({ text, className = '' }: MathTextProps) {
  if (!text) return null;
  const parts = String(text).split(/(\$[^$]+\$)/g);
  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const inner = part
            .slice(1, -1)
            .replace(/\\dots/g, '…')
            .replace(/\\times/g, '×')
            .replace(/\\div/g, '÷')
            .replace(/\\leq?/g, '≤')
            .replace(/\\geq?/g, '≥')
            .replace(/\\neq/g, '≠')
            .replace(/\\pi/g, 'π')
            .replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
          return (
            <span key={idx} className="aes-math font-semibold text-sky-200 px-0.5">
              {inner}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}
