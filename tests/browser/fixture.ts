import type { AppointmentRecord, AuditLogRecord, CreateAppointmentInput, CreateOutboxInput, CreateSolutionRequestInput, DatabaseRepository, EmailOutboxRecord, SolutionRequestRecord } from "../../src/server/db/types";
export function createMemoryDb(): DatabaseRepository {
  const inquiries: SolutionRequestRecord[] = [];
  const appointments: AppointmentRecord[] = [];
  const outbox: EmailOutboxRecord[] = [];
  const audits: AuditLogRecord[] = [];

  return {
    isConfigured: true,
    ping: async () => ({ ok: true, configured: true, latencyMs: 1 }),
    findSolutionRequestByIdempotencyKey: async (key: string) =>
      inquiries.find((r) => r.idempotencyKey === key) || null,
    createSolutionRequest: async (input: CreateSolutionRequestInput) => {
      if (input.idempotencyKey) {
        const existing = inquiries.find((r) => r.idempotencyKey === input.idempotencyKey);
        if (existing) return { record: existing, created: false };
      }
      const now = new Date().toISOString();
      const record: SolutionRequestRecord = {
        id: `sr-${inquiries.length + 1}`,
        referenceCode: input.referenceCode,
        idempotencyKey: input.idempotencyKey,
        type: input.type,
        fullName: input.fullName,
        email: input.email,
        contactNumber: input.contactNumber,
        company: input.company,
        selectedServices: input.selectedServices,
        selectedServiceIds: input.selectedServiceIds,
        selectedOptionsMap: input.selectedOptionsMap,
        serviceId: input.serviceId,
        serviceTitle: input.serviceTitle,
        estimatedOneTimeStartingUsd: input.estimatedOneTimeStartingUsd,
        estimatedMonthlyStartingUsd: input.estimatedMonthlyStartingUsd,
        estimatedBudget: input.estimatedBudget || 'Subject to Formal Assessment',
        preferredCurrency: input.preferredCurrency,
        phpConversionRate: input.phpConversionRate,
        projectDescription: input.projectDescription,
        status: 'submitted',
        emailDeliveryStatus: 'pending',
        privacyConsent: input.privacyConsent,
        sourceChannel: input.sourceChannel || 'AI Front Desk',
        createdAt: now,
        updatedAt: now,
      };
      inquiries.push(record);
      return { record, created: true };
    },
    updateSolutionRequestEmailStatus: async () => {},
    listSolutionRequests: async () => ({ records: inquiries, total: inquiries.length }),
    getBookedSlotsForDate: async (date: string) =>
      appointments
        .filter((a) => a.scheduledDate === date && a.status !== 'cancelled')
        .map((a) => a.scheduledTimeSlot),
    createAppointment: async (input: CreateAppointmentInput) => {
      const now = new Date().toISOString();
      const record: AppointmentRecord = {
        id: `apt-${appointments.length + 1}`,
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      appointments.push(record);
      return { record, created: true };
    },
    getAppointmentByReference: async (ref: string) =>
      appointments.find((a) => a.referenceCode === ref) || null,
    updateAppointment: async (ref: string, patch) => {
      const existing = appointments.find((a) => a.referenceCode === ref);
      if (!existing) throw new Error('Appointment not found');
      Object.assign(existing, patch, { updatedAt: new Date().toISOString() });
      return existing;
    },
    listAppointments: async () => ({ records: appointments, total: appointments.length }),
    createOutboxRecord: async (input: CreateOutboxInput) => {
      const now = new Date().toISOString();
      const record: EmailOutboxRecord = {
        id: `ob-${outbox.length + 1}`,
        ...input,
        status: 'queued',
        provider: 'test',
        deliveryAttempts: 0,
        createdAt: now,
        updatedAt: now,
      };
      outbox.push(record);
      return { record, created: true };
    },
    updateOutboxStatus: async () => {},
    listRetryableOutbox: async () => [],
    writeAuditLog: async (input) => {
      const rec: AuditLogRecord = {
        id: `aud-${audits.length + 1}`,
        correlationId: input.correlationId,
        actor: input.actor,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        details: input.details,
        createdAt: new Date().toISOString(),
      };
      audits.push(rec);
    },
    listAuditLogs: async () => ({ records: audits, total: audits.length }),
    findActiveAdminByEmail: async (email: string) =>
      email.trim().toLowerCase() === 'admin@fixture.invalid'
        ? {
            id: 'admin-test-1',
            email: 'admin@fixture.invalid',
            fullName: 'DESTRIA Executive Admin',
            role: 'super_admin' as const,
            isActive: true,
            createdAt: new Date().toISOString(),
          }
        : null,
    verifySupabaseUserToken: async () => null,
  };
}
