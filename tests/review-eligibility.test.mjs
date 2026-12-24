import test from 'node:test';
import assert from 'node:assert/strict';
import {hasReviewWaitingPeriodPassed,REVIEW_WAIT_DAYS} from '../reviews/weekly-shared.js';

const day=24*60*60*1000;
const now=Date.parse('2026-12-24T12:00:00.000Z');

test('mandatory reviews stay hidden until 14 complete days have elapsed',()=>{
 const registeredAt=now-14*day;
 assert.equal(REVIEW_WAIT_DAYS,14);
 assert.equal(hasReviewWaitingPeriodPassed(registeredAt+1,undefined,now),false);
 assert.equal(hasReviewWaitingPeriodPassed(registeredAt,undefined,now),true);
 assert.equal(hasReviewWaitingPeriodPassed(registeredAt-1,undefined,now),true);
});

test('the platform profile creation timestamp takes priority over an older auth account',()=>{
 const profileCreatedAt=now-2*day;
 const authCreationTime=new Date(now-90*day).toUTCString();
 assert.equal(hasReviewWaitingPeriodPassed(profileCreatedAt,authCreationTime,now),false);
});

test('auth creation time is used only when the profile has no usable createdAt value',()=>{
 const authCreationTime=new Date(now-15*day).toUTCString();
 assert.equal(hasReviewWaitingPeriodPassed(null,authCreationTime,now),true);
 assert.equal(hasReviewWaitingPeriodPassed('not-a-date',authCreationTime,now),true);
});

test('Firestore Timestamp-like and serialized timestamp values are supported',()=>{
 const old=now-20*day;
 assert.equal(hasReviewWaitingPeriodPassed({toMillis:()=>old},null,now),true);
 assert.equal(hasReviewWaitingPeriodPassed({seconds:Math.floor(old/1000),nanoseconds:0},null,now),true);
});

test('missing, future, or invalid registration dates fail closed',()=>{
 assert.equal(hasReviewWaitingPeriodPassed(null,null,now),false);
 assert.equal(hasReviewWaitingPeriodPassed('invalid',null,now),false);
 assert.equal(hasReviewWaitingPeriodPassed(now+day,null,now),false);
});

test('both the site-wide guard and the direct review page use the age-gated student check',async()=>{
 const {readFile} = await import('node:fs/promises');
 const guard=await readFile(new URL('../reviews/weekly-review-guard.js',import.meta.url),'utf8');
 const page=await readFile(new URL('../reviews/weekly.js',import.meta.url),'utf8');
 const account=await readFile(new URL('../reviews/review-account.js',import.meta.url),'utf8');
 assert.match(guard,/isStudentReviewer/);
 assert.match(page,/isStudentReviewer/);
 assert.match(account,/hasReviewWaitingPeriodPassed/);
});
