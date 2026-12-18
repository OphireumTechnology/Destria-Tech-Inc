-- Disposable service only; no provider calls. Roll back all fixture rows.
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE c uuid; prod uuid; pkg uuid; u uuid; prop uuid; o uuid; pay uuid; input jsonb; result jsonb; r jsonb; refund jsonb; event jsonb;
BEGIN
 INSERT INTO public.consultation_appointments(reference_code,client_name,client_email,client_phone,consultation_type,scheduled_date,scheduled_time_slot,client_timezone)
 VALUES('fixture-a','Fixture','a@example.invalid','000','video','2035-01-08','09:00 AM - 09:30 AM','America/Denver');
 IF NOT ('04:00 PM - 04:30 PM'=ANY(public.dti_booked_slots('2035-01-08','UTC',ARRAY['04:00 PM - 04:30 PM','09:00 AM - 09:30 AM']))) THEN RAISE EXCEPTION 'UTC lookup failed'; END IF;
 BEGIN
   INSERT INTO public.consultation_appointments(reference_code,client_name,client_email,client_phone,consultation_type,scheduled_date,scheduled_time_slot,client_timezone)
   VALUES('fixture-b','Fixture','b@example.invalid','000','video','2035-01-08','04:00 PM - 04:30 PM','UTC');
   RAISE EXCEPTION 'Overlap not blocked' USING ERRCODE='XX000';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 INSERT INTO public.consultation_appointments(reference_code,client_name,client_email,client_phone,consultation_type,scheduled_date,scheduled_time_slot,client_timezone)
 VALUES('fixture-c','Fixture','c@example.invalid','000','video','2035-01-08','09:00 AM - 09:30 AM','UTC');
 UPDATE public.consultation_appointments SET scheduled_time_slot='10:00 AM - 10:30 AM' WHERE reference_code='fixture-a';
 IF lower((SELECT booked_utc_range FROM public.consultation_appointments WHERE reference_code='fixture-a'))<>'2035-01-08 17:00:00+00'::timestamptz THEN RAISE EXCEPTION 'Reschedule normalization failed'; END IF;

 INSERT INTO public.portal_auth_users(email,password_hash) VALUES('commerce@example.invalid','fixture') RETURNING id INTO u;
 INSERT INTO public.profiles(user_id,email) VALUES(u,'commerce@example.invalid');
 INSERT INTO public.credit_wallets(user_id) VALUES(u);
 INSERT INTO public.product_categories(slug,name) VALUES('fixture-category','Fixture') RETURNING id INTO c;
 INSERT INTO public.products(category_id,category_slug,slug,name,short_description,full_description) VALUES(c,'fixture-category','fixture-product','Fixture','Fixture','Fixture') RETURNING id INTO prod;
 INSERT INTO public.product_packages(product_id,name,tier_code,billing_type,credits_included) VALUES(prod,'Fixture','fixture-package','credit_pack',5) RETURNING id INTO pkg;
 INSERT INTO public.approved_proposals(proposal_number,user_id,title,scope_summary,currency,items_json,subtotal_minor,total_minor,approved_by,expires_at)
 VALUES('fixture-proposal',u,'Fixture','Fixture','USD',jsonb_build_array(jsonb_build_object('productId',prod,'packageId',pkg,'productSlug','fixture-product','productName','Fixture','packageName','Fixture','billingType','credit_pack','quantity',1,'unitPriceMinor',1000,'creditsAllocated',5,'revisionLimit',0)),1000,1000,'fixture',now()+interval '1 day') RETURNING id INTO prop;
 input:=jsonb_build_object('approvedProposalId',prop,'userId',u,'idempotencyKey','fixture-checkout','paymentProvider','xendit','billingDetails','{}'::jsonb);
 result:=public.dti_checkout_proposal(input,'{}');
 o:=(result->'order'->>'id')::uuid; pay:=(result->'payment'->>'id')::uuid;
 IF NOT (result->>'created')::boolean OR (public.dti_checkout_proposal(input,'{}')->>'created')::boolean THEN RAISE EXCEPTION 'Checkout idempotency failure'; END IF;
 IF (SELECT pending_credits FROM public.credit_wallets WHERE user_id=u)<>5 THEN RAISE EXCEPTION 'Pending credit reservation missing'; END IF;
 UPDATE public.payments SET provider_transaction_id='fake-provider-transaction',environment='sandbox' WHERE id=pay;
 event:=jsonb_build_object('orderId',o,'provider','xendit','providerEventId','fixture-event','providerTransactionId','fake-provider-transaction','currency','USD','amountMinor',1000,'eventStatus','paid');
 result:=public.dti_confirm_payment_event(event);
 IF (result->>'creditsAllocated')::integer<>5 OR NOT (public.dti_confirm_payment_event(event)->>'deduplicated')::boolean THEN RAISE EXCEPTION 'Payment idempotency failure'; END IF;
 IF (SELECT available_credits FROM public.credit_wallets WHERE user_id=u)<>5 OR (SELECT pending_credits FROM public.credit_wallets WHERE user_id=u)<>0 THEN RAISE EXCEPTION 'Credit balance mismatch'; END IF;
 refund:=jsonb_build_object('paymentId',pay,'orderId',o,'provider','xendit','currency','USD','amountMinor',600,'reason','Fixture only','idempotencyKey','fixture-refund','requestedBy','fixture','approvedBy','fixture');
 r:=public.dti_reserve_refund(refund);
 IF NOT (r->>'created')::boolean OR (public.dti_reserve_refund(refund)->>'created')::boolean THEN RAISE EXCEPTION 'Refund reservation replay failure'; END IF;
 BEGIN
  PERFORM public.dti_reserve_refund(refund||jsonb_build_object('idempotencyKey','fixture-refund-too-large','amountMinor',500));
  RAISE EXCEPTION 'Over-refund allowed' USING ERRCODE='XX000';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
 refund:=refund||jsonb_build_object('providerRefundId','fake-refund','status','succeeded');
 PERFORM public.dti_finalize_refund(refund);
 IF NOT (public.dti_finalize_refund(refund)->>'deduplicated')::boolean OR (SELECT refunded_minor FROM public.payments WHERE id=pay)<>600 THEN RAISE EXCEPTION 'Refund reconciliation failure'; END IF;
 UPDATE public.portal_auth_users SET password_reset_token_hash='fixture-reset',password_reset_expires_at=now()+interval '1 hour' WHERE id=u;
 IF public.dti_consume_auth_token('reset','fixture-reset','new-fixture',NULL) IS NULL OR public.dti_consume_auth_token('reset','fixture-reset','replay-fixture',NULL) IS NOT NULL THEN
   RAISE EXCEPTION 'Reset token single use failure';
 END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.dti_confirm_payment_event(jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.dti_reserve_refund(jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Financial RPC exposed'; END IF;
END $$;
ROLLBACK;
