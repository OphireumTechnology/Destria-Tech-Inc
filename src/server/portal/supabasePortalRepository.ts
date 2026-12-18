import { scanPortalUpload } from './malwareScanner';
import { corporateIdentity } from '../../data/companyConfig';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DatabaseUnavailableError } from '../db/types';
import { LocalPortalRepository } from './localPortalRepository';
import {
  ApprovedProposalRecord,
  ClientActivityLogRecord,
  ClientAddressRecord,
  CreditWalletRecord,
  CreditTransactionRecord,
  CreditTransactionType,
  CustomPackageInquiryRecord,
  FileScanStatus,
  NotificationRecord,
  OrderRecord,
  InvoiceRecord,
  PaymentProviderId,
  PaymentRecord,
  PaymentRefundRecord,
  PaymentStatus,
  PortalCurrency,
  PortalProfileRecord,
  PortalRepository,
  PortalSessionRecord,
  PortalUserRecord,
  ProductCategoryRecord,
  ProductRecord,
  ProjectAttachmentRecord,
  ProjectRecord,
  SubscriptionRecord,
  USD_TO_PHP_REFERENCE_RATE,
} from './types';

function mapAuthUserRow(row: any): PortalUserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    emailVerified: Boolean(row.email_verified),
    verificationTokenHash: row.email_verification_token_hash || undefined,
    verificationTokenExpiresAt: row.email_verification_expires_at || undefined,
    resetTokenHash: row.password_reset_token_hash || undefined,
    resetTokenExpiresAt: row.password_reset_expires_at || undefined,
    pendingEmail: row.pending_email || undefined,
    pendingEmailTokenHash: row.pending_email_token_hash || undefined,
    pendingEmailTokenExpiresAt: row.pending_email_expires_at || undefined,
    accountStatus:
      row.account_status === 'pending_closure'
        ? 'pending_closure'
        : row.account_status === 'suspended'
        ? 'closed'
        : 'active',
    closureRequestedAt: row.closure_requested_at || undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at || row.created_at),
  };
}

function mapSessionRow(row: any): PortalSessionRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenHash: String(row.token_hash),
    userAgent: String(row.user_agent || 'Browser'),
    ipAddress: String(row.ip_address || 'unknown'),
    createdAt: String(row.created_at),
    lastSeenAt: String(row.last_active_at || row.created_at),
    expiresAt: String(row.expires_at),
    revokedAt: row.revoked_at || undefined,
  };
}

function mapProfileRow(row: any, fallbackEmail = ''): PortalProfileRecord {
  const now = new Date().toISOString();
  const prefs =
    row.notification_preferences && typeof row.notification_preferences === 'object'
      ? row.notification_preferences
      : row.communication_preferences && typeof row.communication_preferences === 'object'
      ? row.communication_preferences
      : {};
  return {
    id: String(row.id || row.user_id),
    userId: String(row.user_id),
    email: String(row.email || fallbackEmail),
    firstName: String(row.first_name || ''),
    lastName: String(row.last_name || ''),
    fullName: String(row.full_name || `${row.first_name || ''} ${row.last_name || ''}`.trim()),
    phone: String(row.phone || ''),
    companyName: String(row.company_name || ''),
    taxId: String(row.tax_id || ''),
    avatarUrl: String(row.avatar_url || ''),
    timezone: String(row.timezone || 'America/Denver'),
    preferredCurrency: row.preferred_currency === 'PHP' ? 'PHP' : 'USD',
    notificationPreferences: {
      emailOrders: prefs.emailOrders ?? prefs.emailOrderUpdates ?? true,
      emailProjects: prefs.emailProjects ?? prefs.emailProjectMessages ?? true,
      emailMessages: prefs.emailMessages ?? prefs.emailProjectMessages ?? true,
      emailBilling: prefs.emailBilling ?? true,
      inAppAll: prefs.inAppAll ?? prefs.inAppNotifications ?? true,
    },
    createdAt: String(row.created_at || now),
    updatedAt: String(row.updated_at || row.created_at || now),
  };
}

/**
 * Fail-closed portal repository used in production when Supabase PostgreSQL
 * credentials are absent. Guarantees the server never silently persists client
 * accounts, orders, or files to volatile container memory.
 */
export class UnconfiguredPortalRepository implements PortalRepository {
  public readonly mode = 'unconfigured' as const;

  private fail(): never {
    throw new DatabaseUnavailableError(
      'Client Portal durable persistence (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) is not configured in production.'
    );
  }

  async findUserByEmail() { return this.fail(); }
  async findUserById() { return this.fail(); }
  async createUser() { return this.fail(); }
  async verifyEmailByTokenHash() { return this.fail(); }
  async setVerificationToken() { return this.fail(); }
  async setResetToken() { return this.fail(); }
  async resetPasswordByTokenHash() { return this.fail(); }
  async updatePassword() { return this.fail(); }
  async requestEmailChange() { return this.fail(); }
  async confirmEmailChange() { return this.fail(); }
  async requestAccountClosure() { return this.fail(); }

  async createSession() { return this.fail(); }
  async findActiveSessionByTokenHash() { return this.fail(); }
  async listUserSessions() { return this.fail(); }
  async revokeSessionById() { return this.fail(); }
  async revokeSessionByTokenHash() { return this.fail(); }
  async revokeOtherUserSessions() { return this.fail(); }
  async revokeAllUserSessions() { return this.fail(); }

  async getProfile() { return this.fail(); }
  async updateProfile() { return this.fail(); }
  async listAddresses() { return this.fail(); }
  async upsertAddress() { return this.fail(); }
  async deleteAddress() { return this.fail(); }

  async listCategories() { return this.fail(); }
  async listProducts() { return this.fail(); }
  async getProductBySlug() { return this.fail(); }
  async getPackageById() { return this.fail(); }
  async getDiscountCode() { return this.fail(); }
  async createCustomInquiry() { return this.fail(); }
  async listCustomInquiries() { return this.fail(); }

  async createApprovedProposal() { return this.fail(); }
  async listApprovedProposals() { return this.fail(); }
  async getApprovedProposalById() { return this.fail(); }
  async markProposalAccepted() { return this.fail(); }

  async getCart() { return this.fail(); }
  async saveCart() { return this.fail(); }

  async findOrderByIdempotencyKey() { return this.fail(); }
  async createOrder() { return this.fail(); }
  async listOrders() { return this.fail(); }
  async getOrderById() { return this.fail(); }
  async getOrderByIdInternal() { return this.fail(); }
  async requestOrderCancellation() { return this.fail(); }
  async listPayments() { return this.fail(); }
  async listInvoices() { return this.fail(); }
  async getInvoiceById() { return this.fail(); }
  async recordWebhookAndConfirmPayment() { return this.fail(); }

  async getWallet() { return this.fail(); }
  async listCreditTransactions() { return this.fail(); }
  async applyCreditLedgerEntry() { return this.fail(); }

  async listSubscriptions() { return this.fail(); }
  async requestSubscriptionCancel() { return this.fail(); }

  async createProject() { return this.fail(); }
  async listProjects() { return this.fail(); }
  async getProjectDetail() { return this.fail(); }
  async addProjectMessage() { return this.fail(); }
  async markProjectMessagesRead() { return this.fail(); }
  async listAllUserMessages() { return this.fail(); }
  async createRevisionRequest() { return this.fail(); }
  async approveDeliverable() { return this.fail(); }

  async saveAttachment() { return this.fail(); }
  async listAttachments() { return this.fail(); }
  async getAttachmentById() { return this.fail(); }

  async createSupportTicket() { return this.fail(); }
  async listSupportTickets() { return this.fail(); }
  async replySupportTicket() { return this.fail(); }

  async listNotifications() { return this.fail(); }
  async markNotificationRead() { return this.fail(); }
  async markAllNotificationsRead() { return this.fail(); }
  async addNotification() { return this.fail(); }
  async listActivities() { return this.fail(); }
  async addActivity() { return this.fail(); }
}

/**
 * Supabase PostgreSQL + Private Storage Portal Repository.
 * Uses parameterized Supabase queries against migrations 002 & 003 for durable
 * client auth, sessions, profiles, addresses, inquiries, proposals, files,
 * support tickets, notifications, and activity logs. Never silently swallows
 * write failures into volatile local memory.
 */
export class SupabasePortalRepository extends LocalPortalRepository {
  public override readonly mode: PortalRepository['mode'] = 'supabase';
  private readonly client: SupabaseClient;
  private readonly storageBucket: string;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    super({ persistDir: null });
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.storageBucket = (process.env.PORTAL_STORAGE_BUCKET || 'portal-private-files').trim();
  }

  private assertDbOk(error: { message: string } | null, context: string): void {
    if (error) {
      throw new DatabaseUnavailableError(`Supabase portal persistence error (${context}): ${error.message}`);
    }
  }

  // -------------------------------------------------------------------------
  // Durable Portal Auth & Sessions (Migration 003: portal_auth_users, portal_sessions)
  // -------------------------------------------------------------------------
  public override async findUserByEmail(email: string): Promise<PortalUserRecord | null> {
    const { data, error } = await this.client
      .from('portal_auth_users')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();
    this.assertDbOk(error, 'findUserByEmail');
    return data ? mapAuthUserRow(data) : null;
  }

  public override async findUserById(userId: string): Promise<PortalUserRecord | null> {
    const { data, error } = await this.client
      .from('portal_auth_users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    this.assertDbOk(error, 'findUserById');
    return data ? mapAuthUserRow(data) : null;
  }

  public async consumeRateLimit(key: string, windowSeconds: number, maxHits: number): Promise<boolean> {
    const { data, error } = await this.client.rpc('dti_portal_rate_limit', {
      p_key_hash: crypto.createHash('sha256').update(key).digest('hex'),
      p_window_seconds: windowSeconds, p_max_hits: maxHits,
    });
    this.assertDbOk(error, 'consumeRateLimit');
    return data === true;
  }

  public async issueRegistrationInvitation(email: string, issuedBy: string) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { error } = await this.client.from('portal_registration_invitations').insert({
      token_hash: crypto.createHash('sha256').update(token).digest('hex'),
      email: email.trim().toLowerCase(), expires_at: expiresAt, issued_by: issuedBy,
    });
    this.assertDbOk(error, 'issueRegistrationInvitation');
    return { token, expiresAt };
  }

  public override async createUser(input: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    companyName?: string;
    phone?: string;
    verificationTokenHash: string;
    verificationTokenExpiresAt?: string;
    invitationTokenHash?: string;
  }): Promise<{ user: PortalUserRecord; profile: PortalProfileRecord }> {
    const { data, error } = await this.client.rpc('dti_register_portal_client', {
      p_email: input.email.trim().toLowerCase(), p_password_hash: input.passwordHash,
      p_first_name: input.firstName, p_last_name: input.lastName,
      p_company: input.companyName || '', p_phone: input.phone || '',
      p_verification_hash: input.verificationTokenHash,
      p_verification_expires: input.verificationTokenExpiresAt || new Date(Date.now() + 86400000).toISOString(),
      p_invitation_hash: input.invitationTokenHash || '',
    });
    if (error?.code === 'P0001' || error?.code === '23505') {
      throw Object.assign(new Error('Registration not available'), { code: 'PORTAL_REGISTRATION_UNAVAILABLE' });
    }
    this.assertDbOk(error, 'createUser.atomic');
    if (!data?.user || !data?.profile) throw new DatabaseUnavailableError('Atomic registration returned no account.');
    return { user: mapAuthUserRow(data.user), profile: mapProfileRow(data.profile) };
  }

  public override async getWallet(userId: string): Promise<CreditWalletRecord> {
    const { data, error } = await this.client.from('credit_wallets').select('*').eq('user_id', userId).single();
    this.assertDbOk(error, 'getWallet');
    if (!data) throw new DatabaseUnavailableError('Portal wallet missing');
    return { userId, availableCredits: Number(data.available_credits), usedCredits: Number(data.used_credits),
      pendingCredits: Number(data.pending_credits), expiringCredits: Number(data.expiring_credits), updatedAt: String(data.updated_at) };
  }

  private async consumeAuthToken(kind:string, tokenHash:string, passwordHash?:string, userId?:string) {
    const {data,error}=await this.client.rpc('dti_consume_auth_token',{p_kind:kind,p_token:tokenHash,p_password:passwordHash||null,p_user:userId||null});
    if (error?.code==='23505') return null;
    this.assertDbOk(error,'consumeAuthToken');return data ? mapAuthUserRow(data) : null;
  }
  public override async verifyEmailByTokenHash(tokenHash:string) {return this.consumeAuthToken('verify',tokenHash);}
  public override async setVerificationToken(
    userId: string,
    tokenHash: string,
    expiresAt: string
  ): Promise<void> {
    const { error } = await this.client
      .from('portal_auth_users')
      .update({
        email_verification_token_hash: tokenHash,
        email_verification_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    this.assertDbOk(error, 'setVerificationToken');
  }

  public override async setResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: string
  ): Promise<void> {
    const { error } = await this.client
      .from('portal_auth_users')
      .update({
        password_reset_token_hash: tokenHash,
        password_reset_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    this.assertDbOk(error, 'setResetToken');
  }

  public override async resetPasswordByTokenHash(tokenHash:string,newPasswordHash:string) {return this.consumeAuthToken('reset',tokenHash,newPasswordHash);}
  public override async updatePassword(userId: string, newPasswordHash: string): Promise<void> {
    const { error } = await this.client
      .from('portal_auth_users')
      .update({
        password_hash: newPasswordHash,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    this.assertDbOk(error, 'updatePassword');
  }

  public override async requestEmailChange(
    userId: string,
    newEmail: string,
    tokenHash: string,
    expiresAt: string
  ): Promise<void> {
    const { error } = await this.client
      .from('portal_auth_users')
      .update({
        pending_email: newEmail.trim().toLowerCase(),
        pending_email_token_hash: tokenHash,
        pending_email_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    this.assertDbOk(error, 'requestEmailChange');
  }

  public override async confirmEmailChange(userId:string,tokenHash:string) {return this.consumeAuthToken('email',tokenHash,undefined,userId);}
  public override async requestAccountClosure(
    userId: string,
    reason: string
  ): Promise<PortalUserRecord> {
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from('portal_auth_users')
      .update({
        account_status: 'pending_closure',
        closure_requested_at: now,
        closure_reason: reason,
        updated_at: now,
      })
      .eq('id', userId)
      .select('*')
      .single();
    this.assertDbOk(error, 'requestAccountClosure');
    return mapAuthUserRow(data);
  }

  public override async createSession(input: {
    userId: string;
    tokenHash: string;
    userAgent: string;
    ipAddress: string;
    expiresAt: string;
  }): Promise<PortalSessionRecord> {
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from('portal_sessions')
      .insert({
        user_id: input.userId,
        token_hash: input.tokenHash,
        user_agent: input.userAgent,
        ip_address: input.ipAddress,
        created_at: now,
        last_active_at: now,
        expires_at: input.expiresAt,
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'createSession');
    return mapSessionRow(data);
  }

  public override async findActiveSessionByTokenHash(
    tokenHash: string
  ): Promise<PortalSessionRecord | null> {
    const { data, error } = await this.client
      .from('portal_sessions')
      .select('*')
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    this.assertDbOk(error, 'findActiveSessionByTokenHash');
    return data ? mapSessionRow(data) : null;
  }

  public override async listUserSessions(userId: string): Promise<PortalSessionRecord[]> {
    const { data, error } = await this.client
      .from('portal_sessions')
      .select('*')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    this.assertDbOk(error, 'listUserSessions');
    return (data || []).map(mapSessionRow);
  }

  public override async revokeSessionById(userId: string, sessionId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('portal_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', sessionId)
      .eq('user_id', userId)
      .select('id');
    this.assertDbOk(error, 'revokeSessionById');
    return Boolean(data && data.length > 0);
  }

  public override async revokeSessionByTokenHash(tokenHash: string): Promise<void> {
    const { error } = await this.client
      .from('portal_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('token_hash', tokenHash);
    this.assertDbOk(error, 'revokeSessionByTokenHash');
  }

  public override async revokeOtherUserSessions(
    userId: string,
    keepTokenHash: string
  ): Promise<void> {
    const { error } = await this.client
      .from('portal_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', userId)
      .neq('token_hash', keepTokenHash)
      .is('revoked_at', null);
    this.assertDbOk(error, 'revokeOtherUserSessions');
  }

  public override async revokeAllUserSessions(userId: string): Promise<void> {
    const { error } = await this.client
      .from('portal_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('revoked_at', null);
    this.assertDbOk(error, 'revokeAllUserSessions');
  }

  // -------------------------------------------------------------------------
  // Profile & Billing Addresses (Migration 002)
  // -------------------------------------------------------------------------
  public override async getProfile(userId: string): Promise<PortalProfileRecord | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    this.assertDbOk(error, 'getProfile');
    return data ? mapProfileRow(data) : null;
  }

  public override async updateProfile(
    userId: string,
    patch: Partial<PortalProfileRecord>
  ): Promise<PortalProfileRecord> {
    const existing = await this.getProfile(userId);
    const firstName = patch.firstName ?? existing?.firstName ?? '';
    const lastName = patch.lastName ?? existing?.lastName ?? '';
    const fullName = patch.fullName ?? (`${firstName} ${lastName}`.trim() || existing?.fullName || '');

    const { data, error } = await this.client
      .from('profiles')
      .upsert(
        {
          user_id: userId,
          email: patch.email ?? existing?.email ?? '',
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
          company_name: patch.companyName ?? existing?.companyName ?? '',
          phone: patch.phone ?? existing?.phone ?? '',
          tax_id: patch.taxId ?? existing?.taxId ?? '',
          avatar_url: patch.avatarUrl ?? existing?.avatarUrl ?? '',
          timezone: patch.timezone ?? existing?.timezone ?? 'America/Denver',
          preferred_currency: patch.preferredCurrency ?? existing?.preferredCurrency ?? 'USD',
          notification_preferences:
            patch.notificationPreferences ?? existing?.notificationPreferences,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    this.assertDbOk(error, 'updateProfile');
    return mapProfileRow(data, patch.email ?? existing?.email ?? '');
  }

  public override async listAddresses(userId: string): Promise<ClientAddressRecord[]> {
    const { data, error } = await this.client
      .from('client_addresses')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false });
    this.assertDbOk(error, 'listAddresses');
    return (data || []).map((r: any) => ({
      id: String(r.id),
      userId: String(r.user_id),
      label: String(r.label || 'Primary'),
      line1: String(r.line1 || ''),
      line2: String(r.line2 || ''),
      city: String(r.city || ''),
      stateProvince: String(r.state_province || ''),
      postalCode: String(r.postal_code || ''),
      country: String(r.country || 'United States'),
      isDefault: Boolean(r.is_default),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }));
  }

  public override async upsertAddress(
    userId: string,
    address: Omit<ClientAddressRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<ClientAddressRecord> {
    if (address.isDefault) {
      await this.client
        .from('client_addresses')
        .update({ is_default: false })
        .eq('user_id', userId);
    }

    const now = new Date().toISOString();
    const payload = {
      ...(address.id ? { id: address.id } : {}),
      user_id: userId,
      label: address.label,
      line1: address.line1,
      line2: address.line2 || '',
      city: address.city,
      state_province: address.stateProvince,
      postal_code: address.postalCode,
      country: address.country,
      is_default: Boolean(address.isDefault),
      updated_at: now,
    };

    const { data, error } = await this.client
      .from('client_addresses')
      .upsert(payload)
      .select('*')
      .single();
    this.assertDbOk(error, 'upsertAddress');

    return {
      id: String(data.id),
      userId: String(data.user_id),
      label: String(data.label),
      line1: String(data.line1),
      line2: String(data.line2 || ''),
      city: String(data.city),
      stateProvince: String(data.state_province),
      postalCode: String(data.postal_code),
      country: String(data.country),
      isDefault: Boolean(data.is_default),
      createdAt: String(data.created_at || now),
      updatedAt: String(data.updated_at || data.created_at || now),
    };
  }

  public override async deleteAddress(userId: string, addressId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('client_addresses')
      .delete()
      .eq('id', addressId)
      .eq('user_id', userId)
      .select('id');
    this.assertDbOk(error, 'deleteAddress');
    return Boolean(data && data.length > 0);
  }

  // -------------------------------------------------------------------------
  // Catalog Reads (Supabase with seeded fallback if catalog table unseeded)
  // -------------------------------------------------------------------------
  public override async listCategories(): Promise<ProductCategoryRecord[]> {
    const { data, error } = await this.client
      .from('product_categories')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error || !data || data.length === 0) {
      return super.listCategories();
    }
    return data.map((row: any) => ({
      id: String(row.id),
      slug: String(row.slug),
      name: String(row.name),
      description: String(row.description || ''),
      sortOrder: Number(row.sort_order || 0),
    }));
  }

  public override async listProducts(filters?: {
    categorySlug?: string;
    search?: string;
  }): Promise<ProductRecord[]> {
    const { data: prodRows, error } = await this.client
      .from('products')
      .select('*, product_packages(*)')
      .eq('is_active', true);

    this.assertDbOk(error,'listProducts');
    if (!prodRows?.length) return [];

    const now = new Date().toISOString();
    let items: ProductRecord[] = prodRows.map((p: any) => ({
      id: String(p.id),
      categoryId: String(p.category_id),
      categorySlug: String(p.category_slug || ''),
      slug: String(p.slug),
      name: String(p.name),
      shortDescription: String(p.short_description || ''),
      fullDescription: String(p.full_description || ''),
      sampleDeliverables: Array.isArray(p.sample_deliverables)
        ? p.sample_deliverables
        : Array.isArray(p.deliverables)
        ? p.deliverables
        : [],
      requiredClientMaterials: Array.isArray(p.required_client_materials)
        ? p.required_client_materials
        : [],
      termsSummary: String(p.terms_summary || 'Subject to Formal DESTRIA TECH INC Commercial Proposal'),
      faqs: Array.isArray(p.faqs) ? p.faqs : Array.isArray(p.faq) ? p.faq : [],
      isFeatured: Boolean(p.is_featured),
      isActive: Boolean(p.is_active),
      createdAt: String(p.created_at || now),
      updatedAt: String(p.updated_at || p.created_at || now),
      packages: (Array.isArray(p.product_packages) ? p.product_packages : []).map((pkg: any) => ({
        id: String(pkg.id),
        productId: String(pkg.product_id),
        name: String(pkg.name),
        tierCode: String(pkg.tier_code || 'standard'),
        priceUsdMinor: Number(pkg.price_usd_minor || 0),
        pricePhpMinor: Number(pkg.price_php_minor || 0),
        isCustomQuote: Boolean(pkg.is_custom_quote),
        billingType: pkg.billing_type || 'one_time',
        creditsIncluded: Number(pkg.credits_included || 0),
        turnaroundLabel: String(pkg.turnaround_label || '5-7 Business Days'),
        validityDays: pkg.validity_days ? Number(pkg.validity_days) : undefined,
        revisionLimit: Number(pkg.revision_limit ?? 2),
        usageLimits: String(pkg.usage_limits || ''),
        deliveryConditions: String(pkg.delivery_conditions || ''),
        supportLevel: String(pkg.support_level || 'Standard'),
        features: Array.isArray(pkg.features) ? pkg.features : [],
        isPopular: Boolean(pkg.is_popular),
        isIllustrativePricing: Boolean(pkg.is_illustrative_pricing ?? true),
      })),
    }));

    if (filters?.categorySlug && filters.categorySlug !== 'all') {
      items = items.filter((p) => p.categorySlug === filters.categorySlug);
    }
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q) ||
          p.fullDescription.toLowerCase().includes(q)
      );
    }
    return items;
  }

  public override async getProductBySlug(slug: string): Promise<ProductRecord | null> {
    const products = await this.listProducts();
    return products.find((p) => p.slug === slug) || null;
  }

  public override async getPackageById(packageId:string) {
    for (const product of await this.listProducts()) {
      const pkg=product.packages.find(p=>p.id===packageId);if(pkg) return {product,pkg};
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Custom Inquiries & Approved Proposals (Migration 003)
  // -------------------------------------------------------------------------
  public override async createCustomInquiry(
    input: Omit<CustomPackageInquiryRecord, 'id' | 'referenceNumber' | 'status' | 'createdAt'>
  ): Promise<CustomPackageInquiryRecord> {
    const referenceNumber = `DTI-INQ-${new Date().getFullYear()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const { data, error } = await this.client
      .from('custom_package_inquiries')
      .insert({
        reference_code: referenceNumber,
        user_id: input.userId,
        company_name: input.companyName || null,
        requested_service: JSON.stringify({
          contactPerson: input.contactPerson,
          email: input.email,
          requiredServices: input.requiredServices,
          estimatedMonthlyVolume: input.estimatedMonthlyVolume,
          supportingFileIds: input.supportingFileIds,
        }),
        project_goals: input.projectDescription,
        budget_range: input.budgetRange || null,
        preferred_timeline: input.expectedSchedule || null,
        status: 'received',
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'createCustomInquiry');
    return {
      id: String(data.id),
      referenceNumber: String(data.reference_code),
      userId: String(data.user_id),
      companyName: String(data.company_name || ''),
      contactPerson: input.contactPerson,
      email: input.email,
      requiredServices: input.requiredServices,
      estimatedMonthlyVolume: input.estimatedMonthlyVolume,
      projectDescription: String(data.project_goals),
      budgetRange: String(data.budget_range || ''),
      expectedSchedule: String(data.preferred_timeline || ''),
      supportingFileIds: input.supportingFileIds,
      status: 'received',
      createdAt: String(data.created_at),
    };
  }

  public override async listCustomInquiries(userId: string): Promise<CustomPackageInquiryRecord[]> {
    const { data, error } = await this.client
      .from('custom_package_inquiries')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    this.assertDbOk(error, 'listCustomInquiries');
    return (data || []).map((r: any) => {
      let meta: any = {};
      try {
        meta = JSON.parse(String(r.requested_service || '{}'));
      } catch {
        meta = { requiredServices: r.requested_service ? [String(r.requested_service)] : [] };
      }
      return {
        id: String(r.id),
        referenceNumber: String(r.reference_code),
        userId: String(r.user_id),
        companyName: String(r.company_name || ''),
        contactPerson: String(meta.contactPerson || ''),
        email: String(meta.email || ''),
        requiredServices: Array.isArray(meta.requiredServices) ? meta.requiredServices : [],
        estimatedMonthlyVolume: String(meta.estimatedMonthlyVolume || ''),
        projectDescription: String(r.project_goals || ''),
        budgetRange: String(r.budget_range || ''),
        expectedSchedule: String(r.preferred_timeline || ''),
        supportingFileIds: Array.isArray(meta.supportingFileIds) ? meta.supportingFileIds : [],
        status:
          r.status === 'quoted'
            ? 'quoted'
            : r.status === 'under_review'
            ? 'under_review'
            : 'received',
        createdAt: String(r.created_at),
      };
    });
  }

  public override async createApprovedProposal(input: {
    userId: string;
    inquiryId?: string;
    title: string;
    scopeSummary: string;
    currency: PortalCurrency;
    items: Array<{
      productId: string;
      packageId: string;
      productSlug: string;
      productName: string;
      packageName: string;
      billingType: 'one_time' | 'subscription_monthly' | 'credit_pack';
      quantity: number;
      unitPriceMinor: number;
      creditsAllocated: number;
      revisionLimit: number;
    }>;
    issuedBy?: string;
    expiresInDays?: number;
  }): Promise<ApprovedProposalRecord> {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (input.expiresInDays ?? 30) * 24 * 60 * 60 * 1000
    ).toISOString();
    const mappedItems = input.items.map((item) => ({
      id: crypto.randomUUID(),
      ...item,
      lineTotalMinor: item.unitPriceMinor * item.quantity,
    }));
    const subtotalMinor = mappedItems.reduce((sum, item) => sum + item.lineTotalMinor, 0);
    const proposalNumber = `DTI-PROP-${now.getFullYear()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const { data, error } = await this.client
      .from('approved_proposals')
      .insert({
        proposal_number: proposalNumber,
        user_id: input.userId,
        title: input.title,
        scope_summary: input.scopeSummary,
        currency: input.currency,
        items_json: mappedItems,
        subtotal_minor: subtotalMinor,
        total_minor: subtotalMinor,
        status: 'approved',
        approved_by: input.issuedBy || 'DESTRIA TECH INC Commercial Office',
        approved_at: now.toISOString(),
        expires_at: expiresAt,
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'createApprovedProposal');

    return {
      id: String(data.id),
      proposalNumber: String(data.proposal_number),
      userId: String(data.user_id),
      inquiryId: input.inquiryId,
      title: String(data.title),
      scopeSummary: String(data.scope_summary),
      currency: data.currency === 'PHP' ? 'PHP' : 'USD',
      fxRateSnapshot: USD_TO_PHP_REFERENCE_RATE,
      subtotalMinor: Number(data.subtotal_minor || 0),
      taxMinor: 0,
      totalMinor: Number(data.total_minor || 0),
      status: data.status,
      items: Array.isArray(data.items_json) ? data.items_json : [],
      issuedBy: String(data.approved_by),
      issuedAt: String(data.approved_at),
      expiresAt: String(data.expires_at),
      acceptedOrderId: data.accepted_order_id || undefined,
    };
  }

  public override async listApprovedProposals(userId: string): Promise<ApprovedProposalRecord[]> {
    const { data, error } = await this.client
      .from('approved_proposals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    this.assertDbOk(error, 'listApprovedProposals');
    return (data || []).map((r: any) => ({
      id: String(r.id),
      proposalNumber: String(r.proposal_number),
      userId: String(r.user_id),
      title: String(r.title),
      scopeSummary: String(r.scope_summary),
      currency: r.currency === 'PHP' ? 'PHP' : 'USD',
      fxRateSnapshot: USD_TO_PHP_REFERENCE_RATE,
      subtotalMinor: Number(r.subtotal_minor || 0),
      taxMinor: 0,
      totalMinor: Number(r.total_minor || 0),
      status: r.status,
      items: Array.isArray(r.items_json) ? r.items_json : [],
      issuedBy: String(r.approved_by),
      issuedAt: String(r.approved_at),
      expiresAt: String(r.expires_at),
      acceptedOrderId: r.accepted_order_id || undefined,
    }));
  }

  public override async getApprovedProposalById(
    userId: string,
    proposalId: string
  ): Promise<ApprovedProposalRecord | null> {
    const { data, error } = await this.client
      .from('approved_proposals')
      .select('*')
      .eq('id', proposalId)
      .eq('user_id', userId)
      .maybeSingle();
    this.assertDbOk(error, 'getApprovedProposalById');
    if (!data) return null;
    return {
      id: String(data.id),
      proposalNumber: String(data.proposal_number),
      userId: String(data.user_id),
      title: String(data.title),
      scopeSummary: String(data.scope_summary),
      currency: data.currency === 'PHP' ? 'PHP' : 'USD',
      fxRateSnapshot: USD_TO_PHP_REFERENCE_RATE,
      subtotalMinor: Number(data.subtotal_minor || 0),
      taxMinor: 0,
      totalMinor: Number(data.total_minor || 0),
      status: data.status,
      items: Array.isArray(data.items_json) ? data.items_json : [],
      issuedBy: String(data.approved_by),
      issuedAt: String(data.approved_at),
      expiresAt: String(data.expires_at),
      acceptedOrderId: data.accepted_order_id || undefined,
    };
  }

  public override async markProposalAccepted(
    userId: string,
    proposalId: string,
    orderId: string
  ): Promise<ApprovedProposalRecord | null> {
    const { data, error } = await this.client
      .from('approved_proposals')
      .update({
        status: 'accepted',
        accepted_order_id: orderId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', proposalId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    this.assertDbOk(error, 'markProposalAccepted');
    if (!data) return null;
    return this.getApprovedProposalById(userId, proposalId);
  }

  // -------------------------------------------------------------------------
  // Durable Private File Storage (Supabase Storage + project_attachments)
  // -------------------------------------------------------------------------
  public override async saveAttachment(
    record: Omit<ProjectAttachmentRecord, 'id' | 'uploadedAt'>,
    buffer: Buffer
  ): Promise<ProjectAttachmentRecord> {
    const storagePath = `${record.userId}/${record.storedFileName}`;
    const { error: uploadErr } = await this.client.storage
      .from(this.storageBucket)
      .upload(storagePath, buffer, {
        contentType: record.mimeType,
        upsert: false,
      });
    this.assertDbOk(uploadErr, 'saveAttachment.storageUpload');

    const { data, error } = await this.client
      .from('project_attachments')
      .insert({
        user_id: record.userId,
        project_id: record.projectId || null,
        order_id: record.orderId || null,
        ticket_id: record.ticketId || null,
        file_name: record.fileName,
        storage_path: storagePath,
        mime_type: record.mimeType,
        extension: record.extension,
        size_bytes: record.sizeBytes,
        category: record.category,
        version: record.version,
        uploaded_by_role: record.uploadedByRole,
        scan_status: record.scanStatus || 'quarantined_unscanned',
        quarantine_reason: record.quarantineReason || null,
        content_sha256: record.contentSha256 || null,
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'saveAttachment.dbInsert');

    return {
      id: String(data.id),
      userId: String(data.user_id),
      projectId: data.project_id || undefined,
      orderId: data.order_id || undefined,
      ticketId: data.ticket_id || undefined,
      fileName: String(data.file_name),
      storedFileName: String(data.storage_path),
      mimeType: String(data.mime_type),
      extension: String(data.extension),
      sizeBytes: Number(data.size_bytes),
      category: data.category,
      version: Number(data.version || 1),
      uploadedByRole: data.uploaded_by_role || 'client',
      scanStatus: data.scan_status || 'quarantined_unscanned',
      quarantineReason: data.quarantine_reason || undefined,
      contentSha256: data.content_sha256 || undefined,
      uploadedAt: String(data.uploaded_at || data.created_at),
    };
  }

  public override async listAttachments(
    userId: string,
    projectId?: string
  ): Promise<ProjectAttachmentRecord[]> {
    let query = this.client
      .from('project_attachments')
      .select('*')
      .eq('user_id', userId)
      .order('uploaded_at', { ascending: false });
    if (projectId) {
      query = query.eq('project_id', projectId);
    }
    const { data, error } = await query;
    this.assertDbOk(error, 'listAttachments');
    return (data || []).map((r: any) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id || undefined,
      orderId: r.order_id || undefined,
      ticketId: r.ticket_id || undefined,
      fileName: String(r.file_name),
      storedFileName: String(r.storage_path),
      mimeType: String(r.mime_type),
      extension: String(r.extension),
      sizeBytes: Number(r.size_bytes),
      category: r.category,
      version: Number(r.version || 1),
      uploadedByRole: r.uploaded_by_role || 'client',
      scanStatus: r.scan_status || 'quarantined_unscanned',
      quarantineReason: r.quarantine_reason || undefined,
      contentSha256: r.content_sha256 || undefined,
      uploadedAt: String(r.uploaded_at || r.created_at),
    }));
  }

  public override async getAttachmentById(
    userId: string,
    fileId: string
  ): Promise<{ record: ProjectAttachmentRecord; buffer: Buffer } | null> {
    const { data, error } = await this.client
      .from('project_attachments')
      .select('*')
      .eq('id', fileId)
      .eq('user_id', userId)
      .maybeSingle();
    this.assertDbOk(error, 'getAttachmentById.select');
    if (!data) return null;

    const { data: blob, error: dlErr } = await this.client.storage
      .from(this.storageBucket)
      .download(String(data.storage_path));
    this.assertDbOk(dlErr, 'getAttachmentById.storageDownload');
    if (!blob) return null;

    const buffer = Buffer.from(await blob.arrayBuffer());
    if (data.scan_status === 'clean' && (!data.content_sha256 ||
      crypto.createHash('sha256').update(buffer).digest('hex') !== data.content_sha256)) {
      throw new DatabaseUnavailableError('Attachment integrity verification failed; retrieval blocked.');
    }
    return {
      record: {
        id: String(data.id),
        userId: String(data.user_id),
        projectId: data.project_id || undefined,
        orderId: data.order_id || undefined,
        ticketId: data.ticket_id || undefined,
        fileName: String(data.file_name),
        storedFileName: String(data.storage_path),
        mimeType: String(data.mime_type),
        extension: String(data.extension),
        sizeBytes: Number(data.size_bytes),
        category: data.category,
        version: Number(data.version || 1),
        uploadedByRole: data.uploaded_by_role || 'client',
        scanStatus: data.scan_status || 'quarantined_unscanned',
        quarantineReason: data.quarantine_reason || undefined,
        contentSha256: data.content_sha256 || undefined,
        uploadedAt: String(data.uploaded_at || data.created_at),
      },
      buffer,
    };
  }

  // -------------------------------------------------------------------------
  // Durable Notifications & Activity Logs (Migration 002)
  // -------------------------------------------------------------------------
  public override async listNotifications(userId: string): Promise<NotificationRecord[]> {
    const { data, error } = await this.client
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    this.assertDbOk(error, 'listNotifications');
    return (data || []).map((r: any) => ({
      id: String(r.id),
      userId: String(r.user_id),
      type: r.type,
      title: String(r.title),
      body: String(r.body),
      linkPath: r.link_path || undefined,
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    }));
  }

  public override async addNotification(
    input: Omit<NotificationRecord, 'id' | 'isRead' | 'createdAt'>
  ): Promise<NotificationRecord> {
    const { data, error } = await this.client
      .from('notifications')
      .insert({
        user_id: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        link_path: input.linkPath || '/portal/dashboard',
        is_read: false,
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'addNotification');
    return {
      id: String(data.id),
      userId: String(data.user_id),
      type: data.type,
      title: String(data.title),
      body: String(data.body),
      linkPath: data.link_path || undefined,
      isRead: Boolean(data.is_read),
      createdAt: String(data.created_at),
    };
  }

  public override async markNotificationRead(
    userId: string,
    notificationId: string
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select('id');
    this.assertDbOk(error, 'markNotificationRead');
    return Boolean(data && data.length > 0);
  }

  public override async markAllNotificationsRead(userId: string): Promise<void> {
    const { error } = await this.client
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    this.assertDbOk(error, 'markAllNotificationsRead');
  }

  public override async listActivities(
    userId: string,
    limit = 30
  ): Promise<ClientActivityLogRecord[]> {
    const { data, error } = await this.client
      .from('client_activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    this.assertDbOk(error, 'listActivities');
    return (data || []).map((r: any) => ({
      id: String(r.id),
      userId: String(r.user_id),
      eventType: String(r.event_type || r.action || 'activity'),
      title: String(r.title || r.action || 'Portal Activity'),
      detail: String(r.detail || r.summary || ''),
      relatedPath: r.related_path || undefined,
      createdAt: String(r.created_at),
    }));
  }

  public override async addActivity(
    input: Omit<ClientActivityLogRecord, 'id' | 'createdAt'>
  ): Promise<ClientActivityLogRecord> {
    const { data, error } = await this.client
      .from('client_activity_logs')
      .insert({
        user_id: input.userId,
        event_type: input.eventType,
        title: input.title,
        detail: input.detail,
        related_path: input.relatedPath || null,
      })
      .select('*')
      .single();
    this.assertDbOk(error, 'addActivity');
    return {
      id: String(data.id),
      userId: String(data.user_id),
      eventType: String(data.event_type || input.eventType),
      title: String(data.title || input.title),
      detail: String(data.detail || input.detail),
      relatedPath: data.related_path || undefined,
      createdAt: String(data.created_at),
    };
  }

  // -------------------------------------------------------------------------
  // Enterprise Payment Lifecycle, Refunds & Quarantine Controls (Migration 005)
  // -------------------------------------------------------------------------
  private mapProject(r:any):ProjectRecord {
    return {id:String(r.id),referenceNumber:r.reference_number,userId:String(r.user_id),orderId:r.order_id||undefined,
      orderNumber:r.orders?.order_number||undefined,serviceName:r.service_name,title:r.title,description:r.description,objectives:r.objectives,
      preferredStyle:r.preferred_style,brandRequirements:r.brand_requirements,targetAudience:r.target_audience,
      deliverableRequirements:r.deliverable_requirements,requestedDeadline:r.requested_deadline,assignedCoordinator:r.assigned_coordinator,
      assignedTeam:r.assigned_team,currentStage:r.current_stage,progressPercent:Number(r.progress_percent),revisionLimit:Number(r.revision_limit),
      revisionsUsed:Number(r.revisions_used),approvalHistory:r.approval_history||[],createdAt:String(r.created_at),updatedAt:String(r.updated_at)};
  }
  public override async listProjects(userId:string) {
    const {data,error}=await this.client.from('projects').select('*,orders(order_number)').eq('user_id',userId).order('updated_at',{ascending:false});
    this.assertDbOk(error,'listProjects');return (data||[]).map(r=>this.mapProject(r));
  }
  public override async getProjectDetail(userId:string,projectId:string): ReturnType<PortalRepository['getProjectDetail']> {
    const {data,error}=await this.client.from('projects').select('*,orders(order_number)').eq('id',projectId).eq('user_id',userId).maybeSingle();
    this.assertDbOk(error,'getProjectDetail');if(!data)return null;
    const [milestones,messages,deliverables,revisions,attachments]=await Promise.all([
      this.client.from('project_milestones').select('*').eq('project_id',projectId).order('sort_order'),
      this.client.from('project_messages').select('*').eq('project_id',projectId).eq('user_id',userId).eq('is_internal',false).order('created_at'),
      this.client.from('project_deliverables').select('*').eq('project_id',projectId).eq('user_id',userId),
      this.client.from('revision_requests').select('*').eq('project_id',projectId).eq('user_id',userId),
      this.listAttachments(userId,projectId)
    ]);
    for(const r of [milestones,messages,deliverables,revisions])this.assertDbOk(r.error,'getProjectDetail.children');
    return {project:this.mapProject(data),attachments,
      milestones:(milestones.data||[]).map(r=>({id:r.id,projectId:r.project_id,stageKey:r.stage_key,title:r.title,status:r.status,completedAt:r.completed_at||undefined,sortOrder:r.sort_order})),
      messages:(messages.data||[]).map(r=>({id:r.id,projectId:r.project_id,userId:r.user_id,senderRole:r.sender_role,senderName:r.sender_name,body:r.body,attachmentIds:r.attachment_ids||[],isInternal:false,isRead:r.is_read,createdAt:r.created_at})),
      deliverables:(deliverables.data||[]).map(r=>({id:r.id,projectId:r.project_id,userId:r.user_id,title:r.title,description:r.description,fileId:r.file_id,version:r.version,status:r.status,approvedAt:r.approved_at||undefined,createdAt:r.created_at})),
      revisions:(revisions.data||[]).map(r=>({id:r.id,revisionNumber:r.revision_number,projectId:r.project_id,userId:r.user_id,deliverableId:r.deliverable_id||undefined,description:r.description,attachmentIds:r.attachment_ids||[],status:r.status,teamResponse:r.team_response||undefined,createdAt:r.created_at,updatedAt:r.updated_at}))};
  }
  private mapSubscription(r:any):SubscriptionRecord{return {id:r.id,userId:r.user_id,orderId:r.order_id||undefined,productId:r.product_id,packageId:r.package_id,
    planName:r.plan_name,status:r.status,currency:r.currency,amountMinor:Number(r.amount_minor),creditsPerCycle:Number(r.credits_per_cycle),inclusions:r.inclusions||[],
    currentPeriodStart:r.current_period_start||undefined,currentPeriodEnd:r.current_period_end||undefined,cancelRequestedAt:r.cancel_requested_at||undefined,
    provider:r.provider||undefined,createdAt:r.created_at,updatedAt:r.updated_at};}
  public override async listSubscriptions(userId:string){const {data,error}=await this.client.from('subscriptions').select('*').eq('user_id',userId);
    this.assertDbOk(error,'listSubscriptions');return (data||[]).map(r=>this.mapSubscription(r));}
  public override async requestSubscriptionCancel(userId:string,subscriptionId:string){const {data,error}=await this.client.from('subscriptions')
    .update({cancel_requested_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',subscriptionId).eq('user_id',userId).select('*').maybeSingle();
    this.assertDbOk(error,'requestSubscriptionCancel');return data?this.mapSubscription(data):null;}
  private mapPayment(data:any,orderNumber=''): PaymentRecord {
    return {id:String(data.id),orderId:String(data.order_id),orderNumber,userId:String(data.user_id),provider:data.provider,
      environment:data.environment,amountMinor:Number(data.amount_minor),currency:data.currency,status:data.status,
      providerTransactionId:data.provider_transaction_id || undefined,checkoutUrl:data.checkout_url || undefined,
      idempotencyKey:String(data.idempotency_key),failureReason:data.failure_reason || undefined,refundedMinor:Number(data.refunded_minor || 0),
      createdAt:String(data.created_at),updatedAt:String(data.updated_at)};
  }
  private mapInvoice(data:any,orderNumber=''): InvoiceRecord {
    return {id:String(data.id),invoiceNumber:String(data.invoice_number),orderId:String(data.order_id),orderNumber,userId:String(data.user_id),
      currency:data.currency,subtotalMinor:Number(data.subtotal_minor),discountMinor:Number(data.discount_minor),taxMinor:Number(data.tax_minor),
      totalMinor:Number(data.total_minor),paymentStatus:data.payment_status,issuingCompany:data.issuing_company,clientBilling:data.client_billing,
      lineItems:data.line_items,issuedAt:String(data.issued_at),dueAt:String(data.due_at)};
  }
  private async mapOrder(data:any):Promise<OrderRecord> {
    const {data:items,error}=await this.client.from('order_items').select('*').eq('order_id',data.id);
    this.assertDbOk(error,'mapOrder.items');
    return {id:String(data.id),orderNumber:String(data.order_number),userId:String(data.user_id),currency:data.currency,
      fxRateSnapshot:Number(data.fx_rate_snapshot),subtotalMinor:Number(data.subtotal_minor),discountCode:data.discount_code||undefined,
      discountMinor:Number(data.discount_minor),taxMinor:Number(data.tax_minor),totalMinor:Number(data.total_minor),paymentProvider:data.payment_provider,
      paymentStatus:data.payment_status,fulfillmentStatus:data.fulfillment_status,paymentReference:data.payment_reference||undefined,
      billingDetails:data.billing_details,projectRequirements:data.project_requirements||undefined,cancellationRequested:data.cancellation_requested,
      cancellationReason:data.cancellation_reason||undefined,idempotencyKey:data.idempotency_key||undefined,timeline:data.timeline||[],
      createdAt:String(data.created_at),updatedAt:String(data.updated_at),items:(items||[]).map(r=>({id:String(r.id),orderId:String(r.order_id),
        productId:String(r.product_id),packageId:String(r.package_id),productSlug:r.product_slug,productName:r.product_name,packageName:r.package_name,
        billingType:r.billing_type,quantity:Number(r.quantity),unitPriceMinor:Number(r.unit_price_minor),lineTotalMinor:Number(r.line_total_minor),
        creditsAllocated:Number(r.credits_allocated),revisionLimit:Number(r.revision_limit)}))};
  }
  public override async createOrder(input:Parameters<PortalRepository['createOrder']>[0]) {
    if (!input.approvedProposalId) throw new Error('Durable settlement requires approved proposal.');
    const {data,error}=await this.client.rpc('dti_checkout_proposal',{p:input,p_issuer:{
      name:corporateIdentity.legalName,registrationNo:corporateIdentity.networkName,address:corporateIdentity.headquarters.fullAddress,email:corporateIdentity.contact.email}});
    this.assertDbOk(error,'createOrder.atomic');
    const order=await this.mapOrder(data.order);return {order,invoice:this.mapInvoice(data.invoice,order.orderNumber),payment:this.mapPayment(data.payment,order.orderNumber),created:Boolean(data.created)};
  }
  public override async listOrders(userId:string) {const {data,error}=await this.client.from('orders').select('*').eq('user_id',userId).order('created_at',{ascending:false});this.assertDbOk(error,'listOrders');return Promise.all((data||[]).map(r=>this.mapOrder(r)));}
  public override async getOrderById(userId:string,orderId:string) {const {data,error}=await this.client.from('orders').select('*').eq('user_id',userId).eq('id',orderId).maybeSingle();this.assertDbOk(error,'getOrderById');return data?this.mapOrder(data):null;}
  public override async requestOrderCancellation(userId:string,orderId:string,reason:string) {
    const {data,error}=await this.client.from('orders').update({cancellation_requested:true,cancellation_reason:reason,updated_at:new Date().toISOString()}).eq('id',orderId).eq('user_id',userId).select('*').maybeSingle();
    this.assertDbOk(error,'requestOrderCancellation');return data?this.mapOrder(data):null;
  }
  public override async getOrderByIdInternal(orderId:string) {const {data,error}=await this.client.from('orders').select('*').eq('id',orderId).maybeSingle();this.assertDbOk(error,'getOrderByIdInternal');return data?this.mapOrder(data):null;}
  public override async findOrderByIdempotencyKey(userId:string,key:string) {const {data,error}=await this.client.from('orders').select('*').eq('user_id',userId).eq('idempotency_key',key).maybeSingle();this.assertDbOk(error,'findOrderByIdempotencyKey');return data?this.mapOrder(data):null;}
  public override async listPayments(userId:string) {const {data,error}=await this.client.from('payments').select('*,orders(order_number)').eq('user_id',userId);this.assertDbOk(error,'listPayments');return (data||[]).map(r=>this.mapPayment(r,r.orders?.order_number||''));}
  public override async listInvoices(userId:string) {const {data,error}=await this.client.from('invoices').select('*,orders(order_number)').eq('user_id',userId);this.assertDbOk(error,'listInvoices');return (data||[]).map(r=>this.mapInvoice(r,r.orders?.order_number||''));}
  public override async getInvoiceById(userId:string,invoiceId:string) {const {data,error}=await this.client.from('invoices').select('*,orders(order_number)').eq('user_id',userId).eq('id',invoiceId).maybeSingle();this.assertDbOk(error,'getInvoiceById');return data?this.mapInvoice(data,data.orders?.order_number||''):null;}
  public override async getPaymentByIdInternal(paymentId:string) {const {data,error}=await this.client.from('payments').select('*,orders(order_number)').eq('id',paymentId).maybeSingle();this.assertDbOk(error,'getPaymentByIdInternal');return data?this.mapPayment(data,data.orders?.order_number||''):null;}
  public override async recordWebhookAndConfirmPayment(input:Parameters<PortalRepository['recordWebhookAndConfirmPayment']>[0]) {
    const {data,error}=await this.client.rpc('dti_confirm_payment_event',{p:input});this.assertDbOk(error,'paymentWebhook.atomic');
    return {deduplicated:Boolean(data.deduplicated),order:(await this.getOrderByIdInternal(String(data.orderId)))||undefined,creditsAllocated:Number(data.creditsAllocated)};
  }
  public override async updatePaymentInitiation(
    paymentId: string,
    patch: {
      providerTransactionId?: string;
      checkoutUrl?: string;
      environment: 'disabled' | 'sandbox' | 'live';
      status?: PaymentStatus;
      failureReason?: string;
    }
  ): Promise<PaymentRecord | null> {
    const updatePayload: Record<string, unknown> = {
      environment: patch.environment,
      updated_at: new Date().toISOString(),
    };
    if (patch.providerTransactionId) updatePayload.provider_transaction_id = patch.providerTransactionId;
    if (patch.checkoutUrl !== undefined) updatePayload.checkout_url = patch.checkoutUrl;
    if (patch.status) updatePayload.status = patch.status;
    if (patch.failureReason !== undefined) updatePayload.failure_reason = patch.failureReason;

    const { data, error } = await this.client
      .from('payments')
      .update(updatePayload)
      .eq('id', paymentId)
      .select('*')
      .maybeSingle();
    this.assertDbOk(error, 'updatePaymentInitiation');
    if (!data) return null;
    return this.getPaymentByIdInternal(paymentId);
  }

  private mapRefund(row: any): PaymentRefundRecord {
    return { id:String(row.id), paymentId:String(row.payment_id), orderId:String(row.order_id), provider:row.provider,
      providerTransactionId:row.provider_transaction_id || undefined, providerRefundId:row.provider_refund_id || undefined,
      amountMinor:Number(row.amount_minor),currency:row.currency,reason:String(row.reason),status:row.status,
      idempotencyKey:String(row.idempotency_key),requestedBy:String(row.requested_by),approvedBy:row.approved_by || undefined,
      createdAt:String(row.created_at),updatedAt:String(row.updated_at) };
  }
  public async reserveAuthorizedRefund(input: Parameters<NonNullable<PortalRepository['reserveAuthorizedRefund']>>[0]) {
    const {data,error}=await this.client.rpc('dti_reserve_refund',{p:input});
    this.assertDbOk(error,'reserveAuthorizedRefund');
    return {refund:this.mapRefund(data.refund),created:Boolean(data.created)};
  }
  public override async recordAuthorizedRefund(input: Parameters<NonNullable<PortalRepository['recordAuthorizedRefund']>>[0]) {
    const {data,error}=await this.client.rpc('dti_finalize_refund',{p:input});
    this.assertDbOk(error,'recordAuthorizedRefund.atomic');
    return {refund:this.mapRefund(data.refund),payment:(await this.getPaymentByIdInternal(input.paymentId)) || undefined,
      deduplicated:Boolean(data.deduplicated)};
  }
  private mapCredit(row:any): CreditTransactionRecord {
    return {id:String(row.id),userId:String(row.user_id), transactionType:row.transaction_type,amount:Number(row.amount),
      balanceAfter:Number(row.balance_after),relatedOrderId:row.related_order_id || undefined,
      relatedProjectId:row.related_project_id || undefined,description:String(row.description),
      idempotencyKey:row.idempotency_key || undefined,createdAt:String(row.created_at)};
  }
  public override async listCreditTransactions(userId:string): Promise<CreditTransactionRecord[]> {
    const {data,error}=await this.client.from('credit_transactions').select('*').eq('user_id',userId).order('created_at',{ascending:false});
    this.assertDbOk(error,'listCreditTransactions');return (data || []).map(row=>this.mapCredit(row));
  }
  public override async applyCreditLedgerEntry(input:{userId:string;transactionType:CreditTransactionType;amount:number;description:string;relatedOrderId?:string;relatedProjectId?:string;idempotencyKey?:string}) {
    if (!input.idempotencyKey) throw new Error('Durable credit mutation requires an idempotency key.');
    const {data,error}=await this.client.rpc('dti_credit_ledger',{p_user:input.userId,p_kind:input.transactionType,p_amount:input.amount,
      p_description:input.description,p_order:input.relatedOrderId || null,p_project:input.relatedProjectId || null,p_key:input.idempotencyKey});
    this.assertDbOk(error,'applyCreditLedgerEntry.atomic');const w=data.wallet;
    return {wallet:{userId:input.userId,availableCredits:Number(w.available_credits),usedCredits:Number(w.used_credits),
      pendingCredits:Number(w.pending_credits),expiringCredits:Number(w.expiring_credits),updatedAt:String(w.updated_at)},transaction:this.mapCredit(data.transaction)};
  }

  public override async listRefundsByPaymentId(paymentId: string): Promise<PaymentRefundRecord[]> {
    const { data, error } = await this.client
      .from('portal_payment_refunds')
      .select('*')
      .eq('payment_id', paymentId)
      .order('created_at', { ascending: false });
    this.assertDbOk(error, 'listRefundsByPaymentId');
    return (data || []).map((row: any) => ({
      id: String(row.id),
      paymentId: String(row.payment_id),
      orderId: String(row.order_id),
      provider: row.provider as PaymentProviderId,
      providerTransactionId: row.provider_transaction_id || undefined,
      providerRefundId: row.provider_refund_id || undefined,
      amountMinor: Number(row.amount_minor),
      currency: row.currency as PortalCurrency,
      reason: String(row.reason),
      status: row.status as 'pending' | 'succeeded' | 'failed',
      idempotencyKey: String(row.idempotency_key),
      requestedBy: String(row.requested_by),
      approvedBy: row.approved_by || undefined,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at || row.created_at),
    }));
  }

  public async rescanAttachment(fileId:string):Promise<ProjectAttachmentRecord|null> {
    const {data,error}=await this.client.from('project_attachments').select('id,user_id,content_sha256,scan_status').eq('id',fileId).maybeSingle();
    this.assertDbOk(error,'rescanAttachment.lookup');if(!data)return null;
    const stored=await this.getAttachmentById(String(data.user_id),fileId);
    if(!stored)return null;
    const actual=crypto.createHash('sha256').update(stored.buffer).digest('hex');
    if(!data.content_sha256 || actual!==data.content_sha256) return this.updateAttachmentScanStatus(fileId,'flagged','File integrity mismatch or missing original digest.');
    const verdict=await scanPortalUpload(stored.buffer);
    // A failed scanner never releases a file; retain prior flagged verdict.
    if (data.scan_status==='flagged' && verdict.status!=='flagged') return stored.record;
    const {data:changed,error:writeError}=await this.client.from('project_attachments')
      .update({scan_status:verdict.status,quarantine_reason:verdict.reason||null})
      .eq('id',fileId).eq('content_sha256',actual).eq('scan_status',data.scan_status).select('id').maybeSingle();
    this.assertDbOk(writeError,'rescanAttachment.verdict');
    if(!changed) throw new DatabaseUnavailableError('File changed during scan; retry required.');
    return {...stored.record,scanStatus:verdict.status,quarantineReason:verdict.reason};
  }

  public override async updateAttachmentScanStatus(
    fileId: string,
    scanStatus: FileScanStatus,
    quarantineReason?: string
  ): Promise<ProjectAttachmentRecord | null> {
    const { data, error } = await this.client
      .from('project_attachments')
      .update({
        scan_status: scanStatus,
        quarantine_reason:
          scanStatus === 'clean'
            ? null
            : quarantineReason ||
              (scanStatus === 'flagged'
                ? 'Flagged by security screening.'
                : 'Pending security screening.'),
      })
      .eq('id', fileId)
      .select('*')
      .maybeSingle();
    this.assertDbOk(error, 'updateAttachmentScanStatus');
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      projectId: data.project_id || undefined,
      orderId: data.order_id || undefined,
      ticketId: data.ticket_id || undefined,
      fileName: String(data.file_name),
      storedFileName: String(data.storage_path),
      mimeType: String(data.mime_type),
      extension: String(data.extension),
      sizeBytes: Number(data.size_bytes),
      category: data.category,
      version: Number(data.version || 1),
      uploadedByRole: data.uploaded_by_role || 'client',
      scanStatus: (data.scan_status || 'quarantined_unscanned') as FileScanStatus,
      quarantineReason: data.quarantine_reason || undefined,
      contentSha256: data.content_sha256 || undefined,
      uploadedAt: String(data.uploaded_at || data.created_at),
    };
  }
}
