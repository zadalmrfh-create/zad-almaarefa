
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
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

const enc = b => btoa(String.fromCharCode(...b));

const dec = s =>
  Uint8Array.from(atob(s), c => c.charCodeAt(0));

function fail(reason = 'INVALID_REQUEST') {
  throw new Error(reason);
}

async function serviceAccount(e) {
  const a = JSON.parse(e.FIREBASE_SERVICE_ACCOUNT);

  if (a.project_id !== e.PROJECT_ID) {
    fail('PROJECT_ID_MISMATCH');
  }

  const key = await importPKCS8(
    a.private_key,
    'RS256'
  );

  return { a, key };
}

async function accessToken(e) {
  const { a, key } = await serviceAccount(e);

  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/identitytoolkit'
  })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(a.client_email)
    .setSubject(a.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);

  const r = await fetch(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type:
          'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion
      })
    }
  );

  const data = await r.json();

  if (!r.ok || !data.access_token) {
    console.error(
      'OAUTH_FAILED',
      r.status,
      data.error || ''
    );

    fail('OAUTH_FAILED');
  }

  return data.access_token;
}

async function lookupUser(e, uid) {
  const token = await accessToken(e);

  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${e.PROJECT_ID}/accounts:lookup`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        localId: [uid]
      })
    }
  );

  const data = await r.json();

  if (!r.ok) {
    console.error(
      'FIREBASE_LOOKUP_FAILED',
      r.status,
      data.error?.status || '',
      data.error?.details?.map(
        d => d.reason || ''
      ) || []
    );

    fail('FIREBASE_LOOKUP_FAILED');
  }

  const user = data.users?.[0];

  if (!user || user.localId !== uid) {
    fail('USER_NOT_FOUND');
  }

  if (user.disabled) {
    fail('USER_DISABLED');
  }

  return user;
}

async function identity(req, e) {
  const token = req.headers
    .get('Authorization')
    ?.match(/^Bearer (.+)$/)?.[1];

  if (!token) {
    fail('MISSING_ID_TOKEN');
  }

  const { payload: p } = await jwtVerify(
    token,
    jwks,
    {
      issuer:
        `https://securetoken.google.com/${e.PROJECT_ID}`,
      audience: e.PROJECT_ID,
      algorithms: ['RS256'],
      requiredClaims: [
        'exp',
        'iat',
        'sub',
        'auth_time'
      ]
    }
  );

  if (!p.sub || !p.auth_time) {
    fail('INVALID_FIREBASE_CLAIMS');
  }

  const age =
    Math.floor(Date.now() / 1000) - p.auth_time;

  if (age > 300 || age < 0) {
    fail('RECENT_LOGIN_REQUIRED');
  }

  const provider = p.firebase?.sign_in_provider;

  if (provider === 'custom') {
    fail('ORIGINAL_LOGIN_REQUIRED');
  }

  console.log('AUTH_PROVIDER', provider);

  const user = await lookupUser(e, p.sub);

  if (
    Number(user.validSince || 0) > p.auth_time
  ) {
    fail('TOKEN_REVOKED');
  }

  console.log('FIREBASE_AUTH_SUCCESS');

  return p.sub;
}

async function customToken(e, uid) {
  const { a, key } = await serviceAccount(e);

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

async function take(e, id, kind, uid) {
  const row = await e.DB.prepare(
    `DELETE FROM challenges
     WHERE id=?
     AND kind=?
     AND uid=?
     AND expires>=?
     RETURNING challenge`
  )
    .bind(
      id,
      kind,
      uid,
      Date.now()
    )
    .first();

  if (!row) {
    fail('INVALID_OR_EXPIRED_CHALLENGE');
  }

  return row.challenge;
}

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

    const out = (value, status = 200) =>
      new Response(
        JSON.stringify(value),
        { status, headers }
      );

    if (req.headers.get('Origin') !== origin) {
      return out(
        { error: 'Origin denied' },
        403
      );
    }

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers
      });
    }

    if (req.method !== 'POST') {
      return out(
        { error: 'Method denied' },
        405
      );
    }

    const path = new URL(req.url).pathname;

    try {
      const rpID = new URL(origin).hostname;

      const b = await req.json();

      console.log('PASSKEY_REQUEST', path);

      // REGISTER OPTIONS

      if (path === '/register/options') {
        const uid = await identity(req, e);

        const rows = await e.DB.prepare(
          'SELECT id FROM credentials WHERE uid=?'
        )
          .bind(uid)
          .all();

        if (rows.results.length >= 10) {
          fail('PASSKEY_LIMIT_REACHED');
        }

        const options =
          await generateRegistrationOptions({
            rpName: 'Zad Al Maarefa',

            rpID,

            userID:
              new TextEncoder().encode(uid),

            userName: uid,

            attestationType: 'none',

            excludeCredentials:
              rows.results.map(x => ({
                id: x.id
              })),

            authenticatorSelection: {
              residentKey: 'required',
              userVerification: 'required'
            }
          });

        console.log('REGISTER_OPTIONS_SUCCESS');

        return out(
          await save(
            e,
            'register',
            uid,
            options
          )
        );
      }

      // REGISTER VERIFY

      if (path === '/register/verify') {
        const uid = await identity(req, e);

        const challenge = await take(
          e,
          b.id,
          'register',
          uid
        );

        const verification =
          await verifyRegistrationResponse({
            response: b.response,

            expectedChallenge: challenge,

            expectedOrigin: origin,

            expectedRPID: rpID,

            requireUserVerification: true
          });

        if (
          !verification.verified ||
          !verification.registrationInfo
        ) {
          fail('REGISTRATION_VERIFICATION_FAILED');
        }

        const c =
          verification.registrationInfo.credential;

        const inserted = await e.DB.prepare(
          `INSERT INTO credentials
           SELECT ?,?,?,?,?
           WHERE (
             SELECT count(*)
             FROM credentials
             WHERE uid=?
           ) < 10`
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
          fail('DATABASE_INSERT_FAILED');
        }

        console.log('PASSKEY_REGISTERED_SUCCESS');

        return out({ ok: true });
      }

      // LOGIN OPTIONS

      if (path === '/login/options') {
        const options =
          await generateAuthenticationOptions({
            rpID,
            userVerification: 'required'
          });

        console.log('LOGIN_OPTIONS_SUCCESS');

        return out(
          await save(
            e,
            'login',
            '',
            options
          )
        );
      }

      // LOGIN VERIFY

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
          fail('CREDENTIAL_NOT_FOUND');
        }

        const verification =
          await verifyAuthenticationResponse({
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

        if (!verification.verified) {
          fail('PASSKEY_VERIFICATION_FAILED');
        }

        await lookupUser(e, c.uid);

        const updated = await e.DB.prepare(
          `UPDATE credentials
           SET counter=?
           WHERE id=?
           AND counter=?`
        )
          .bind(
            verification.authenticationInfo.newCounter,
            c.id,
            c.counter
          )
          .run();

        if (updated.meta.changes !== 1) {
          fail('COUNTER_UPDATE_FAILED');
        }

        const token = await customToken(
          e,
          c.uid
        );

        console.log('PASSKEY_LOGIN_SUCCESS');

        return out({ token });
      }

      // REVOKE PASSKEYS

      if (path === '/revoke') {
        const uid = await identity(req, e);

        await e.DB.prepare(
          'DELETE FROM credentials WHERE uid=?'
        )
          .bind(uid)
          .run();

        console.log('PASSKEYS_REMOVED');

        return out({ ok: true });
      }

      return out(
        { error: 'Not found' },
        404
      );

    } catch (err) {
      console.error(
        'PASSKEY_ERROR',
        path,
        err.name,
        err.code || '',
        err.message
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
