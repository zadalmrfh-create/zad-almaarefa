import {enabled as passkeysEnabled, loginPasskey} from '../assets/passkeys.js';
import {signInWithCustomToken} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {
  auth,
  db,
  FIREBASE_READY
} from '../firebase-config.js';

import {
  GoogleAuthProvider,
  OAuthProvider,

  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,

  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,


} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';

import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  writeBatch,
  increment,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';



/* =========================================================
   العناصر
========================================================= */

const googleLogin =
  document.getElementById('googleLogin');



const appleLogin =
  document.getElementById('appleLogin');





const emailLoginForm =
  document.getElementById('emailLoginForm');

const emailLoginBtn =
  document.getElementById('emailLoginBtn');

const togglePassword =
  document.getElementById('togglePassword');

const forgotPassword =
  document.getElementById('forgotPassword');

const message =
  document.getElementById('message');



/* =========================================================
   الرسائل
========================================================= */

function msg(text, type = 'error') {

  if (!message) return;

  message.textContent = text;

  message.className =
    `message ${type}`;
}



function clearMsg() {

  if (!message) return;

  message.textContent = '';

  message.className = 'message';
}



// عند الدخول من صفحة تعليمية محمية، وضّح للمستخدم سبب طلب الدخول.
if (new URLSearchParams(window.location.search).get('required') === '1') {
  msg('يجب تسجيل الدخول أولًا للوصول إلى المكتبة والكتب والملخصات والامتحانات.', 'info');
}

/* =========================================================
   Firebase
========================================================= */


async function redirectAfterLogin(user) {
  const target = sessionStorage.getItem('redirectAfterLogin');
  // عودة المستخدم لنفس صفحة المكتبة أو الكتاب أو الملخصات أو الامتحانات بعد تسجيل الدخول.
  // المسار يُقبل فقط إذا كان من صفحات المحتوى الداخلي على نفس الموقع.
  if (target) {
    try {
      const original = new URL(target, window.location.origin);
      const isProtectedPage = /\/store\/index\.html$/i.test(original.pathname)
        || /\/dashboard\/student\/lesson\.html$/i.test(original.pathname)
        || /\/sections\/booking\/index\.html$/i.test(original.pathname)
        || /\/sections\/(?:library|library-payment|book|book-access)\.html$/i.test(original.pathname)
        || /\/sections\/(?:Arabic|Azhar|Quran|Sharia|Tazkea|tests)\/[^/]+\.html$/i.test(original.pathname);
      if (target.startsWith('/') && !target.startsWith('//')
          && original.origin === window.location.origin && isProtectedPage) {
        sessionStorage.removeItem('redirectAfterLogin');
        window.location.replace(original.href);
        return;
      }
    } catch (error) {
      console.warn('تعذر استعادة الصفحة المطلوبة:', error);
    }
    sessionStorage.removeItem('redirectAfterLogin');
  }

  // الأدمن الأساسي دائمًا يذهب إلى لوحة الإدارة
  if (user?.email?.toLowerCase() === 'maleksameh121@gmail.com') {
    window.location.replace('../dashboard/admin/index.html');
    return;
  }

  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    const profile = snap.exists() ? snap.data() : {};
    // تأكيد صلاحية الإدارة من سجل admins المخصص، لا من واجهة المستخدم وحدها.
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists() || (user.email?.toLowerCase() === 'maleksameh121@gmail.com' && user.emailVerified)) {
      window.location.replace('../dashboard/admin/index.html');
    } else if (profile.role === 'teacher' && profile.status === 'active') {
      window.location.replace('../dashboard/teacher/index.html');
    } else {
      window.location.replace('../dashboard/student/index.html');
    }
  } catch (e) {
    console.error('تعذر تحديد لوحة الحساب:', e);
    window.location.replace('../dashboard/student/index.html');
  }
}

console.log('login.js يعمل بنجاح');

console.log(
  'Firebase جاهز:',
  FIREBASE_READY
);



/* =========================================================
   فحص حالة الحساب
========================================================= */

async function recordLogin(user, profile = {}) {
  try {
    await addDoc(collection(db, 'loginLogs'), {
      uid: user.uid,
      email: user.email || '',
      name: profile.fullName || profile.name || user.displayName || 'مستخدم زاد المعرفة',
      provider: user.providerData?.[0]?.providerId || 'unknown',
      loginAt: serverTimestamp()
    });
  } catch (error) {
    // فشل سجل الدخول لا يمنع المستخدم من دخول المنصة.
    console.warn('تعذر حفظ سجل تسجيل الدخول:', error);
  }
}


async function checkUserAndContinue(user) {
  if (!user) throw new Error('لم يتم العثور على المستخدم.');

  console.log('تم تسجيل الدخول:', user.email || user.uid);

  // الأدمن الأساسي دائمًا يذهب إلى لوحة الإدارة.
  if (user?.email?.toLowerCase() === 'maleksameh121@gmail.com') {
    window.location.replace('../dashboard/admin/index.html');
    return;
  }

  try {
    // الأدمن الموجود في admins/{uid}.
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      msg('تم تسجيل الدخول كمسؤول، جارٍ فتح لوحة التحكم...', 'success');
      setTimeout(() => window.location.replace('../dashboard/admin/index.html'), 300);
      return;
    }

    // لا ننشئ users تلقائيًا عند تسجيل الدخول.
    // وجود Auth account وحده لا يعني أن الطالب أنشأ حسابًا على المنصة.
    const userSnap = await getDoc(doc(db, 'users', user.uid));

    if (!userSnap.exists()) {
      sessionStorage.setItem('needsProfileRegistration', '1');
      sessionStorage.setItem('pendingRegistrationEmail', user.email || '');
      sessionStorage.setItem('pendingRegistrationName', user.displayName || '');
      window.location.replace('register.html?required=1');
      return;
    }

    const profile = userSnap.data();

    // ZAD RETIRED ACCOUNT GUARD
    if (profile.role === 'parent') {
      await signOut(auth);
      msg('هذه الخدمة لم تعد متاحة. تواصل مع إدارة الأكاديمية.');
      return;
    }

    if (profile.status === 'banned') {
      await signOut(auth);
      msg('⛔ هذا الحساب محظور حاليًا.');
      return;
    }

    await recordLogin(user, profile);
    msg('تم تسجيل الدخول بنجاح، جارٍ فتح المنصة...', 'success');
    setTimeout(() => redirectAfterLogin(user), 300);

  } catch (firestoreError) {
    console.error('تعذر فحص حساب المستخدم:', firestoreError);
    msg('تعذر التحقق من حسابك. حاول مرة أخرى.', 'error');
  }
}



/* =========================================================
   أخطاء Firebase
========================================================= */

function firebaseError(error) {

  console.error(
    'Firebase Error:',
    error
  );


  const errors = {

    'auth/popup-closed-by-user':
      'تم إغلاق نافذة تسجيل الدخول.',

    'auth/redirect-cancelled-by-user':
      'تم إلغاء تسجيل الدخول باستخدام Google.',

    'auth/popup-blocked':
      'المتصفح منع نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة.',

    'auth/cancelled-popup-request':
      'تم إلغاء تسجيل الدخول.',

    'auth/network-request-failed':
      'تحقق من اتصال الإنترنت.',

    'auth/unauthorized-domain':
      'هذا النطاق غير مسموح به في Firebase.',

    'auth/operation-not-allowed':
      'طريقة تسجيل الدخول هذه غير مفعلة في Firebase.',

    'auth/internal-error':
      'حدث خطأ داخلي في Firebase.',

    'auth/invalid-email':
      'البريد الإلكتروني غير صحيح.',

    'auth/user-not-found':
      'لا يوجد حساب بهذا البريد الإلكتروني.',

    'auth/wrong-password':
      'كلمة المرور غير صحيحة.',

    'auth/invalid-credential':
      'بيانات تسجيل الدخول غير صحيحة.',

    'auth/user-disabled':
      'تم تعطيل هذا الحساب.',

    'auth/too-many-requests':
      'تم إجراء محاولات كثيرة. حاول لاحقًا.',

    'auth/email-already-in-use':
      'هذا البريد الإلكتروني مستخدم بالفعل.',

    'auth/weak-password':
      'كلمة المرور ضعيفة.',

    'auth/account-exists-with-different-credential':
      'هذا البريد مرتبط بطريقة تسجيل دخول أخرى.',

    'auth/invalid-verification-code':
      'رمز التحقق غير صحيح.',

  
    'auth/quota-exceeded':
      'تم تجاوز الحد المسموح به.'
  };


  return (
    errors[error.code] ||
    `تعذر تسجيل الدخول: ${error.code || error.message}`
  );
}



/* =========================================================
   إعداد Firebase Persistence
========================================================= */

async function configurePersistence() {

  const remember =
    document.getElementById(
      'rememberMe'
    )?.checked;


  if (remember) {

    await setPersistence(
      auth,
      browserLocalPersistence
    );

  } else {

    await setPersistence(
      auth,
      browserSessionPersistence
    );

  }

}



/* =========================================================
   تشغيل مزود OAuth
========================================================= */

async function loginWithProvider(
  provider,
  button,
  providerName
) {

  clearMsg();


  if (!FIREBASE_READY) {

    msg(
      'إعداد Firebase غير مكتمل.'
    );

    return;
  }


  try {

    if (button) {

      button.disabled = true;

      button.dataset.originalHTML =
        button.innerHTML;

      button.innerHTML =
        `جارٍ تسجيل الدخول باستخدام ${providerName}...`;
    }


    await configurePersistence();


    console.log(
      `جارٍ فتح نافذة ${providerName}...`
    );


    const result =
      await signInWithPopup(
        auth,
        provider
      );


    const user =
      result.user;


    await checkUserAndContinue(user);


  } catch (error) {

    console.error(
      `${providerName} Login Error:`,
      error
    );


    if (button) {

      button.disabled = false;

      if (button.dataset.originalHTML) {

        button.innerHTML =
          button.dataset.originalHTML;
      }
    }


    msg(
      firebaseError(error)
    );
  }

}



/* =========================================================
   Google — تسجيل الدخول باستخدام Popup
========================================================= */
googleLogin?.addEventListener('click', async (event) => {
  event.preventDefault();
  clearMsg();

  if (!FIREBASE_READY) {
    msg('إعداد Firebase غير مكتمل.');
    return;
  }

  try {
    googleLogin.disabled = true;
    googleLogin.dataset.originalHTML = googleLogin.innerHTML;
    googleLogin.innerHTML = 'جارٍ تسجيل الدخول باستخدام Google...';

    await configurePersistence();

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    await checkUserAndContinue(result.user);

  } catch (error) {
    console.error('Google Login Error:', error);
    googleLogin.disabled = false;
    if (googleLogin.dataset.originalHTML) {
      googleLogin.innerHTML = googleLogin.dataset.originalHTML;
    }
    msg(firebaseError(error));
  }
});

/* =========================================================
   Apple
========================================================= */

appleLogin?.addEventListener(
  'click',
  async () => {

    const provider =
      new OAuthProvider(
        'apple.com'
      );


    await loginWithProvider(
      provider,
      appleLogin,
      'Apple'
    );

  }
);



/* =========================================================
   البريد الإلكتروني وكلمة المرور
========================================================= */

emailLoginForm?.addEventListener(
  'submit',
  async (event) => {

    event.preventDefault();


    clearMsg();


    if (!FIREBASE_READY) {

      msg(
        'إعداد Firebase غير مكتمل.'
      );

      return;
    }


    const enteredLogin = document.getElementById('email').value.trim();

    const email = enteredLogin.includes('@')
      ? enteredLogin
      : enteredLogin.toLowerCase()+'@students.zad-almaarefa.example';


    const password =
      document.getElementById(
        'password'
      ).value;


    if (!email || !password) {

      msg(
        'من فضلك أدخل البريد الإلكتروني وكلمة المرور.'
      );

      return;
    }


    try {

      emailLoginBtn.disabled = true;

      emailLoginBtn.dataset.originalHTML =
        emailLoginBtn.innerHTML;

      emailLoginBtn.innerHTML =
        'جارٍ تسجيل الدخول...';


      await configurePersistence();


      const result =
        await signInWithEmailAndPassword(
          auth,
          email,
          password
        );


      await checkUserAndContinue(
        result.user
      );


    } catch (error) {

      console.error(
        'Email Login Error:',
        error
      );

      if (error?.code === 'auth/user-not-found') {
        sessionStorage.setItem('needsProfileRegistration', '1');
        sessionStorage.setItem('pendingRegistrationEmail', email);
        window.location.replace('register.html?required=1');
        return;
      }

      msg(
        firebaseError(error)
      );


    } finally {

      emailLoginBtn.disabled = false;

      if (
        emailLoginBtn.dataset.originalHTML
      ) {

        emailLoginBtn.innerHTML =
          emailLoginBtn.dataset.originalHTML;
      }

    }

  }
);



/* =========================================================
   نسيت كلمة المرور
========================================================= */

forgotPassword?.addEventListener(
  'click',
  async (event) => {

    event.preventDefault();


    const email =
      document.getElementById(
        'email'
      )?.value.trim();


    if (!email) {

      msg(
        'اكتب بريدك الإلكتروني أولًا.'
      );

      document
        .getElementById('email')
        ?.focus();

      return;
    }


    try {

      await sendPasswordResetEmail(
        auth,
        email
      );


      msg(
        'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.',
        'success'
      );


    } catch (error) {

      console.error(
        'Password Reset Error:',
        error
      );


      msg(
        firebaseError(error)
      );

    }

  }
);



/* =========================================================
   إظهار / إخفاء كلمة المرور
========================================================= */

togglePassword?.addEventListener(
  'click',
  () => {

    const password =
      document.getElementById(
        'password'
      );


    if (!password) return;


    if (
      password.type === 'password'
    ) {

      password.type = 'text';

      togglePassword.textContent =
        '🙈';

    } else {

      password.type = 'password';

      togglePassword.textContent =
        '👁';

    }

  }
);

const passkeyButton=document.getElementById('passkeyLogin');
if(passkeyButton && passkeysEnabled){passkeyButton.hidden=false;passkeyButton.style.removeProperty("display");passkeyButton.addEventListener('click',async()=>{passkeyButton.disabled=true;try{await configurePersistence();const token=await loginPasskey();const result=await signInWithCustomToken(auth,token);await checkUserAndContinue(result.user);}catch(e){msg('تعذر الدخول بمفتاح المرور. استخدم البريد وكلمة المرور أو حاول مجددًا.');}finally{passkeyButton.disabled=false;}});}
