-- MIVAROTRA - commandes, livraison et commission (V1)
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Cette migration correspond au schéma initial seller_profiles / products / order_requests.

alter table public.order_requests
  add column if not exists buyer_address text,
  add column if not exists delivery_method text not null default 'pickup'
    check (delivery_method in ('delivery','pickup')),
  add column if not exists payment_method text not null default 'cash_on_delivery'
    check (payment_method in ('cash_on_delivery','mobile_money_later')),
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid','refunded')),
  add column if not exists commission_rate numeric(5,2) not null default 5.00,
  add column if not exists commission_mga bigint not null default 0,
  add column if not exists seller_net_mga bigint not null default 0;

create index if not exists order_requests_seller_status_idx
  on public.order_requests(seller_id, status, created_at desc);

-- Le navigateur ne transmet jamais le prix final : PostgreSQL relit les prix réels.
-- La commission de 5 % est enregistrée pour le suivi. Elle n'est PAS débitée automatiquement.
create or replace function public.create_order_request(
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
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_total bigint := 0;
  v_commission bigint := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_items_snapshot jsonb := '[]'::jsonb;
begin
  if char_length(trim(coalesce(p_buyer_name,''))) not between 2 and 100 then
    raise exception 'Nom invalide';
  end if;
  if char_length(regexp_replace(coalesce(p_buyer_phone,''),'[^0-9+]','','g')) not between 8 and 20 then
    raise exception 'Téléphone invalide';
  end if;
  if char_length(trim(coalesce(p_buyer_city,''))) < 2 then
    raise exception 'Ville invalide';
  end if;
  if p_delivery_method not in ('delivery','pickup') then
    raise exception 'Mode de livraison invalide';
  end if;
  if p_payment_method not in ('cash_on_delivery','mobile_money_later') then
    raise exception 'Mode de paiement invalide';
  end if;
  if p_delivery_method = 'delivery' and char_length(trim(coalesce(p_buyer_address,''))) < 5 then
    raise exception 'Adresse de livraison obligatoire';
  end if;
  if jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 30 then
    raise exception 'Panier invalide';
  end if;
  if not exists(select 1 from public.seller_profiles where id = p_seller_id) then
    raise exception 'Boutique introuvable';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item->>'product_id','') = '' then
      raise exception 'Article invalide';
    end if;
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 20 then
      raise exception 'Quantité invalide';
    end if;

    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and seller_id = p_seller_id
      and is_active = true
    for update;

    if not found then
      raise exception 'Un article n’est plus disponible';
    end if;

    v_total := v_total + (v_product.price_mga * v_qty);
    v_items_snapshot := v_items_snapshot || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id,
      'title', v_product.title,
      'unit_price_mga', v_product.price_mga,
      'quantity', v_qty,
      'subtotal_mga', v_product.price_mga * v_qty
    ));
  end loop;

  v_commission := round(v_total * 0.05);

  insert into public.order_requests(
    seller_id, buyer_name, buyer_phone, buyer_city, buyer_address, buyer_note,
    delivery_method, payment_method, payment_status, items, total_mga,
    commission_rate, commission_mga, seller_net_mga, status
  )
  values(
    p_seller_id, trim(p_buyer_name), trim(p_buyer_phone), trim(p_buyer_city),
    nullif(trim(coalesce(p_buyer_address,'')), ''),
    left(coalesce(p_buyer_note,''), 1000),
    p_delivery_method, p_payment_method, 'unpaid', v_items_snapshot, v_total,
    5.00, v_commission, v_total - v_commission, 'pending'
  )
  returning id into v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.create_order_request(uuid,text,text,text,text,text,text,text,jsonb) from public;
grant execute on function public.create_order_request(uuid,text,text,text,text,text,text,text,jsonb) to anon, authenticated;

