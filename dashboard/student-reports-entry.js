// Non-invasive entry point, independent of dashboard tab controllers.
import {auth,db,ADMIN_EMAIL} from '../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
onAuthStateChanged(auth,async user=>{if(!user)return;try{const p=(await getDoc(doc(db,'users',user.uid))).data()||{}; const role=location.pathname.includes('/admin/')?'admin':location.pathname.includes('/teacher/')?'teacher':'student';if(role==='admin'&&p.role!=='admin'&&user.email!==ADMIN_EMAIL&&!(await getDoc(doc(db,'admins',user.uid))).exists())return;if(role==='teacher'&&(p.role!=='teacher'||p.status!=='active'))return;if(role==='student'&&p.role!=='student')return;if(document.getElementById('zadWeeklyReportsLink'))return;const a=document.createElement('a');a.id='zadWeeklyReportsLink';a.href='../student-reports.html';a.textContent=role==='student'?'تقارير مستواي الدراسي':'تقارير مستوى الطلاب';a.className='btn';const nav=document.querySelector(role==='admin'?'.zad-admin-tabs':role==='teacher'?'.teacher-tabs':'.student-tabs');Object.assign(a.style,{display:'inline-flex',alignItems:'center',whiteSpace:'nowrap',background:'#d4ad46',color:'#10243b',padding:'10px 14px',borderRadius:'10px',textDecoration:'none',fontWeight:'bold'});if(nav){nav.append(a);}else{document.querySelector('main')?.prepend(a);}}catch(e){console.error('Student reports entry',e)}});

if (/\/dashboard\/(admin|teacher|student)\//.test(location.pathname)) {
  const actions = document.querySelector('header .actions');
  import('./meet/config.js').then(({endpoint}) => {
  if (endpoint && actions && !document.getElementById('zadMeetEntry')) {
    const link = document.createElement('a');
    link.id = 'zadMeetEntry';
    link.className = 'btn';
    link.href = '../meet/';
    link.textContent = 'زاد ميت • حصصي المباشرة';
    actions.prepend(link);
  }
  }).catch(() => {});
}
