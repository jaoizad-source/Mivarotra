"use client";
import {useEffect,useState,FormEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";
import {ArrowLeft,CheckCircle2,Package,Truck,Store} from "lucide-react";

type Product={id:string;seller_id:string;title:string;price_mga:number;image_url:string|null;is_active:boolean};
const money=(n:number)=>new Intl.NumberFormat("fr-FR").format(n)+" Ar";

export default function OrderPage(){
 const router=useRouter();
 const [product,setProduct]=useState<Product|null>(null);
 const [loading,setLoading]=useState(true);
 const [quantity,setQuantity]=useState(1);
 const [name,setName]=useState("");
 const [phone,setPhone]=useState("");
 const [city,setCity]=useState("");
 const [address,setAddress]=useState("");
 const [note,setNote]=useState("");
 const [delivery,setDelivery]=useState<"delivery"|"pickup">("delivery");
 const [payment,setPayment]=useState<"cash_on_delivery"|"mobile_money_later">("cash_on_delivery");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [orderId,setOrderId]=useState("");

 useEffect(()=>{let alive=true;const id=new URLSearchParams(window.location.search).get("produit");if(!id||!supabase){setLoading(false);return;}supabase.from("products").select("id,seller_id,title,price_mga,image_url,is_active").eq("id",id).eq("is_active",true).maybeSingle().then(({data})=>{if(alive)setProduct(data as Product|null);if(alive)setLoading(false)});return()=>{alive=false}},[]);

 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase||!product)return;
  setBusy(true);setError("");
  const {data,error}=await supabase.rpc("create_order_request",{
   p_seller_id:product.seller_id,
   p_buyer_name:name,
   p_buyer_phone:phone,
   p_buyer_city:city,
   p_buyer_address:delivery==="delivery"?address:"",
   p_buyer_note:note,
   p_delivery_method:delivery,
   p_payment_method:payment,
   p_items:[{product_id:product.id,quantity}]
  });
  setBusy(false);
  if(error){setError(error.message);return;}
  setOrderId(String(data));
 }
 if(loading)return <main className="orderwrap"><p>Chargement de l'article…</p></main>;
 if(orderId)return <main className="orderwrap"><div className="orderpanel ordersuccess"><CheckCircle2 size={42}/><h1>Demande envoyée !</h1><p>Le vendeur a reçu votre demande. Il devra confirmer la disponibilité et convenir avec vous de la livraison et du paiement.</p><small>Référence : {orderId}</small><Link className="orderprimary" href="/">Retour à Mivarotra</Link></div></main>;
 if(!product)return <main className="orderwrap"><div className="orderpanel"><h1>Article indisponible</h1><p>Ce produit n'existe plus ou n'est plus en vente.</p><Link href="/">Retour au catalogue</Link></div></main>;
 return <main className="orderwrap">
  <div className="orderbar"><Link href="/"><ArrowLeft size={17}/> Continuer mes achats</Link><b><Store size={17}/> MIVAROTRA</b></div>
  <div className="orderintro"><label>FINALISER MA COMMANDE</label><h1>Votre achat,<br/><em>en toute simplicité.</em></h1><p>Envoyez une demande au vendeur. Il vous contactera pour confirmer.</p></div>
  <div className="orderlayout">
   <section className="orderpanel"><h2><Package size={19}/> Votre article</h2><div className="orderproduct">{product.image_url?<img src={product.image_url} alt={product.title}/>:<div className="orderplaceholder"><Package/></div>}<div><b>{product.title}</b><strong>{money(Number(product.price_mga))}</strong><label>Quantité <input type="number" min="1" max="20" value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(20,Number(e.target.value)||1)))}/></label></div></div><div className="ordertotal"><span>Total articles</span><b>{money(Number(product.price_mga)*quantity)}</b></div></section>
   <form className="orderpanel orderform" onSubmit={submit}>
    <h2>Vos coordonnées</h2>
    <label>Nom complet<input required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Votre nom"/></label>
    <label>Téléphone / WhatsApp<input required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+261…"/></label>
    <label>Ville<input required value={city} onChange={e=>setCity(e.target.value)} placeholder="Ex. Toamasina"/></label>
    <h2><Truck size={19}/> Réception de l'article</h2>
    <div className="orderchoices"><label><input type="radio" checked={delivery==="delivery"} onChange={()=>setDelivery("delivery")}/> Livraison</label><label><input type="radio" checked={delivery==="pickup"} onChange={()=>setDelivery("pickup")}/> Remise en main propre</label></div>
    {delivery==="delivery"&&<label>Adresse de livraison<input required value={address} onChange={e=>setAddress(e.target.value)} placeholder="Quartier, rue, repère…"/></label>}
    <h2>Mode de paiement</h2>
    <label className="orderselect"><select value={payment} onChange={e=>setPayment(e.target.value as any)}><option value="cash_on_delivery">Paiement à la réception (espèces)</option><option value="mobile_money_later">Paiement Mobile Money à convenir avec le vendeur</option></select></label>
    <label>Message au vendeur (facultatif)<textarea rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder="Précisions sur votre commande…"/></label>
    <p className="ordernote">Aucun paiement en ligne n'est prélevé pour le moment. Le vendeur confirmera la commande et les frais de livraison avant tout paiement.</p>
    {error&&<p className="ordererror">{error}</p>}
    <button className="orderprimary" disabled={busy}>{busy?"Envoi en cours…":"Envoyer ma demande"}</button>
   </form>
  </div>
 </main>
}
