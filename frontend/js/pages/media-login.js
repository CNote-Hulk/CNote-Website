/**
 * "Continue with CNote" for CNote Media: shows who is signed in and, on Continue, sends a
 * one-time code back to the app or site that asked. See backend/routes/media-login.js.
 */
import { AuthModule } from '../modules/auth.js?v=20261005';
import { pendingMedia, rememberMedia, forgetMedia } from '../modules/media-return.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
if (params.get('challenge')) rememberMedia(params.get('challenge'), params.get('to') || '');
const request = pendingMedia();
history.replaceState(null, '', location.pathname);

function fail(text) {
    $('ml-error').textContent = text;
    $('ml-error').classList.add('visible');
}
function show(id) { for (const s of ['ml-guest', 'ml-user']) $(s).hidden = s !== id; }

$('ml-continue').addEventListener('click', async () => {
    const button = $('ml-continue');
    button.disabled = true;
    $('ml-error').classList.remove('visible');
    try {
        const r = await AuthModule._api('POST', '/media/authorize', { challenge: request.challenge, to: request.to });
        if (r.success) {
            forgetMedia();
            // The link stays for browsers that open apps only from a direct tap.
            $('ml-text').textContent = 'Done. If CNote Media does not open by itself, press the button.';
            $('ml-open').href = r.redirect;
            $('ml-open').hidden = false;
            button.hidden = true;
            $('ml-switch').hidden = true;
            location.href = r.redirect;
            return;
        }
        if (r.error === 'username_not_chosen') { location.href = 'setup-username.html'; return; }
        if (!AuthModule.getCurrentUser()) { location.href = 'login.html'; return; }
        fail(r.error === 'email_not_verified' ? 'Confirm your email first, then press Continue again.' : r.error || 'Something went wrong. Try again.');
    } catch {
        fail('Could not reach the server.');
    }
    button.disabled = false;
});
// login.html would sign the visitor straight back in, so end the session first.
$('ml-switch').addEventListener('click', async () => { await AuthModule.logout(); location.href = 'login.html'; });

(async () => {
    if (!request) { fail('This sign-in link has expired. Start again from CNote Media.'); return; }
    const user = await AuthModule.refreshSession();
    if (!user) { show('ml-guest'); return; }
    if (!user.username_chosen) { location.replace('setup-username.html'); return; }
    $('ml-name').textContent = user.username;
    show('ml-user');
})();
