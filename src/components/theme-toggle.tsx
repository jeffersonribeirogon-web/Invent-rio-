"use client";

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/components/theme-provider';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? theme === 'dark' : false;
  const label = isDark ? 'Modo Dia' : 'Modo Noturno';
  const ariaLabel = isDark ? 'Alternar para Modo Dia' : 'Alternar para Modo Noturno';

  return (
    <Button
      type="button"
      variant="outline"
      onClick={toggleTheme}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={
        compact
          ? `h-11 w-11 rounded-full p-0 shrink-0 ${className}`
          : `h-11 rounded-2xl px-3.5 gap-2 shrink-0 whitespace-nowrap ${className}`
      }
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {!compact && <span className="hidden sm:inline text-xs font-medium">{label}</span>}
    </Button>
  );
}
