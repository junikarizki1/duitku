'use client';

import { LogOut } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useAppContext } from '@/components/AppContext';
import { Button } from '@/components/ui/button';

export function SignOutButton() {
  const { clearBrowserCachesForSignOut } = useAppContext();

  const handleSignOut = async () => {
    await clearBrowserCachesForSignOut();
    await signOut({ callbackUrl: '/masuk' });
  };

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full h-11 rounded-xl gap-2 text-destructive hover:text-destructive"
      onClick={() => void handleSignOut()}
    >
      <LogOut className="h-4 w-4" />
      <span>Keluar dari Akun</span>
    </Button>
  );
}
