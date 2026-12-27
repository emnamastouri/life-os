import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Field, PasswordInput } from '@/components/fields';
import { Sky } from '@/components/Sky';
import { Button, Tabs } from '@/components/ui';
import { useNow, useSession, useSignUpOpen } from '@/data/hooks';
import { askNewPassword, changePassword, chooseLocalMode, signIn, signUp } from '@/data/session';
import { lang, setLang, tr } from '@/lib/i18n';

type View = 'sign-in' | 'sign-up' | 'forgotten' | 'mailbox';

/** A link from an e-mail that no longer works comes back with "?error_code=…". */
function takeLinkError(): string | null {
  if (!new URLSearchParams(location.search).has('error_code')) return null;
  history.replaceState(null, '', location.pathname);
  return tr(
    'Ce lien a expiré ou a déjà servi. Connecte-toi, ou demande un nouveau lien.',
    'This link has expired or was already used. Sign in, or ask for a new link.',
  );
}

const INTRO: Record<View, string> = {
  'sign-in': tr(
    'Connecte-toi pour retrouver tes données sur cet appareil.',
    'Sign in to find your data on this device.',
  ),
  'sign-up': tr(
    'Un compte garde tes données en ligne et les partage entre tes appareils.',
    'An account keeps your data online and shares it between your devices.',
  ),
  forgotten: tr(
    'Tu recevras un lien pour choisir un nouveau mot de passe.',
    'You will receive a link to choose a new password.',
  ),
  mailbox: '',
};

/** First screen when Supabase is configured. */
export function Login() {
  const session = useSession();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(session.email ?? '');
  const [password, setPassword] = useState('');
  const [view, setView] = useState<View>('sign-in');
  const [error, setError] = useState<string | null>(takeLinkError);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  // On a device that already belongs to an account, only that account can come back.
  const canSignUp = useSignUpOpen() && session.mode === 'none';

  const show = (next: View): void => {
    setView(next);
    setError(null);
    setSent(false);
  };

  const submit = async (): Promise<void> => {
    const address = email.trim();
    if (!address || (view !== 'forgotten' && !password)) {
      setError(
        view === 'forgotten'
          ? tr('Écris ton e-mail.', 'Enter your email.')
          : tr('Écris ton e-mail et ton mot de passe.', 'Enter your email and password.'),
      );
      return;
    }
    if (view === 'sign-up' && password.length < 8) {
      setError(tr('Choisis un mot de passe de 8 caractères au moins.', 'Choose a password of at least 8 characters.'));
      return;
    }
    setBusy(true);
    setError(null);
    if (view === 'sign-up') {
      const { problem, isWaiting } = await signUp(address, password, name.trim());
      setBusy(false);
      if (problem) setError(problem);
      else if (isWaiting) show('mailbox');
      else void navigate('/', { replace: true });
      return;
    }
    const problem = view === 'forgotten' ? await askNewPassword(address) : await signIn(address, password);
    setBusy(false);
    if (problem) setError(problem);
    else if (view === 'forgotten') setSent(true);
    else void navigate('/', { replace: true });
  };

  if (view === 'mailbox') {
    return (
      <Entrance>
        <h1 className="wide text-3xl font-bold">{tr('Regarde ta boîte mail', 'Check your mailbox')}</h1>
        <p className="mt-3">
          {tr('Un lien de confirmation est parti à ', 'A confirmation link is on its way to ')}
          <strong className="font-semibold wrap-anywhere">{email.trim()}</strong>.{' '}
          {tr(
            "Ouvre-le pour activer ton compte, puis connecte-toi ici. S'il n'arrive pas, regarde dans les indésirables.",
            'Open it to activate your account, then sign in here. If it does not arrive, look in your spam folder.',
          )}
        </p>
        {error && (
          <p role="alert" className="mt-4 text-bad">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button
            look="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void signIn(email.trim(), password).then((problem) => {
                setBusy(false);
                setError(problem);
                if (!problem) void navigate('/', { replace: true });
              });
            }}
          >
            {tr("C'est fait, me connecter", 'Done, sign me in')}
          </Button>
          <Button look="quiet" onClick={() => show('sign-up')}>
            {tr("Corriger l'adresse", 'Correct the address')}
          </Button>
        </div>
      </Entrance>
    );
  }

  return (
    <Entrance>
      <h1 className="wide text-4xl font-bold">Life OS</h1>
      <p className="mt-1.5 mb-6 text-ink-2">{INTRO[view]}</p>
      {canSignUp && view !== 'forgotten' && (
        <div className="mb-6">
          <Tabs
            label={tr('Compte', 'Account')}
            value={view}
            onChange={show}
            options={[
              { value: 'sign-in', label: tr('Se connecter', 'Sign in') },
              { value: 'sign-up', label: tr('Créer un compte', 'Create an account') },
            ]}
          />
        </div>
      )}
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {view === 'sign-up' && (
          <Field label={tr('Prénom (facultatif)', 'First name (optional)')}>
            {(control) => (
              <input
                {...control}
                autoComplete="given-name"
                dir="auto"
                className="field"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
        )}
        <Field label={tr('E-mail', 'Email')}>
          {(control) => (
            <input
              {...control}
              type="email"
              autoComplete="username"
              className="field"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </Field>
        {view !== 'forgotten' && (
          <Field
            label={tr('Mot de passe', 'Password')}
            hint={view === 'sign-up' ? tr('Au moins 8 caractères', 'At least 8 characters') : undefined}
          >
            {(control) => (
              <PasswordInput
                {...control}
                // A new key: password managers offer to create a password, not to fill the old one.
                key={view}
                autoComplete={view === 'sign-up' ? 'new-password' : 'current-password'}
                value={password}
                onChange={setPassword}
              />
            )}
          </Field>
        )}
        {error && (
          <p role="alert" className="text-bad">
            {error}
          </p>
        )}
        {sent && (
          <p role="status">
            {tr(
              'Si cette adresse existe, le lien est parti. Ouvre-le dans ce même navigateur.',
              'If this address exists, the link is on its way. Open it in this same browser.',
            )}
          </p>
        )}
        <Button look="primary" type="submit" disabled={busy}>
          {busy
            ? tr('Un instant…', 'One moment…')
            : view === 'sign-in'
              ? tr('Se connecter', 'Sign in')
              : view === 'sign-up'
                ? tr('Créer mon compte', 'Create my account')
                : tr('Recevoir le lien', 'Send me the link')}
        </Button>
      </form>
      <div className="mt-5 flex flex-col items-start">
        {view !== 'sign-up' && (
          <Button look="quiet" className="-ms-4" onClick={() => show(view === 'sign-in' ? 'forgotten' : 'sign-in')}>
            {view === 'sign-in'
              ? tr('Mot de passe oublié', 'Forgotten password')
              : tr('Retour à la connexion', 'Back to sign in')}
          </Button>
        )}
        {session.mode === 'none' ? (
          <Button look="quiet" className="-ms-4" onClick={() => void chooseLocalMode().then(() => navigate('/'))}>
            {tr('Utiliser sans compte, sur cet appareil', 'Use without an account, on this device')}
          </Button>
        ) : (
          <Button look="quiet" className="-ms-4" onClick={() => void navigate('/')}>
            {tr('Continuer hors ligne', 'Continue offline')}
          </Button>
        )}
      </div>
    </Entrance>
  );
}

/** The gulf in the light of the hour, and a small form beside it. */
function Entrance({ children }: { children: ReactNode }) {
  const { today, minutes } = useNow();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <Sky
        day={today}
        minutes={minutes}
        // Always beside the village.
        at={(time) => 0.08 + (0.3 * (time - 5 * 60)) / (16 * 60)}
        tall
        className="min-h-60 max-lg:rounded-b-[32px] lg:m-3 lg:me-0 lg:rounded-[28px]"
      />
      <div className="mx-auto flex w-full max-w-md flex-col px-6 pt-5 pb-10">
        <div className="self-end">
          <Tabs
            label="Langue, language"
            value={lang}
            onChange={setLang}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>
        <main className="enter my-auto pt-6">{children}</main>
      </div>
    </div>
  );
}

/** Shown after a "forgotten password" link. */
export function NewPassword() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Entrance>
      <h1 className="wide mb-6 text-3xl font-bold">{tr('Nouveau mot de passe', 'New password')}</h1>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          void changePassword(password).then((problem) => {
            setBusy(false);
            setError(problem);
          });
        }}
      >
        <Field
          label={tr('Mot de passe', 'Password')}
          hint={tr('Au moins 8 caractères', 'At least 8 characters')}
          error={error ?? undefined}
        >
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={setPassword}
            />
          )}
        </Field>
        <Button look="primary" type="submit" disabled={busy}>
          {tr('Enregistrer', 'Save')}
        </Button>
      </form>
    </Entrance>
  );
}
