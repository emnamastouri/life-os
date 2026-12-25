// Copies everything from Life OS into this repository.
//   latest.json            the data as it is now
//   months/2026-12.json    the last copy of each month
// The history of the repository keeps every version in between. All these files can be imported in the app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const LATEST = 'latest.json';

function stop(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

function readSecret() {
  const secret = process.env.ARCHIVE_CODE?.trim();
  // Before the archive is set up, a planned run has nothing to do. Later, a missing code is a real problem.
  if (!secret && !existsSync(LATEST) && process.env.GITHUB_EVENT_NAME === 'schedule') {
    console.log('::notice::Not set up yet: add the secret ARCHIVE_CODE to start the copies.');
    process.exit(0);
  }
  if (!secret) stop('The secret ARCHIVE_CODE is missing: Settings > Secrets and variables > Actions.');
  try {
    const { url, key, code } = JSON.parse(Buffer.from(secret, 'base64url').toString('utf8'));
    if (url && key && code) return { url, key, code };
  } catch {
    // Same message below.
  }
  return stop('ARCHIVE_CODE is not a code from Life OS: create a new one in Settings > Automatic archive.');
}

const { url, key, code } = readSecret();
const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Call a function of the database. A short network problem is not worth an e-mail: try again a few times. */
async function call(name) {
  let problem = '';
  for (const wait of [0, 10, 30, 60]) {
    await pause(wait * Number(process.env.WAIT ?? 1));
    try {
      const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: key, 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(60_000),
      });
      const text = await response.text();
      if (response.ok) return text ? JSON.parse(text) : null;
      problem = `${response.status} ${text.slice(0, 300)}`;
      if (response.status === 401 || response.status === 403)
        stop('Life OS refused the code: create a new one in Settings > Automatic archive, and replace ARCHIVE_CODE.');
      if (response.status === 404)
        stop('The database does not know the archive: run supabase/schema.sql again in Supabase.');
    } catch (error) {
      problem = String(error?.cause?.message ?? error);
    }
  }
  return stop(`Supabase does not answer (${problem}). If the project is paused, open supabase.com and restore it.`);
}

const countRows = (tables) => Object.values(tables).reduce((sum, rows) => sum + rows.length, 0);

/** One row per line: the history then shows exactly what changed from one copy to the next. */
function write(path, { tables, ...file }) {
  const parts = Object.entries(tables).map(
    ([name, rows]) => `${JSON.stringify(name)}: [${rows.map((row) => `\n${JSON.stringify(row)}`).join(',')}\n]`,
  );
  const head = Object.entries(file).map(([name, value]) => `${JSON.stringify(name)}: ${JSON.stringify(value)}`);
  writeFileSync(path, `{\n${head.join(',\n')},\n"tables": {\n${parts.join(',\n')}\n}\n}\n`);
}

if (process.argv[2] === 'saved') {
  await call('life_os_archive_saved');
  console.log('Life OS knows that this copy is safe.');
} else {
  const copy = await call('life_os_archive');
  if (copy?.format !== 'life-os-backup' || typeof copy.tables !== 'object') stop('Unexpected answer from Supabase.');
  const total = countRows(copy.tables);
  const previous = existsSync(LATEST) ? JSON.parse(readFileSync(LATEST, 'utf8')) : null;

  // The app never removes a row, it marks it as deleted: fewer rows means that something went wrong.
  if (previous && total < countRows(previous.tables) && process.env.ACCEPT_LESS !== 'true') {
    stop(
      `Only ${total} rows instead of ${countRows(previous.tables)}: nothing was changed here. ` +
        'If this is expected, run the workflow by hand and tick "accept fewer rows".',
    );
  }
  const month = `months/${copy.exported_at.slice(0, 7)}.json`;
  const isSame = previous && JSON.stringify(previous.tables) === JSON.stringify(copy.tables);
  mkdirSync('months', { recursive: true });
  if (!isSame) write(LATEST, copy);
  if (!isSame || !existsSync(month)) write(month, isSame ? previous : copy);
  console.log(`${total} rows, ${isSame ? 'nothing new since the last copy' : 'copy written'}.`);
}
