-- Recovery 006: normalized appointment intervals, atomic credit ledger, durable refund reservation.
-- No customer rows removed. If existing active appointments overlap, migration fails
-- atomically: reconcile actual calendar records before applying to a live database.
BEGIN;
ALTER TABLE public.consultation_appointments ADD COLUMN IF NOT EXISTS booked_utc_range tstzrange;

CREATE OR REPLACE FUNCTION public.dti_appointment_range(p_date date,p_slot text,p_timezone text)
RETURNS tstzrange LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE parts text[]; wall_start timestamp; wall_end timestamp; start_at timestamptz; end_at timestamptz;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone) THEN
    RAISE EXCEPTION 'Invalid appointment timezone' USING ERRCODE='22023';
  END IF;
  parts := regexp_match(p_slot,'^([0-9]{1,2}:[0-9]{2} [AP]M) - ([0-9]{1,2}:[0-9]{2} [AP]M)$');
  IF parts IS NULL THEN RAISE EXCEPTION 'Invalid appointment slot' USING ERRCODE='22023'; END IF;
  wall_start := p_date + parts[1]::time; wall_end := p_date + parts[2]::time;
  start_at := wall_start AT TIME ZONE p_timezone; end_at := wall_end AT TIME ZONE p_timezone;
  IF (start_at AT TIME ZONE p_timezone) <> wall_start OR (end_at AT TIME ZONE p_timezone) <> wall_end
     OR end_at <= start_at OR end_at-start_at <> interval '30 minutes'
     OR EXISTS(SELECT 1 FROM unnest(ARRAY[interval '-2 hours',interval '-1 hour',interval '-30 minutes',
       interval '30 minutes',interval '1 hour',interval '2 hours']) AS offset_delta
       WHERE ((start_at+offset_delta) AT TIME ZONE p_timezone)=wall_start
          OR ((end_at+offset_delta) AT TIME ZONE p_timezone)=wall_end) THEN
    RAISE EXCEPTION 'Nonexistent, ambiguous or invalid appointment interval' USING ERRCODE='22023';
  END IF;
  RETURN tstzrange(start_at,end_at,'[)');
END $$;
CREATE OR REPLACE FUNCTION public.dti_normalize_appointment()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  NEW.booked_utc_range := public.dti_appointment_range(NEW.scheduled_date,NEW.scheduled_time_slot,NEW.client_timezone);
  NEW.duration_minutes := 30;
  NEW.utc_scheduled_at := to_char(lower(NEW.booked_utc_range) AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI') ||
    ' UTC - ' || to_char(upper(NEW.booked_utc_range) AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI') || ' UTC';
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS dti_normalize_appointment ON public.consultation_appointments;
CREATE TRIGGER dti_normalize_appointment BEFORE INSERT OR UPDATE OF scheduled_date,scheduled_time_slot,client_timezone,booked_utc_range,utc_scheduled_at,duration_minutes
ON public.consultation_appointments FOR EACH ROW EXECUTE FUNCTION public.dti_normalize_appointment();
UPDATE public.consultation_appointments SET scheduled_date=scheduled_date WHERE booked_utc_range IS NULL;
ALTER TABLE public.consultation_appointments ALTER COLUMN booked_utc_range SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='dti_no_overlapping_active_appointments' AND conrelid='public.consultation_appointments'::regclass) THEN
    ALTER TABLE public.consultation_appointments ADD CONSTRAINT dti_no_overlapping_active_appointments
      EXCLUDE USING gist (booked_utc_range WITH &&) WHERE (status IN ('pending_review','confirmed','rescheduled'));
  END IF;
END $$;
-- Legacy wall-clock uniqueness gives false conflicts across timezones. The validated
-- interval exclusion constraint above replaces it, inside this same transaction.
DROP INDEX IF EXISTS public.uq_active_appointment_slot;
CREATE OR REPLACE FUNCTION public.dti_booked_slots(p_date date,p_timezone text,p_slots text[],p_exclude_reference text DEFAULT NULL)
RETURNS text[] LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT coalesce(array_agg(s.slot),ARRAY[]::text[]) FROM unnest(p_slots) AS s(slot)
  WHERE EXISTS(SELECT 1 FROM public.consultation_appointments a
    WHERE a.status IN ('pending_review','confirmed','rescheduled')
      AND (p_exclude_reference IS NULL OR a.reference_code<>p_exclude_reference)
      AND a.booked_utc_range && public.dti_appointment_range(p_date,s.slot,p_timezone))
$$;

CREATE OR REPLACE FUNCTION public.dti_credit_ledger(p_user uuid,p_kind text,p_amount integer,p_description text,
  p_order uuid,p_project uuid,p_key text) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.credit_wallets; t public.credit_transactions;
BEGIN
  IF p_amount=0 OR p_key IS NULL OR trim(p_key)='' THEN RAISE EXCEPTION 'Invalid credit entry'; END IF;
  SELECT * INTO STRICT w FROM public.credit_wallets WHERE user_id=p_user FOR UPDATE;
  SELECT * INTO t FROM public.credit_transactions WHERE idempotency_key=p_key;
  IF FOUND THEN
    IF t.user_id<>p_user OR t.amount<>p_amount OR t.transaction_type<>p_kind OR
      t.related_order_id IS DISTINCT FROM p_order OR t.related_project_id IS DISTINCT FROM p_project THEN
      RAISE EXCEPTION 'Credit idempotency conflict';
    END IF;
    RETURN jsonb_build_object('wallet',to_jsonb(w),'transaction',to_jsonb(t));
  END IF;
  IF p_order IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.orders WHERE id=p_order AND user_id=p_user) THEN RAISE EXCEPTION 'Invalid order owner'; END IF;
  IF p_project IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p_project AND user_id=p_user) THEN RAISE EXCEPTION 'Invalid project owner'; END IF;
  IF w.available_credits+p_amount<0 THEN RAISE EXCEPTION 'Insufficient credits'; END IF;
  UPDATE public.credit_wallets SET available_credits=available_credits+p_amount,
    used_credits=used_credits+greatest(-p_amount,0),updated_at=now() WHERE user_id=p_user RETURNING * INTO w;
  INSERT INTO public.credit_transactions(user_id,transaction_type,amount,balance_after,related_order_id,related_project_id,description,idempotency_key)
    VALUES(p_user,p_kind,p_amount,w.available_credits,p_order,p_project,p_description,p_key) RETURNING * INTO t;
  RETURN jsonb_build_object('wallet',to_jsonb(w),'transaction',to_jsonb(t));
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS dti_unique_provider_refund_reference ON public.portal_payment_refunds(provider,provider_refund_id) WHERE provider_refund_id IS NOT NULL;

-- Reserve before calling a provider. Pending rows count against refundable balance.
CREATE OR REPLACE FUNCTION public.dti_reserve_refund(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE pay public.payments; r public.portal_payment_refunds; pending bigint; amount bigint := (p->>'amountMinor')::bigint;
BEGIN
  SELECT * INTO STRICT pay FROM public.payments WHERE id=(p->>'paymentId')::uuid FOR UPDATE;
  SELECT * INTO r FROM public.portal_payment_refunds WHERE idempotency_key=p->>'idempotencyKey';
  IF FOUND THEN
    IF r.payment_id<>pay.id::text OR r.amount_minor<>amount OR r.currency<>pay.currency THEN RAISE EXCEPTION 'Refund idempotency conflict'; END IF;
    RETURN jsonb_build_object('refund',to_jsonb(r),'created',false);
  END IF;
  IF pay.status NOT IN ('paid','partially_refunded') OR pay.provider_transaction_id IS NULL OR amount<=0 OR
     pay.order_id::text<>p->>'orderId' OR pay.provider<>p->>'provider' OR pay.currency<>p->>'currency' THEN
    RAISE EXCEPTION 'Refund payment contract invalid';
  END IF;
  SELECT coalesce(sum(amount_minor),0) INTO pending FROM public.portal_payment_refunds WHERE payment_id=pay.id::text AND status='pending';
  IF amount > pay.amount_minor-pay.refunded_minor-pending THEN RAISE EXCEPTION 'Refund exceeds unreserved balance'; END IF;
  INSERT INTO public.portal_payment_refunds(payment_id,order_id,provider,provider_transaction_id,amount_minor,currency,reason,status,idempotency_key,requested_by,approved_by)
  VALUES(pay.id::text,pay.order_id::text,pay.provider,pay.provider_transaction_id,amount,pay.currency,p->>'reason','pending',p->>'idempotencyKey',p->>'requestedBy',p->>'approvedBy') RETURNING * INTO r;
  RETURN jsonb_build_object('refund',to_jsonb(r),'created',true);
END $$;

CREATE OR REPLACE FUNCTION public.dti_finalize_refund(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE pay public.payments; r public.portal_payment_refunds; final_status text:=p->>'status'; total bigint; state text;
BEGIN
  SELECT * INTO STRICT pay FROM public.payments WHERE id=(p->>'paymentId')::uuid FOR UPDATE;
  SELECT * INTO STRICT r FROM public.portal_payment_refunds WHERE idempotency_key=p->>'idempotencyKey' AND payment_id=pay.id::text FOR UPDATE;
  IF r.amount_minor<>(p->>'amountMinor')::bigint OR r.order_id<>p->>'orderId' OR r.provider<>p->>'provider' OR r.currency<>p->>'currency' THEN RAISE EXCEPTION 'Refund result mismatch'; END IF;
  IF r.status<>'pending' THEN
    IF r.status<>final_status THEN RAISE EXCEPTION 'Conflicting refund outcome'; END IF;
    RETURN jsonb_build_object('refund',to_jsonb(r),'deduplicated',true);
  END IF;
  IF final_status NOT IN ('pending','succeeded','failed') THEN RAISE EXCEPTION 'Invalid refund status'; END IF;
  IF final_status='succeeded' THEN
    IF nullif(p->>'providerRefundId','') IS NULL THEN RAISE EXCEPTION 'Provider refund reference required'; END IF;
    total:=pay.refunded_minor+r.amount_minor;
    IF total>pay.amount_minor THEN RAISE EXCEPTION 'Refund exceeds captured amount'; END IF;
    state:=CASE WHEN total=pay.amount_minor THEN 'refunded' ELSE 'partially_refunded' END;
    UPDATE public.payments SET refunded_minor=total,status=state,updated_at=now() WHERE id=pay.id;
    UPDATE public.orders SET payment_status=state,fulfillment_status=CASE WHEN state='refunded' THEN 'cancelled' ELSE fulfillment_status END,updated_at=now() WHERE id=pay.order_id;
    UPDATE public.invoices SET payment_status=state WHERE order_id=pay.order_id;
  END IF;
  UPDATE public.portal_payment_refunds SET status=final_status,provider_refund_id=coalesce(nullif(p->>'providerRefundId',''),provider_refund_id),updated_at=now()
    WHERE id=r.id RETURNING * INTO r;
  RETURN jsonb_build_object('refund',to_jsonb(r),'deduplicated',false);
END $$;
REVOKE ALL ON FUNCTION public.dti_appointment_range(date,text,text),public.dti_booked_slots(date,text,text[],text),public.dti_normalize_appointment(),
 public.dti_credit_ledger(uuid,text,integer,text,uuid,uuid,text),public.dti_reserve_refund(jsonb),public.dti_finalize_refund(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dti_appointment_range(date,text,text),public.dti_booked_slots(date,text,text[],text),public.dti_normalize_appointment(),
 public.dti_credit_ledger(uuid,text,integer,text,uuid,uuid,text),public.dti_reserve_refund(jsonb),public.dti_finalize_refund(jsonb) TO service_role;
COMMIT;
