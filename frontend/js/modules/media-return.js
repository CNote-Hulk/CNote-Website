/**
 * Remembers a "Continue with CNote" request from CNote Media while the visitor signs in, creates an
 * account or confirms an email (which may happen in another tab), so they can finish it afterwards.
 */
const KEY = 'cnote_media_signin';
const TTL = 60 * 60 * 1000;

function read() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY));
        return v && v.expires > Date.now() ? v : null;
    } catch { return null; }
}

export const mediaPending = () => !!read();
export const pendingMedia = read;
export const rememberMedia = (challenge, to) =>
    localStorage.setItem(KEY, JSON.stringify({ challenge, to, expires: Date.now() + TTL }));
export const forgetMedia = () => localStorage.removeItem(KEY);

/** Where to go after signing in: back to the media request if there is one. */
export const afterLogin = () => (read() ? 'media-login.html' : 'index.html');
