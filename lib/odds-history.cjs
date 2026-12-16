// Store only the scheduled check summary in the existing private archive.
module.exports = async function saveOddsCheck(result) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const email = process.env.SOL_ARCHIVE_EMAIL;
  const password = process.env.SOL_ARCHIVE_PASSWORD;
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || !email || !password) return false;

  const checkedAt = new Date().toISOString();
  const {venue,race,httpStatus,available,oddsCells,reason} = result;
  const summary = {checkedAt, venue, race, httpStatus, available, oddsCells, reason};
  const name = 'odds-check-v1-' + checkedAt.replace(/[:.]/g,'-') + '.json';
  const post = (path, body, headers={}) => fetch(url+path, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(5000),
    headers:{apikey:key,'Content-Type':'application/json', ...headers},
    body:JSON.stringify(body)
  });
  try {
    const login = await post('/auth/v1/token?grant_type=password', {email,password});
    if (!login.ok) return false;
    const {access_token} = await login.json();
    if (!access_token) return false;
    const upload = await post('/storage/v1/object/sol-boat-backup/'+name, summary, {
      Authorization:'Bearer '+access_token, 'x-upsert':'false'
    });
    return upload.ok;
  } catch {
    return false;
  }
};
