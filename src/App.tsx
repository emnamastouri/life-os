import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DialogHost } from '@/components/DialogHost';
import { isDialogOpen, openDialog } from '@/components/dialogs';
import { Layout } from '@/components/Layout';
import { Screensaver } from '@/components/Screensaver';
import { toast, Toaster } from '@/components/toast';
import { Button } from '@/components/ui';
import { useSession } from '@/data/hooks';
import { tr } from '@/lib/i18n';
import { PASTE_WARNING } from '@/lib/labels';
import { watchPaste } from '@/lib/paste';
import { takeSharedText } from '@/lib/shared';
import { Budget } from '@/pages/Budget';
import { Health } from '@/pages/Health';
import { Login, NewPassword } from '@/pages/Login';
import { Media } from '@/pages/Media';
import { Planning } from '@/pages/Planning';
import { Research } from '@/pages/Research';
import { Review } from '@/pages/Review';
import { Settings } from '@/pages/Settings';
import { Tasks } from '@/pages/Tasks';
import { Teaching } from '@/pages/Teaching';
import { Today } from '@/pages/Today';
import { Vision } from '@/pages/Vision';
import { Wishes } from '@/pages/Wishes';

export function App() {
  const { ready, mode, recovering } = useSession();
  const isOpen = ready && mode !== 'none' && !recovering;

  useEffect(() => {
    if (!isOpen) return;
    const text = takeSharedText();
    if (text !== null) openDialog({ kind: 'capture', text });

    const onKey = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!isDialogOpen()) openDialog({ kind: 'capture' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  useEffect(() => watchPaste(() => toast(PASTE_WARNING)), []);

  if (!ready) return null;

  return (
    <HashRouter>
      {recovering ? (
        <NewPassword />
      ) : mode === 'none' ? (
        <Login />
      ) : (
        <Routes>
          <Route path="connexion" element={<Login />} />
          <Route element={<Layout />}>
            <Route index element={<Today />} />
            <Route path="planning" element={<Planning />} />
            <Route path="taches" element={<Tasks />} />
            <Route path="recherche" element={<Research />} />
            <Route path="enseignement" element={<Teaching />} />
            <Route path="budget" element={<Budget />} />
            <Route path="sante" element={<Health />} />
            <Route path="vision" element={<Vision />} />
            <Route path="envies" element={<Wishes />} />
            <Route path="films" element={<Media />} />
            <Route path="revue" element={<Review />} />
            <Route path="reglages" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
      {isOpen && <DialogHost />}
      {isOpen && <Screensaver />}
      <Toaster />
      <UpdateNotice />
    </HashRouter>
  );
}

const HOUR = 3_600_000;

/** A new version is downloaded in the background, and installed only when the person says so. */
function UpdateNotice() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_, registration) {
      // An installed app may stay open for days: look for a new version from time to time.
      if (registration) setInterval(() => navigator.onLine && void registration.update().catch(() => undefined), HOUR);
    },
  });
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="enter fixed inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-md flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-surface p-2 ps-4 shadow-pop"
    >
      <p className="me-auto py-1 font-medium">{tr('Une nouvelle version est prête.', 'A new version is ready.')}</p>
      <Button look="quiet" small onClick={() => setNeedRefresh(false)}>
        {tr('Plus tard', 'Later')}
      </Button>
      <Button look="primary" small onClick={() => void updateServiceWorker(true)}>
        {tr('Mettre à jour', 'Update')}
      </Button>
    </div>
  );
}
