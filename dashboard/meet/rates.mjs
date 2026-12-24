// The same individual rates as the booking form. Never infer a free or test session as billable.
import {bookingCategory,bookingPrice,normalizeArabic} from '../../sections/booking/booking-core.js';
export function suggestedPrice(title){
 const n=normalizeArabic(title);
 if(!n||/تجرب|اختبار|مجاني|تجريبي|test|demo|كورس|دوره|مجموعه|جماعي/.test(n))return null;
 const section=/(^| )(ال)?قران( |$)/.test(n)?'القرآن الكريم':'';
 const subject=n.replace(/(^| )(فقه|حديث|تفسير|توحيد|نحو|صرف|بلاغه|عربيه|عربي)(?= |$)/g,(_,space,w)=>space+'ال'+(w==='عربي'?'عربيه':w));
 const data={subject,section,lessonType:'حصة فردية'};
 return bookingPrice(data,bookingCategory(data));
}
export const validPrice=v=>Number.isFinite(v)&&v>=0&&v<=100000&&Math.round(v*100)/100===v;
