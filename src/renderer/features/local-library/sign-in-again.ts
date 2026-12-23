/**
 * The library can refuse the app's sign-in while mubox is open. The app then signs in again by itself,
 * a few times in case the library is only busy, but not over and over: when that fails, or it is
 * refused again this soon, mubox shows the problem with Try again.
 * No imports on purpose: it is unit tested with Node's built-in runner.
 */
export const SIGN_IN_AGAIN_MS = 30000;

const WAITS_MS = [0, 2000, 5000];

export const canSignInAgain = (last: null | number, now: number) =>
    last === null || now - last >= SIGN_IN_AGAIN_MS;

/** Throws the last error when no try worked. */
export const signInAgain = async (
    signIn: () => Promise<boolean>,
    sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
) => {
    let error: unknown;
    for (const wait of WAITS_MS) {
        await sleep(wait);
        try {
            if (await signIn()) return;
            error = new Error('There is no local account to sign in with');
        } catch (err) {
            error = err;
        }
    }
    throw error;
};
