// Asks the license server whether LICENSE_KEY is still good and remembers the
// answer, so visitors do not wait for it on every request.
const LICENSE_SERVER_URL = 'https://license-server-phi-eight.vercel.app';
const LICENSE_PRODUCT = 'neo-ecommerce-lite';
const LICENSE_KEY = process.env.LICENSE_KEY?.trim();
// The license belongs to the first real domain. The server decides what counts:
// localhost, *.vercel.app and other test addresses do not.
const SITE_ADDRESS = process.env.NEXT_PUBLIC_APP_URL;

type Answer = 'yes' | 'no' | 'unreachable';

const MINUTE = 60_000;
const REMEMBER: Record<Answer, number> = { yes: 60 * MINUTE, no: MINUTE, unreachable: 5 * MINUTE };
const VISITOR_WAITS = 3_000;
const SERVER_MAY_TAKE = 15_000;

let known: { answer: Answer; until: number } | undefined;
let asking: Promise<void> | undefined;

function remember(answer: Answer) {
  // After a "no" the site stays closed until the server says "yes".
  if (answer === 'unreachable' && known?.answer === 'no') answer = 'no';
  known = { answer, until: Date.now() + REMEMBER[answer] };
}

async function askLicenseServer(): Promise<Answer> {
  try {
    const response = await fetch(`${LICENSE_SERVER_URL}/api/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: LICENSE_KEY, product: LICENSE_PRODUCT, domain: SITE_ADDRESS }),
      cache: 'no-store',
      signal: AbortSignal.timeout(SERVER_MAY_TAKE),
    });
    // Only a clear "no" closes the site. An outage must not close a paid one.
    const { valid } = await response.json();
    return valid === true ? 'yes' : valid === false && response.status < 500 ? 'no' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

// `runInBackground` keeps the question alive after the response has been sent.
export async function isLicensed(runInBackground: (work: Promise<unknown>) => void): Promise<boolean> {
  if (!LICENSE_KEY) return false;

  if (!known || known.until <= Date.now()) {
    const question = (asking ??= askLicenseServer().then(remember).finally(() => { asking = undefined; }));
    runInBackground(question);

    if (!known || known.answer === 'no') {
      // A visitor waits 3 seconds at most; a later answer still counts.
      const tooLong = new Promise<void>((done) => setTimeout(() => {
        if (asking === question) remember('unreachable');
        done();
      }, VISITOR_WAITS));
      await Promise.race([question, tooLong]);
    }
  }

  return known?.answer !== 'no';
}
