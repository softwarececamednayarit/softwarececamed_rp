const jwt = require('jsonwebtoken');

const production = process.env.NODE_ENV === 'production';
const secret = process.env.JWT_SECRET || (production ? null : 'secreto_super_seguro_dev');
if (!secret) throw new Error('JWT_SECRET es obligatorio en producción.');

const cookieName = 'cecamed_session';
const duration = 12 * 60 * 60;
const sameSite = process.env.SESSION_COOKIE_SAME_SITE === 'none' ? 'none' : 'lax';
const cookieOptions = {
  httpOnly: true,
  secure: production || sameSite === 'none',
  sameSite,
  path: '/api',
};

function setSession(res, user) {
  const token = jwt.sign(
    { id: user.id, sessionVersion: user.sessionVersion },
    secret,
    { algorithm: 'HS256', expiresIn: duration }
  );
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: duration * 1000 });
}

function clearSession(res) {
  res.clearCookie(cookieName, cookieOptions);
}

function readSession(req) {
  const cookies = (req.get('Cookie') || '').split(';').map(cookie => cookie.trim());
  const prefix = cookieName + '=';
  const token = cookies.find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
  return token ? jwt.verify(token, secret, { algorithms: ['HS256'] }) : null;
}

module.exports = { setSession, clearSession, readSession };
