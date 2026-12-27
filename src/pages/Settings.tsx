import { Download, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ArchivePanel } from '@/components/ArchivePanel';
import { Dialog } from '@/components/Dialog';
import { AmountInput, Choice, Field, GroupField, IntegerInput, PasswordInput, Switch } from '@/components/fields';
import { ReminderPanel } from '@/components/ReminderPanel';
import { toast } from '@/components/toast';
import { Button, Dot, IconButton, PageHeader, Panel } from '@/components/ui';
import { saveSettings } from '@/data/actions';
import { downloadBackup, makeBackup, readBackup, restoreBackup, type Backup } from '@/data/backup';
import { CORE_DOMAINS } from '@/data/defaults';
import { usePendingCount, useSession, useSettings, useSignUpOpen, useStorageError } from '@/data/hooks';
import { COLORS, type Category, type ColorName, type Domain } from '@/data/schema';
import { changePassword, isConfigured, leaveLocalMode, signOut, syncNow } from '@/data/session';
import { store } from '@/data/store';
import { lang, locale, setLang, tr } from '@/lib/i18n';
import { canInstall, installApp, useInstall } from '@/lib/install';
import { count } from '@/lib/text';
import { setTheme, useTheme } from '@/lib/theme';

export function Settings() {
  return (
    <>
      <PageHeader title={tr('Réglages', 'Settings')} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <Account />
          <Preferences />
          <ReminderPanel />
          {isConfigured && <ArchivePanel />}
          <BackupPanel />
          <Install />
        </div>
        <div className="grid gap-5">
          <Domains />
          <Categories
            title={tr('Catégories de dépenses', 'Expense categories')}
            field="expense_categories"
            hint={tr(
              'Un plafond par mois est facultatif : le budget te prévient quand il est dépassé.',
              'A monthly limit is optional: the budget warns you when you go over it.',
            )}
            withLimit
          />
          <Categories title={tr('Catégories de revenus', 'Income categories')} field="income_categories" />
        </div>
      </div>
    </>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 px-4 sm:px-5 pb-4">{children}</div>;
}

/* -- account --------------------------------------------------------------- */

function Account() {
  const session = useSession();
  const pending = usePendingCount();
  const storageError = useStorageError();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'password' | 'sign-out' | null>(null);
  const isSignUpOpen = useSignUpOpen();

  return (
    <Panel title={tr('Compte et synchronisation', 'Account and sync')}>
      <Body>
        {storageError && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 text-bad">
            {tr(
              "Ce navigateur refuse d'enregistrer les données sur l'appareil (",
              'This browser refuses to save data on the device (',
            )}
            {storageError}
            {tr(
              "). Exporte une sauvegarde avant de fermer la page, puis vérifie l'espace disque ou quitte la navigation privée.",
              '). Export a backup before closing the page, then check the disk space or leave private browsing.',
            )}
          </p>
        )}
        {session.mode === 'local' ? (
          <>
            <p>
              {tr('Tes données sont enregistrées ', 'Your data is saved ')}
              <strong>{tr('uniquement dans ce navigateur', 'only in this browser')}</strong>
              {tr(
                '. Elles disparaissent si tu effaces les données du site : exporte une sauvegarde de temps en temps.',
                '. It disappears if you clear the site data: export a backup from time to time.',
              )}
            </p>
            {isConfigured ? (
              <Button look="primary" className="justify-self-start" onClick={leaveLocalMode}>
                {tr('Se connecter pour synchroniser', 'Sign in to sync')}
              </Button>
            ) : (
              <p className="text-ink-2">
                {tr(
                  'Pour les retrouver sur tous tes appareils, configure Supabase en suivant le fichier README du projet.',
                  'To find it on all your devices, set up Supabase by following the README file of the project.',
                )}
              </p>
            )}
          </>
        ) : (
          <>
            <p>
              {tr('Compte : ', 'Account: ')}
              <strong>{session.email}</strong>.{' '}
              {session.sync === 'signed-out'
                ? tr(
                    'La session a expiré : reconnecte-toi pour synchroniser.',
                    'The session has expired: sign in again to sync.',
                  )
                : session.lastSync
                  ? `${tr('Dernière synchronisation à', 'Last sync at')} ${new Date(session.lastSync).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}.`
                  : tr('Pas encore synchronisé depuis l’ouverture.', 'Not synced yet since you opened the app.')}{' '}
              {pending > 0 &&
                tr(
                  `${count(pending, 'modification attend', 'modifications attendent')} d'être envoyées.`,
                  `${count(pending, 'change')} waiting to be sent.`,
                )}
            </p>
            {isSignUpOpen && session.sync !== 'signed-out' && (
              <p className="text-sm text-ink-2">
                {tr(
                  "Les inscriptions sont ouvertes : qui connaît l'adresse du site peut créer son propre compte, sans jamais voir tes données. Pour garder le site pour toi, ferme-les dans Supabase : Authentication, Sign In / Providers, « Allow new users to sign up ».",
                  'Registrations are open: anyone who knows the address of the site can create their own account, without ever seeing your data. To keep the site for yourself, close them in Supabase: Authentication, Sign In / Providers, “Allow new users to sign up”.',
                )}
              </p>
            )}
            {session.syncError && (
              <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 wrap-anywhere text-bad">
                {tr('La synchronisation a échoué : ', 'Sync failed: ')}
                {session.syncError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {session.sync === 'signed-out' ? (
                <Button look="primary" onClick={() => void navigate('/connexion')}>
                  {tr('Se reconnecter', 'Sign in again')}
                </Button>
              ) : (
                <Button icon={RefreshCw} disabled={session.sync === 'syncing'} onClick={() => void syncNow()}>
                  {tr('Synchroniser', 'Sync now')}
                </Button>
              )}
              <Button onClick={() => setDialog('password')}>{tr('Changer le mot de passe', 'Change password')}</Button>
              <Button look="danger" onClick={() => setDialog('sign-out')}>
                {tr('Se déconnecter', 'Sign out')}
              </Button>
            </div>
          </>
        )}
      </Body>
      {dialog === 'password' && <PasswordDialog onClose={() => setDialog(null)} />}
      {dialog === 'sign-out' && (
        <Dialog
          title={tr('Se déconnecter', 'Sign out')}
          onClose={() => setDialog(null)}
          footer={
            <>
              {pending > 0 && (
                <Button icon={Download} className="me-auto" onClick={() => downloadBackup(store)}>
                  {tr("Exporter d'abord", 'Export first')}
                </Button>
              )}
              <Button look="danger" onClick={() => void signOut()}>
                {tr('Se déconnecter', 'Sign out')}
              </Button>
            </>
          }
        >
          <p>
            {tr(
              'La copie gardée sur cet appareil sera effacée. Tes données restent dans ton compte.',
              'The copy kept on this device will be erased. Your data stays in your account.',
            )}
          </p>
          {pending > 0 && (
            <p role="alert" className="mt-3 font-medium text-bad">
              {tr('Attention :', 'Careful:')}{' '}
              {count(
                pending,
                tr("modification n'est pas encore envoyée", 'change has not been sent yet'),
                tr('modifications ne sont pas encore envoyées', 'changes have not been sent yet'),
              )}
              {tr(' et sera perdue.', ' and will be lost.')}
            </p>
          )}
        </Dialog>
      )}
    </Panel>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={tr('Changer le mot de passe', 'Change password')}
      onClose={onClose}
      onSubmit={() => {
        if (password.length < 8) return setError(tr('Au moins 8 caractères.', 'At least 8 characters.'));
        setBusy(true);
        void changePassword(password).then((problem) => {
          setBusy(false);
          if (problem) return setError(problem);
          toast(tr('Mot de passe changé', 'Password changed'));
          onClose();
        });
      }}
      footer={
        <Button look="primary" type="submit" disabled={busy}>
          {tr('Enregistrer', 'Save')}
        </Button>
      }
    >
      <Field
        label={tr('Nouveau mot de passe', 'New password')}
        hint={tr('Au moins 8 caractères', 'At least 8 characters')}
        error={error}
      >
        {(control) => (
          <PasswordInput
            {...control}
            autoComplete="new-password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setError(undefined);
            }}
          />
        )}
      </Field>
    </Dialog>
  );
}

/* -- preferences ------------------------------------------------------------ */

function Preferences() {
  const settings = useSettings();
  const theme = useTheme();
  return (
    <Panel title={tr('Préférences', 'Preferences')}>
      <Body>
        <GroupField label={tr('Langue sur cet appareil', 'Language on this device')}>
          <Choice
            value={lang}
            onChange={setLang}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'en', label: 'English' },
            ]}
          />
        </GroupField>
        <GroupField label={tr('Apparence sur cet appareil', 'Appearance on this device')}>
          <Choice
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: tr('Automatique', 'Automatic') },
              { value: 'light', label: tr('Clair', 'Light') },
              { value: 'dark', label: tr('Sombre', 'Dark') },
            ]}
          />
        </GroupField>
        <div className="grid grid-cols-2 gap-3">
          <Field label={tr('Prénom', 'First name')} className="col-span-2">
            {(control) => (
              <input
                {...control}
                dir="auto"
                className="field"
                autoComplete="given-name"
                value={settings.name}
                onChange={(event) => saveSettings({ name: event.target.value })}
              />
            )}
          </Field>
          <Field label={tr('Objectif PhD (h/semaine)', 'PhD goal (h/week)')}>
            {(control) => (
              <IntegerInput
                {...control}
                value={settings.research_goal_hours || null}
                onChange={(value) => saveSettings({ research_goal_hours: Math.min(value ?? 0, 100) })}
              />
            )}
          </Field>
          <Field label={tr('Monnaie', 'Currency')}>
            {(control) => (
              <input
                {...control}
                dir="auto"
                className="field"
                maxLength={5}
                value={settings.currency}
                onChange={(event) => saveSettings({ currency: event.target.value })}
              />
            )}
          </Field>
        </div>
        <Switch
          label={tr('Jours fériés tunisiens dans le planning', 'Tunisian public holidays in the planner')}
          checked={settings.show_holidays}
          onChange={(show_holidays) => saveSettings({ show_holidays })}
        />
      </Body>
    </Panel>
  );
}

const COLOR_NAMES: Record<ColorName, string> = {
  blue: tr('Bleu', 'Blue'),
  orange: 'Orange',
  aqua: 'Jade',
  yellow: tr('Jaune', 'Yellow'),
  magenta: tr('Rose', 'Pink'),
  green: tr('Vert', 'Green'),
  violet: 'Violet',
  red: tr('Rouge', 'Red'),
};

function Domains() {
  const { domains } = useSettings();
  const change = (id: string, patch: Partial<Domain>): void =>
    saveSettings({ domains: domains.map((domain) => (domain.id === id ? { ...domain, ...patch } : domain)) });
  const free = COLORS.find((color) => !domains.some((domain) => domain.color === color)) ?? 'blue';

  return (
    <Panel title={tr('Domaines', 'Areas')}>
      <Body>
        <ul className="grid gap-2">
          {domains.map((domain) => (
            <li key={domain.id} className="-me-2 flex items-center gap-2">
              <Dot color={`var(--c-${domain.color})`} className="size-4" />
              <input
                aria-label={tr('Nom du domaine', 'Name of the area')}
                dir="auto"
                className="field min-w-0 flex-1"
                value={domain.label}
                onChange={(event) => change(domain.id, { label: event.target.value })}
              />
              <select
                aria-label={tr(`Couleur de ${domain.label}`, `Colour of ${domain.label}`)}
                className="field w-25 sm:w-30"
                value={domain.color}
                onChange={(event) => change(domain.id, { color: event.target.value as ColorName })}
              >
                {COLORS.map((color) => (
                  <option key={color} value={color}>
                    {COLOR_NAMES[color]}
                  </option>
                ))}
              </select>
              {CORE_DOMAINS.includes(domain.id) ? (
                <span className="w-10 sm:w-9" />
              ) : (
                <IconButton
                  icon={Trash2}
                  label={tr(`Supprimer ${domain.label}`, `Delete ${domain.label}`)}
                  onClick={() => {
                    saveSettings({ domains: domains.filter((other) => other.id !== domain.id) });
                    toast(tr('Domaine supprimé', 'Area deleted'), () => saveSettings({ domains }));
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        <Button
          small
          icon={Plus}
          className="justify-self-start"
          onClick={() =>
            saveSettings({
              domains: [...domains, { id: crypto.randomUUID(), label: tr('Nouveau domaine', 'New area'), color: free }],
            })
          }
        >
          {tr('Ajouter un domaine', 'Add an area')}
        </Button>
      </Body>
    </Panel>
  );
}

function Categories({
  title,
  field,
  hint,
  withLimit = false,
}: {
  title: string;
  field: 'expense_categories' | 'income_categories';
  hint?: string;
  withLimit?: boolean;
}) {
  const categories = useSettings()[field];
  const save = (next: Category[]): void => saveSettings({ [field]: next });
  const change = (id: string, patch: Partial<Category>): void =>
    save(categories.map((category) => (category.id === id ? { ...category, ...patch } : category)));

  return (
    <Panel title={title}>
      <Body>
        {hint && <p className="text-sm text-ink-2">{hint}</p>}
        <ul className="grid gap-2">
          {categories.map((category) => (
            <li key={category.id} className="-me-2 flex items-center gap-2">
              <input
                aria-label={tr('Nom de la catégorie', 'Name of the category')}
                dir="auto"
                className="field min-w-0 flex-1"
                value={category.label}
                onChange={(event) => change(category.id, { label: event.target.value })}
              />
              {withLimit && <LimitInput category={category} onSave={(limit) => change(category.id, { limit })} />}
              {category.id === 'other' ? (
                <span className="w-10 sm:w-9" />
              ) : (
                <IconButton
                  icon={Trash2}
                  label={tr(`Supprimer ${category.label}`, `Delete ${category.label}`)}
                  onClick={() => {
                    save(categories.filter((other) => other.id !== category.id));
                    toast(tr('Catégorie supprimée', 'Category deleted'), () => save(categories));
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        <Button
          small
          icon={Plus}
          className="justify-self-start"
          onClick={() =>
            save([
              ...categories,
              { id: crypto.randomUUID(), label: tr('Nouvelle catégorie', 'New category'), limit: null },
            ])
          }
        >
          {tr('Ajouter une catégorie', 'Add a category')}
        </Button>
      </Body>
    </Panel>
  );
}

/** Saved when leaving the field, so that a half-typed "12," is not refused. */
function LimitInput({ category, onSave }: { category: Category; onSave: (limit: number | null) => void }) {
  const [value, setValue] = useState(category.limit);
  useEffect(() => setValue(category.limit), [category.limit]);
  return (
    <div className="w-28 shrink-0 sm:w-32">
      <AmountInput
        aria-label={tr(`Plafond mensuel de ${category.label}`, `Monthly limit for ${category.label}`)}
        placeholder={tr('Plafond', 'Limit')}
        value={value}
        onChange={setValue}
        onBlur={() => {
          const limit = value === null || Number.isNaN(value) || value === 0 ? null : value;
          setValue(limit);
          if (limit !== category.limit) onSave(limit);
        }}
      />
    </div>
  );
}

/* -- backup ------------------------------------------------------------------ */

function BackupPanel() {
  const [file, setFile] = useState<{ backup: Backup; total: number; ignored: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const restore = (mode: 'merge' | 'replace'): void => {
    if (!file) return;
    const before = makeBackup(store);
    const changed = restoreBackup(store, file.backup, mode);
    setFile(null);
    toast(
      tr(
        `Sauvegarde importée, ${count(changed, 'élément modifié', 'éléments modifiés')}`,
        `Backup imported, ${count(changed, 'item')} changed`,
      ),
      () => restoreBackup(store, before, 'replace'),
    );
  };

  return (
    <Panel title={tr('Sauvegarde', 'Backup')}>
      <Body>
        <p className="text-ink-2">
          {tr(
            "Un fichier JSON avec toutes tes données, à garder où tu veux. Il n'est pas chiffré : ne le partage pas.",
            'A JSON file with all your data, to keep wherever you like. It is not encrypted: do not share it.',
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button icon={Download} onClick={() => downloadBackup(store)}>
            {tr('Exporter', 'Export')}
          </Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 font-semibold transition-[background-color,border-color,scale] duration-150 active:scale-[0.96] hover:border-ink-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent hover:bg-sunken sm:min-h-10">
            <Upload aria-hidden size={18} />
            {tr('Importer', 'Import')}
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                event.target.value = '';
                if (!chosen) return;
                try {
                  setFile(readBackup(await chosen.text()));
                  setError(null);
                } catch (problem) {
                  setError(problem instanceof Error ? problem.message : String(problem));
                }
              }}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-bad">
            {error}
          </p>
        )}
      </Body>
      {file && (
        <Dialog title={tr('Importer la sauvegarde', 'Import the backup')} onClose={() => setFile(null)}>
          <p className="mb-4">
            {count(file.total, tr('élément', 'item'))}
            {tr(' dans ce fichier du', ' in this file of')}{' '}
            {new Date(file.backup.exported_at).toLocaleDateString(locale, { dateStyle: 'long' })}.
            {file.ignored > 0 &&
              ` ${count(file.ignored, tr('ligne illisible ignorée', 'unreadable line ignored'), tr('lignes illisibles ignorées', 'unreadable lines ignored'))}.`}
          </p>
          <div className="grid gap-3">
            <Button look="primary" onClick={() => restore('merge')}>
              {tr('Ajouter à mes données', 'Add to my data')}
            </Button>
            <p className="-mt-1 text-sm text-ink-2">
              {tr(
                'Récupère ce qui manque et garde la version la plus récente du reste.',
                'Brings back what is missing and keeps the most recent version of the rest.',
              )}
            </p>
            <Button look="danger" onClick={() => restore('replace')}>
              {tr('Tout remplacer par ce fichier', 'Replace everything with this file')}
            </Button>
            <p className="-mt-1 text-sm text-ink-2">
              {tr(
                "Supprime ce qui n'est pas dans le fichier, sur tous tes appareils.",
                'Deletes what is not in the file, on all your devices.',
              )}
            </p>
          </div>
        </Dialog>
      )}
    </Panel>
  );
}

/* -- installation -------------------------------------------------------------- */

function Install() {
  const { prompt, isInstalled } = useInstall();
  if (isInstalled) return null;
  return (
    <Panel title={tr("Installer l'application", 'Install the app')}>
      <Body>
        {canInstall(prompt) ? (
          <Button icon={Download} className="justify-self-start" onClick={() => void installApp()}>
            {tr('Installer sur cet appareil', 'Install on this device')}
          </Button>
        ) : (
          <p className="text-ink-2">
            {tr(
              "Sur iPhone ou iPad, ouvre le site dans Safari, puis Partager et « Sur l'écran d'accueil ». Sur Android et sur PC, choisis « Installer » dans le menu de Chrome ou Edge.",
              'On iPhone or iPad, open the site in Safari, then Share and “Add to Home Screen”. On Android and on a computer, choose “Install” in the menu of Chrome or Edge.',
            )}
          </p>
        )}
      </Body>
    </Panel>
  );
}
