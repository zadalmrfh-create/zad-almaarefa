import {ADMIN_EMAIL,db} from '../firebase-config.js';
import {doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {hasReviewWaitingPeriodPassed} from './weekly-shared.js';

export async function isStudentReviewer(user){
 if(!user)return false;
 if(user.emailVerified&&user.email?.toLowerCase()===ADMIN_EMAIL.toLowerCase())return false;

 const account=await getDocFromServer(doc(db,'users',user.uid));
 const profile=account.data();
 if(profile?.role!=='student')return false;

 // createdAt is written when the platform profile is first created.
 // Auth creationTime is a fallback for older profiles without createdAt.
 if(!hasReviewWaitingPeriodPassed(profile.createdAt,user.metadata?.creationTime))return false;

 // Older admin accounts can retain a student profile with a separate admin record.
 const admin=await getDocFromServer(doc(db,'admins',user.uid));
 return !admin.exists();
}
