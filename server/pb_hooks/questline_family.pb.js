/// <reference path="../pb_data/types.d.ts" />

// Sharing a list with family: the app sends { list_id, viewer_email }; this fills in
// the rest. Only your own lists, only to an existing account on this server.

onRecordCreateRequest((e) => {
  const auth = e.auth;
  if (!auth || auth.collection().name !== 'users') throw new UnauthorizedError('Sign in first.');

  const listId = String(e.record.get('list_id') || '');
  let list = null;
  try {
    list = $app.findFirstRecordByFilter('lists', 'id = {:id} && owner = {:owner}', { id: listId, owner: auth.id });
  } catch (_) {}
  if (!list) throw new BadRequestError('You can only share your own lists. Sync first if you just made it.');

  const email = String(e.record.get('viewer_email') || '')
    .trim()
    .toLowerCase();
  if (!email) throw new BadRequestError('Enter their email.');
  const viewer = $app.findRecordsByFilter('users', 'email ~ {:email}', '', 20, 0, { email: email }).find((u) => String(u.email()).toLowerCase() === email);
  if (!viewer) throw new BadRequestError('No account with that email on this server. They need to create one first.');
  if (viewer.id === auth.id) throw new BadRequestError('That’s your own account.');

  let exists = false;
  try {
    $app.findFirstRecordByFilter('shares', 'owner = {:o} && list_id = {:l} && viewer = {:v}', { o: auth.id, l: listId, v: viewer.id });
    exists = true;
  } catch (_) {}
  if (exists) throw new BadRequestError('Already shared with them.');

  e.record.set('owner', auth.id);
  e.record.set('viewer', viewer.id);
  e.record.set('viewer_email', email);
  e.record.set('owner_email', String(auth.email()).toLowerCase());
  e.record.set('list_name', String(list.get('name') || ''));
  e.next();
}, 'shares');
