import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAppointmentPayload } from '../src/server/validation';
import { computeEquivalentUtcSlot } from '../src/server/utils/timezoneUtc';
import { asyncRoute } from '../src/server/utils/asyncRoutes';
import type { Request, Response } from 'express';

const payload = {
  fullName: 'Synthetic Client', email: 'test@example.com', phone: '+13075550192',
  companyName: 'Example', executivePathway: 'cto', consultationType: 'video',
  scheduledTimeSlot: '10:00 AM - 10:30 AM', clientTimezone: 'America/Denver',
};
const clock = Date.parse('2027-01-01T00:00:00Z');
test('DTI-AUD-004 strict calendar validation and actual UTC start', () => {
  assert.equal(validateAppointmentPayload({...payload, scheduledDate:'2027-02-30'}, clock).ok, false);
  assert.equal(validateAppointmentPayload({...payload, scheduledDate:'2027-04-31'}, clock).ok, false);
  assert.equal(validateAppointmentPayload({...payload, scheduledDate:'2027-01-04'}, clock).ok, true);
  assert.equal(validateAppointmentPayload({...payload, scheduledDate:'2027-01-04'}, Date.parse('2027-01-04T18:00Z')).ok, false);
  assert.equal(validateAppointmentPayload({...payload, scheduledDate:'2028-02-29'}, clock).ok, true);
});
test('DTI-AUD-004 DST ambiguous / nonexistent local times, bad timezone and reversed intervals', () => {
  assert.equal(computeEquivalentUtcSlot('2027-03-14','02:00 AM - 02:30 AM','America/New_York'), null);
  assert.equal(computeEquivalentUtcSlot('2027-11-07','01:00 AM - 01:30 AM','America/New_York'), null);
  assert.equal(computeEquivalentUtcSlot('2027-01-04','10:00 AM - 10:30 AM','Invalid/Zone'), null);
  assert.equal(computeEquivalentUtcSlot('2027-01-04','10:30 AM - 10:00 AM','UTC'), null);
  assert.equal(computeEquivalentUtcSlot('2027-01-04','10:00 AM - 10:30 AM','America/Denver')?.startUtcIso,'2027-01-04T17:00:00.000Z');
});
test('DTI-AUD-006 async rejected promise reaches error middleware', async () => {
  const problem = new Error('synthetic failure');
  await new Promise<void>((resolve, reject) => {
    const route = asyncRoute(async () => { throw problem; });
    route({} as Request, {} as Response, error => {
      try { assert.equal(error, problem); resolve(); } catch (e) { reject(e); }
    });
  });
});
