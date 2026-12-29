const { randomBytes, timingSafeEqual } = require('node:crypto');
const express = require('express');

function createAuth() {
  const sessions = new Map();
  const attempts = new Map();
  const accounts = {
    qa: { name: 'QA Tester', password: process.env.QA_PASSWORD || 'QaDemo123!' },
    lead: { name: 'Team Lead', password: process.env.LEAD_PASSWORD || 'LeadDemo123!' },
    developer: { name: 'Alex Kim', password: process.env.DEVELOPER_PASSWORD || 'DevDemo123!' },
  };

  console.log('accounts', accounts);

  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };

  const token = (req) =>
    (req.headers.cookie || '')
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('triage_session='))
      ?.slice(15);

  function session(req) {
    const key = token(req),
      value = sessions.get(key);
    if (!value || value.expires <= Date.now()) {
      sessions.delete(key);
      return null;
    }
    return value.user;
  }

  const router = express.Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/login', (req, res) => {
    const now = Date.now();
    for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key);
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    const attempt = attempts.get(req.ip) || { count: 0, until: now + 60000 };
    if (attempt.count >= 10)
      return res.status(429).json({ error: 'Too many attempts. Try again in one minute.' });
    const { role, password } = req.body || {};
    const account = Object.hasOwn(accounts, role || '') ? accounts[role] : null;
    const supplied = Buffer.from(typeof password === 'string' ? password : '');
    const expected = Buffer.from(account?.password || 'invalid');
    if (!account || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      attempt.count++;
      attempts.set(req.ip, attempt);
      if (process.env.NODE_ENV !== 'production')
        console.warn(
          `[auth] login failed: role=${JSON.stringify(role ?? null)}, ` +
            `received=${supplied.length} chars, expected=${expected.length} chars, ` +
            `body=${req.body === undefined ? 'not parsed' : 'parsed'}` +
            (supplied.length !== expected.length ? ' (length mismatch)' : ' (value mismatch)'),
        );
      return res.status(401).json({ error: 'Incorrect role or password.' });
    }
    attempts.delete(req.ip);
    sessions.delete(token(req));
    const key = randomBytes(32).toString('hex');
    const user = { role, name: account.name, developer_id: role === 'developer' ? 1 : null };
    sessions.set(key, { user, expires: now + cookieOptions.maxAge });
    res.cookie('triage_session', key, cookieOptions).json({ user });
  });

  router.get('/me', (req, res) => {
    const user = session(req);
    if (!user) return res.status(401).json({ error: 'Please sign in.' });
    res.json({ user });
  });

  router.post('/logout', (req, res) => {
    sessions.delete(token(req));
    res.clearCookie('triage_session', cookieOptions).json({ ok: true });
  });

  const requireUser = (req, res, next) => {
    req.user = session(req);
    if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
    next();
  };

  const allow =
    (...roles) =>
    (req, res, next) =>
      roles.includes(req.user.role)
        ? next()
        : res.status(403).json({ error: 'Your role does not have permission for this action.' });
  return { router, requireUser, allow };
}
module.exports = { createAuth };
