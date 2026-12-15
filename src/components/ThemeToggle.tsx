'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 rounded-xl"
          aria-label="Ubah tema tampilan"
          title="Ubah tema tampilan"
        >
          {!mounted ? (
            <Sun className="h-5 w-5" />
          ) : resolvedTheme === 'dark' ? (
            <Moon className="h-5 w-5" />
          ) : (
            <Sun className="h-5 w-5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem
          onClick={() => setTheme('light')}
          className="min-h-10 gap-2"
        >
          <Sun className="h-4 w-4" />
          <span>Terang</span>
          {mounted && theme === 'light' && (
            <span className="ml-auto text-xs text-primary">Aktif</span>
          )}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => setTheme('dark')}
          className="min-h-10 gap-2"
        >
          <Moon className="h-4 w-4" />
          <span>Gelap</span>
          {mounted && theme === 'dark' && (
            <span className="ml-auto text-xs text-primary">Aktif</span>
          )}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => setTheme('system')}
          className="min-h-10 gap-2"
        >
          <Monitor className="h-4 w-4" />
          <span>Ikut Sistem</span>
          {mounted && theme === 'system' && (
            <span className="ml-auto text-xs text-primary">Aktif</span>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
