
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse
} from '@simplewebauthn/server';

import {
  SignJWT,
  importPKCS8,
  jwtVerify,
  createRemoteJWKSet
} from 'jose';

const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const enc = b => btoa(String.fromCharCode(...b));
const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const fail = () => {
  throw new Error('Invalid request');
};

// Firebase Authentication
async function identity(req, e) {
  const token = req.headers.get('Authorization')
    ?.match(/^Bearer (.+)$/)?.[1];

  if (!token) {
    console.error('AUTH: Missing Firebase ID token');
    fail();
  }

  let p;

  try {
    const result = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${e.PROJECT_ID}`,
      audience: e.PROJECT_ID,
      algorithms: ['RS256']
    });

    p = result.payload;

  } catch (err) {
    console.error(
      'AUTH: JWT verification failed',
      err.code || err.name
    );
    fail();
  }

  if (!p.sub || !p.auth_time) {
    console.error('AUTH: Missing required claims');
    fail();
  }

  const age = Math.floor(Date.now() / 1000) - p.auth_time;

  if (age > 300 || age < 0) {
    console.error('AUTH: Recent login required');
    fail();
  }

  if (p.firebase?.sign_in_provider === 'custom') {
    console.error('AUTH: Original login required');
    fail();
  }

  console.log(
    'AUTH: Provider',
    p.firebase?.sign_in_provider
  );

  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${e.FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        idToken: token
      })
    }
  );

  const data = await r.json();

  if (!r.ok) {
    console.error(
      'AUTH: Firebase lookup failed',
      r.status
    );
    fail();
  }

  const u = data.users?.[0];

  if (!u || u.disabled || u.localId !== p.sub) {
    console.error('AUTH: Account validation failed');
    fail();
  }

  if (Number(u.validSince || 0) > p.auth_time) {
    console.error('AUTH: Token revoked');
    fail();
  }

  console.log('AUTH: Firebase verification successful');

  return p.sub;
}

// Firebase Service Account
async function serviceToken(e, scope) {
  let a;

  try {
    a = JSON.parse(e.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    console.error('SERVICE: Invalid service account JSON');
    fail();
  }

  if (a.project_id !== e.PROJECT_ID) {
    console.error('SERVICE: Project ID mismatch');
    fail();
  }

  const key = await importPKCS8(
    a.private_key,
    'RS256'
  );

  const jwt = await new SignJWT(
    scope ? { scope } : {}
  )
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(a.client_email)
    .setSubject(a.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);

  return { a, key, jwt };
}

// Verify account still exists
async function checkExisting(e, uid) {
  const { jwt } = await serviceToken(
    e,
    'https://www.googleapis.com/auth/identitytoolkit'
  );

  const r = await fetch(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type:
          'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt
      })
    }
  );

  const t = await r.json();

  if (!r.ok || !t.access_token) {
    console.error(
      'SERVICE: OAuth token failed',
      r.status
    );
    fail();
  }

  const lookup = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${e.PROJECT_ID}/accounts:lookup`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${t.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        localId: [uid]
      })
    }
  );

  const d = await lookup.json();

  if (
    !lookup.ok ||
    d.users?.[0]?.localId !== uid ||
    d.users[0].disabled
  ) {
    console.error(
      'SERVICE: Account lookup failed',
      lookup.status
    );
    fail();
  }

  console.log('SERVICE: Account verified');
}

// Generate Firebase Custom Token
async function customToken(e, uid) {
  const { a, key } = await serviceToken(e);

  return new SignJWT({ uid })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(a.client_email)
    .setSubject(a.client_email)
    .setAudience(
      'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit'
    )
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);
}

// Save challenge
async function save(e, kind, uid, options) {
  const id = crypto.randomUUID();

  await e.DB.prepare(
    'DELETE FROM challenges WHERE expires < ?'
  )
    .bind(Date.now())
    .run();

  await e.DB.prepare(
    'INSERT INTO challenges VALUES (?,?,?,?,?)'
  )
    .bind(
      id,
      kind,
      uid,
      options.challenge,
      Date.now() + 120000
    )
    .run();

  return { id, options };
}

// Consume challenge once
async function take(e, id, kind, uid) {
  const row = await e.DB.prepare(
    'DELETE FROM challenges WHERE id=? AND kind=? AND uid=? AND expires>=? RETURNING challenge'
  )
    .bind(id, kind, uid, Date.now())
    .first();

  if (!row) {
    console.error('PASSKEY: Invalid or expired challenge');
    fail();
  }

  return row.challenge;
}

// Cloudflare Worker
export default {
  async fetch(req, e) {
    const origin = e.SITE_ORIGIN;

    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers':
        'Authorization, Content-Type',
      'Access-Control-Allow-Methods':
        'POST, OPTIONS',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
      'Vary': 'Origin'
    };

    const out = (v, status = 200) =>
      new Response(JSON.stringify(v), {
        status,
        headers
      });

    if (req.headers.get('Origin') !== origin) {
      return out({ error: 'Origin denied' }, 403);
    }

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers
      });
    }

    if (req.method !== 'POST') {
      return out({ error: 'Method denied' }, 405);
    }

    const path = new URL(req.url).pathname;

    try {
      const rpID = new URL(origin).hostname;
      const b = await req.json();

      console.log('PASSKEY: Request', path);

      // Register passkey
      if (path === '/register/options') {
        const uid = await identity(req, e);

        const rows = await e.DB.prepare(
          'SELECT id FROM credentials WHERE uid=?'
        )
          .bind(uid)
          .all();

        if (rows.results.length >= 10) {
          console.error('REGISTER: Credential limit reached');
          fail();
        }

        const options =
          await generateRegistrationOptions({
            rpName: 'Zad Al Maarefa',
            rpID,
            userID: new TextEncoder().encode(uid),
            userName: uid,
            attestationType: 'none',

            excludeCredentials: rows.results.map(
              x => ({ id: x.id })
            ),

            authenticatorSelection: {
              residentKey: 'required',
              userVerification: 'required'
            }
          });

        console.log('REGISTER: Options generated');

        return out(
          await save(e, 'register', uid, options)
        );
      }

      // Verify new passkey
      if (path === '/register/verify') {
        const uid = await identity(req, e);

        const challenge = await take(
          e,
          b.id,
          'register',
          uid
        );

        const v = await verifyRegistrationResponse({
          response: b.response,
          expectedChallenge: challenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
          requireUserVerification: true
        });

        if (!v.verified || !v.registrationInfo) {
          console.error('REGISTER: Verification failed');
          fail();
        }

        const c = v.registrationInfo.credential;

        const inserted = await e.DB.prepare(
          'INSERT INTO credentials SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM credentials WHERE uid=?) < 10'
        )
          .bind(
            c.id,
            uid,
            enc(c.publicKey),
            c.counter,
            Date.now(),
            uid
          )
          .run();

        if (inserted.meta.changes !== 1) {
          console.error('REGISTER: Database insert failed');
          fail();
        }

        console.log('REGISTER: Passkey saved successfully');

        return out({ ok: true });
      }

      // Login options
      if (path === '/login/options') {
        const options =
          await generateAuthenticationOptions({
            rpID,
            userVerification: 'required'
          });

        console.log('LOGIN: Options generated');

        return out(
          await save(e, 'login', '', options)
        );
      }

      // Verify passkey login
      if (path === '/login/verify') {
        const challenge = await take(
          e,
          b.id,
          'login',
          ''
        );

        const c = await e.DB.prepare(
          'SELECT * FROM credentials WHERE id=?'
        )
          .bind(b.response.id)
          .first();

        if (!c) {
          console.error('LOGIN: Credential not found');
          fail();
        }

        const v = await verifyAuthenticationResponse({
          response: b.response,
          expectedChallenge: challenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
          requireUserVerification: true,

          credential: {
            id: c.id,
            publicKey: dec(c.public_key),
            counter: c.counter
          }
        });

        if (!v.verified) {
          console.error('LOGIN: Verification failed');
          fail();
        }

        await checkExisting(e, c.uid);

        const updated = await e.DB.prepare(
          'UPDATE credentials SET counter=? WHERE id=? AND counter=?'
        )
          .bind(
            v.authenticationInfo.newCounter,
            c.id,
            c.counter
          )
          .run();

        if (updated.meta.changes !== 1) {
          console.error('LOGIN: Counter update failed');
          fail();
        }

        const token = await customToken(e, c.uid);

        console.log('LOGIN: Authentication successful');

        return out({ token });
      }

      // Revoke passkeys
      if (path === '/revoke') {
        const uid = await identity(req, e);

        await e.DB.prepare(
          'DELETE FROM credentials WHERE uid=?'
        )
          .bind(uid)
          .run();

        console.log('REVOKE: Passkeys removed');

        return out({ ok: true });
      }

      return out({ error: 'Not found' }, 404);

    } catch (err) {
      console.error(
        'Passkey request failed',
        path,
        err.name,
        err.code || ''
      );

      return out(
        {
          error:
            'تعذر التحقق. أعد المحاولة أو استخدم تسجيل الدخول المعتاد.'
        },
        400
      );
    }
  }
};
