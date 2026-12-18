-- Auth tokens and settlement are consumed atomically; no external provider call in SQL.
BEGIN;
CREATE OR REPLACE FUNCTION public.dti_checkout_proposal(p jsonb,p_issuer jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE proposal public.approved_proposals; o public.orders; pay public.payments; inv public.invoices;
 item jsonb; lines jsonb:='[]'; credits integer:=0; n text; invoice_no text; key text:=p->>'idempotencyKey';
BEGIN
 IF nullif(key,'') IS NULL THEN RAISE EXCEPTION 'Settlement idempotency key required'; END IF;
 SELECT * INTO STRICT proposal FROM public.approved_proposals WHERE id=(p->>'approvedProposalId')::uuid AND user_id=(p->>'userId')::uuid FOR UPDATE;
 IF proposal.status='accepted' THEN
   SELECT * INTO STRICT o FROM public.orders WHERE id=proposal.accepted_order_id AND user_id=proposal.user_id;
   IF o.idempotency_key<>key OR o.payment_provider<>p->>'paymentProvider' THEN RAISE EXCEPTION 'Proposal already settled'; END IF;
   SELECT * INTO STRICT pay FROM public.payments WHERE order_id=o.id;
   SELECT * INTO STRICT inv FROM public.invoices WHERE order_id=o.id;
   RETURN jsonb_build_object('order',to_jsonb(o),'payment',to_jsonb(pay),'invoice',to_jsonb(inv),'created',false);
 END IF;
 IF proposal.status<>'approved' OR proposal.expires_at<=now() OR proposal.total_minor<=0 OR jsonb_array_length(proposal.items_json)=0 THEN RAISE EXCEPTION 'Proposal not settleable'; END IF;
 IF (SELECT sum((v->>'unitPriceMinor')::bigint*(v->>'quantity')::integer) FROM jsonb_array_elements(proposal.items_json) v)<>proposal.subtotal_minor
    OR proposal.subtotal_minor<>proposal.total_minor THEN RAISE EXCEPTION 'Proposal totals inconsistent'; END IF;
 n:='DTI-ORD-'||to_char(now(),'YYYY')||'-'||nextval('public.portal_order_seq'::regclass);
 invoice_no:='DTI-INV-'||to_char(now(),'YYYY')||'-'||nextval('public.portal_invoice_seq'::regclass);
 INSERT INTO public.orders(order_number,user_id,currency,subtotal_minor,total_minor,payment_provider,payment_status,
   fulfillment_status,billing_details,project_requirements,idempotency_key,timeline)
 VALUES(n,proposal.user_id,proposal.currency,proposal.subtotal_minor,proposal.total_minor,p->>'paymentProvider','pending',
   'pending_payment',p->'billingDetails',p->'projectRequirements',key,coalesce(p->'timeline','[]')) RETURNING * INTO o;
 FOR item IN SELECT * FROM jsonb_array_elements(proposal.items_json) LOOP
   INSERT INTO public.order_items(order_id,product_id,package_id,product_slug,product_name,package_name,billing_type,quantity,unit_price_minor,line_total_minor,credits_allocated,revision_limit)
   SELECT o.id,(item->>'productId')::uuid,(item->>'packageId')::uuid,item->>'productSlug',item->>'productName',item->>'packageName',item->>'billingType',
     (item->>'quantity')::integer,(item->>'unitPriceMinor')::bigint,(item->>'unitPriceMinor')::bigint*(item->>'quantity')::integer,
     (item->>'creditsAllocated')::integer,(item->>'revisionLimit')::integer
   WHERE EXISTS(SELECT 1 FROM public.product_packages pk WHERE pk.id=(item->>'packageId')::uuid AND pk.product_id=(item->>'productId')::uuid);
   IF NOT FOUND THEN RAISE EXCEPTION 'Proposal catalog reference invalid'; END IF;
   credits:=credits+(item->>'creditsAllocated')::integer*(item->>'quantity')::integer;
   lines:=lines||jsonb_build_array(jsonb_build_object('description',(item->>'productName')||' ('||(item->>'packageName')||')',
     'quantity',(item->>'quantity')::integer,'unitPriceMinor',(item->>'unitPriceMinor')::bigint,'lineTotalMinor',(item->>'unitPriceMinor')::bigint*(item->>'quantity')::integer));
   IF item->>'billingType'='subscription_monthly' THEN
     INSERT INTO public.subscriptions(user_id,order_id,product_id,package_id,plan_name,status,currency,amount_minor,credits_per_cycle,provider)
     VALUES(o.user_id,o.id,(item->>'productId')::uuid,(item->>'packageId')::uuid,item->>'packageName','pending',o.currency,(item->>'unitPriceMinor')::bigint,(item->>'creditsAllocated')::integer,o.payment_provider);
   END IF;
 END LOOP;
 INSERT INTO public.payments(order_id,user_id,provider,amount_minor,currency,status,idempotency_key)
 VALUES(o.id,o.user_id,o.payment_provider,o.total_minor,o.currency,'pending','settle:'||o.id::text) RETURNING * INTO pay;
 INSERT INTO public.invoices(invoice_number,order_id,user_id,currency,subtotal_minor,total_minor,payment_status,issuing_company,client_billing,line_items,due_at)
 VALUES(invoice_no,o.id,o.user_id,o.currency,o.subtotal_minor,o.total_minor,'pending',p_issuer,o.billing_details,lines,now()+interval '7 days') RETURNING * INTO inv;
 UPDATE public.credit_wallets SET pending_credits=pending_credits+credits,updated_at=now() WHERE user_id=o.user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet'; END IF;
 UPDATE public.approved_proposals SET status='accepted',accepted_order_id=o.id,updated_at=now() WHERE id=proposal.id;
 RETURN jsonb_build_object('order',to_jsonb(o),'payment',to_jsonb(pay),'invoice',to_jsonb(inv),'created',true);
END $$;

CREATE OR REPLACE FUNCTION public.dti_confirm_payment_event(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE pay public.payments; o public.orders; existing public.payment_webhook_events; event_id uuid; credits integer; allocated integer:=0; status_in text:=p->>'eventStatus'; service_item public.order_items; project_id uuid;
BEGIN
 -- An authenticated event must match the originally persisted provider transaction exactly.
 SELECT * INTO STRICT pay FROM public.payments WHERE order_id=(p->>'orderId')::uuid AND provider=p->>'provider' AND provider_transaction_id=p->>'providerTransactionId' FOR UPDATE;
 SELECT * INTO STRICT o FROM public.orders WHERE id=pay.order_id FOR UPDATE;
 IF pay.user_id<>o.user_id OR pay.amount_minor<>(p->>'amountMinor')::bigint OR pay.currency<>p->>'currency' OR pay.environment='disabled' THEN RAISE EXCEPTION 'Payment event contract mismatch'; END IF;
 SELECT * INTO existing FROM public.payment_webhook_events WHERE provider=pay.provider AND provider_event_id=p->>'providerEventId';
 IF FOUND THEN
   IF existing.payload_summary->>'orderId'<>o.id::text OR existing.payload_summary->>'status'<>status_in THEN RAISE EXCEPTION 'Event identity conflict'; END IF;
   RETURN jsonb_build_object('deduplicated',true,'orderId',o.id,'creditsAllocated',0);
 END IF;
 -- Refund events require provider-specific refund ID/amount reconciliation. Never
 -- promote an ambiguous generic event to a full refund.
 IF status_in NOT IN ('paid','failed') THEN RAISE EXCEPTION 'Refund event requires verified refund reconciliation'; END IF;
 INSERT INTO public.payment_webhook_events(provider,provider_event_id,signature_verified,payload_summary)
 VALUES(pay.provider,p->>'providerEventId',true,jsonb_build_object('orderId',o.id,'status',status_in,'amountMinor',pay.amount_minor,'currency',pay.currency,'providerTransactionId',pay.provider_transaction_id)) RETURNING id INTO event_id;
 IF o.payment_status=status_in AND pay.status=status_in THEN
  UPDATE public.payment_webhook_events SET processing_status='ignored_duplicate',processed_at=now() WHERE id=event_id;
  RETURN jsonb_build_object('deduplicated',true,'orderId',o.id,'creditsAllocated',0);
 END IF;
 IF o.payment_status NOT IN ('pending','unpaid','processing') OR pay.status NOT IN ('pending','unpaid','processing') THEN RAISE EXCEPTION 'Invalid payment transition'; END IF;
 SELECT coalesce(sum(credits_allocated*quantity),0) INTO credits FROM public.order_items WHERE order_id=o.id;
 UPDATE public.credit_wallets SET pending_credits=pending_credits-credits,updated_at=now() WHERE user_id=o.user_id AND pending_credits>=credits;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pending credit balance inconsistent'; END IF;
 IF status_in='paid' THEN
  IF credits>0 THEN
   PERFORM public.dti_credit_ledger(o.user_id,'package_purchase',credits,'Verified payment '||o.order_number,o.id,NULL,'credit-alloc:'||o.id::text);
   allocated:=credits;
  END IF;
  UPDATE public.subscriptions SET status='active',current_period_start=now(),current_period_end=now()+interval '1 month',updated_at=now() WHERE order_id=o.id AND user_id=o.user_id AND status='pending';
  SELECT * INTO service_item FROM public.order_items WHERE order_id=o.id AND billing_type='one_time' ORDER BY id LIMIT 1;
  IF FOUND THEN
   INSERT INTO public.projects(reference_number,user_id,order_id,service_name,title,description,objectives,deliverable_requirements,revision_limit)
   VALUES('DTI-PRJ-'||o.id::text,o.user_id,o.id,service_item.product_name,
     coalesce(nullif(o.project_requirements->>'title',''),service_item.product_name),coalesce(o.project_requirements->>'instructions',''),
     coalesce(o.project_requirements->>'creativeBrief',''),coalesce(o.project_requirements->>'deliveryExpectation',''),service_item.revision_limit) RETURNING id INTO project_id;
  END IF;
 END IF;
 UPDATE public.orders SET payment_status=status_in,payment_reference=pay.provider_transaction_id,
  fulfillment_status=CASE WHEN status_in='paid' THEN 'awaiting_project_brief' ELSE fulfillment_status END,updated_at=now() WHERE id=o.id;
 UPDATE public.payments SET status=status_in,updated_at=now() WHERE id=pay.id;
 UPDATE public.invoices SET payment_status=status_in WHERE order_id=o.id;
 UPDATE public.payment_webhook_events SET processing_status='processed',processed_at=now() WHERE id=event_id;
 RETURN jsonb_build_object('deduplicated',false,'orderId',o.id,'creditsAllocated',allocated,'projectId',project_id);
END $$;
GRANT USAGE,SELECT ON SEQUENCE public.portal_order_seq,public.portal_invoice_seq TO service_role;
REVOKE ALL ON FUNCTION public.dti_checkout_proposal(jsonb,jsonb),public.dti_confirm_payment_event(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dti_checkout_proposal(jsonb,jsonb),public.dti_confirm_payment_event(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.dti_consume_auth_token(p_kind text,p_token text,p_password text DEFAULT NULL,p_user uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE u public.portal_auth_users;
BEGIN
 IF p_kind='verify' THEN
  UPDATE public.portal_auth_users SET email_verified=true,email_verification_token_hash=NULL,email_verification_expires_at=NULL,updated_at=now()
  WHERE email_verification_token_hash=p_token AND email_verification_expires_at>now() RETURNING * INTO u;
 ELSIF p_kind='reset' THEN
  IF p_password IS NULL THEN RAISE EXCEPTION 'Missing password hash'; END IF;
  UPDATE public.portal_auth_users SET password_hash=p_password,password_reset_token_hash=NULL,password_reset_expires_at=NULL,updated_at=now()
  WHERE password_reset_token_hash=p_token AND password_reset_expires_at>now() RETURNING * INTO u;
  IF FOUND THEN UPDATE public.portal_sessions SET revoked_at=now() WHERE user_id=u.id AND revoked_at IS NULL; END IF;
 ELSIF p_kind='email' THEN
  UPDATE public.portal_auth_users SET email=lower(pending_email),email_verified=true,pending_email=NULL,pending_email_token_hash=NULL,pending_email_expires_at=NULL,updated_at=now()
  WHERE id=p_user AND pending_email_token_hash=p_token AND pending_email_expires_at>now() AND pending_email IS NOT NULL RETURNING * INTO u;
  IF FOUND THEN UPDATE public.profiles SET email=u.email,updated_at=now() WHERE user_id=u.id; END IF;
 ELSE RAISE EXCEPTION 'Unknown token kind'; END IF;
 IF u.id IS NULL THEN RETURN NULL; END IF;
 RETURN to_jsonb(u);
END $$;
REVOKE ALL ON FUNCTION public.dti_consume_auth_token(text,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dti_consume_auth_token(text,text,text,uuid) TO service_role;
COMMIT;
