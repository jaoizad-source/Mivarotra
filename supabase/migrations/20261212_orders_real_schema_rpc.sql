-- MIVAROTRA: commande publique compatible avec orders / order_items
CREATE OR REPLACE FUNCTION public.create_order_request(
  p_seller_id uuid,
  p_buyer_name text,
  p_buyer_phone text,
  p_buyer_city text,
  p_buyer_address text,
  p_buyer_note text,
  p_delivery_method text,
  p_payment_method text,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id uuid := gen_random_uuid();
  v_total numeric := 0;
  v_item jsonb;
  v_product record;
  v_quantity integer;
  v_subtotal numeric;
BEGIN
  IF nullif(trim(p_buyer_name), '') IS NULL
     OR nullif(trim(p_buyer_phone), '') IS NULL
     OR nullif(trim(p_buyer_city), '') IS NULL THEN
    RAISE EXCEPTION 'Veuillez renseigner votre nom, téléphone et ville.';
  END IF;
  IF p_delivery_method NOT IN ('delivery','pickup') THEN
    RAISE EXCEPTION 'Mode de réception invalide.';
  END IF;
  IF p_delivery_method = 'delivery' AND nullif(trim(p_buyer_address), '') IS NULL THEN
    RAISE EXCEPTION 'Veuillez renseigner votre adresse de livraison.';
  END IF;
  IF p_payment_method NOT IN ('cash_on_delivery','mobile_money_later') THEN
    RAISE EXCEPTION 'Mode de paiement invalide.';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 THEN
    RAISE EXCEPTION 'Votre commande est vide.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity := (v_item->>'quantity')::integer;
    IF v_quantity < 1 OR v_quantity > 20 THEN
      RAISE EXCEPTION 'Quantité invalide.';
    END IF;
    SELECT id, seller_id, title, price_mga, is_active
      INTO v_product
      FROM public.products
      WHERE id = (v_item->>'product_id')::uuid
      FOR SHARE;
    IF NOT FOUND OR NOT v_product.is_active OR v_product.seller_id <> p_seller_id THEN
      RAISE EXCEPTION 'Un article n’est plus disponible chez ce vendeur.';
    END IF;
    v_subtotal := v_product.price_mga * v_quantity;
    v_total := v_total + v_subtotal;
  END LOOP;

  INSERT INTO public.orders (
    id, buyer_id, seller_id, buyer_name, buyer_phone, buyer_city,
    buyer_address, buyer_note, total_amount, currency, status,
    anonymous_access_hash, delivery_method, payment_method, payment_status
  ) VALUES (
    v_order_id, auth.uid(), p_seller_id, trim(p_buyer_name), trim(p_buyer_phone),
    trim(p_buyer_city), nullif(trim(p_buyer_address), ''), nullif(trim(p_buyer_note), ''),
    v_total, 'MGA', 'pending', encode(gen_random_bytes(32), 'hex'),
    p_delivery_method, p_payment_method, 'unpaid'
  );

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity := (v_item->>'quantity')::integer;
    SELECT id, title, price_mga INTO v_product
      FROM public.products
      WHERE id = (v_item->>'product_id')::uuid;
    v_subtotal := v_product.price_mga * v_quantity;
    INSERT INTO public.order_items (
      order_id, product_id, product_title_snapshot,
      unit_price_snapshot, quantity, subtotal
    ) VALUES (
      v_order_id, v_product.id, v_product.title,
      v_product.price_mga, v_quantity, v_subtotal
    );
  END LOOP;

  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_request(uuid,text,text,text,text,text,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_request(uuid,text,text,text,text,text,text,text,jsonb) TO anon, authenticated;
