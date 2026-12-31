/** After this many checks in a row without an answer (5 minutes), quitting stops waiting. */
export const MAX_UNANSWERED = 60;

/**
 * Asks the backend whether downloads are waiting or running, keeping one session: a sign-in for
 * every check would use up Navidrome's login limit. `run` answers null when it could not ask.
 */
export const createDownloadCheck = <Session>(
    jobs: (session: Session) => Promise<{ state: string }[]>,
) => {
    let session: null | Session = null;
    const active = async (current: Session) =>
        (await jobs(current)).some((job) => job.state === 'queued' || job.state === 'running');

    return {
        forget: () => {
            session = null;
        },
        run: async (signIn: () => Promise<Session>): Promise<boolean | null> => {
            try {
                if (session) {
                    try {
                        return await active(session);
                    } catch (err) {
                        if ((err as { status?: number }).status !== 401) throw err;
                    }
                }
                session = await signIn();
                return await active(session);
            } catch {
                return null;
            }
        },
    };
};

/** While quitting waits for downloads: true to go on waiting. A failed check does not end it. */
export const keepWaiting = (check: () => Promise<boolean | null>) => {
    let unanswered = 0;
    return async () => {
        const active = await check();
        unanswered = active === null ? unanswered + 1 : 0;
        return active ?? unanswered < MAX_UNANSWERED;
    };
};
