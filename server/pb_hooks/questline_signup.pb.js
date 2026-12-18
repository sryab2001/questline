/// <reference path="../pb_data/types.d.ts" />

// Sign-up with an invite code. Public sign-up stays off (users.createRule = null); this
// route creates the account only when the code matches one in QUESTLINE_INVITE_CODES
// (comma-separated, each at least 6 characters, set in /opt/questline/questline.env).
// Rate-limited by migration 1762000000_signup_rate_limit.js.

routerAdd('POST', '/api/questline/signup', (e) => {
  const body = e.requestInfo().body || {};
  const codes = String($os.getenv('QUESTLINE_INVITE_CODES') || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  if (!codes.length) throw new BadRequestError('Sign-up is turned off on this server. Ask its owner for an account.');

  const code = String(body.code || '').trim();
  if (!codes.includes(code)) throw new BadRequestError('That invite code is not valid.', { code: { code: 'invalid', message: 'Invalid invite code.' } });

  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    throw new BadRequestError('Enter a valid email address.', { email: { code: 'invalid', message: 'Invalid email.' } });
  }
  if (password.length < 8 || password.length > 72) {
    throw new BadRequestError('Use a password of 8 to 72 characters.', { password: { code: 'invalid', message: 'Invalid password.' } });
  }

  let exists = false;
  try {
    $app.findAuthRecordByEmail('users', email);
    exists = true;
  } catch (_) {}
  if (exists) throw new BadRequestError('An account with this email already exists. Sign in instead.', { email: { code: 'exists', message: 'Email taken.' } });

  const record = new Record($app.findCollectionByNameOrId('users'));
  record.setEmail(email);
  record.setPassword(password);
  record.set('emailVisibility', false);
  $app.save(record);
  return e.json(200, { ok: true });
});
